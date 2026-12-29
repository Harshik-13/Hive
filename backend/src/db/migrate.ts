import { initDb, getDb, closeDb } from './index';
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
  await db.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check`);
  await db.query(`
    ALTER TABLE users ADD CONSTRAINT users_status_check
    CHECK (status IN ('profile_incomplete', 'pending_approval', 'invited', 'active', 'rejected', 'suspended', 'deactivated'))
  `);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejected_by INTEGER REFERENCES users(id)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejection_reason TEXT`);

  await db.query(`ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year SMALLINT`);
  await db.query(`ALTER TABLE students DROP CONSTRAINT IF EXISTS students_academic_year_check`);
  await db.query(`ALTER TABLE students ADD CONSTRAINT students_academic_year_check CHECK (academic_year IS NULL OR (academic_year BETWEEN 1 AND 4))`);
  await db.query(`ALTER TABLE students ADD COLUMN IF NOT EXISTS profile_completed_at TIMESTAMP WITH TIME ZONE`);

  // Normalized uniqueness guards (fail loudly on pre-existing duplicates)
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(TRIM(email)))`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_students_roll_upper ON students (UPPER(TRIM(roll)))`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email_lower ON students (LOWER(TRIM(email))) WHERE email IS NOT NULL`);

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
