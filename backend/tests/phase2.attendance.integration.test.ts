import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { initDb, getDb, closeDb } from '../src/db';
import { migrate } from '../src/db/migrate';
import { signToken } from '../src/services/auth';
import { autoCompleteSessions, getStudentStats } from '../src/services/session';
import app from '../src/app';
import { setupGoogleAuth, cleanupGoogleAuth, type TestAuthTokens } from './helpers/googleOAuth';

let tokens: TestAuthTokens;
let facultyId: number;
let adminId: number;
let studentAId: number;
let studentBId: number;
let studentAUserId: number;
let studentAToken: string;
let studentBToken: string;
let categoryId: number;

const ROLL_A = '25071A0801';
const EMAIL_A = '25071a0801@vnrvjiet.in';
const ROLL_NUMERIC = '250710802';
const EMAIL_B = '250710802@vnrvjiet.in';

async function cleanup() {
  const db = getDb();
  await db.query('DELETE FROM scan_idempotency_keys');
  if (studentAId && studentBId) {
    await db.query('DELETE FROM notifications WHERE student_id IN ($1, $2)', [studentAId, studentBId]);
    await db.query('DELETE FROM workspace_sessions WHERE student_id IN ($1, $2)', [studentAId, studentBId]);
  }
}

beforeAll(async () => {
  await initDb();
  await migrate({ skipClose: true });
  tokens = await setupGoogleAuth();

  const db = getDb();
  facultyId = (await db.query("SELECT id FROM users WHERE role_id = 'faculty' LIMIT 1")).rows[0].id as number;
  adminId = (await db.query("SELECT id FROM users WHERE role_id = 'admin' LIMIT 1")).rows[0].id as number;

  const sA = await db.query(
    "INSERT INTO students (roll, name, email, branch, section, academic_year, status) VALUES ($1, 'Phase2 Alice', $2, 'CSE', 'A', 1, 'enrolled') ON CONFLICT (roll) DO UPDATE SET status = 'enrolled' RETURNING id",
    [ROLL_A, EMAIL_A]
  );
  studentAId = sA.rows[0].id as number;

  const sB = await db.query(
    "INSERT INTO students (roll, name, email, branch, section, academic_year, status) VALUES ($1, 'Phase2 Numeric', $2, 'ECE', 'B', 2, 'enrolled') ON CONFLICT (roll) DO UPDATE SET status = 'enrolled' RETURNING id",
    [ROLL_NUMERIC, EMAIL_B]
  );
  studentBId = sB.rows[0].id as number;

  const uA = await db.query(
    "INSERT INTO users (email, name, role_id, status, approved_at) VALUES ($1, 'Phase2 Alice', 'student', 'active', NOW()) ON CONFLICT (email) DO UPDATE SET status = 'active', approved_at = NOW() RETURNING id",
    [EMAIL_A]
  );
  studentAUserId = uA.rows[0].id as number;
  studentAToken = signToken(studentAUserId, 'student', 'app');

  const uB = await db.query(
    "INSERT INTO users (email, name, role_id, status, approved_at) VALUES ($1, 'Phase2 Numeric', 'student', 'active', NOW()) ON CONFLICT (email) DO UPDATE SET status = 'active', approved_at = NOW() RETURNING id",
    [EMAIL_B]
  );
  studentBToken = signToken(uB.rows[0].id as number, 'student', 'app');

  const cat = await db.query("SELECT id FROM categories WHERE status = 'active' LIMIT 1");
  categoryId = cat.rows[0].id as number;

  await cleanup();
}, 30000);

afterAll(async () => {
  await cleanup();
  const db = getDb();
  await db.query('DELETE FROM users WHERE LOWER(TRIM(email)) IN ($1, $2)', [EMAIL_A, EMAIL_B]);
  await db.query('DELETE FROM students WHERE id IN ($1, $2)', [studentAId, studentBId]);
  await cleanupGoogleAuth();
  await closeDb();
});

describe('Phase 2 — V1 Attendance Engine', () => {
  it('supports entry, explicit quick exit, and explicit quick re-entry', async () => {
    await cleanup();

    const entry = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-evt-1', action: 'entry' });
    expect(entry.status).toBe(200);
    expect(entry.body.data.code).toBe('SUCCESS_ENTRY');
    expect(entry.body.data.sessionStatus).toBe('active');

    // Immediate Auto scan blocked by 2s glitch window
    const autoBounce = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-evt-bounce' });
    expect(autoBounce.status).toBe(409);
    expect(autoBounce.body.error).toBe('DUPLICATE_SCAN');

    // Explicit exit bypasses Auto-mode glitch suppression & transitions directly to completed
    const exit = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-evt-2', action: 'exit' });
    expect(exit.status).toBe(200);
    expect(exit.body.data.code).toBe('SUCCESS_EXIT');
    expect(exit.body.data.sessionStatus).toBe('completed');
    expect(exit.body.data.exitTime).not.toBeNull();

    // Legitimate quick re-entry with explicit entry action creates a second session
    const reentry = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-evt-3', action: 'entry' });
    expect(reentry.status).toBe(200);
    expect(reentry.body.data.code).toBe('SUCCESS_ENTRY');
    expect(reentry.body.data.sessionId).not.toBe(entry.body.data.sessionId);
  });

  it('enforces actor-scoped idempotency replay and detects payload fingerprint conflict', async () => {
    await cleanup();

    const first = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-idem-key', action: 'entry' });
    expect(first.status).toBe(200);

    const replay = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, clientEventId: 'p2-idem-key', action: 'entry' });
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.sessionId).toBe(first.body.data.sessionId);

    const conflict = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_NUMERIC, clientEventId: 'p2-idem-key', action: 'entry' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('resolves numeric barcode strictly by roll, never internal students.id', async () => {
    await cleanup();

    // Attempt to scan Student A's internal numeric ID as a barcode -> must NOT match Student A
    const byInternalId = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: String(studentAId), action: 'entry' });
    expect(byInternalId.status).toBe(422);
    expect(byInternalId.body.error).toBe('STUDENT_NOT_FOUND');

    // Scan valid numeric roll -> matches Student B
    const byRoll = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_NUMERIC, action: 'entry' });
    expect(byRoll.status).toBe(200);
    expect(byRoll.body.data.studentId).toBe(studentBId);
  });

  it('serializes simultaneous 2-device scans cleanly (Auto, Entry, Exit)', async () => {
    await cleanup();

    // Simultaneous Entry mode -> 1 wins (200), 1 gets 409 ALREADY_ACTIVE
    const [e1, e2] = await Promise.all([
      request(app).post('/api/scan').set('Authorization', `Bearer ${tokens.facultyToken}`).send({ barcode: ROLL_A, action: 'entry' }),
      request(app).post('/api/scan').set('Authorization', `Bearer ${tokens.adminToken}`).send({ barcode: ROLL_A, action: 'entry' }),
    ]);
    expect([e1.status, e2.status].sort()).toEqual([200, 409]);

    // Simultaneous Exit mode -> 1 wins (200), 1 gets 409 NO_ACTIVE_SESSION
    const [x1, x2] = await Promise.all([
      request(app).post('/api/scan').set('Authorization', `Bearer ${tokens.facultyToken}`).send({ barcode: ROLL_A, action: 'exit' }),
      request(app).post('/api/scan').set('Authorization', `Bearer ${tokens.adminToken}`).send({ barcode: ROLL_A, action: 'exit' }),
    ]);
    expect([x1.status, x2.status].sort()).toEqual([200, 409]);
  });

  it('preserves exit_time = NULL on 24h auto-complete and excludes from duration avg', async () => {
    await cleanup();
    const db = getDb();

    // One verified 1-hour completed session
    await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, exit_time, entry_recorder_id, exit_recorder_id, status, completion_reason) VALUES ($1, NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours', $2, $2, 'completed', 'normal')",
      [studentAId, facultyId]
    );
    // One stale active session >24h old
    const stale = await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '26 hours', $2, 'active') RETURNING id",
      [studentAId, facultyId]
    );

    const autoRes = await autoCompleteSessions();
    expect(autoRes.autoCompleted).toBeGreaterThanOrEqual(1);

    const row = (await db.query('SELECT status, completion_reason, exit_time, closed_at FROM workspace_sessions WHERE id = $1', [stale.rows[0].id])).rows[0];
    expect(row.status).toBe('completed');
    expect(row.completion_reason).toBe('auto_completed');
    expect(row.exit_time).toBeNull();
    expect(row.closed_at).not.toBeNull();

    const stats = await getStudentStats(studentAId);
    expect(stats.totalSessions).toBe(2);
    expect(stats.verifiedSessions).toBe(1);
    expect(stats.unverifiedSessionCount).toBe(1);
    expect(stats.averageDurationSeconds).toBeGreaterThanOrEqual(3590);
    expect(stats.averageDurationSeconds).toBeLessThanOrEqual(3610);
  });

  it('supports optional enrichment on own completed session and blocks IDOR / deprecated routes', async () => {
    await cleanup();

    const entry = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, action: 'entry' });
    const sessionId = entry.body.data.sessionId as number;

    // Cannot enrich while active
    const whileActive = await request(app)
      .patch(`/api/sessions/${sessionId}/enrichment`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ summary: 'Premature note' });
    expect(whileActive.status).toBe(409);

    // Exit to completed
    await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ barcode: ROLL_A, action: 'exit' });

    // Student A enriches own completed session
    const enrich = await request(app)
      .patch(`/api/sessions/${sessionId}/enrichment`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ categoryId, summary: 'Built Phase 2 tests', status: 'archived' });
    expect(enrich.status).toBe(200);
    expect(enrich.body.data.categoryId).toBe(categoryId);
    expect(enrich.body.data.summary).toBe('Built Phase 2 tests');
    expect(enrich.body.data.status).toBe('completed'); // immutable

    // Student B gets 403 (IDOR blocked)
    const idor = await request(app)
      .patch(`/api/sessions/${sessionId}/enrichment`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ summary: 'Tampered' });
    expect(idor.status).toBe(403);

    // Deprecated endpoints return 410 GONE
    expect((await request(app).patch(`/api/sessions/${sessionId}/complete`).set('Authorization', `Bearer ${studentAToken}`).send({ summary: 'x' })).status).toBe(410);
    expect((await request(app).post(`/api/sessions/${sessionId}/review`).set('Authorization', `Bearer ${tokens.facultyToken}`).send({ status: 'approved' })).status).toBe(410);
    expect((await request(app).patch(`/api/sessions/${sessionId}/exit`).set('Authorization', `Bearer ${tokens.facultyToken}`)).status).toBe(410);
    expect((await request(app).patch(`/api/sessions/${sessionId}/category`).set('Authorization', `Bearer ${studentAToken}`).send({ categoryId })).status).toBe(410);

    // Student cannot scan
    expect((await request(app).post('/api/scan').set('Authorization', `Bearer ${studentAToken}`).send({ barcode: ROLL_A })).status).toBe(403);
  });
});
