import { getDb, withTransaction } from '../db';
import { NotFoundError, ValidationError } from '../utils/errors';
import { logAuditTx } from './audit';
import { resolveStudentId } from './student';

interface UserRow {
  id: number;
  email: string;
  name: string;
  role_id: string;
  status: string;
  profile_picture: string | null;
  created_at: string;
}

interface StudentRow {
  id: number;
  roll: string;
  name: string;
  email: string | null;
  branch: string | null;
  section: string | null;
  academic_year: number | null;
  profile_completed_at: string | null;
  status: string;
}

export async function getProfile(userId: number) {
  const db = getDb();
  const userResult = await db.query(
    'SELECT id, email, name, role_id, status, profile_picture, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (userResult.rows.length === 0) throw new NotFoundError('User');
  const user = userResult.rows[0] as UserRow;

  const profile: import('../../../shared').ProfileData = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role_id as import('../../../shared').RoleName,
    status: user.status,
    profilePicture: user.profile_picture,
    createdAt: user.created_at,
  };

  if (user.role_id === 'student') {
    const studentId = await resolveStudentId(userId);
    if (studentId) {
      profile.studentId = studentId;
      const stuResult = await db.query(
        'SELECT id, roll, name, email, branch, section, academic_year, profile_completed_at, status FROM students WHERE id = $1',
        [studentId]
      );
      if (stuResult.rows.length > 0) {
        const stu = stuResult.rows[0] as StudentRow;
        profile.roll = stu.roll;
        profile.branch = stu.branch;
        profile.section = stu.section;
      }
    }
  }

  return profile;
}

export async function updateProfile(
  userId: number,
  updates: { name?: string; branch?: string | null; section?: string | null },
  actorId: number,
  ip?: string
) {
  await withTransaction(async (client) => {
    const userResult = await client.query(
      'SELECT id, email, name, role_id FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (userResult.rows.length === 0) throw new NotFoundError('User');
    const user = userResult.rows[0] as UserRow;

    if (user.role_id === 'student' && (updates.branch !== undefined || updates.section !== undefined)) {
      throw new ValidationError('VALIDATION_ERROR', 'Branch and section cannot be changed via profile');
    }

    if (updates.name === undefined) return;
    const trimmed = updates.name.trim();
    if (trimmed.length < 1 || trimmed.length > 200) {
      throw new ValidationError('VALIDATION_ERROR', 'Name must be between 1 and 200 characters');
    }
    if (trimmed === user.name) return;

    await client.query('UPDATE users SET name = $1 WHERE id = $2', [trimmed, userId]);

    if (user.role_id === 'student') {
      const stuResult = await client.query(
        'SELECT id, name FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) FOR UPDATE',
        [user.email]
      );
      if (stuResult.rows.length > 0) {
        const stu = stuResult.rows[0] as { id: number; name: string };
        if (stu.name !== trimmed) {
          await client.query('UPDATE students SET name = $1 WHERE id = $2', [trimmed, stu.id]);
        }
      }
    }

    await logAuditTx(client, {
      actorType: user.role_id as 'student' | 'faculty' | 'admin',
      actorId,
      action: 'PROFILE_UPDATED',
      entityType: 'PROFILE',
      entityId: userId,
      details: { field: 'name', oldValue: user.name, newValue: trimmed },
      ipAddress: ip,
    });
  });

  return await getProfile(userId);
}
