import { initDb, getDb, closeDb } from './index';
import { logger } from '../utils/logger';

export async function seed(options?: { skipClose?: boolean }): Promise<void> {
  await initDb();
  const db = getDb();

  const countResult = await db.query('SELECT COUNT(*) as count FROM roles');
  const count = parseInt(countResult.rows[0].count, 10);

  if (count > 0) {
    logger.info('Database already seeded');
    if (!options?.skipClose) {
      await closeDb();
    }
    return;
  }

  await db.query("INSERT INTO roles (id, name) VALUES ('student', 'student')");
  await db.query("INSERT INTO roles (id, name) VALUES ('faculty', 'faculty')");
  await db.query("INSERT INTO roles (id, name) VALUES ('admin', 'admin')");

  const bootstrapAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const bootstrapAdminName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'System Admin';
  if (bootstrapAdminEmail) {
    await db.query(
      "INSERT INTO users (email, name, role_id, status) VALUES ($1, $2, 'admin', 'active') ON CONFLICT (email) DO NOTHING",
      [bootstrapAdminEmail, bootstrapAdminName]
    );
  } else {
    await db.query(
      "INSERT INTO users (email, name, role_id, status) VALUES ('admin@workspace.com', 'System Admin', 'admin', 'active')"
    );
  }

  await db.query(
    "INSERT INTO users (email, name, role_id, status) VALUES ('faculty@workspace.com', 'Demo Faculty', 'faculty', 'active')"
  );

  await db.query(
    "INSERT INTO users (email, name, role_id, status) VALUES ('student@workspace.com', 'Demo Student', 'student', 'active')"
  );

  await db.query(
    "INSERT INTO students (roll, name, email, status) VALUES ('STU001', 'Alice Student', 'stu001@vnrvjiet.in', 'enrolled')"
  );
  await db.query(
    "INSERT INTO students (roll, name, email, status) VALUES ('STU002', 'Bob Student', 'stu002@vnrvjiet.in', 'enrolled')"
  );
  await db.query(
    "INSERT INTO students (roll, name, email, status) VALUES ('STU003', 'Charlie Student', 'stu003@vnrvjiet.in', 'enrolled')"
  );
  await db.query(
    "INSERT INTO students (roll, name, email, status) VALUES ('STU004', 'Diana Student', 'stu004@vnrvjiet.in', 'enrolled')"
  );

  await db.query(
    "INSERT INTO categories (name, description) VALUES ('Coding', 'Software development work')"
  );
  await db.query(
    "INSERT INTO categories (name, description) VALUES ('Design', 'UI/UX and graphic design work')"
  );
  await db.query(
    "INSERT INTO categories (name, description) VALUES ('Research', 'Technical research and study')"
  );

  logger.info('Seed completed successfully');
  if (!options?.skipClose) {
    await closeDb();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    logger.error('Seed failed', { error: err.message });
    process.exit(1);
  });
}
