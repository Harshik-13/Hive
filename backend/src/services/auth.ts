import jwt from 'jsonwebtoken';
import { getDb } from '../db';
import { config } from '../config';
import { UnauthorizedError } from '../utils/errors';
import { logAudit } from './audit';

export type TokenScope = 'app' | 'onboarding';

interface TokenPayload {
  sub: number;
  type: string;
  scope?: TokenScope;
  iat: number;
  exp: number;
}

export function hasFullStudentAccess(userStatus: string, studentStatus?: string | null): boolean {
  return userStatus === 'active' && studentStatus === 'enrolled';
}

export function signToken(userId: number, role: string, scope: TokenScope = 'app'): string {
  const now = Math.floor(Date.now() / 1000);
  const ttlSeconds = scope === 'onboarding' ? 3600 : config.jwt.expiryHours * 3600;
  const payload: TokenPayload = {
    sub: userId,
    type: role,
    scope,
    iat: now,
    exp: now + ttlSeconds,
  };
  return jwt.sign(payload, config.jwt.secret);
}

export async function buildLoginResponse(
  user: {
    id: number;
    email: string;
    name: string;
    role_id: string;
    status?: string;
  },
  scope: TokenScope = 'app'
): Promise<{
  token: string;
  tokenScope: TokenScope;
  registrationStatus?: string;
  user: { id: number; name: string; role: string; email: string; studentId?: number; status?: string };
}> {
  const token = signToken(user.id, user.role_id, scope);

  let studentId: number | undefined;
  if (user.role_id === 'student') {
    const db = getDb();
    const stuResult = await db.query(
      'SELECT id FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))',
      [user.email]
    );
    if (stuResult.rows.length > 0) {
      studentId = (stuResult.rows[0] as { id: number }).id;
    }
  }

  return {
    token,
    tokenScope: scope,
    ...(user.status ? { registrationStatus: user.status } : {}),
    user: {
      id: user.id,
      name: user.name,
      role: user.role_id,
      email: user.email,
      ...(studentId !== undefined ? { studentId } : {}),
      ...(user.status ? { status: user.status } : {}),
    },
  };
}

export async function getCurrentUser(userId: number) {
  const db = getDb();
  const result = await db.query(
    'SELECT id, email, name, role_id, status, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (result.rows.length === 0) {
    throw new UnauthorizedError('INVALID_TOKEN', 'User not found');
  }

  const user = result.rows[0] as {
    id: number;
    email: string;
    name: string;
    role_id: string;
    status: string;
    created_at: string;
  };

  let studentId: number | undefined;
  if (user.role_id === 'student') {
    const stuResult = await db.query(
      'SELECT id FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))',
      [user.email]
    );
    if (stuResult.rows.length > 0) {
      studentId = (stuResult.rows[0] as { id: number }).id;
    }
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role_id,
    email: user.email,
    status: user.status,
    createdAt: user.created_at,
    ...(studentId !== undefined ? { studentId } : {}),
  };
}

export async function logLogout(userId: number, role: string, ip?: string): Promise<void> {
  await logAudit({
    actorType: role as 'faculty' | 'admin' | 'student',
    actorId: userId,
    action: 'LOGOUT',
    entityType: 'USER',
    entityId: userId,
    ipAddress: ip,
  });
}

export async function logPermissionDenied(userId: number, role: string, action: string, ip?: string): Promise<void> {
  await logAudit({
    actorType: role as 'faculty' | 'admin' | 'student',
    actorId: userId,
    action: 'PERMISSION_DENIED',
    entityType: 'ACCESS',
    entityId: null,
    details: { attemptedAction: action },
    ipAddress: ip,
  });
}
