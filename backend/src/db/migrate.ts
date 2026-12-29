import { initDb, getDb, withTransaction, closeDb } from './index';
import { logger } from '../utils/logger';

export async function migrate(options?: { skipClose?: boolean }): Promise<void> {
  await initDb();
  const db = getDb();

  // 1. Roles Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    )
  `);

  // 2. Users Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role_id TEXT NOT NULL REFERENCES roles(id),
      status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'suspended', 'deactivated')),
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 3. Students Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      roll TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT,
      branch TEXT,
      section TEXT,
      status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'enrolled', 'suspended', 'departed')),
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 4. Categories Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 5. Workspace Sessions Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS workspace_sessions (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      entry_time TIMESTAMP WITH TIME ZONE NOT NULL,
      exit_time TIMESTAMP WITH TIME ZONE,
      entry_recorder_id INTEGER NOT NULL REFERENCES users(id),
      exit_recorder_id INTEGER REFERENCES users(id),
      category_id INTEGER REFERENCES categories(id),
      status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'active', 'awaiting_summary', 'completed', 'archived')),
      completion_reason TEXT CHECK (completion_reason IN ('normal', 'auto_completed', 'manual_exit', 'admin_override')),
      summary TEXT,
      is_manual_exit INTEGER NOT NULL DEFAULT 0,
      manual_exit_reason TEXT,
      override_reason TEXT,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_sessions_student_status ON workspace_sessions(student_id, status)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sessions_entry_time ON workspace_sessions(entry_time)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sessions_status ON workspace_sessions(status)`);

  // 6. Notifications Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      session_id INTEGER REFERENCES workspace_sessions(id),
      type TEXT NOT NULL CHECK (type IN ('entry', 'exit', 'reminder', 'completed', 'auto_completed', 'status_change', 'broadcast')),
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_notifications_student ON notifications(student_id, is_read)`);

  // 7. Faculty Notifications Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS faculty_notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      session_id INTEGER REFERENCES workspace_sessions(id),
      type TEXT NOT NULL DEFAULT 'review' CHECK (type IN ('review', 'info')),
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_faculty_notifications_user ON faculty_notifications(user_id, is_read)`);

  // 8. Activity Logs Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id SERIAL PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK (actor_type IN ('student', 'faculty', 'admin', 'system')),
      actor_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT,
      ip_address TEXT,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON activity_logs(entity_type, entity_id)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at)`);

  // 9. Push Subscriptions Table
  await db.query(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      active INTEGER NOT NULL DEFAULT 1
    )
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_push_subscriptions_student ON push_subscriptions(student_id, active)`);

  // 12. Add hostel to students (idempotent)
  try { await db.query(`ALTER TABLE students ADD COLUMN hostel TEXT`); } catch { /* column already exists */ }

  // 13. Add profile_picture to users (idempotent)
  try { await db.query(`ALTER TABLE users ADD COLUMN profile_picture TEXT`); } catch { /* column already exists */ }

  // 14. Drop legacy students.source column (Phase 6 cleanup)
  try { await db.query(`ALTER TABLE students DROP COLUMN source`); } catch { /* column already dropped or never existed */ }

  // 15. Drop legacy password columns (Phase 6 cleanup)
  try { await db.query(`ALTER TABLE users DROP COLUMN password_hash`); } catch { /* column already dropped or never existed */ }
  try { await db.query(`ALTER TABLE users DROP COLUMN password_changed_at`); } catch { /* column already dropped or never existed */ }

  // 16. Add google_sub to users (idempotent) — Google OAuth permanent identity binding
  try { await db.query(`ALTER TABLE users ADD COLUMN google_sub TEXT`); } catch { /* column already exists */ }
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)`);

  // 17. Phase 0: Student self-registration & approval lifecycle columns
  await db.query(`
    DO $$
    BEGIN
      PERFORM pg_advisory_xact_lock(727001);
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'users_status_check'
          AND conrelid = 'users'::regclass
          AND pg_get_constraintdef(oid) LIKE '%profile_incomplete%'
      ) THEN
        ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
        ALTER TABLE users ADD CONSTRAINT users_status_check
          CHECK (status IN ('profile_incomplete', 'pending_approval', 'invited', 'active', 'rejected', 'suspended', 'deactivated'));
      END IF;
    END $$;
  `);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejected_by INTEGER REFERENCES users(id)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejection_reason TEXT`);

  await db.query(`ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year SMALLINT`);
  await db.query(`
    DO $$
    BEGIN
      PERFORM pg_advisory_xact_lock(727002);
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'students_academic_year_check'
          AND conrelid = 'students'::regclass
      ) THEN
        ALTER TABLE students ADD CONSTRAINT students_academic_year_check
          CHECK (academic_year IS NULL OR (academic_year BETWEEN 1 AND 4));
      END IF;
    END $$;
  `);
  await db.query(`ALTER TABLE students ADD COLUMN IF NOT EXISTS profile_completed_at TIMESTAMP WITH TIME ZONE`);

  // Normalized uniqueness guards (fail loudly on pre-existing duplicates)
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(TRIM(email)))`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_students_roll_upper ON students (UPPER(TRIM(roll)))`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email_lower ON students (LOWER(TRIM(email))) WHERE email IS NOT NULL`);

  // 18. Phase 1: DB integrity & transaction foundation
  await db.query(`ALTER TABLE workspace_sessions ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP WITH TIME ZONE`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS scan_idempotency_keys (
      client_event_id TEXT NOT NULL,
      actor_id INTEGER NOT NULL REFERENCES users(id),
      request_fingerprint TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (actor_id, client_event_id)
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_scan_idem_created ON scan_idempotency_keys (created_at)`);

  // Diagnostic-first reconciliation for legacy 'awaiting_summary' and 'created' rows
  await withTransaction(async (client) => {
    // 1. awaiting_summary -> completed (physical exit already recorded; summary optional in V1)
    const awaitingRes = await client.query(`
      UPDATE workspace_sessions
      SET status = 'completed',
          completion_reason = COALESCE(completion_reason, 'normal')
      WHERE status = 'awaiting_summary'
    `);
    if ((awaitingRes.rowCount ?? 0) > 0) {
      logger.info(`Reconciled ${awaitingRes.rowCount} legacy awaiting_summary session(s) to completed`);
    }

    // 2. created WITH physical exit_time -> completed
    const createdExitedRes = await client.query(`
      UPDATE workspace_sessions
      SET status = 'completed',
          completion_reason = COALESCE(completion_reason, 'normal')
      WHERE status = 'created' AND exit_time IS NOT NULL
    `);
    if ((createdExitedRes.rowCount ?? 0) > 0) {
      logger.info(`Reconciled ${createdExitedRes.rowCount} created session(s) with exit_time to completed`);
    }

    // 3. created > 24h old WITHOUT exit_time -> auto_completed with exit_time preserved as NULL
    const createdStaleRes = await client.query(`
      UPDATE workspace_sessions
      SET status = 'completed',
          completion_reason = 'auto_completed',
          closed_at = COALESCE(closed_at, NOW())
      WHERE status = 'created'
        AND exit_time IS NULL
        AND entry_time < NOW() - INTERVAL '24 hours'
    `);
    if ((createdStaleRes.rowCount ?? 0) > 0) {
      logger.info(`Auto-closed ${createdStaleRes.rowCount} stale (>24h) created session(s) with exit_time = NULL`);
    }

    // 4. Abort loudly on duplicate open ('created' or 'active') rows for the same student
    const dupOpenRes = await client.query(`
      SELECT student_id, COUNT(*)::int AS open_count, ARRAY_AGG(id ORDER BY entry_time) AS session_ids
      FROM workspace_sessions
      WHERE status IN ('created', 'active')
      GROUP BY student_id
      HAVING COUNT(*) > 1
    `);
    if (dupOpenRes.rows.length > 0) {
      const summary = dupOpenRes.rows
        .map((r: { student_id: number; session_ids: number[] }) => `student_id=${r.student_id} sessions=[${r.session_ids.join(',')}]`)
        .join('; ');
      throw new Error(`Migration aborted: duplicate open sessions require manual reconciliation: ${summary}`);
    }

    // 5. Promote remaining unique recent (<24h, exit_time IS NULL) created rows to active
    const createdRecentRes = await client.query(`
      UPDATE workspace_sessions
      SET status = 'active'
      WHERE status = 'created' AND exit_time IS NULL
    `);
    if ((createdRecentRes.rowCount ?? 0) > 0) {
      logger.info(`Promoted ${createdRecentRes.rowCount} recent unique created session(s) to active`);
    }
  });

  // Single active session per student DB-level invariant
  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_one_active_per_student
    ON workspace_sessions (student_id)
    WHERE status = 'active'
  `);

  logger.info('Migration completed successfully');
  if (!options?.skipClose) {
    await closeDb();
  }
}

if (require.main === module) {
  migrate().catch((err) => {
    logger.error('Migration failed', { error: err.message });
    process.exit(1);
  });
}
