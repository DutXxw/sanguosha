import { defineWorkspace } from 'vitest/config';

// F063④(OQ① 裁定):root workspace 列三包配置——让根目录裸跑 vitest **正确**
// (每包用自己的 environment/setup/alias:engine node/server node+setupFiles/
// client jsdom+NODE_ENV 钉),而不是误收全仓再大面积环境性失败
// (F061/F062 两次「仓库根裸 vitest 误收 191 文件」已知坑的根治)。
// alias 共享单源见 vitest.aliases.ts。
export default defineWorkspace([
  'packages/engine/vitest.config.ts',
  'packages/server/vitest.config.ts',
  'packages/client/vite.config.ts',
]);
