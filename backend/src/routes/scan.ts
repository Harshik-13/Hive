import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { processScan, type ScanActionHint } from '../services/scan';
import { userScanLimiter } from '../middleware/rateLimiter';
import { validateBody } from '../utils/validation';

const router = Router();

// Middleware order: requireAuth -> requireRole -> userScanLimiter (keyed by req.user.userId)
router.post('/scan',
  requireAuth,
  requireRole('admin', 'faculty'),
  userScanLimiter,
  validateBody([
    { field: 'barcode', type: 'string', required: true },
    { field: 'clientEventId', type: 'string', required: false, max: 128 },
    { field: 'action', type: 'string', required: false },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actionRaw = req.body.action;
      let action: ScanActionHint | undefined;
      if (actionRaw !== undefined) {
        if (actionRaw !== 'entry' && actionRaw !== 'exit') {
          res.status(400).json({ error: 'VALIDATION_ERROR', message: 'action must be entry or exit' });
          return;
        }
        action = actionRaw;
      }

      const result = await processScan(
        req.body.barcode,
        req.user!.userId,
        req.user!.role,
        req.ip as string,
        { clientEventId: req.body.clientEventId, action }
      );

      const statusMap: Record<string, number> = {
        SUCCESS_ENTRY: 200,
        SUCCESS_EXIT: 200,
        INVALID_BARCODE: 400,
        STUDENT_NOT_FOUND: 422,
        ACCOUNT_INACTIVE: 422,
        DUPLICATE_SCAN: 409,
        ALREADY_ACTIVE: 409,
        NO_ACTIVE_SESSION: 409,
        IDEMPOTENCY_CONFLICT: 409,
        INVALID_SESSION_STATE: 409,
      };

      const status = statusMap[result.code] ?? 500;
      if (status >= 400) {
        const response: Record<string, unknown> = { error: result.code, message: result.message };
        if ('details' in result && result.details) response.details = result.details;
        res.status(status).json(response);
      } else {
        res.status(status).json({ data: result });
      }
    } catch (err) { next(err); }
  }
);

export default router;
