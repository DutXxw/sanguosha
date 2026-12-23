import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// F016(spec §What-3):引入 setupFiles 注入测试环境日志关闭。
// 其余保持 vitest 默认(include/environment/globals)——现有测试零行为漂移。
//
// N-F062-2 配套(reviewer 判定书 0001798051571210 门禁假绿修法①):workspace 包
// alias 到源码入口,门禁读 src 不读 dist。根因:engine/shared 包入口指向
// ./dist/index.js,按包裸跑 vitest 不重建 dist → 测试对着不含新武将的旧产物
// 出假绿(F062 界曹操注册面漏配被旧 dist 藏住,server/client 两次全绿申报均中招)。
// 正则锚定 $ 防未来子路径导入误替换;共享同款:client/vite.config.ts。
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@sanguosha\/engine$/,
        replacement: fileURLToPath(new URL('../engine/src/index.ts', import.meta.url)),
      },
      {
        find: /^@sanguosha\/shared$/,
        replacement: fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
      },
    ],
  },
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
});
