import jwt, { JwtHeader, SigningKeyCallback } from 'jsonwebtoken';
import JwksRsa from 'jwks-rsa';
import { getDb, withTransaction } from '../db';
import { config } from '../config';
import { UnauthorizedError, ForbiddenError, ValidationError, ConflictError } from '../utils/errors';
import { logAudit, logAuditTx } from './audit';
import { buildLoginResponse, hasFullStudentAccess, type TokenScope } from './auth';

export interface GoogleIdTokenClaims {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  hd?: string;
  iss?: string;
  aud?: string;
  exp: number;
  iat: number;
}

export interface GoogleVerifyOptions {
  jwksUri?: string;
  audience?: string;
  issuer?: string;
}

interface GoogleUserRow {
  id: number;
  email: string;
  name: string;
  role_id: string;
  status: string;
  google_sub: string | null;
  profile_picture: string | null;
  approved_at: string | null;
}

interface StudentIdentityRow {
  id: number;
  roll: string;
  name: string;
  email: string | null;
  branch: string | null;
  section: string | null;
  academic_year: number | null;
  status: string;
  profile_completed_at: string | null;
}

const USER_COLS = 'id, email, name, role_id, status, google_sub, profile_picture, approved_at';

function resolveJwksUri(override?: string): string {
  return override ?? process.env.GOOGLE_JWKS_URI ?? config.googleAuth.jwksUri;
}

export function validateStudentRollFromEmail(email: string): string {
  const localPart = email.split('@')[0]?.trim() ?? '';
  const regex = new RegExp(config.students.rollRegex);
  if (!regex.test(localPart)) {
    throw new ValidationError(
      'INVALID_ACADEMIC_EMAIL',
      'Your email address does not match the expected student roll-number format.'
    );
  }
  return localPart.toUpperCase();
}

export async function verifyGoogleIdToken(idToken: string, options?: GoogleVerifyOptions): Promise<GoogleIdTokenClaims> {
  const audience = options?.audience ?? config.googleAuth.clientId;
  const client = JwksRsa({
    jwksUri: resolveJwksUri(options?.jwksUri),
    cache: true,
    cacheMaxAge: 3600000,
    rateLimit: true,
  });

  const getSigningKey = (header: JwtHeader, callback: SigningKeyCallback): void => {
    client.getSigningKey(header.kid, (err, key) => {
      if (err || !key) {
        callback(err ?? new Error('No signing key found for token'));
        return;
      }
      callback(null, key.getPublicKey());
    });
  };

  const payload = await new Promise<GoogleIdTokenClaims>((resolve, reject) => {
    jwt.verify(
      idToken,
      getSigningKey,
      {
        algorithms: ['RS256'],
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience,
        clockTolerance: 30,
      },
      (err, decoded) => {
        if (err || !decoded || typeof decoded === 'string') {
          reject(err ?? new Error('Invalid token payload'));
          return;
        }
        resolve(decoded as unknown as GoogleIdTokenClaims);
      }
    );
  });

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.iat === 'number' && payload.iat > now + 60) {
    throw new Error('Token not yet valid');
  }

  return payload;
}

export async function loginWithGoogleToken(idToken: string, ip?: string): Promise<{
  token: string;
  tokenScope: TokenScope;
  registrationStatus?: string;
  user: { id: number; name: string; role: string; email: string; studentId?: number; status?: string };
  needsOnboarding?: boolean;
}> {
  let claims: GoogleIdTokenClaims;
  try {
    claims = await verifyGoogleIdToken(idToken);
  } catch {
    await logAudit({
      actorType: 'system',
      actorId: null,
      action: 'GOOGLE_LOGIN_FAILED',
      entityType: 'USER',
      entityId: null,
      details: { reason: 'invalid_token' },
      ipAddress: ip,
    });
    throw new UnauthorizedError('INVALID_TOKEN', 'Google sign-in verification failed. Please try again.');
  }

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';

  if (claims.email_verified !== true) {
    await logAudit({
      actorType: 'system',
      actorId: null,
      action: 'GOOGLE_LOGIN_FAILED',
      entityType: 'USER',
      entityId: null,
      details: { reason: 'email_not_verified', email },
      ipAddress: ip,
    });
    throw new UnauthorizedError('EMAIL_NOT_VERIFIED', 'Your Google account email is not verified.');
  }

  const domainAllowed = config.googleAuth.allowedDomains.some((domain) => email.endsWith(domain.toLowerCase()));
  const hd = typeof claims.hd === 'string' ? claims.hd.toLowerCase() : null;
  const hdAllowed = hd === null || config.googleAuth.allowedDomains.some((domain) => hd === domain.replace(/^@/, '').toLowerCase());

  if (!domainAllowed || !hdAllowed) {
    await logAudit({
      actorType: 'system',
      actorId: null,
      action: 'GOOGLE_LOGIN_REJECTED_DOMAIN',
      entityType: 'USER',
      entityId: null,
      details: { email, hd },
      ipAddress: ip,
    });
    throw new UnauthorizedError('DOMAIN_NOT_ALLOWED', 'Only approved email accounts can sign in.');
  }

  const db = getDb();

  // 1. Existing user lookup FIRST (by google_sub, then LOWER(email))
  // Ensures pre-provisioned Admin/Faculty accounts are never subjected to student roll validation.
  const subResult = await db.query(`SELECT ${USER_COLS} FROM users WHERE google_sub = $1`, [claims.sub]);
  if (subResult.rows.length > 0) {
    return finalizeExistingUserLogin(subResult.rows[0] as GoogleUserRow, claims, ip);
  }

  const emailResult = await db.query(
    `SELECT ${USER_COLS} FROM users WHERE LOWER(TRIM(email)) = $1`,
    [email]
  );
  if (emailResult.rows.length > 0) {
    const user = emailResult.rows[0] as GoogleUserRow;
    if (user.google_sub && user.google_sub !== claims.sub) {
      await logAudit({
        actorType: 'system',
        actorId: null,
        action: 'GOOGLE_LOGIN_FAILED',
        entityType: 'USER',
        entityId: user.id,
        details: { reason: 'identity_conflict', email },
        ipAddress: ip,
      });
      throw new UnauthorizedError('IDENTITY_CONFLICT', 'This account is already linked to a different Google sign-in.');
    }
    return finalizeExistingUserLogin(user, claims, ip);
  }

  // 2. New student self-registration: validate institutional roll format strictly
  let canonicalRoll: string;
  try {
    canonicalRoll = validateStudentRollFromEmail(email);
  } catch (err) {
    await logAudit({
      actorType: 'system',
      actorId: null,
      action: 'GOOGLE_LOGIN_REJECTED_FORMAT',
      entityType: 'USER',
      entityId: null,
      details: { email },
      ipAddress: ip,
    });
    throw err;
  }

  const registeredUser = await withTransaction(async (client) => {
    // Reconcile existing student record by roll OR email under row lock
    const stuMatches = await client.query(
      `SELECT id, roll, name, email, branch, section, academic_year, status, profile_completed_at
       FROM students
       WHERE UPPER(TRIM(roll)) = $1 OR LOWER(TRIM(email)) = $2
       FOR UPDATE`,
      [canonicalRoll, email]
    );

    if (stuMatches.rows.length > 1) {
      const conflictingIds = stuMatches.rows.map((r: { id: number }) => r.id);
      await logAudit({
        actorType: 'system',
        actorId: null,
        action: 'IDENTITY_CONFLICT_MANUAL_REVIEW',
        entityType: 'STUDENT',
        entityId: null,
        details: { roll: canonicalRoll, email, conflictingIds },
        ipAddress: ip,
      });
      throw new ConflictError('IDENTITY_CONFLICT', 'Conflicting student records found. Please contact a coordinator for manual review.');
    }

    let student: StudentIdentityRow;
    let initialStatus: 'profile_incomplete' | 'pending_approval' = 'profile_incomplete';

    if (stuMatches.rows.length === 1) {
      student = stuMatches.rows[0] as StudentIdentityRow;

      // Detect mismatch between existing student roll and email local-part
      if (student.email && student.email.trim().toLowerCase() !== email) {
        throw new ConflictError('IDENTITY_CONFLICT', 'Student record email conflict. Please contact a coordinator for manual review.');
      }
      if (student.roll.trim().toUpperCase() !== canonicalRoll) {
        throw new ConflictError('IDENTITY_CONFLICT', 'Student record roll conflict. Please contact a coordinator for manual review.');
      }

      if (student.status === 'suspended' || student.status === 'departed') {
        throw new ForbiddenError('Your student account is not active');
      }

      // Only fill missing email; preserve all valid historical data
      if (!student.email) {
        await client.query('UPDATE students SET email = $1 WHERE id = $2', [email, student.id]);
      }

      if (student.branch && student.section && student.academic_year) {
        initialStatus = 'pending_approval';
        if (!student.profile_completed_at) {
          await client.query('UPDATE students SET profile_completed_at = NOW() WHERE id = $1', [student.id]);
        }
      }
    } else {
      const insertStu = await client.query(
        `INSERT INTO students (roll, name, email, status)
         VALUES ($1, $2, $3, 'invited')
         RETURNING id, roll, name, email, branch, section, academic_year, status, profile_completed_at`,
        [canonicalRoll, (claims.name || canonicalRoll).trim(), email]
      );
      student = insertStu.rows[0] as StudentIdentityRow;
    }

    const insertUser = await client.query(
      `INSERT INTO users (email, name, role_id, status, google_sub, profile_picture)
       VALUES ($1, $2, 'student', $3, $4, $5)
       RETURNING ${USER_COLS}`,
      [email, (claims.name || student.name || canonicalRoll).trim(), initialStatus, claims.sub, claims.picture || null]
    );
    const createdUser = insertUser.rows[0] as GoogleUserRow;

    await logAuditTx(client, {
      actorType: 'student',
      actorId: createdUser.id,
      action: 'STUDENT_SELF_REGISTERED',
      entityType: 'USER',
      entityId: createdUser.id,
      details: { studentId: student.id, roll: canonicalRoll, reusedExistingStudent: stuMatches.rows.length === 1, status: initialStatus },
      ipAddress: ip,
    });

    return createdUser;
  });

  const resp = await buildLoginResponse(registeredUser, 'onboarding');
  return {
    ...resp,
    needsOnboarding: registeredUser.status === 'profile_incomplete',
  };
}

async function finalizeExistingUserLogin(user: GoogleUserRow, claims: GoogleIdTokenClaims, ip?: string) {
  if (user.status === 'rejected') {
    await logAudit({
      actorType: user.role_id as 'faculty' | 'admin' | 'student',
      actorId: user.id,
      action: 'GOOGLE_LOGIN_FAILED',
      entityType: 'USER',
      entityId: user.id,
      details: { reason: 'account_rejected' },
      ipAddress: ip,
    });
    throw new ForbiddenError('Your registration request was rejected. Contact a coordinator for details.');
  }

  if (user.status === 'suspended' || user.status === 'deactivated') {
    await logAudit({
      actorType: user.role_id as 'faculty' | 'admin' | 'student',
      actorId: user.id,
      action: 'GOOGLE_LOGIN_FAILED',
      entityType: 'USER',
      entityId: user.id,
      details: { reason: 'account_inactive', status: user.status },
      ipAddress: ip,
    });
    throw new ForbiddenError('Your account is suspended or deactivated.');
  }

  // Reload & lock user inside transaction to prevent stale-status overwrites
  const updatedUser = await withTransaction(async (client) => {
    const lockedRes = await client.query(`SELECT ${USER_COLS} FROM users WHERE id = $1 FOR UPDATE`, [user.id]);
    if (lockedRes.rows.length === 0) {
      throw new UnauthorizedError('INVALID_TOKEN', 'User not found');
    }
    let current = lockedRes.rows[0] as GoogleUserRow;

    if (current.status === 'rejected') {
      throw new ForbiddenError('Your registration request was rejected. Contact a coordinator for details.');
    }
    if (current.status === 'suspended' || current.status === 'deactivated') {
      throw new ForbiddenError('Your account is suspended or deactivated.');
    }

    const sets: string[] = [];
    const params: Array<string | number | null> = [];
    let idx = 1;

    if (!current.google_sub) {
      sets.push(`google_sub = $${idx++}`);
      params.push(claims.sub);
    }
    if (!current.profile_picture && claims.picture) {
      sets.push(`profile_picture = $${idx++}`);
      params.push(claims.picture);
    }

    if (sets.length > 0) {
      params.push(current.id);
      const upd = await client.query(
        `UPDATE users SET ${sets.join(', ')} WHERE id = $${idx} RETURNING ${USER_COLS}`,
        params
      );
      current = upd.rows[0] as GoogleUserRow;
    }

    // For students: enforce pilot approval (previously auto-provisioned accounts without approved_at
    // cannot bypass new pilot approval!).
    if (current.role_id === 'student') {
      const stuRes = await client.query(
        `SELECT id, roll, name, email, branch, section, academic_year, status, profile_completed_at
         FROM students
         WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))`,
        [current.email]
      );
      const student = stuRes.rows[0] as StudentIdentityRow | undefined;

      if (student && (student.status === 'suspended' || student.status === 'departed')) {
        throw new ForbiddenError('Your student account is suspended or departed.');
      }

      if (current.status === 'active' && !current.approved_at) {
        const nextStatus = student && student.branch && student.section && student.academic_year
          ? 'pending_approval'
          : 'profile_incomplete';
        const demoted = await client.query(
          `UPDATE users SET status = $1 WHERE id = $2 AND status = 'active' RETURNING ${USER_COLS}`,
          [nextStatus, current.id]
        );
        if (demoted.rows.length > 0) {
          current = demoted.rows[0] as GoogleUserRow;
        }
      }

      await logAuditTx(client, {
        actorType: 'student',
        actorId: current.id,
        action: 'GOOGLE_LOGIN',
        entityType: 'USER',
        entityId: current.id,
        details: { status: current.status, hasFullAccess: hasFullStudentAccess(current.status, student?.status) },
        ipAddress: ip,
      });

      return { user: current, studentStatus: student?.status ?? null };
    }

    await logAuditTx(client, {
      actorType: current.role_id as 'faculty' | 'admin',
      actorId: current.id,
      action: 'GOOGLE_LOGIN',
      entityType: 'USER',
      entityId: current.id,
      ipAddress: ip,
    });
    return { user: current, studentStatus: null };
  });

  const finalUser = updatedUser.user;

  if (finalUser.role_id === 'student') {
    const scope: TokenScope = hasFullStudentAccess(finalUser.status, updatedUser.studentStatus)
      ? 'app'
      : 'onboarding';
    const resp = await buildLoginResponse(finalUser, scope);
    return {
      ...resp,
      needsOnboarding: finalUser.status === 'profile_incomplete',
    };
  }

  return await buildLoginResponse(finalUser, 'app');
}

export async function getOnboardingStatus(userId: number) {
  const db = getDb();
  const userRes = await db.query(
    `SELECT u.id, u.email, u.name, u.role_id, u.status, u.approved_at, u.rejection_reason,
            s.id AS student_id, s.roll, s.branch, s.section, s.academic_year, s.profile_completed_at, s.status AS student_status
     FROM users u
     LEFT JOIN students s ON LOWER(TRIM(s.email)) = LOWER(TRIM(u.email))
     WHERE u.id = $1`,
    [userId]
  );
  if (userRes.rows.length === 0) throw new ForbiddenError('User not found');

  const row = userRes.rows[0] as Record<string, unknown>;
  if (row.role_id !== 'student') {
    return {
      status: row.status as string,
      needsOnboarding: false,
      approved: true,
      profile: { name: row.name as string, email: row.email as string },
    };
  }

  const approved = hasFullStudentAccess(row.status as string, row.student_status as string | null);
  return {
    status: row.status as string,
    needsOnboarding: row.status === 'profile_incomplete',
    approved,
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    profile: {
      name: row.name as string,
      email: row.email as string,
      roll: (row.roll as string | null) ?? null,
      branch: (row.branch as string | null) ?? null,
      section: (row.section as string | null) ?? null,
      academicYear: (row.academic_year as number | null) ?? null,
      profileCompletedAt: (row.profile_completed_at as string | null) ?? null,
    },
  };
}

export async function completeOnboarding(
  userId: number,
  input: { name?: string; branch: string; section: string; academicYear: number },
  ip?: string
): Promise<{ status: string }> {
  const trimmedBranch = (input.branch ?? '').trim();
  const trimmedSection = (input.section ?? '').trim();
  const trimmedName = typeof input.name === 'string' ? input.name.trim() : undefined;
  const academicYear = Number(input.academicYear);

  if (trimmedBranch.length < 1 || trimmedBranch.length > 50) {
    throw new ValidationError('VALIDATION_ERROR', 'Branch must be between 1 and 50 characters');
  }
  if (trimmedSection.length < 1 || trimmedSection.length > 10) {
    throw new ValidationError('VALIDATION_ERROR', 'Section must be between 1 and 10 characters');
  }
  if (!Number.isInteger(academicYear) || academicYear < 1 || academicYear > 4) {
    throw new ValidationError('VALIDATION_ERROR', 'Academic year must be between 1 and 4');
  }
  if (trimmedName !== undefined && (trimmedName.length < 1 || trimmedName.length > 120)) {
    throw new ValidationError('VALIDATION_ERROR', 'Name must be between 1 and 120 characters');
  }

  return await withTransaction(async (client) => {
    const userRes = await client.query(
      'SELECT id, email, name, role_id, status FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (userRes.rows.length === 0) throw new ForbiddenError('User not found');

    const user = userRes.rows[0] as { id: number; email: string; name: string; role_id: string; status: string };
    if (user.role_id !== 'student') throw new ForbiddenError('Only students can complete onboarding');
    if (user.status === 'rejected' || user.status === 'suspended' || user.status === 'deactivated') {
      throw new ForbiddenError('Account is not eligible for onboarding');
    }

    const stuRes = await client.query(
      'SELECT id, name, branch, section, academic_year FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) FOR UPDATE',
      [user.email]
    );
    if (stuRes.rows.length === 0) throw new ForbiddenError('Student record not found');
    const student = stuRes.rows[0] as { id: number; name: string; branch: string | null; section: string | null; academic_year: number | null };

    const finalName = trimmedName ?? user.name;
    const nameChanged = finalName !== user.name;

    await client.query(
      `UPDATE students
       SET name = $1, branch = $2, section = $3, academic_year = $4, profile_completed_at = COALESCE(profile_completed_at, NOW())
       WHERE id = $5`,
      [finalName, trimmedBranch, trimmedSection, academicYear, student.id]
    );

    const nextStatus = user.status === 'active' ? 'active' : 'pending_approval';
    await client.query(
      'UPDATE users SET name = $1, status = $2 WHERE id = $3',
      [finalName, nextStatus, user.id]
    );

    await logAuditTx(client, {
      actorType: 'student',
      actorId: userId,
      action: 'ONBOARDING_COMPLETED',
      entityType: 'STUDENT',
      entityId: student.id,
      details: {
        branch: trimmedBranch,
        section: trimmedSection,
        academicYear,
        nameChanged,
        ...(nameChanged ? { previousName: user.name, newName: finalName } : {}),
        nextStatus,
      },
      ipAddress: ip,
    });

    return { status: nextStatus };
  });
}
