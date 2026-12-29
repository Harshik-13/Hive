import { getDb, withTransaction } from '../db';
import { NotFoundError, ConflictError } from '../utils/errors';
import { logAudit, logAuditTx } from './audit';
import { createNotification } from './notification';
import { config } from '../config';

interface StudentRow {
  id: number;
  roll: string;
  name: string;
  email: string | null;
  branch: string | null;
  section: string | null;
  status: string;
  created_at: string;
  onboarded: boolean;
}

function rowToStudent(row: StudentRow) {
  return { id: row.id, roll: row.roll, name: row.name, email: row.email, branch: row.branch, section: row.section, status: row.status, createdAt: row.created_at, onboarded: row.onboarded };
}

export async function listStudents(page: number, limit: number, status?: string, search?: string) {
  const db = getDb();
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (status === 'invited' || status === 'enrolled' || status === 'suspended' || status === 'departed') {
    conditions.push(`s.status = $${params.length + 1}`);
    params.push(status);
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push(`(s.name ILIKE $${params.length + 1} OR s.roll ILIKE $${params.length + 2} OR s.email ILIKE $${params.length + 3})`);
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(`SELECT COUNT(*) as total FROM students s${whereClause}`, params);
  const total = parseInt(countResult.rows[0].total, 10);

  const result = await db.query(`SELECT s.*, EXISTS (SELECT 1 FROM users u WHERE LOWER(u.email) = LOWER(s.email) AND u.google_sub IS NOT NULL) AS onboarded FROM students s${whereClause} ORDER BY s.roll ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]);
  const rows: StudentRow[] = result.rows as StudentRow[];

  return { students: rows.map(rowToStudent), total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function getStudent(id: number) {
  const db = getDb();
  const result = await db.query(
    `SELECT s.*, EXISTS (SELECT 1 FROM users u WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(s.email)) AND u.google_sub IS NOT NULL) AS onboarded
     FROM students s WHERE s.id = $1`,
    [id]
  );
  if (result.rows.length === 0) throw new NotFoundError('Student');
  return rowToStudent(result.rows[0] as StudentRow);
}

/**
 * Canonical lookup: strictly by UPPER(TRIM(roll)) for barcodes (never parseInt -> internal id),
 * or LOWER(TRIM(email)) when query contains '@'.
 */
export async function lookupStudent(query: string) {
  const db = getDb();
  const cleaned = query.trim();
  if (!cleaned) throw new NotFoundError('Student');

  if (cleaned.includes('@')) {
    const result = await db.query(
      `SELECT s.*, EXISTS (SELECT 1 FROM users u WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(s.email)) AND u.google_sub IS NOT NULL) AS onboarded
       FROM students s WHERE LOWER(TRIM(s.email)) = LOWER(TRIM($1))`,
      [cleaned]
    );
    if (result.rows.length === 0) throw new NotFoundError('Student');
    return rowToStudent(result.rows[0] as StudentRow);
  }

  const result = await db.query(
    `SELECT s.*, EXISTS (SELECT 1 FROM users u WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(s.email)) AND u.google_sub IS NOT NULL) AS onboarded
     FROM students s WHERE UPPER(TRIM(s.roll)) = UPPER(TRIM($1))`,
    [cleaned]
  );
  if (result.rows.length === 0) throw new NotFoundError('Student');
  return rowToStudent(result.rows[0] as StudentRow);
}

export async function searchStudents(searchTerm: string) {
  const db = getDb();
  const pattern = `%${searchTerm}%`;
  const result = await db.query('SELECT * FROM students WHERE name ILIKE $1 OR roll ILIKE $2 OR email ILIKE $3 LIMIT 20', [pattern, pattern, pattern]);
  return (result.rows as StudentRow[]).map(rowToStudent);
}

export async function adminSearchStudents(searchTerm: string) {
  const db = getDb();
  const pattern = `%${searchTerm}%`;
  const result = await db.query(`
    SELECT s.id, s.roll, s.name, s.email, s.branch, s.section, s.status, s.created_at,
      CASE WHEN u.id IS NOT NULL THEN true ELSE false END AS activated
    FROM students s
    LEFT JOIN users u ON u.email = s.email AND u.role_id = 'student'
    WHERE s.name ILIKE $1 OR s.roll ILIKE $2 OR s.email ILIKE $3
    ORDER BY s.name
    LIMIT 20
  `, [pattern, pattern, pattern]);
  return result.rows.map((row: Record<string, unknown>) => ({
    id: row.id,
    roll: row.roll,
    name: row.name,
    email: row.email,
    branch: row.branch,
    section: row.section,
    status: row.status,
    activated: row.activated,
    createdAt: row.created_at,
  }));
}

export async function createStudent(roll: string, name: string, actorId: number, ip?: string, branch?: string, section?: string) {
  const normalizedRoll = roll.trim().toUpperCase();
  const email = `${normalizedRoll.toLowerCase()}${config.students.emailDomain}`;

  const id = await withTransaction(async (client) => {
    const dupResult = await client.query('SELECT id FROM students WHERE UPPER(TRIM(roll)) = UPPER(TRIM($1))', [normalizedRoll]);
    if (dupResult.rows.length > 0) {
      throw new ConflictError('DUPLICATE_ROLL', `Student with roll '${normalizedRoll}' already exists`);
    }

    const dupEmailResult = await client.query('SELECT id FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))', [email]);
    if (dupEmailResult.rows.length > 0) {
      throw new ConflictError('DUPLICATE_EMAIL', `Student with email '${email}' already exists`);
    }

    const insertResult = await client.query(
      "INSERT INTO students (roll, name, email, branch, section, status) VALUES ($1, $2, $3, $4, $5, 'invited') RETURNING id",
      [normalizedRoll, name, email, branch || null, section || null]
    );
    const createdId = insertResult.rows[0].id as number;

    await logAuditTx(client, {
      actorType: 'admin',
      actorId,
      action: 'STUDENT_CREATED',
      entityType: 'STUDENT',
      entityId: createdId,
      details: { roll: normalizedRoll, name, email, branch, section },
      ipAddress: ip,
    });

    return createdId;
  });

  return await getStudent(id);
}

export async function updateStudent(id: number, name: string, actorId: number, ip?: string, branch?: string, section?: string) {
  const db = getDb();
  const existing = await getStudent(id);

  const sets: string[] = ['name = $1'];
  const params: Array<string | number | null> = [name];
  let paramIndex = 2;
  if (branch !== undefined) { sets.push(`branch = $${paramIndex}`); params.push(branch || null); paramIndex++; }
  if (section !== undefined) { sets.push(`section = $${paramIndex}`); params.push(section || null); paramIndex++; }
  params.push(id);
  await db.query(`UPDATE students SET ${sets.join(', ')} WHERE id = $${paramIndex}`, params);

  logAudit({ actorType: 'admin', actorId, action: 'STUDENT_UPDATED', entityType: 'STUDENT', entityId: id, details: { before: { name: existing.name, branch: existing.branch, section: existing.section }, after: { name, branch, section } }, ipAddress: ip });

  return await getStudent(id);
}

export async function suspendStudent(id: number, actorId: number, ip?: string) {
  await withTransaction(async (client) => {
    const stuRes = await client.query('SELECT id, status FROM students WHERE id = $1 FOR UPDATE', [id]);
    if (stuRes.rows.length === 0) throw new NotFoundError('Student');
    const existingStatus = (stuRes.rows[0] as { status: string }).status;
    if (existingStatus !== 'enrolled') {
      throw new ConflictError('INVALID_STATUS', 'Only enrolled students can be suspended');
    }

    const activeResult = await client.query("SELECT id FROM workspace_sessions WHERE student_id = $1 AND status = 'active'", [id]);
    if (activeResult.rows.length > 0) {
      throw new ConflictError('HAS_ACTIVE_SESSIONS', 'Cannot suspend student with active sessions');
    }

    await client.query("UPDATE students SET status = 'suspended' WHERE id = $1", [id]);
    await logAuditTx(client, {
      actorType: 'admin',
      actorId,
      action: 'STUDENT_SUSPENDED',
      entityType: 'STUDENT',
      entityId: id,
      details: { previousStatus: existingStatus },
      ipAddress: ip,
    });
  });

  Promise.resolve(createNotification(id, null, 'status_change', 'Your account has been suspended. Please contact admin.')).catch(() => {});
  return await getStudent(id);
}

export async function departStudent(id: number, actorId: number, ip?: string) {
  await withTransaction(async (client) => {
    const stuRes = await client.query('SELECT id, status FROM students WHERE id = $1 FOR UPDATE', [id]);
    if (stuRes.rows.length === 0) throw new NotFoundError('Student');
    const existingStatus = (stuRes.rows[0] as { status: string }).status;
    if (existingStatus === 'departed') {
      throw new ConflictError('ALREADY_DEPARTED', 'Student has already departed');
    }

    const activeResult = await client.query("SELECT id FROM workspace_sessions WHERE student_id = $1 AND status = 'active'", [id]);
    if (activeResult.rows.length > 0) {
      throw new ConflictError('HAS_ACTIVE_SESSIONS', 'Cannot depart student with active sessions');
    }

    await client.query("UPDATE students SET status = 'departed' WHERE id = $1", [id]);
    await logAuditTx(client, {
      actorType: 'admin',
      actorId,
      action: 'STUDENT_DEPARTED',
      entityType: 'STUDENT',
      entityId: id,
      details: { previousStatus: existingStatus },
      ipAddress: ip,
    });
  });

  Promise.resolve(createNotification(id, null, 'status_change', 'You have been marked as departed. Your account is no longer active.')).catch(() => {});
  return await getStudent(id);
}

export async function resolveStudentId(userId: number): Promise<number | null> {
  const db = getDb();
  const result = await db.query(
    'SELECT s.id FROM students s JOIN users u ON s.email = u.email WHERE u.id = $1',
    [userId]
  );
  return result.rows.length > 0 ? (result.rows[0] as { id: number }).id : null;
}

export async function getStudentHistory(studentId: number, page = 1, limit = 20) {
  const db = getDb();
  await getStudent(studentId);
  const offset = (page - 1) * limit;

  const countResult = await db.query('SELECT COUNT(*) as total FROM workspace_sessions WHERE student_id = $1', [studentId]);
  const total = parseInt(countResult.rows[0].total, 10);

  const result = await db.query('SELECT ws.*, c.name as category_name FROM workspace_sessions ws LEFT JOIN categories c ON ws.category_id = c.id WHERE ws.student_id = $1 ORDER BY ws.entry_time DESC LIMIT $2 OFFSET $3', [studentId, limit, offset]);
  const rows = result.rows as Array<Record<string, unknown>>;

  const sessions = rows.map(row => ({
    id: row.id,
    studentId: row.student_id,
    entryTime: row.entry_time,
    exitTime: row.exit_time,
    entryRecorderId: row.entry_recorder_id,
    exitRecorderId: row.exit_recorder_id,
    categoryId: row.category_id,
    status: row.status,
    completionReason: row.completion_reason,
    summary: row.summary,
    isManualExit: !!row.is_manual_exit,
    manualExitReason: row.manual_exit_reason,
    overrideReason: row.override_reason,
    createdAt: row.created_at,
    categoryName: row.category_name,
  }));

  return { sessions, total, page, limit, totalPages: Math.ceil(total / limit) };
}
