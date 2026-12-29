import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireOnboardingOrAppAuth } from '../middleware/auth';
import { getCurrentUser, logLogout } from '../services/auth';
import { loginWithGoogleToken, completeOnboarding, getOnboardingStatus } from '../services/googleAuth';
import { authLimiter } from '../middleware/rateLimiter';
import { validateBody } from '../utils/validation';

const router = Router();

router.post('/auth/google',
  authLimiter,
  validateBody([
    { field: 'credential', type: 'string', required: true, min: 1 },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await loginWithGoogleToken(req.body.credential, req.ip as string);
      res.json(result);
    } catch (err) { next(err); }
  }
);

router.get('/auth/me',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await getCurrentUser(req.user!.userId);
      res.json(user);
    } catch (err) { next(err); }
  }
);

router.post('/auth/logout', requireOnboardingOrAppAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await logLogout(req.user!.userId, req.user!.role, req.ip as string);
    res.json({ message: 'Logged out successfully' });
  } catch (err) { next(err); }
});

router.get('/auth/onboarding/status', requireOnboardingOrAppAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = await getOnboardingStatus(req.user!.userId);
    res.json(status);
  } catch (err) { next(err); }
});

router.post('/auth/onboarding',
  requireOnboardingOrAppAuth,
  validateBody([
    { field: 'name', type: 'string', required: false, min: 1, max: 120 },
    { field: 'branch', type: 'string', required: true, min: 1, max: 50 },
    { field: 'section', type: 'string', required: true, min: 1, max: 10 },
    { field: 'academicYear', type: 'number', required: true },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await completeOnboarding(
        req.user!.userId,
        {
          name: req.body.name,
          branch: req.body.branch,
          section: req.body.section,
          academicYear: req.body.academicYear,
        },
        req.ip as string
      );
      res.json({ message: 'Onboarding submitted successfully', status: result.status });
    } catch (err) { next(err); }
  }
);

export default router;
