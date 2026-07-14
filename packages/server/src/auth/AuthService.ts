import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { AuthResponse, User } from '@sanguosha/shared';
import type { UserRepository, StoredUser } from '../db/UserRepository.js';

const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_LEN = 16;
const JWT_EXPIRES_IN = '7d';
const JWT_EXPIRES_SECONDS = 7 * 24 * 60 * 60;

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

export class AuthError extends Error {
  constructor(
    message: string,
    public code: 'INVALID_INPUT' | 'USERNAME_TAKEN' | 'INVALID_CREDENTIALS',
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export class AuthService {
  private jwtSecret: string;

  constructor(
    private repo: UserRepository,
    jwtSecret?: string,
  ) {
    const secret = jwtSecret ?? process.env.JWT_SECRET;
    if (!secret) {
      // AC-6: JWT secret 缺失时启动报错，不硬编码默认值
      throw new Error('JWT_SECRET environment variable is required');
    }
    this.jwtSecret = secret;
  }

  /**
   * 注册新用户。AC-7: 校验 username/password 格式。
   * AC-5: 密码用 scrypt + 随机 salt 哈希，不明文存储。
   */
  async register(username: string, password: string): Promise<AuthResponse> {
    this.validateCredentials(username, password);

    const existing = await this.repo.findByUsername(username);
    if (existing) {
      throw new AuthError('Username already taken', 'USERNAME_TAKEN');
    }

    const passwordHash = this.hashPassword(password);
    const user: StoredUser = {
      id: crypto.randomUUID(),
      username,
      passwordHash,
      createdAt: Date.now(),
    };
    await this.repo.create(user);

    return this.buildResponse(user);
  }

  /** 登录：验证密码后签发 JWT。 */
  async login(username: string, password: string): Promise<AuthResponse> {
    const user = await this.repo.findByUsername(username);
    if (!user) {
      throw new AuthError('Invalid username or password', 'INVALID_CREDENTIALS');
    }
    if (!this.verifyPassword(password, user.passwordHash)) {
      throw new AuthError('Invalid username or password', 'INVALID_CREDENTIALS');
    }
    return this.buildResponse(user);
  }

  /**
   * 验证 JWT 并返回用户。AC-3 中间件使用。
   * 返回 null 表示 token 无效或用户不存在。
   */
  async verifyToken(token: string): Promise<User | null> {
    try {
      const payload = jwt.verify(token, this.jwtSecret) as { userId: string; username: string };
      const user = await this.repo.findById(payload.userId);
      if (!user) return null;
      const { passwordHash: _omit, ...publicUser } = user;
      return publicUser;
    } catch {
      return null;
    }
  }

  private validateCredentials(username: string, password: string): void {
    // type guard: RegExp.test(undefined) 会把 undefined 转成 "undefined" 字符串（9字符全小写→匹配正则），必须先排除非字符串
    if (typeof username !== 'string' || !USERNAME_REGEX.test(username)) {
      throw new AuthError('Username must be 3-20 chars (letters, digits, underscore)', 'INVALID_INPUT');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new AuthError('Password must be at least 6 characters', 'INVALID_INPUT');
    }
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(SCRYPT_SALT_LEN);
    const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    // 格式: scrypt:saltHex:hashHex
    return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const parts = stored.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    // 恒定时间比较防时序攻击
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }

  private buildResponse(user: StoredUser): AuthResponse {
    const token = jwt.sign(
      { userId: user.id, username: user.username },
      this.jwtSecret,
      { expiresIn: JWT_EXPIRES_IN },
    );
    const { passwordHash: _omit, ...publicUser } = user;
    return {
      user: publicUser,
      token,
      expiresIn: JWT_EXPIRES_SECONDS,
    };
  }
}
