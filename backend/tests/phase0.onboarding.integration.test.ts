import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { initDb, getDb, closeDb } from '../src/db';
import { migrate } from '../src/db/migrate';
import app from '../src/app';
import { setupGoogleAuth, cleanupGoogleAuth, signGoogleToken, baseClaims, type TestAuthTokens } from './helpers/googleOAuth';

const TEST_EMAILS = [
  '25071a0191@vnrvjiet.in',
  '24071a0591@vnrvjiet.in',
  '23071a1291@vnrvjiet.in',
  '22071a6291@vnrvjiet.in',
  '25071a0199@vnrvjiet.in',
  '25071a0198@vnrvjiet.in',
];

let tokens: TestAuthTokens;

async function cleanupTestStudents() {
  const db = getDb();
  for (const email of TEST_EMAILS) {
    const roll = email.split('@')[0].toUpperCase();
    const stuRes = await db.query('SELECT id FROM students WHERE LOWER(TRIM(email)) = $1 OR UPPER(TRIM(roll)) = $2', [email, roll]);
    for (const row of stuRes.rows as Array<{ id: number }>) {
      await db.query('DELETE FROM workspace_sessions WHERE student_id = $1', [row.id]);
      await db.query('DELETE FROM notifications WHERE student_id = $1', [row.id]);
    }
    await db.query('DELETE FROM users WHERE LOWER(TRIM(email)) = $1', [email]);
    await db.query('DELETE FROM students WHERE LOWER(TRIM(email)) = $1 OR UPPER(TRIM(roll)) = $2', [email, roll]);
  }
}

beforeAll(async () => {
  await initDb();
  await migrate({ skipClose: true });
  await cleanupTestStudents();
  tokens = await setupGoogleAuth();
}, 30000);

afterAll(async () => {
  await cleanupTestStudents();
  await cleanupGoogleAuth();
  await closeDb();
});

describe('Phase 0 — Student Self-Registration, Restricted Onboarding Token & Approval', () => {
  it('registers students from all 4 academic years with restricted onboarding tokens', async () => {
    const years = [
      { year: 1, email: '25071a0191@vnrvjiet.in', sub: 'p0-sub-y1' },
      { year: 2, email: '24071a0591@vnrvjiet.in', sub: 'p0-sub-y2' },
      { year: 3, email: '23071a1291@vnrvjiet.in', sub: 'p0-sub-y3' },
      { year: 4, email: '22071a6291@vnrvjiet.in', sub: 'p0-sub-y4' },
    ];

    for (const y of years) {
      const idToken = signGoogleToken(baseClaims({ sub: y.sub, email: y.email, name: `Year ${y.year} Student` }));
      const loginRes = await request(app).post('/api/auth/google').send({ credential: idToken });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.tokenScope).toBe('onboarding');
      expect(loginRes.body.needsOnboarding).toBe(true);
      expect(loginRes.body.registrationStatus).toBe('profile_incomplete');

      const onboardingToken = loginRes.body.token as string;

      // Restricted onboarding token CANNOT access attendance endpoints
      const blockedRes = await request(app)
        .get('/api/sessions')
        .set('Authorization', `Bearer ${onboardingToken}`);
      expect(blockedRes.status).toBe(403);

      // Submit onboarding with immutable field injection attempt + corrected name
      const submitRes = await request(app)
        .post('/api/auth/onboarding')
        .set('Authorization', `Bearer ${onboardingToken}`)
        .send({
          name: `Corrected Year ${y.year}`,
          branch: 'CSE',
          section: 'A',
          academicYear: y.year,
          roll: 'HACKED999',
          status: 'active',
        });
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.status).toBe('pending_approval');

      // Verify name synced across BOTH users and students & roll untouched
      const db = getDb();
      const u = await db.query('SELECT name, status FROM users WHERE id = $1', [loginRes.body.user.id]);
      const s = await db.query('SELECT roll, name, academic_year FROM students WHERE LOWER(TRIM(email)) = $1', [y.email]);
      expect(u.rows[0].name).toBe(`Corrected Year ${y.year}`);
      expect(u.rows[0].status).toBe('pending_approval');
      expect(s.rows[0].name).toBe(`Corrected Year ${y.year}`);
      expect(s.rows[0].roll).toBe(y.email.split('@')[0].toUpperCase());
      expect(Number(s.rows[0].academic_year)).toBe(y.year);
    }
  });

  it('rejects invalid academic email format without creating records', async () => {
    const idToken = signGoogleToken(baseClaims({ sub: 'p0-bad-fmt', email: 'club.events@vnrvjiet.in', name: 'Club' }));
    const res = await request(app).post('/api/auth/google').send({ credential: idToken });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_ACADEMIC_EMAIL');

    const db = getDb();
    const check = await db.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = 'club.events@vnrvjiet.in'");
    expect(check.rows.length).toBe(0);
  });

  it('reuses existing student record and preserves session history', async () => {
    const db = getDb();
    const email = '25071a0199@vnrvjiet.in';
    const roll = '25071A0199';

    const stuInsert = await db.query(
      "INSERT INTO students (roll, name, email, status) VALUES ($1, 'Existing First Year', $2, 'enrolled') RETURNING id",
      [roll, email]
    );
    const existingStudentId = stuInsert.rows[0].id as number;
    const adminRow = await db.query("SELECT id FROM users WHERE role_id = 'admin' LIMIT 1");
    await db.query(
      "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, NOW() - INTERVAL '1 hour', $2, 'completed')",
      [existingStudentId, adminRow.rows[0].id]
    );

    const idToken = signGoogleToken(baseClaims({ sub: 'p0-sub-existing', email, name: 'Google Name' }));
    const res = await request(app).post('/api/auth/google').send({ credential: idToken });
    expect(res.status).toBe(200);
    expect(res.body.user.studentId).toBe(existingStudentId);

    // Update profile name & verify HTTP 200 + updated fields + session still linked to same student ID
    const updateRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${res.body.token}`)
      .send({ name: 'Updated First Year', branch: 'ECE', section: 'B', academicYear: 1 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.status).toBe('pending_approval');

    const updatedStu = await db.query('SELECT name, branch, section, academic_year FROM students WHERE id = $1', [existingStudentId]);
    expect(updatedStu.rows[0].name).toBe('Updated First Year');
    expect(updatedStu.rows[0].branch).toBe('ECE');
    expect(updatedStu.rows[0].section).toBe('B');
    expect(Number(updatedStu.rows[0].academic_year)).toBe(1);

    const sessCheck = await db.query('SELECT student_id FROM workspace_sessions WHERE student_id = $1', [existingStudentId]);
    expect(sessCheck.rows.length).toBe(1);
  });

  it('allows Faculty & Admin approval/rejection, denies Student, and handles concurrent conflicting decisions', async () => {
    const db = getDb();
    const y1User = await db.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = '25071a0191@vnrvjiet.in'");
    const y2User = await db.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = '24071a0591@vnrvjiet.in'");
    const y3User = await db.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = '23071a1291@vnrvjiet.in'");
    const y4User = await db.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = '22071a6291@vnrvjiet.in'");

    const y1Id = y1User.rows[0].id as number;
    const y2Id = y2User.rows[0].id as number;
    const y3Id = y3User.rows[0].id as number;
    const y4Id = y4User.rows[0].id as number;

    // Faculty approves Year 1
    const facApprove = await request(app)
      .patch(`/api/registrations/${y1Id}/approve`)
      .set('Authorization', `Bearer ${tokens.facultyToken}`);
    expect(facApprove.status).toBe(200);
    expect(facApprove.body.data.status).toBe('active');

    // Approved student obtains full 'app' token, and STILL cannot access /api/registrations
    const approvedStudentLogin = await request(app)
      .post('/api/auth/google')
      .send({ credential: signGoogleToken(baseClaims({ sub: 'p0-sub-y1', email: '25071a0191@vnrvjiet.in' })) });
    expect(approvedStudentLogin.status).toBe(200);
    expect(approvedStudentLogin.body.tokenScope).toBe('app');

    const stuDenied = await request(app)
      .get('/api/registrations')
      .set('Authorization', `Bearer ${approvedStudentLogin.body.token}`);
    expect(stuDenied.status).toBe(403);

    // Faculty rejects Year 2 (requires reason)
    const missingReason = await request(app)
      .patch(`/api/registrations/${y2Id}/reject`)
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ reason: '' });
    expect(missingReason.status).toBe(400);

    const facReject = await request(app)
      .patch(`/api/registrations/${y2Id}/reject`)
      .set('Authorization', `Bearer ${tokens.facultyToken}`)
      .send({ reason: 'Not part of current pilot cohort' });
    expect(facReject.status).toBe(200);
    expect(facReject.body.data.status).toBe('rejected');

    // Rejected student blocked at login
    const rejLogin = await request(app)
      .post('/api/auth/google')
      .send({ credential: signGoogleToken(baseClaims({ sub: 'p0-sub-y2', email: '24071a0591@vnrvjiet.in' })) });
    expect(rejLogin.status).toBe(403);

    // Admin approves Year 3
    const admApprove = await request(app)
      .patch(`/api/registrations/${y3Id}/approve`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(admApprove.status).toBe(200);

    // Concurrent conflicting decisions on Year 4 (approve vs reject) -> 1 wins (200), 1 gets 409
    const [r1, r2] = await Promise.all([
      request(app).patch(`/api/registrations/${y4Id}/approve`).set('Authorization', `Bearer ${tokens.facultyToken}`),
      request(app).patch(`/api/registrations/${y4Id}/reject`).set('Authorization', `Bearer ${tokens.adminToken}`).send({ reason: 'Duplicate check' }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Faculty CANNOT suspend; Admin CAN suspend & reinstate
    const facSuspend = await request(app)
      .patch(`/api/registrations/${y1Id}/suspend`)
      .set('Authorization', `Bearer ${tokens.facultyToken}`);
    expect(facSuspend.status).toBe(403);

    const admSuspend = await request(app)
      .patch(`/api/registrations/${y1Id}/suspend`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(admSuspend.status).toBe(200);

    const suspLogin = await request(app)
      .post('/api/auth/google')
      .send({ credential: signGoogleToken(baseClaims({ sub: 'p0-sub-y1', email: '25071a0191@vnrvjiet.in' })) });
    expect(suspLogin.status).toBe(403);

    const admReinstate = await request(app)
      .patch(`/api/registrations/${y1Id}/reinstate`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(admReinstate.status).toBe(200);

    // Approved user now gets full 'app' JWT on sign-in
    const activeLogin = await request(app)
      .post('/api/auth/google')
      .send({ credential: signGoogleToken(baseClaims({ sub: 'p0-sub-y1', email: '25071a0191@vnrvjiet.in' })) });
    expect(activeLogin.status).toBe(200);
    expect(activeLogin.body.tokenScope).toBe('app');
  });
});
