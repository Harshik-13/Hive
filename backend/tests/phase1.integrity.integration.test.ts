import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { initDb, getDb, withTransaction, closeDb } from '../src/db';
import { migrate } from '../src/db/migrate';
import { logAuditTx } from '../src/services/audit';

let testStudentId: number;
let testAdminId: number;
let testFacultyId: number;

async function cleanupSessions() {
  const db = getDb();
  await db.query('DELETE FROM scan_idempotency_keys WHERE actor_id IN ($1, $2)', [testAdminId, testFacultyId]);
  await db.query('DELETE FROM workspace_sessions WHERE student_id = $1', [testStudentId]);
  await db.query("DELETE FROM activity_logs WHERE entity_type = 'PHASE1_TEST'");
}

beforeAll(async () => {
  await initDb();
  await migrate({ skipClose: true });

  const db = getDb();
  const stuRes = await db.query(
    "INSERT INTO students (roll, name, email, status) VALUES ('25071A0999', 'Phase1 Test Student', '25071a0999@vnrvjiet.in', 'enrolled') ON CONFLICT (roll) DO UPDATE SET name = EXCLUDED.name RETURNING id"
  );
  testStudentId = stuRes.rows[0].id as number;

  const admRes = await db.query("SELECT id FROM users WHERE role_id = 'admin' LIMIT 1");
  testAdminId = admRes.rows[0].id as number;

  const facRes = await db.query("SELECT id FROM users WHERE role_id = 'faculty' LIMIT 1");
  testFacultyId = facRes.rows[0].id as number;

  await cleanupSessions();
});

afterAll(async () => {
  await cleanupSessions();
  const db = getDb();
  await db.query('DELETE FROM students WHERE id = $1', [testStudentId]);
  await closeDb();
});

describe('Phase 1 — Database Integrity & Transaction Foundation', () => {
  it('enforces single active session per student via partial unique index', async () => {
    const db = getDb();
    await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW(), $2, 'active')",
      [testStudentId, testFacultyId]
    );

    await expect(
      db.query(
        "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW(), $2, 'active')",
        [testStudentId, testAdminId]
      )
    ).rejects.toThrow(/idx_sessions_one_active_per_student|duplicate key/i);

    await cleanupSessions();
  });

  it('rolls back both session insert and audit row when a transaction fails', async () => {
    const db = getDb();
    await expect(
      withTransaction(async (client) => {
        const ins = await client.query(
          "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW(), $2, 'active') RETURNING id",
          [testStudentId, testFacultyId]
        );
        await logAuditTx(client, {
          actorType: 'faculty',
          actorId: testFacultyId,
          action: 'PHASE1_ROLLBACK_CHECK',
          entityType: 'PHASE1_TEST',
          entityId: ins.rows[0].id as number,
        });
        throw new Error('simulated failure');
      })
    ).rejects.toThrow('simulated failure');

    const sessRes = await db.query('SELECT id FROM workspace_sessions WHERE student_id = $1', [testStudentId]);
    const auditRes = await db.query("SELECT id FROM activity_logs WHERE entity_type = 'PHASE1_TEST'");
    expect(sessRes.rows.length).toBe(0);
    expect(auditRes.rows.length).toBe(0);
  });

  it('scopes scan_idempotency_keys to (actor_id, client_event_id)', async () => {
    const db = getDb();
    await db.query(
      "INSERT INTO scan_idempotency_keys (client_event_id, actor_id, request_fingerprint, status_code, response_json) VALUES ('evt-1', $1, 'fp-a', 200, '{}')",
      [testFacultyId]
    );

    // Same client_event_id allowed for a DIFFERENT actor
    await db.query(
      "INSERT INTO scan_idempotency_keys (client_event_id, actor_id, request_fingerprint, status_code, response_json) VALUES ('evt-1', $1, 'fp-a', 200, '{}')",
      [testAdminId]
    );

    // Duplicate for the SAME actor rejected
    await expect(
      db.query(
        "INSERT INTO scan_idempotency_keys (client_event_id, actor_id, request_fingerprint, status_code, response_json) VALUES ('evt-1', $1, 'fp-a', 200, '{}')",
        [testFacultyId]
      )
    ).rejects.toThrow(/duplicate key/i);

    await cleanupSessions();
  });

  it('reconciles ambiguous legacy created rows safely without fabricating exit_time', async () => {
    const db = getDb();
    // (a) created with physical exit_time -> completed
    const s1 = await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, exit_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour', $2, 'created') RETURNING id",
      [testStudentId, testFacultyId]
    );
    // (b) created >24h old with exit_time NULL -> completed, auto_completed, exit_time stays NULL, closed_at set
    const s2 = await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '30 hours', $2, 'created') RETURNING id",
      [testStudentId, testFacultyId]
    );
    // (c) recent unique created with exit_time NULL -> active
    const s3 = await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '10 minutes', $2, 'created') RETURNING id",
      [testStudentId, testFacultyId]
    );

    await migrate({ skipClose: true });

    const r1 = await db.query('SELECT status, completion_reason, exit_time FROM workspace_sessions WHERE id = $1', [s1.rows[0].id]);
    expect(r1.rows[0].status).toBe('completed');
    expect(r1.rows[0].completion_reason).toBe('normal');
    expect(r1.rows[0].exit_time).not.toBeNull();

    const r2 = await db.query('SELECT status, completion_reason, exit_time, closed_at FROM workspace_sessions WHERE id = $1', [s2.rows[0].id]);
    expect(r2.rows[0].status).toBe('completed');
    expect(r2.rows[0].completion_reason).toBe('auto_completed');
    expect(r2.rows[0].exit_time).toBeNull();
    expect(r2.rows[0].closed_at).not.toBeNull();

    const r3 = await db.query('SELECT status, exit_time FROM workspace_sessions WHERE id = $1', [s3.rows[0].id]);
    expect(r3.rows[0].status).toBe('active');
    expect(r3.rows[0].exit_time).toBeNull();

    await cleanupSessions();
  });

  it('aborts migration loudly on duplicate open created rows for the same student', async () => {
    const db = getDb();
    await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '20 minutes', $2, 'created')",
      [testStudentId, testFacultyId]
    );
    await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '5 minutes', $2, 'created')",
      [testStudentId, testFacultyId]
    );

    await expect(migrate({ skipClose: true })).rejects.toThrow(/duplicate open sessions/i);

    await cleanupSessions();
  });
});
