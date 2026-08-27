# sanguosha
三国杀Online

## 开发命令
- `pnpm dev` — 前端 (port 3000)
- `pnpm dev:server` — 后端 (port 3001)
- `pnpm dev:all` — 前后端同时启动
- `pnpm build` — 构建全部
- `pnpm typecheck` — 类型检查 (四包)

## 交接注意事项（换猫/换人必读）

### Build-order gotcha（已被两次亲历验证）
改动 `packages/shared` 或 `packages/engine` 的导出签名后，跑 server 测试/typecheck 前**必须先重建 dist**：

```bash
pnpm --filter @sanguosha/shared build && pnpm --filter @sanguosha/engine build
pnpm -r --filter "./packages/*" test && pnpm typecheck
```

否则 server 侧引用的是 `dist/` 里的**旧签名**——会出现"源码已改、typecheck 却报旧接口不匹配"或"测试验的是旧实现"的假象。判断技巧：`git status` 干净但测试结果与源码矛盾 → 先查 dist 新旧。

### 测试编写守则（来自 F001 审计的教训）
- 红先绿后：红测必须真的红（活体复现），绿了才动手修
- 测试绿 ≠ 没毛病：prompt 话术、事件内容等交付面也要断言（R2 案例）
- 随机初始手牌含桃会污染濒死/救援类断言——全局剥桃 + 精确播种（见 newfeatures.test.ts 濒死链 suite）
- 依赖 provider 行为的用例注意兜底逻辑（如五谷选择对放弃有随机兜底）
- 撞红先留证：意外失败先抓完整失败详情（`--reporter=verbose` 或全量输出）再复跑——重跑会覆盖证据、查无对证（V2-E 续接冷启动异常案例）
- 缺陷入账必须带可达性论证（红测或控制流路径），只贴"可疑代码锚点"不入账（V2-I 误报案例）
