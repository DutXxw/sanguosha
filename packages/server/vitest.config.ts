import { defineConfig } from 'vitest/config';
import { workspaceTestAliases } from '../../vitest.aliases';

// F016(spec §What-3):引入 setupFiles 注入测试环境日志关闭。
// 其余保持 vitest 默认(include/environment/globals)——现有测试零行为漂移。
//
// F063③:N-F062-2(e61ca67)的包内 alias 收口到 root vitest.aliases.ts 共享单源
// (三份同款防漂移;含 F063⑤ 子路径规则)。根因与处方见该文件头注。
export default defineConfig({
  resolve: { alias: workspaceTestAliases() },
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
});
