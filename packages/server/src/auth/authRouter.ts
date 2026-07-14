import { Router } from 'express';
import type { AuthService } from './AuthService.js';
import { AuthError } from './AuthService.js';
import { authMiddleware, type AuthedRequest } from './authMiddleware.js';

/**
 * AC-4: /api/auth/register, /api/auth/login, /api/auth/me
 */
export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  // AC-4: 注册端点
  router.post('/register', async (req, res) => {
    const { username, password } = req.body ?? {};
    try {
      const result = await authService.register(username, password);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof AuthError) {
        const status = err.code === 'USERNAME_TAKEN' ? 409 : 400;
        res.status(status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  // AC-4: 登录端点
  router.post('/login', async (req, res) => {
    const { username, password } = req.body ?? {};
    try {
      const result = await authService.login(username, password);
      res.json(result);
    } catch (err) {
      if (err instanceof AuthError) {
        const status = err.code === 'INVALID_CREDENTIALS' ? 401 : 400;
        res.status(status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Login failed' });
    }
  });

  // AC-4: me 端点（需要 Bearer token）
  router.get('/me', authMiddleware(authService), (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  return router;
}
