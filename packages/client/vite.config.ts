import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // F054 N2(回审 000173/000196 预审 nit-b):测试进程 NODE_ENV 在 config 层钉死 'test'。
  // 本机全局 NODE_ENV=production 时 externalized CJS react 加载生产构建(无 act 导出)
  // → jsdom 挂载测试必撞 `(0, act) is not a function`;此前靠命令行 NODE_ENV=test 前缀
  // 是人肉纪律,裸 `pnpm test` 必红。config 层收口后裸跑可用(reviewer 隔离树亲验:
  // client 全量 406 绿 + vite build 不受影响)。
  test: { env: { NODE_ENV: 'test' } },
  server: {
    port: 3000,
    // 同源策略:client 全部走相对路径(src/apiBase.ts),dev 由此转发到 API(3001)。
    // socket.io 需 ws:true 支持 websocket 升级。
    // 后端未启动时 proxy 会返回 502——前端按「后端不可达」给出可行动提示。
    proxy: {
      '/api': 'http://localhost:3001',
      '/socket.io': { target: 'http://localhost:3001', ws: true },
      // 健康探测路径(server index.ts 的 /health 无 /api 前缀,不转发会被 vite 自己吃掉)
      '/health': 'http://localhost:3001',
    },
  },
});
