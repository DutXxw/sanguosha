# F022: 对局回放查看器 (体验优化后基建方向③)

> **Feature**: F016 落盘日志的复盘呈现——server 只读 API + client 复盘页
> **版本**: 0.1.0
> **状态**: 批1 落地待审
> **operator 拍板**: 002037「然后开发3456, 无需我来推进」(③ 对局回放 UI)

## 方案(v1 = 结构化查看器,非动画重放)

- **server 只读 API**(F017 debug REST 同族:独立通道,零玩家协议污染):
  - `GET /api/replays` → 列表(逐文件解析 meta 行:mode/players/createdAt)
  - `GET /api/replays/:file` → 单局全行(meta+事件+summary)
  - `resolveGameLogDir` 单一真相源复用(F016 同一 env);off/null → 空列表
  - **路径安全**:文件名 `^[\w.-]+\.jsonl$` 白名单 + resolve 后前缀校验双保险(`../` 穿越拒绝)
- **client 复盘页**:菜单"复盘"入口 → 列表(mode/时间/玩家)→ 详情(meta 头+时间轴事件流);已知类型中文化格式化(drawAfter/damageAfter/phaseStart/cardUsed/playerDied/gameOver 等),未知类型 type 徽章+精简 data fallback;玩家 id→名字映射从 meta 解析
- **v1 非目标**:动画式重放(逐事件驱动棋盘)=二期;日志清理策略;在线流式

## AC

- [x] AC-1 列表 API:tmpdir 注入 2 文件解析 meta/off 门空列表/目录不存在空列表
- [x] AC-2 读取 API:全文返回/404-first/穿越攻击拒绝(白名单+前缀双轴)
- [x] AC-3 client 列表/详情渲染(renderToString:空态/条目/事件流中文化)
- [x] AC-4 菜单入口+App 路由态('replays')
- [x] AC-5 全仓回归绿+四包 typecheck 零错(review 亲验)
