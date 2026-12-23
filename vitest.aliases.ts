/**
 * F063③:workspace 包测试 alias 单源——三包 vitest 配置共享,防同款漂移。
 *
 * Why(根因链,F062 判定书 0001798051571210 / 0001798053083829):server/client/engine
 * 测试 import 的 @sanguosha/engine|shared 经包入口解析到 ./dist/index.js,按包裸跑
 * vitest 不重建 dist → 测试对着旧产物出假绿(F062 界曹操注册面漏配被藏;
 * engine 侧挪 dist 实验 88 文件败实锤)。门禁读源码,dist 以后不可能再骗过门禁。
 *
 * F063⑤:在 $ 锚定(裸包名)之外补子路径规则——将来若出现 @sanguosha/engine/xxx
 * 子路径导入,$ 锚定不命中会静默落 dist,此处显式映射到 src/ 同路文件。
 */
import { fileURLToPath } from 'node:url';

export function workspaceTestAliases() {
  const engineSrc = fileURLToPath(new URL('./packages/engine/src/', import.meta.url));
  const sharedSrc = fileURLToPath(new URL('./packages/shared/src/', import.meta.url));
  return [
    // 裸包名($ 锚定,防前缀误匹配)
    { find: /^@sanguosha\/engine$/, replacement: engineSrc + 'index.ts' },
    { find: /^@sanguosha\/shared$/, replacement: sharedSrc + 'index.ts' },
    // 子路径导入 → src 同路文件(F063⑤)
    { find: /^@sanguosha\/engine\/(.+)$/, replacement: engineSrc + '$1' },
    { find: /^@sanguosha\/shared\/(.+)$/, replacement: sharedSrc + '$1' },
  ];
}
