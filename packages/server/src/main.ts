import 'dotenv/config';
import { startServer } from './index.js';

// 进程唯一入口（pnpm dev / node dist/main.js）。
// index.ts 已收敛为纯装配函数,副作用只在这里发生。
// dotenv 加载仓库根目录/.env(模板见 .env.example):F005 AC-6 要求 JWT_SECRET 缺失即
// 启动报错,这里只是让 .env 成为合法来源,不提供任何默认值——
// 没有 .env 且未 export JWT_SECRET 时仍会拒绝启动(见根因账:离线开局 Failed to fetch)。
const PORT = Number(process.env.PORT || 3001);
startServer({ port: PORT });
