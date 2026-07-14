import type { Request, Response, NextFunction } from 'express';
import type { User } from '@sanguosha/shared';
import type { AuthService } from './AuthService.js';

/** 带 user 字段的 Request（authMiddleware 挂载后可用） */
export type AuthedRequest = Request & { user?: User };

/**
 * AC-3: Express 中间件，从 Authorization: Bearer 提取并验证 JWT。
 * 成功: req.user = User, 调用 next()
 * 失败: 返回 401
 */
export function authMiddleware(authService: AuthService) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing or invalid Authorization header' });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const user = await authService.verifyToken(token);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    req.user = user;
    next();
  };
}
