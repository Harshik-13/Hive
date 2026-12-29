import { getDb, withTransaction } from '../db';
import { NotFoundError, ConflictError, BusinessRuleError, ForbiddenError, ValidationError } from '../utils/errors';
import { logAuditTx, type AuditEntry } from './audit';
import { getStudent } from './student';
import { createNotification } from './notification';

interface SessionRow {
  id: number;
  student_id: number;
  entry_time: string;
  exit_time: string | null;
  closed_at: string | null;
  entry_recorder_id: number;
  exit_recorder_id: number | null;
  category_id: number | null;
  status: string;
  completion_reason: string | null;
  summary: string | null;
  is_manual_exit: number;
  manual_exit_reason: string | null;
  override_reason: string | null;
  created_at: string;
}

function computeDurationSeconds(entryTime: string, exitTime: string | null): number | null {
  if (!exitTime) return null;
  return Math.round((new Date(exitTime).getTime() - new Date(entryTime).getTime()) / 1000);
}

function rowToSession(row: SessionRow) {
  return {
    id: row.id,
    studentId: row.student_id,
    entryTime: row.entry_time,
    exitTime: row.exit_time,
    closedAt: row.closed_at ?? null,
    durationSeconds: computeDurationSeconds(row.entry_time, row.exit_time),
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
  };
}

function rowToSessionDetails(row: Record<string, unknown>) {
  return {
    id: row.id,
    studentId: row.student_id,
    entryTime: row.entry_time,
    exitTime: row.exit_time,
    closedAt: (row.closed_at as string | null) ?? null,
    durationSeconds: computeDurationSeconds(row.entry_time as string, row.exit_time as string | null),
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
    studentRoll: row.student_roll,
    studentName: row.student_name,
    categoryName: (row.category_name as string | null) ?? null,
  };
}

async function transition(
  sessionId: number,
  targetStatus: string,
  validFrom: string[],
  extra: Record<string, unknown>,
  audit: Omit<AuditEntry, 'entityId' | 'entityType'>
) {
  await withTransaction(async (client) => {
    const lockResult = await client.query('SELECT * FROM workspace_sessions WHERE id = $1 FOR UPDATE', [sessionId]);
    if (lockResult.rows.length === 0) throw new NotFoundError('Session');
    const session = lockResult.rows[0] as SessionRow;

    if (!validFrom.includes(session.status)) {
      throw new ConflictError('INVALID_TRANSITION', `Cannot transition session from '${session.status}' to '${targetStatus}'`);
    }

    const setClauses: string[] = [`status = $1`];
    const updateParams: Array<string | number | null> = [targetStatus];
    let paramIndex = 2;

    const allowedCols: Record<string, string> = {
      exit_recorder_id: 'exit_recorder_id',
      category_id: 'category_id',
      exit_time: 'exit_time',
      closed_at: 'closed_at',
      completion_reason: 'completion_reason',
      summary: 'summary',
      is_manual_exit: 'is_manual_exit',
      manual_exit_reason: 'manual_exit_reason',
      override_reason: 'override_reason',
    };

    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined && key in allowedCols) {
        setClauses.push(`${allowedCols[key]} = $${paramIndex}`);
        updateParams.push(key === 'is_manual_exit' ? (value ? 1 : 0) : (value as string | number | null));
        paramIndex++;
      }
    }

    updateParams.push(sessionId);
    await client.query(`UPDATE workspace_sessions SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`, updateParams);

    await logAuditTx(client, {
      ...audit,
      entityType: 'SESSION',
      entityId: sessionId,
    });
  });

  return await getSessionById(sessionId);
}

export async function getSessionById(id: number) {
  const db = getDb();
  const result = await db.query(
    'SELECT ws.*, s.roll as student_roll, s.name as student_name, c.name as category_name FROM workspace_sessions ws JOIN students s ON ws.student_id = s.id LEFT JOIN categories c ON ws.category_id = c.id WHERE ws.id = $1',
    [id]
  );
  if (result.rows.length === 0) throw new NotFoundError('Session');
  return rowToSessionDetails(result.rows[0] as Record<string, unknown>) as ReturnType<typeof rowToSession> & {
    studentRoll: string;
    studentName: string;
    categoryName: string | null;
  };
}

export async function listSessions(
  page = 1,
  limit = 20,
  filters?: { studentId?: number; status?: string; dateFrom?: string; dateTo?: string }
) {
  const db = getDb();
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.studentId) {
    conditions.push(`ws.student_id = $${params.length + 1}`);
    params.push(filters.studentId);
  }
  if (filters?.status) {
    conditions.push(`ws.status = $${params.length + 1}`);
    params.push(filters.status);
  }
  if (filters?.dateFrom) {
    conditions.push(`ws.entry_time >= $${params.length + 1}`);
    params.push(filters.dateFrom);
  }
  if (filters?.dateTo) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
      conditions.push(`ws.entry_time < ($${params.length + 1}::date + INTERVAL '1 day')`);
      params.push(filters.dateTo);
    } else {
      conditions.push(`ws.entry_time <= $${params.length + 1}`);
      params.push(filters.dateTo);
    }
  }

  const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const countResult = await db.query(`SELECT COUNT(*) as total FROM workspace_sessions ws${whereClause}`, params);
  const total = parseInt(countResult.rows[0].total, 10);

  const sql = `SELECT ws.*, s.roll as student_roll, s.name as student_name, c.name as category_name
               FROM workspace_sessions ws
               JOIN students s ON ws.student_id = s.id
               LEFT JOIN categories c ON ws.category_id = c.id
               ${whereClause}
               ORDER BY ws.entry_time DESC
               LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
  const result = await db.query(sql, [...params, limit, offset]);
  const sessions = (result.rows as Array<Record<string, unknown>>).map(rowToSessionDetails);
  return { sessions, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getActiveSessionForStudent(studentId: number) {
  const db = getDb();
  const result = await db.query("SELECT * FROM workspace_sessions WHERE student_id = $1 AND status = 'active'", [studentId]);
  if (result.rows.length === 0) return null;
  return rowToSession(result.rows[0] as SessionRow);
}

export async function createSession(studentId: number, entryRecorderId: number, actorRole: string, ip?: string) {
  await getStudent(studentId);
  const sessionId = await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [studentId]);
    const existing = await client.query("SELECT id FROM workspace_sessions WHERE student_id = $1 AND status = 'active'", [studentId]);
    if (existing.rows.length > 0) {
      throw new ConflictError('ACTIVE_SESSION_EXISTS', 'Student already has an active session');
    }
    const insertResult = await client.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, clock_timestamp(), $2, 'active') RETURNING id",
      [studentId, entryRecorderId]
    );
    const id = insertResult.rows[0].id as number;
    await logAuditTx(client, {
      actorType: actorRole as 'admin' | 'faculty',
      actorId: entryRecorderId,
      action: 'SESSION_CREATED',
      entityType: 'SESSION',
      entityId: id,
      details: { studentId },
      ipAddress: ip,
    });
    return id;
  });
  return await getSessionById(sessionId);
}

export async function startSession(id: number, recorderId: number, actorRole: string, ip?: string) {
  return await transition(id, 'active', ['created'], {}, {
    actorType: actorRole as 'admin' | 'faculty',
    actorId: recorderId,
    action: 'SESSION_STARTED',
    details: {},
    ipAddress: ip,
  });
}

export async function manualExitSession(
  id: number,
  exitRecorderId: number,
  categoryId: number | undefined,
  reason: string,
  actorRole: string,
  ip?: string
) {
  const now = new Date().toISOString();
  const session = await transition(
    id,
    'completed',
    ['active'],
    {
      exit_recorder_id: exitRecorderId,
      exit_time: now,
      category_id: categoryId,
      is_manual_exit: true,
      manual_exit_reason: reason,
      completion_reason: 'manual_exit',
    },
    {
      actorType: actorRole as 'admin' | 'faculty',
      actorId: exitRecorderId,
      action: 'SESSION_MANUAL_EXIT',
      details: { reason, categoryId },
      ipAddress: ip,
    }
  );

  Promise.resolve(createNotification(session.studentId, id, 'exit', `Your session was exited manually: ${reason}`)).catch(() => {});
  return session;
}

export async function updateSessionEnrichment(
  sessionId: number,
  input: { categoryId?: number | null; summary?: string | null },
  userId: number,
  actorRole: string,
  ip?: string
) {
  let normalizedSummary: string | null | undefined = undefined;
  if (input.summary !== undefined) {
    if (input.summary === null) {
      normalizedSummary = null;
    } else if (typeof input.summary === 'string') {
      const trimmed = input.summary.trim();
      if (trimmed.length > 500) {
        throw new ValidationError('VALIDATION_ERROR', 'Work description must be at most 500 characters');
      }
      normalizedSummary = trimmed.length === 0 ? null : trimmed;
    } else {
      throw new ValidationError('VALIDATION_ERROR', 'summary must be a string or null');
    }
  }

  let normalizedCategoryId: number | null | undefined = undefined;
  if (input.categoryId !== undefined) {
    if (input.categoryId === null) {
      normalizedCategoryId = null;
    } else if (typeof input.categoryId === 'number' && Number.isInteger(input.categoryId) && input.categoryId > 0) {
      normalizedCategoryId = input.categoryId;
    } else {
      throw new ValidationError('VALIDATION_ERROR', 'categoryId must be a positive integer or null');
    }
  }

  if (normalizedCategoryId === undefined && normalizedSummary === undefined) {
    throw new ValidationError('VALIDATION_ERROR', 'Provide categoryId or summary to update');
  }

  await withTransaction(async (client) => {
    const lockRes = await client.query('SELECT * FROM workspace_sessions WHERE id = $1 FOR UPDATE', [sessionId]);
    if (lockRes.rows.length === 0) throw new NotFoundError('Session');
    const session = lockRes.rows[0] as SessionRow;

    if (actorRole === 'student') {
      const ownRes = await client.query(
        'SELECT s.id FROM students s JOIN users u ON LOWER(TRIM(s.email)) = LOWER(TRIM(u.email)) WHERE u.id = $1',
        [userId]
      );
      if (ownRes.rows.length === 0 || (ownRes.rows[0] as { id: number }).id !== session.student_id) {
        throw new ForbiddenError('You do not own this session');
      }
    }

    if (session.status !== 'completed') {
      throw new ConflictError('INVALID_TRANSITION', 'Optional work details can only be updated on completed sessions');
    }

    if (normalizedCategoryId !== undefined && normalizedCategoryId !== null && normalizedCategoryId !== session.category_id) {
      const catRes = await client.query('SELECT id, status FROM categories WHERE id = $1', [normalizedCategoryId]);
      if (catRes.rows.length === 0) throw new NotFoundError('Category');
      if ((catRes.rows[0] as { status: string }).status !== 'active') {
        throw new BusinessRuleError('CATEGORY_NOT_ACTIVE', 'Selected category is not active');
      }
    }

    const nextCategoryId = normalizedCategoryId !== undefined ? normalizedCategoryId : session.category_id;
    const nextSummary = normalizedSummary !== undefined ? normalizedSummary : session.summary;

    await client.query(
      'UPDATE workspace_sessions SET category_id = $1, summary = $2 WHERE id = $3',
      [nextCategoryId, nextSummary, sessionId]
    );

    await logAuditTx(client, {
      actorType: actorRole as 'student' | 'faculty' | 'admin',
      actorId: userId,
      action: 'SESSION_ENRICHED',
      entityType: 'SESSION',
      entityId: sessionId,
      details: {
        previousCategoryId: session.category_id,
        categoryId: nextCategoryId,
        summaryUpdated: nextSummary !== session.summary,
      },
      ipAddress: ip,
    });
  });

  return await getSessionById(sessionId);
}

export async function archiveSession(id: number, recorderId: number, reason: string | undefined, actorRole: string, ip?: string) {
  const session = await transition(
    id,
    'archived',
    ['active', 'completed'],
    { override_reason: reason || null },
    {
      actorType: actorRole as 'admin' | 'faculty',
      actorId: recorderId,
      action: 'SESSION_ARCHIVED',
      details: { reason },
      ipAddress: ip,
    }
  );
  Promise.resolve(createNotification(session.studentId, id, 'reminder', reason ? `Your work session has been archived: ${reason}` : 'Your work session has been archived')).catch(() => {});
  return session;
}

export async function getLiveSessionCount(): Promise<number> {
  const db = getDb();
  const result = await db.query("SELECT COUNT(*) as count FROM workspace_sessions WHERE status = 'active'");
  return parseInt(result.rows[0].count, 10);
}

export async function getLiveStudents(): Promise<Array<{ id: number; studentId: number; studentRoll: string; studentName: string; entryTime: string; status: string }>> {
  const db = getDb();
  const result = await db.query(
    "SELECT ws.id, ws.student_id, s.roll as student_roll, s.name as student_name, ws.entry_time, ws.status FROM workspace_sessions ws JOIN students s ON ws.student_id = s.id WHERE ws.status = 'active' ORDER BY ws.entry_time DESC"
  );
  return (result.rows as Array<{ id: number; student_id: number; student_roll: string; student_name: string; entry_time: string; status: string }>).map(r => ({
    id: r.id,
    studentId: r.student_id,
    studentRoll: r.student_roll,
    studentName: r.student_name,
    entryTime: r.entry_time,
    status: r.status,
  }));
}

export async function overrideSession(
  id: number,
  actorId: number,
  role: string,
  ip: string | undefined,
  overrides: { status?: string; categoryId?: number; summary?: string; reason: string }
) {
  const ALLOWED_STATUSES = ['active', 'completed', 'archived'];
  if (overrides.status && !ALLOWED_STATUSES.includes(overrides.status)) {
    throw new ValidationError('VALIDATION_ERROR', `Invalid status '${overrides.status}'`);
  }

  await withTransaction(async (client) => {
    const lockRes = await client.query('SELECT * FROM workspace_sessions WHERE id = $1 FOR UPDATE', [id]);
    if (lockRes.rows.length === 0) throw new NotFoundError('Session');
    const before = lockRes.rows[0] as SessionRow;

    const setClauses: string[] = [];
    const params: Array<string | number | null> = [];
    let paramIndex = 1;

    if (overrides.status) { setClauses.push(`status = $${paramIndex++}`); params.push(overrides.status); }
    if (overrides.categoryId !== undefined) { setClauses.push(`category_id = $${paramIndex++}`); params.push(overrides.categoryId); }
    if (overrides.summary !== undefined) { setClauses.push(`summary = $${paramIndex++}`); params.push(overrides.summary); }
    setClauses.push(`override_reason = $${paramIndex++}`);
    params.push(overrides.reason);
    params.push(id);

    await client.query(`UPDATE workspace_sessions SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`, params);

    await logAuditTx(client, {
      actorType: role as 'admin' | 'faculty',
      actorId,
      action: 'SESSION_OVERRIDE',
      entityType: 'SESSION',
      entityId: id,
      details: { previousStatus: before.status, overrides, reason: overrides.reason },
      ipAddress: ip,
    });
  });

  const updated = await getSessionById(id);
  if (overrides.status) {
    Promise.resolve(createNotification(updated.studentId, id, 'status_change', `Session status changed to ${overrides.status}: ${overrides.reason}`)).catch(() => {});
  }
  return updated;
}

/**
 * Closes active sessions older than 24 hours WITHOUT fabricating physical exit_time.
 * Preserves exit_time = NULL and records system closure time in closed_at.
 * Also prunes scan_idempotency_keys older than 24 hours.
 */
export async function autoCompleteSessions() {
  const closedRows = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE workspace_sessions
       SET status = 'completed',
           completion_reason = 'auto_completed',
           closed_at = NOW()
       WHERE status = 'active'
         AND entry_time < NOW() - INTERVAL '24 hours'
       RETURNING id, student_id`
    );

    for (const row of res.rows as Array<{ id: number; student_id: number }>) {
      await logAuditTx(client, {
        actorType: 'system',
        actorId: null,
        action: 'SESSION_AUTO_CLOSED',
        entityType: 'SESSION',
        entityId: row.id,
        details: { studentId: row.student_id, physicalExitRecorded: false },
      });
    }

    await client.query("DELETE FROM scan_idempotency_keys WHERE created_at < NOW() - INTERVAL '24 hours'");

    return res.rows as Array<{ id: number; student_id: number }>;
  });

  for (const row of closedRows) {
    Promise.resolve(createNotification(row.student_id, row.id, 'auto_completed', 'Your work session was auto-closed after 24 hours (no exit scan recorded)')).catch(() => {});
  }

  return { autoCompleted: closedRows.length };
}

export async function getStudentStats(studentId: number) {
  const db = getDb();

  const totalResult = await db.query(
    "SELECT COUNT(*) as total FROM workspace_sessions WHERE student_id = $1 AND status IN ('completed', 'archived')",
    [studentId]
  );
  const totalSessions = parseInt(totalResult.rows[0].total, 10);

  const unverifiedResult = await db.query(
    "SELECT COUNT(*) as unverified FROM workspace_sessions WHERE student_id = $1 AND status IN ('completed', 'archived') AND exit_time IS NULL",
    [studentId]
  );
  const unverifiedSessionCount = parseInt(unverifiedResult.rows[0].unverified, 10);

  const verifiedResult = await db.query(
    "SELECT COUNT(*) as verified, COALESCE(SUM(EXTRACT(EPOCH FROM (exit_time - entry_time))), 0) as total_duration FROM workspace_sessions WHERE student_id = $1 AND exit_time IS NOT NULL AND status IN ('completed', 'archived')",
    [studentId]
  );
  const verifiedSessions = parseInt(verifiedResult.rows[0].verified, 10);
  const totalDurationSeconds = parseInt(verifiedResult.rows[0].total_duration, 10);

  const categoryResult = await db.query(
    "SELECT c.name, c.id, COUNT(*) as count FROM workspace_sessions ws LEFT JOIN categories c ON ws.category_id = c.id WHERE ws.student_id = $1 AND ws.status IN ('completed', 'archived') GROUP BY c.id, c.name ORDER BY count DESC",
    [studentId]
  );
  const sessionsByCategory = (categoryResult.rows as Array<{ id: number | null; name: string | null; count: number }>).map(r => ({
    categoryId: r.id,
    categoryName: r.name,
    count: parseInt(String(r.count), 10),
  }));

  const monthlyResult = await db.query(
    "SELECT TO_CHAR(entry_time, 'YYYY-MM') as month, COUNT(*) as count FROM workspace_sessions WHERE student_id = $1 AND status IN ('completed', 'archived') AND entry_time >= NOW() - INTERVAL '6 months' GROUP BY month ORDER BY month ASC",
    [studentId]
  );
  const sessionsByMonth = (monthlyResult.rows as Array<{ month: string; count: number }>).map(r => ({
    month: r.month,
    count: parseInt(String(r.count), 10),
  }));

  const streakResult = await db.query(
    "SELECT DISTINCT DATE(entry_time) as session_date FROM workspace_sessions WHERE student_id = $1 AND status IN ('completed', 'archived') ORDER BY session_date DESC",
    [studentId]
  );
  const sessionDates: string[] = (streakResult.rows as Array<{ session_date: string }>).map(r => r.session_date);

  let currentStreak = 0;
  if (sessionDates.length > 0) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let checkDate = new Date(today);
    for (const dateStr of sessionDates) {
      const sessionDate = new Date(dateStr);
      sessionDate.setHours(0, 0, 0, 0);
      const diffDays = Math.round((checkDate.getTime() - sessionDate.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 0) { currentStreak++; checkDate = new Date(sessionDate.getTime() - 24 * 60 * 60 * 1000); }
      else if (diffDays === 1) { currentStreak++; checkDate = sessionDate; }
      else break;
    }
  }

  return {
    totalSessions,
    verifiedSessions,
    unverifiedSessionCount,
    totalDurationSeconds,
    averageDurationSeconds: verifiedSessions > 0 ? Math.round(totalDurationSeconds / verifiedSessions) : 0,
    sessionsByCategory,
    sessionsByMonth,
    currentStreak,
  };
}

export async function getStudentHistory(studentId: number, page = 1, limit = 20) {
  const db = getDb();
  const offset = (page - 1) * limit;

  const countResult = await db.query('SELECT COUNT(*) as total FROM workspace_sessions WHERE student_id = $1', [studentId]);
  const total = parseInt(countResult.rows[0].total, 10);

  const result = await db.query(
    'SELECT ws.*, c.name as category_name FROM workspace_sessions ws LEFT JOIN categories c ON ws.category_id = c.id WHERE ws.student_id = $1 ORDER BY ws.entry_time DESC LIMIT $2 OFFSET $3',
    [studentId, limit, offset]
  );
  const sessions = (result.rows as Array<Record<string, unknown>>).map(rowToSessionDetails);
  return { sessions, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
