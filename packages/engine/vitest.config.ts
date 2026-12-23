import { defineConfig } from 'vitest/config';
import { workspaceTestAliases } from '../../vitest.aliases';

// F063①:engine 此前无 vitest 配置——测试经包名 import @sanguosha/shared 时走
// shared 包入口 ./dist/index.js,shared 改不重建 → engine 门禁测旧物(reviewer
// 挪 dist 实验:engine 88 文件败/4 过,Failed to resolve entry 实锤)。加同款
// alias(共享单源,见 root vitest.aliases.ts)后门禁读 shared 源码。
// environment 显式 'node' = 此前无配置时的默认值,零行为漂移。
export default defineConfig({
  resolve: { alias: workspaceTestAliases() },
  test: { environment: 'node' },
});
