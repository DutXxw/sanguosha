import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import http from 'http';
import { AuthService, AuthError } from '../src/auth/AuthService.js';
import { createAuthRouter } from '../src/auth/authRouter.js';
import { InMemoryUserRepository } from '../src/db/UserRepository.js';

describe('F005 AuthService', () => {
  let repo: InMemoryUserRepository;
  let authService: AuthService;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    authService = new AuthService(repo, 'test-secret-for-vitest');
  });

  describe('register', () => {
    it('AC-8: 注册成功 → 返回 user + token，不含 passwordHash', async () => {
      const result = await authService.register('alice', 'password123');

      expect(result.user.username).toBe('alice');
      expect(result.user.id).toMatch(/^[\da-f-]{36}$/);
      expect(result.user.createdAt).toBeGreaterThan(0);
      expect(result.token).toBeTruthy();
      expect(result.expiresIn).toBe(7 * 24 * 60 * 60);
      // user 对象不应含 passwordHash
      expect((result.user as any).passwordHash).toBeUndefined();
    });

    it('AC-8: 注册重名 → AuthError USERNAME_TAKEN', async () => {
      await authService.register('bob', 'password123');
      await expect(authService.register('bob', 'other456')).rejects.toMatchObject({
        code: 'USERNAME_TAKEN',
      });
    });

    it('AC-7: username 格式校验（<3 字符）→ INVALID_INPUT', async () => {
      await expect(authService.register('ab', 'password123')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    });

    it('AC-7: username 格式校验（非法字符）→ INVALID_INPUT', async () => {
      await expect(authService.register('alice!', 'password123')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    });

    // RegExp.test(undefined) 会转成"undefined"字符串匹配正则 → BUG, 需类型守卫先行拦截
    it('AC-7: undefined username → INVALID_INPUT', async () => {
      await expect(authService.register(undefined as any, 'password123')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    });

    it('AC-7: null username → INVALID_INPUT', async () => {
      await expect(authService.register(null as any, 'password123')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    });

    it('AC-7: password <6 字符 → INVALID_INPUT', async () => {
      await expect(authService.register('charlie', '12345')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    });

    it('AC-5: 密码不明文存储（repo 里存的是 hash）', async () => {
      await authService.register('dave', 'secretPW1');
      const stored = await repo.findByUsername('dave');
      expect(stored?.passwordHash).not.toBe('secretPW1');
      expect(stored?.passwordHash.startsWith('scrypt:')).toBe(true);
    });
  });

  describe('login', () => {
    it('AC-8: 登录成功 → 返回 user + token', async () => {
      await authService.register('eve', 'password123');
      const result = await authService.login('eve', 'password123');

      expect(result.user.username).toBe('eve');
      expect(result.token).toBeTruthy();
    });

    it('AC-8: 登录密码错 → INVALID_CREDENTIALS', async () => {
      await authService.register('frank', 'password123');
      await expect(authService.login('frank', 'wrongpass')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('AC-8: 登录不存在用户 → INVALID_CREDENTIALS（不暴露用户是否存在）', async () => {
      await expect(authService.login('ghost', 'password123')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });
  });

  describe('verifyToken (AC-3)', () => {
    it('AC-8: 有效 token → 返回 user', async () => {
      const reg = await authService.register('grace', 'password123');
      const user = await authService.verifyToken(reg.token);
      expect(user?.username).toBe('grace');
      expect((user as any)?.passwordHash).toBeUndefined();
    });

    it('AC-8: 无效 token → null', async () => {
      const user = await authService.verifyToken('invalid.token.here');
      expect(user).toBeNull();
    });

    it('AC-8: 有效 token 但用户已被删 → null', async () => {
      const reg = await authService.register('heidi', 'password123');
      // 模拟用户不存在（repo 里删除）
      const stored = await repo.findByUsername('heidi');
      expect(stored).not.toBeNull();
      // InMemoryUserRepository 没有 delete，直接操作内部 map 模拟
      (repo as any).byId.delete(stored!.id);
      (repo as any).byUsername.delete('heidi');
      const user = await authService.verifyToken(reg.token);
      expect(user).toBeNull();
    });
  });

  describe('AC-6: JWT secret', () => {
    it('JWT_SECRET 缺失且未传入 → 启动报错', () => {
      const oldEnv = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;
      expect(() => new AuthService(new InMemoryUserRepository())).toThrow(/JWT_SECRET/);
      process.env.JWT_SECRET = oldEnv;
    });
  });
});

// ===== HTTP 端点集成测试（零依赖，用 Node http）=====
interface HttpResp {
  status: number;
  body: any;
}

async function httpRequest(
  server: Server,
  method: 'POST' | 'GET',
  path: string,
  body?: any,
  token?: string,
): Promise<HttpResp> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const data = body ? JSON.stringify(body) : '';
    if (data) headers['Content-Length'] = Buffer.byteLength(data).toString();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      { hostname: '127.0.0.1', port: (server.address() as any).port, path, method, headers },
      (res) => {
        let chunks = '';
        res.on('data', (c) => (chunks += c));
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, body: chunks ? JSON.parse(chunks) : null });
        });
      },
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

describe('F005 HTTP 端点集成 (AC-4)', () => {
  let app: express.Express;
  let server: Server;
  let authService: AuthService;

  beforeEach(async () => {
    const repo = new InMemoryUserRepository();
    authService = new AuthService(repo, 'test-secret');
    app = express();
    app.use(express.json());
    app.use('/api/auth', createAuthRouter(authService));
    server = app.listen(0, '127.0.0.1');
    // 等待 server 真正就绪
    await new Promise<void>((resolve) => {
      server.on('listening', () => resolve());
      if (server.listening) resolve();
    });
  });

  afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it('AC-8: POST /api/auth/register 成功 → 201', async () => {
    const res = await httpRequest(server, 'POST', '/api/auth/register', {
      username: 'alice',
      password: 'password123',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe('alice');
    expect(res.body.token).toBeTruthy();
  });

  it('AC-8: 注册重名 → 409', async () => {
    await httpRequest(server, 'POST', '/api/auth/register', { username: 'bob', password: 'password123' });
    const res = await httpRequest(server, 'POST', '/api/auth/register', { username: 'bob', password: 'other456' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('USERNAME_TAKEN');
  });

  it('AC-8: 注册格式错误 → 400', async () => {
    const res = await httpRequest(server, 'POST', '/api/auth/register', { username: 'x', password: 'password123' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_INPUT');
  });

  it('AC-8: POST /api/auth/login 成功 → 200 + token', async () => {
    await httpRequest(server, 'POST', '/api/auth/register', { username: 'carol', password: 'password123' });
    const res = await httpRequest(server, 'POST', '/api/auth/login', { username: 'carol', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('AC-8: 登录密码错 → 401', async () => {
    await httpRequest(server, 'POST', '/api/auth/register', { username: 'dave', password: 'password123' });
    const res = await httpRequest(server, 'POST', '/api/auth/login', { username: 'dave', password: 'wrongpass' });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('AC-8: GET /api/auth/me 带 token → 200 + user', async () => {
    const reg = await httpRequest(server, 'POST', '/api/auth/register', { username: 'eve', password: 'password123' });
    const res = await httpRequest(server, 'GET', '/api/auth/me', undefined, reg.body.token);
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('eve');
  });

  it('AC-8: GET /api/auth/me 无 token → 401', async () => {
    const res = await httpRequest(server, 'GET', '/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('AC-8: GET /api/auth/me 无效 token → 401', async () => {
    const res = await httpRequest(server, 'GET', '/api/auth/me', undefined, 'invalid.token.here');
    expect(res.status).toBe(401);
  });
});
