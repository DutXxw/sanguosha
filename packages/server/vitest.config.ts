import { defineConfig } from 'vitest/config';

// F016(spec §What-3):引入 setupFiles 注入测试环境日志关闭。
// 其余保持 vitest 默认(include/environment/globals)——现有测试零行为漂移。
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
});
