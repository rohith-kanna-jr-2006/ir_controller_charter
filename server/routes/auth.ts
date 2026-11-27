import express, { Router } from 'express';
import { authenticateLogin, requireAuth, issueToken, LoginPayload } from '../middleware/auth';

const router = Router();

/**
 * POST /api/auth/login
 * Body: { userId, password, shift }  where shift is '00-08' | '08-16' | '16-24'
 * Returns: { token, user }
 */
router.post('/login', (req: express.Request, res: express.Response) => {
  const payload = req.body as LoginPayload;

  if (!payload || !payload.userId || !payload.password || !payload.shift) {
    return res.status(400).json({ error: 'userId, password and shift are required' });
  }

  const user = authenticateLogin(payload);
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials or shift window' });
  }

  const token = issueToken(user);
  return res.json({ token, user });
});

/**
 * GET /api/auth/me
 * Returns the current authenticated user from the JWT.
 */
router.get('/me', requireAuth, (req: express.Request, res: express.Response) => {
  return res.json({ user: req.user });
});

export default router;
