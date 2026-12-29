import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole, requireOwnStudentResource } from '../middleware/auth';
import { getDb } from '../db';
import {
  getSessionById,
  listSessions,
  createSession,
  startSession,
  manualExitSession,
  updateSessionEnrichment,
  archiveSession,
  getLiveSessionCount,
  getLiveStudents,
  overrideSession,
  getActiveSessionForStudent,
  getStudentStats,
} from '../services/session';
import { userAdminLimiter } from '../middleware/rateLimiter';
import { parsePagination } from '../utils/pagination';
import { validateBody } from '../utils/validation';

const router = Router();

function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get('/sessions/live', requireAuth, requireRole('admin', 'faculty'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [liveCount, liveStudents] = await Promise.all([getLiveSessionCount(), getLiveStudents()]);
    res.json({ data: { count: liveCount, students: liveStudents } });
  } catch (err) { next(err); }
});

router.get('/sessions/stats/live', requireAuth, requireRole('admin', 'faculty'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [liveCount, liveStudents] = await Promise.all([getLiveSessionCount(), getLiveStudents()]);
    res.json({ data: { count: liveCount, students: liveStudents } });
  } catch (err) { next(err); }
});

router.get('/sessions/active/:studentId', requireAuth, requireOwnStudentResource, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studentId = parsePositiveId(req.params.studentId as string);
    if (!studentId) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid studentId' }); return; }
    const session = await getActiveSessionForStudent(studentId);
    res.json({ data: session });
  } catch (err) { next(err); }
});

router.get('/sessions/stats/:studentId', requireAuth, requireOwnStudentResource, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studentId = parsePositiveId(req.params.studentId as string);
    if (!studentId) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid studentId' }); return; }
    const stats = await getStudentStats(studentId);
    res.json({ data: stats });
  } catch (err) { next(err); }
});

router.get('/sessions', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    let studentId: number | undefined;
    if (req.query.studentId !== undefined) {
      const parsed = parsePositiveId(req.query.studentId as string);
      if (!parsed) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid studentId query parameter' });
        return;
      }
      studentId = parsed;
    }

    if (req.user!.role === 'student') {
      const db = getDb();
      const ownResult = await db.query(
        'SELECT s.id FROM students s JOIN users u ON LOWER(TRIM(s.email)) = LOWER(TRIM(u.email)) WHERE u.id = $1',
        [req.user!.userId]
      );
      if (ownResult.rows.length === 0) {
        res.status(403).json({ error: 'INSUFFICIENT_PERMISSIONS', message: 'You do not own this resource' });
        return;
      }
      const ownStudentId = (ownResult.rows[0] as { id: number }).id;
      if (studentId !== undefined && studentId !== ownStudentId) {
        res.status(403).json({ error: 'INSUFFICIENT_PERMISSIONS', message: 'You do not own this resource' });
        return;
      }
      studentId = ownStudentId;
    }

    const result = await listSessions(page, limit, {
      studentId,
      status: req.query.status as string | undefined,
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
    });
    res.json({
      data: result.sessions,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages },
    });
  } catch (err) { next(err); }
});

router.get('/sessions/:id', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parsePositiveId(req.params.id as string);
    if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
    const session = await getSessionById(id);
    if (req.user!.role === 'student') {
      const db = getDb();
      const ownResult = await db.query(
        'SELECT s.id FROM students s JOIN users u ON LOWER(TRIM(s.email)) = LOWER(TRIM(u.email)) WHERE u.id = $1',
        [req.user!.userId]
      );
      if (ownResult.rows.length === 0 || (ownResult.rows[0] as { id: number }).id !== session.studentId) {
        res.status(403).json({ error: 'INSUFFICIENT_PERMISSIONS', message: 'You do not own this resource' });
        return;
      }
    }
    res.json({ data: session });
  } catch (err) { next(err); }
});

router.post('/sessions',
  requireAuth,
  requireRole('admin', 'faculty'),
  userAdminLimiter,
  validateBody([{ field: 'studentId', type: 'number', required: true }]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await createSession(req.body.studentId, req.user!.userId, req.user!.role, req.ip as string);
      res.status(201).json({ data: session });
    } catch (err) { next(err); }
  }
);

router.patch('/sessions/:id/start',
  requireAuth,
  requireRole('admin', 'faculty'),
  userAdminLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveId(req.params.id as string);
      if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
      const session = await startSession(id, req.user!.userId, req.user!.role, req.ip as string);
      res.json({ data: session });
    } catch (err) { next(err); }
  }
);

router.patch('/sessions/:id/manual-exit',
  requireAuth,
  requireRole('admin', 'faculty'),
  userAdminLimiter,
  validateBody([
    { field: 'reason', type: 'string', required: true, min: 1 },
    { field: 'categoryId', type: 'number', required: false },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveId(req.params.id as string);
      if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
      const session = await manualExitSession(id, req.user!.userId, req.body.categoryId, req.body.reason, req.user!.role, req.ip as string);
      res.json({ data: session });
    } catch (err) { next(err); }
  }
);

// V1 optional post-session enrichment (own completed sessions only; strict whitelist)
router.patch('/sessions/:id/enrichment',
  requireAuth,
  userAdminLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveId(req.params.id as string);
      if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
      const session = await updateSessionEnrichment(
        id,
        { categoryId: req.body.categoryId, summary: req.body.summary },
        req.user!.userId,
        req.user!.role,
        req.ip as string
      );
      res.json({ data: session });
    } catch (err) { next(err); }
  }
);

router.patch('/sessions/:id/archive',
  requireAuth,
  requireRole('admin'),
  userAdminLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveId(req.params.id as string);
      if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
      const session = await archiveSession(id, req.user!.userId, req.body?.reason, req.user!.role, req.ip as string);
      res.json({ data: session });
    } catch (err) { next(err); }
  }
);

router.patch('/sessions/:id/override',
  requireAuth,
  requireRole('admin'),
  userAdminLimiter,
  validateBody([
    { field: 'reason', type: 'string', required: true, min: 1 },
    { field: 'status', type: 'string', required: false },
    { field: 'categoryId', type: 'number', required: false },
    { field: 'summary', type: 'string', required: false },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveId(req.params.id as string);
      if (!id) { res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid session id' }); return; }
      const session = await overrideSession(id, req.user!.userId, req.user!.role, req.ip as string, {
        status: req.body.status,
        categoryId: req.body.categoryId,
        summary: req.body.summary,
        reason: req.body.reason,
      });
      res.json({ data: session });
    } catch (err) { next(err); }
  }
);

// Deprecated V0 endpoints (410 GONE)
const gone = (message: string) => (_req: Request, res: Response) => {
  res.status(410).json({ error: 'ENDPOINT_DEPRECATED', message });
};

router.patch('/sessions/:id/exit', requireAuth, gone('Exit scans now transition directly to completed via POST /api/scan or PATCH /api/sessions/:id/manual-exit'));
router.patch('/sessions/:id/category', requireAuth, gone('Use PATCH /api/sessions/:id/enrichment on completed sessions'));
router.patch('/sessions/:id/complete', requireAuth, gone('Mandatory summary completion is deprecated; use PATCH /api/sessions/:id/enrichment for optional details'));
router.post('/sessions/:id/review', requireAuth, gone('Faculty summary approval is deprecated in V1'));

export default router;
