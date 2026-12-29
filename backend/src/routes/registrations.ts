import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { getDb, withTransaction } from '../db';
import { logAuditTx } from '../services/audit';
import { parsePagination } from '../utils/pagination';
import { validateBody } from '../utils/validation';
import { ConflictError, NotFoundError } from '../utils/errors';

const router = Router();

const ALLOWED_STATUSES = ['pending_approval', 'profile_incomplete', 'active', 'rejected', 'suspended'] as const;

function parsePositiveUserId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Both Admin and Faculty can list and review registrations
router.get('/registrations',
  requireAuth,
  requireRole('admin', 'faculty'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit } = parsePagination(req.query as Record<string, unknown>);
      const offset = (page - 1) * limit;
      const statusParam = typeof req.query.status === 'string' ? req.query.status : 'pending_approval';
      const statusFilter = ALLOWED_STATUSES.includes(statusParam as typeof ALLOWED_STATUSES[number])
        ? statusParam
        : undefined;

      const db = getDb();
      const conditions = ["u.role_id = 'student'"];
      const params: Array<string | number> = [];

      if (statusFilter) {
        conditions.push(`u.status = $${params.length + 1}`);
        params.push(statusFilter);
      }

      const where = `WHERE ${conditions.join(' AND ')}`;
      const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM users u ${where}`, params);
      const total = countRes.rows[0].total as number;

      const listRes = await db.query(
        `SELECT u.id AS user_id, u.email, u.name, u.status, u.created_at,
                u.approved_by, u.approved_at, u.rejected_by, u.rejected_at, u.rejection_reason,
                ab.name AS approved_by_name, rb.name AS rejected_by_name,
                s.id AS student_id, s.roll, s.branch, s.section, s.academic_year,
                s.status AS student_status, s.profile_completed_at
         FROM users u
         LEFT JOIN students s ON LOWER(TRIM(s.email)) = LOWER(TRIM(u.email))
         LEFT JOIN users ab ON ab.id = u.approved_by
         LEFT JOIN users rb ON rb.id = u.rejected_by
         ${where}
         ORDER BY u.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = listRes.rows.map((r: Record<string, unknown>) => ({
        userId: r.user_id,
        studentId: r.student_id,
        email: r.email,
        name: r.name,
        roll: r.roll,
        branch: r.branch,
        section: r.section,
        academicYear: r.academic_year,
        status: r.status,
        studentStatus: r.student_status,
        profileCompletedAt: r.profile_completed_at,
        createdAt: r.created_at,
        approvedBy: r.approved_by,
        approvedByName: r.approved_by_name,
        approvedAt: r.approved_at,
        rejectedBy: r.rejected_by,
        rejectedByName: r.rejected_by_name,
        rejectedAt: r.rejected_at,
        rejectionReason: r.rejection_reason,
      }));

      res.json({
        data,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    } catch (err) { next(err); }
  }
);

router.patch('/registrations/:userId/approve',
  requireAuth,
  requireRole('admin', 'faculty'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUserId = parsePositiveUserId(req.params.userId as string);
      if (!targetUserId) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid user ID' });
        return;
      }

      const result = await withTransaction(async (client) => {
        const userRes = await client.query(
          "SELECT id, email, name, role_id, status FROM users WHERE id = $1 AND role_id = 'student' FOR UPDATE",
          [targetUserId]
        );
        if (userRes.rows.length === 0) throw new NotFoundError('Registration');

        const user = userRes.rows[0] as { id: number; email: string; name: string; status: string };
        if (user.status !== 'pending_approval') {
          throw new ConflictError('INVALID_STATUS_TRANSITION', `Registration is in status '${user.status}', not 'pending_approval'`);
        }

        const stuRes = await client.query(
          'SELECT id FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) FOR UPDATE',
          [user.email]
        );
        if (stuRes.rows.length === 0) throw new NotFoundError('Student');
        const studentId = (stuRes.rows[0] as { id: number }).id;

        await client.query(
          `UPDATE users
           SET status = 'active', approved_by = $1, approved_at = NOW(),
               rejected_by = NULL, rejected_at = NULL, rejection_reason = NULL
           WHERE id = $2`,
          [req.user!.userId, targetUserId]
        );
        await client.query("UPDATE students SET status = 'enrolled' WHERE id = $1", [studentId]);

        await logAuditTx(client, {
          actorType: req.user!.role as 'admin' | 'faculty',
          actorId: req.user!.userId,
          action: 'REGISTRATION_APPROVED',
          entityType: 'USER',
          entityId: targetUserId,
          details: { studentId, email: user.email },
          ipAddress: req.ip as string,
        });

        return { userId: targetUserId, studentId, status: 'active' };
      });

      res.json({ data: result });
    } catch (err) { next(err); }
  }
);

router.patch('/registrations/:userId/reject',
  requireAuth,
  requireRole('admin', 'faculty'),
  validateBody([
    { field: 'reason', type: 'string', required: true, min: 1, max: 500 },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUserId = parsePositiveUserId(req.params.userId as string);
      if (!targetUserId) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid user ID' });
        return;
      }
      const reason = (req.body.reason as string).trim();
      if (!reason) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Rejection reason is required' });
        return;
      }

      const result = await withTransaction(async (client) => {
        const userRes = await client.query(
          "SELECT id, email, status FROM users WHERE id = $1 AND role_id = 'student' FOR UPDATE",
          [targetUserId]
        );
        if (userRes.rows.length === 0) throw new NotFoundError('Registration');

        const user = userRes.rows[0] as { id: number; email: string; status: string };
        if (user.status !== 'pending_approval') {
          throw new ConflictError('INVALID_STATUS_TRANSITION', `Registration is in status '${user.status}', not 'pending_approval'`);
        }

        await client.query(
          `UPDATE users
           SET status = 'rejected', rejected_by = $1, rejected_at = NOW(), rejection_reason = $2
           WHERE id = $3`,
          [req.user!.userId, reason, targetUserId]
        );
        await client.query(
          "UPDATE students SET status = 'invited' WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) AND status = 'enrolled'",
          [user.email]
        );

        await logAuditTx(client, {
          actorType: req.user!.role as 'admin' | 'faculty',
          actorId: req.user!.userId,
          action: 'REGISTRATION_REJECTED',
          entityType: 'USER',
          entityId: targetUserId,
          details: { email: user.email, reason },
          ipAddress: req.ip as string,
        });

        return { userId: targetUserId, status: 'rejected', reason };
      });

      res.json({ data: result });
    } catch (err) { next(err); }
  }
);

// Only Admin can suspend or reinstate accounts
router.patch('/registrations/:userId/suspend',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUserId = parsePositiveUserId(req.params.userId as string);
      if (!targetUserId) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid user ID' });
        return;
      }

      const result = await withTransaction(async (client) => {
        const userRes = await client.query(
          "SELECT id, email, status FROM users WHERE id = $1 AND role_id = 'student' FOR UPDATE",
          [targetUserId]
        );
        if (userRes.rows.length === 0) throw new NotFoundError('Registration');
        const user = userRes.rows[0] as { id: number; email: string; status: string };

        await client.query("UPDATE users SET status = 'suspended' WHERE id = $1", [targetUserId]);
        await client.query(
          "UPDATE students SET status = 'suspended' WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))",
          [user.email]
        );

        await logAuditTx(client, {
          actorType: 'admin',
          actorId: req.user!.userId,
          action: 'REGISTRATION_SUSPENDED',
          entityType: 'USER',
          entityId: targetUserId,
          details: { email: user.email, previousStatus: user.status },
          ipAddress: req.ip as string,
        });

        return { userId: targetUserId, status: 'suspended' };
      });

      res.json({ data: result });
    } catch (err) { next(err); }
  }
);

router.patch('/registrations/:userId/reinstate',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUserId = parsePositiveUserId(req.params.userId as string);
      if (!targetUserId) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid user ID' });
        return;
      }

      const result = await withTransaction(async (client) => {
        const userRes = await client.query(
          "SELECT id, email, status FROM users WHERE id = $1 AND role_id = 'student' FOR UPDATE",
          [targetUserId]
        );
        if (userRes.rows.length === 0) throw new NotFoundError('Registration');
        const user = userRes.rows[0] as { id: number; email: string; status: string };
        if (user.status !== 'suspended') {
          throw new ConflictError('INVALID_STATUS_TRANSITION', `Cannot reinstate user in status '${user.status}'`);
        }

        const stuRes = await client.query(
          'SELECT id, branch, section, academic_year, profile_completed_at FROM students WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) FOR UPDATE',
          [user.email]
        );
        const stu = stuRes.rows[0] as { id: number; branch: string | null; section: string | null; academic_year: number | null; profile_completed_at: string | null } | undefined;
        const profileComplete = !!(stu?.branch && stu?.section && stu?.academic_year);

        const nextUserStatus = profileComplete ? 'active' : 'profile_incomplete';
        await client.query(
          "UPDATE users SET status = $1, approved_by = $2, approved_at = CASE WHEN $1 = 'active' THEN COALESCE(approved_at, NOW()) ELSE approved_at END WHERE id = $3",
          [nextUserStatus, req.user!.userId, targetUserId]
        );
        if (stu && profileComplete) {
          await client.query("UPDATE students SET status = 'enrolled' WHERE id = $1", [stu.id]);
        }

        await logAuditTx(client, {
          actorType: 'admin',
          actorId: req.user!.userId,
          action: 'REGISTRATION_REINSTATED',
          entityType: 'USER',
          entityId: targetUserId,
          details: { email: user.email, nextStatus: nextUserStatus },
          ipAddress: req.ip as string,
        });

        return { userId: targetUserId, status: nextUserStatus };
      });

      res.json({ data: result });
    } catch (err) { next(err); }
  }
);

export default router;
