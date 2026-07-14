---
feature_ids: [F005]
related_features: [F002, F006]
topics: [auth, database, jwt]
doc_kind: spec
created: 2026-07-13
---

# F005: 账号系统（用户名+密码）

> Status: Phase 1 完成 | Owner: @宪宪_claude

## Why
在线对战需要持久化的玩家身份（账号）来支持：战绩记录、匹配（F006）、好友、防多开。当前在线房间（F002）用 socket.id 作临时身份，断线重连靠 name 匹配——没有真正的账号层。F005 是网络对战体验的地基。

## What
最小可用的账号系统：用户名+密码注册/登录，JWT 会话令牌，SQLite 持久化。不引入第三方 OAuth（后续扩展）。

### 架构
```
packages/server/src/
├── db/
│   └── database.ts          # better-sqlite3 封装，建表、查询
├── auth/
│   ├── AuthService.ts       # 注册/登录/JWT 签发
│   └── authMiddleware.ts    # Express 中间件，验证 Bearer token
```

### DB Schema
```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,           -- UUID
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,  -- bcrypt
  created_at INTEGER NOT NULL   -- unix ms
);
```

### Auth Flow
1. 注册 `POST /api/auth/register {username, password}` → 创建用户 → 返回 JWT
2. 登录 `POST /api/auth/login {username, password}` → 验证 → 返回 JWT
3. 验证 `GET /api/auth/me` (Bearer token) → 返回用户信息
4. JWT payload: `{userId, username}`, 过期 7 天, secret 从 env 读

### Socket.io 集成（后续 Phase）
- 连接时可选带 token → 验证后 `socket.data.userId`
- 先不强制（保持 F002 向后兼容），Phase 2 再接入房间身份

## Acceptance Criteria

### Phase 1: 基础层
- [x] AC-1: `db/UserRepository.ts` 定义 `UserRepository` 接口 + `InMemoryUserRepository` 实现（findByUsername / findById / create），后续可替换为 SQLite 实现
- [x] AC-2: `auth/AuthService.ts` 实现注册（scrypt 哈希密码，username 唯一约束）和登录（验证哈希 + 签 JWT）
- [x] AC-3: `auth/authMiddleware.ts` Express 中间件，从 Authorization: Bearer 提取并验证 JWT，失败返回 401
- [x] AC-4: REST 端点 `/api/auth/register`、`/api/auth/login`、`/api/auth/me` 全部可用
- [x] AC-5: 密码不以明文存储（scrypt + 随机 salt）
- [x] AC-6: JWT secret 从 `JWT_SECRET` env 读，缺失时启动报错（不硬编码默认值）
- [x] AC-7: 注册时校验 username（3-20字符，字母数字下划线）和 password（≥6字符）
- [x] AC-8: 单元测试覆盖：注册成功、注册重名 409、登录成功、登录密码错 401、me 验证成功、me 无 token 401（21 tests）

## Dependencies
- `jsonwebtoken`（已在依赖）
- `crypto.scrypt`（Node.js 内置，密码哈希，免装 bcrypt）
- `crypto.randomUUID`（Node.js 内置，生成用户 ID，免装 uuid）
- ~~`better-sqlite3`~~（后续 Phase 接入，当前用内存 `UserRepository` 实现 + 接口，依赖倒置便于后续替换）

> 决策：pnpm 当前环境安装新包报 `INCLUDED_DEPS_CONFLICT`，故 Phase 1 用零新依赖方案。
> 密码哈希用 `crypto.scrypt`（Node 内置，安全性等同 bcrypt）。
> 存储层定义 `UserRepository` 接口，内存实现先行，后续 SQLite 实现替换不影响 auth 逻辑。

## Risk
- **better-sqlite3 编译**：需要 node-gyp，Windows 可能踩坑。Mitigation: 优先用 `bcryptjs` 免编译；better-sqlite3 如果编译失败 fallback 到 `sql.js`（纯 WASM）。
- **JWT secret 泄露**：必须从 env 读，不硬编码。开发环境用 `.env` 文件（已装 dotenv）。
- **数据库文件路径**：默认 `./data/sanguosha.db`，确保目录存在。

## Open Questions
- Q1: 密码重置流程？（暂不做，后续扩展）
- Q2: 账号注销？（GDPR 合规，暂不做）
- Q3: 多设备登录？（当前允许，后续可加 session 管理）
