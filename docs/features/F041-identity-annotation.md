---
feature_ids: [F041]
related_features: [F015, F008]
topics: [ui, client, identity, ux]
doc_kind: spec
created: 2026-09-16
---

# F041: 身份标注（阵亡前自标 → 阵亡后真身替代）

> Status: **终审放行·待 operator 目验**（2026-09-16 reviewer @宪宪_review 对 `03a345c` 放行——四重点亲核全真（真身替代互补 / shouldShowAnnoEntry 第四轴口径 / stopPropagation 包裹层覆盖 / numstat 零 engine-server diff）+独立复跑 client 333/333+四包 typecheck 零错+独立突变×2 与自报逐位一致，零修单；pacing 家族自然红披露非 F041 因果，排查债靶子已给 dev；目验面见 ACCEPTANCE 登记行）｜ Owner: @宪宪_研发 ｜ 立项: operator 000426（2026-09-16）

## Why

operator 优化点点名（2026-09-16）：「增加一个标注身份的功能，其他武将阵亡前，我可以标注它的身份，它阵亡后，再用它真实的身份替代我标注的身份」。

**场景**：身份局（`identity-5` / `identity-8`）中身份隐藏（主公公开，忠臣 / 反贼 / 内奸不可见），玩家做身份推断（「3 号像反贼」）目前无处落笔——本功能 = 玩家侧**私人身份笔记**：推断标注在座位上，阵亡后官方亮真身自动替代。

**现状**（2026-09-16 亲核）：

- **阵亡亮身份底座已交付**（F015）：`PlayerSeat.tsx:137-145` 阵亡时渲染身份徽标（`showIdentityLabels && isDead && formatIdentityLabel(identity)`）；mode 门禁 = `showIdentityLabels`（App `identityGate` 派生，1v1/KOF 为 false）→ [F015](F015-identity-reveal-on-death.md)
- **防作弊投影**：在线投影下仅「死亡者 / 自己 / 主公」为真实值，其余 masked——阵亡前他人的 identity 前端拿不到真值 → 标注功能 = **纯 client 私有状态**即可实现（服务器 / 协议 / 引擎零改动面）
- client 面无任何既有标注 / 笔记机制（grep 亲核零命中）

## What（草案，实现批定案）

- 玩家可对其他玩家座位标注身份：主公 / 忠臣 / 反贼 / 内奸 四选一 + 清除（v1 不做自由文本）
- **呈现优先级**：阵亡前 → 本人标注徽标（样式须与官方真身徽标 F015 视觉可区分）；阵亡后 → 官方真身徽标替代（「替代」= 真身优先，标注不再单独渲染）
- 标注为**本人私有**：不广播、不入协议、对方不可见（纯本地展示层）
- **入口门禁**：仅身份模式呈现（与 `showIdentityLabels` 同源）；真身已可见者（主公 / 自己）标注无意义 → 入口隐藏或置灰（实现批定案）
- **交互冲突约束**：座位 `onClick` 已是出牌目标选择语义（`sg-seat--clickable`）——标注入口须独立控件（角标 / 小图标 + `stopPropagation`），不可劫持座位点击

## Acceptance Criteria（草案，实现批细化）

- [ ] AC-1: 身份模式下可对其他玩家标注四身份之一并可清除；标注徽标与官方真身徽标（F015）视觉可区分
- [ ] AC-2: 被标注者阵亡后，官方真身徽标替代本人标注呈现（真身优先）
- [ ] AC-3: 标注仅本人可见（不广播 / 不入协议载荷）；1v1 / KOF 模式不呈现标注入口
- [ ] AC-4: 标注入口不劫持座位目标选择（出牌选目标路径零回归）
- [ ] AC-5: 标注不影响对局权威面（引擎 / 服务器零 diff）

## Dependencies

- F015 阵亡亮身份（真身徽标 + identity 投影）——已交付
- F008 mode 门禁体系（`identityGate` 派生链）——已交付
- 纯 client 面

## Risk

- 与座位点击（出牌目标选择）交互冲突——独立控件 + `stopPropagation` 隔离
- 标注状态作用域：单局内存（刷新 / 重连丢失）vs localStorage——实现批定案（本地持久化不引入新泄露面，需考虑换局清理）
- 视觉歧义：本人标注与官方真身样式过近可能误导——样式规格需实现批 + reviewer 把关

## Open Questions

- 标注入口形态（座位角标按钮 / 悬停菜单 / 长按）
- 标注持久化范围（单局 / 本地跨局；键 = 玩家 ID 稳定性）
- 真身已可见者（主公）与自己座位：入口隐藏 vs 置灰

## 实现记录（2026-09-16，红先绿后）

- **OQ 定案**：
  - **入口形态**=座位 status 块角标按钮「标」（`sg-seat__anno-btn`）→ 内联菜单（`IdentityAnnotationMenu` 独立组件：主公/忠臣/反贼/内奸+清除，当前值高亮）；**stopPropagation 包裹层**（`sg-seat__anno-wrap`）隔离座位 onClick 目标选择语义（AC-4）——一处包裹层拦截覆盖按钮+菜单全部子元素
  - **持久化范围**=v1 单局内存（GameBoard `useState<Record<playerId,label>>`），GameBoard 卸载=换局自动清——零泄露面零 stale 键；刷新/重连丢失为 v1 已知限制（入目验面）；localStorage v2 待稳定局标识键（client 现无 roomId 直达）另批，不混入本批
  - **主公/自己入口**=隐藏：入口门纯函数第四轴 `!formatIdentityLabel(identity)`——存活者身份词可出=权威蒙版放行位（仅主公），真身已可见标注无意义；自己座位第二轴排除
- **门禁单源**：`shouldShowAnnoEntry` 纯函数（身份局门禁 × 非自己 × 存活 × 真身不可见）——渲染条件与纯函数钉同源
- **真身替代实现**：标注徽标条件 `!isDead && annotation` 与 F015 官方徽标条件（`isDead`）互补——阵亡瞬间标注消失、真身徽标呈现，结构性不双显（AC-2）
- **红先绿后**：`identityAnnotation.test.tsx` 九钉（入口门纯函数四轴/标注徽标+入口渲染/真身替代/入口渲染门禁三面/菜单四身份+清除+高亮/缺省零渲染）——实现前红（模块缺失）→ 9/9 绿；全仓 1300 绿（1288+9+3）+四包 typecheck 零错
- **突变确证×2**：①真身替代条件砍（`!isDead &&`→恒真）→恰真身替代钉红；②入口门砍（`shouldShowAnnoEntry(...)`→`true`）→恰入口门禁渲染钉红——检测器双在案，树已还原
- **不可测面申报**：stopPropagation（DOM 事件）/菜单开合交互/视觉可区分（AC-1 样式本体）——jsdom 无事件与布局引擎，承担面=代码审（包裹层一处拦截）+ operator 目验（标注入口弹出/选择/清除/不触发目标选择；徽标虚线+猜·前缀与官方实线徽标区分）
- engine/server/协议零 diff（numstat 申报待 reviewer 亲核）；App.tsx 零改动（annotations 态在 GameBoard 内部）
