import 'dotenv/config';
import { startServer } from './index.js';

// 进程唯一入口（pnpm dev / node dist/main.js）。
// index.ts 已收敛为纯装配函数,副作用只在这里发生。
// dotenv 按运行 CWD 解析 .env:`pnpm dev:server` 的 CWD=packages/server → 读
// packages/server/.env(模板见仓库根 .env.example)。从仓库根直跑
// `node dist/main.js` 时 CWD=仓库根,需在根放 .env 或直接 export JWT_SECRET。
// F005 AC-6 要求 JWT_SECRET 缺失即启动报错,这里只是让 .env 成为合法来源,
// 不提供任何默认值——没有 .env 且未 export 时仍会拒绝启动。
const PORT = Number(process.env.PORT || 3001);
startServer({ port: PORT });
