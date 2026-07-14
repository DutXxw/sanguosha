import type { User } from '@sanguosha/shared';

/**
 * 用户存储接口（依赖倒置）。
 * Phase 1 用 InMemoryUserRepository，后续可替换为 SQLite 实现而不影响 auth 逻辑。
 */
export interface UserRepository {
  findByUsername(username: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(user: StoredUser): Promise<void>;
}

/**
 * 存储层用户（含 passwordHash，不对外暴露）。
 * AuthService 返回给外部的 User 类型不含 passwordHash。
 */
export interface StoredUser extends User {
  passwordHash: string;
}

export class InMemoryUserRepository implements UserRepository {
  private byId = new Map<string, StoredUser>();
  private byUsername = new Map<string, StoredUser>();

  async findByUsername(username: string): Promise<StoredUser | null> {
    return this.byUsername.get(username) ?? null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    return this.byId.get(id) ?? null;
  }

  async create(user: StoredUser): Promise<void> {
    if (this.byUsername.has(user.username)) {
      throw new DuplicateUsernameError(user.username);
    }
    this.byId.set(user.id, user);
    this.byUsername.set(user.username, user);
  }
}

export class DuplicateUsernameError extends Error {
  constructor(username: string) {
    super(`Username already exists: ${username}`);
    this.name = 'DuplicateUsernameError';
  }
}
