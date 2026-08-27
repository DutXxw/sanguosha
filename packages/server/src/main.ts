import { startServer } from './index.js';

// 进程唯一入口（pnpm dev / node dist/main.js）。
// index.ts 已收敛为纯装配函数,副作用只在这里发生。
const PORT = Number(process.env.PORT || 3001);
startServer({ port: PORT });
