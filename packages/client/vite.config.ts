import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
