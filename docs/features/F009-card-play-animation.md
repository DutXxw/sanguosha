---
feature_ids: [F009]
related_features: [F007, F008]
topics: [client-ux, animation, 出牌动画]
doc_kind: spec
created: 2026-09-05
---

# F009: 出牌动画特性（BACKLOG 体验优化⑩）

> Status: spec 放行（管家跨族审 2026-09-05，含通道事实修正；宪宪_review 恢复后补签） | Owner: 布偶猫/宪宪_研发（glm-5.3-flash）

## Why

operator 2026-09-05 02:23 诉求（⑩）：「任何玩家出牌的时候,搞一个类似三国杀online里的动画吧,牌从玩家武将挪到屏幕正中间,并搞一个类似箭头的特效,说明一下是谁出的牌,指向谁」。operator 明示「工作量可能比较大,可以排一个特性,有时间再做」——2026-09-05 04:36 operator「继续」指示时管道已清零（技能三连报+⑨ 全链放行），本 spec 即 ⑩ 立项产物。

现状：出牌只有右侧日志一行（🃏 X 使用 Y → Z），对局画面无空间感——AI 与人类的出牌行为在视觉上不可区分，多目标牌（南蛮/万箭/杀）打向谁需自行读日志对位。

## What

出牌事件驱动的非阻塞动画层（纯 client 呈现，规则引擎零改动）：

- **C1 牌面位移**：`game:cardUsed` 事件触发——牌面元素从出牌者座位位置位移至对局区中央（CSS transform 过渡）
- **C2 中央展示**：牌名 + 出牌者武将名（`resolvePlayerLabel` 单源，⑥批3 同款 registry 解析），驻留短暂时间后消散
- **C3 箭头特效**：出牌者座位 → 各目标座位（`targetIds` 多目标多箭头）；无目标牌（如无中生有等待定牌、装备牌）不渲染箭头
- **C4 事件源单源**：消费既有 `game:cardUsed` 事件（离线 poll `ev.event==='game:cardUsed'` / 在线 socket `socket.on('game:cardUsed')` 同名双通道），零新增协议、零引擎行为改动

**通道事实（2026-09-05 管家 review 修正，author 四点亲验在案）**：`cardUsed` wire 形状**双通道一致含 `targetIds`**——engine `CardEffectResolver` L137 emit 即带 `targetIds`（git 历史自初始 commit 从未裁剪），server 两侧（OfflineGameMode L421 / GameRoom L585）`event.data` 原样透传零裁剪。早期「离线 payload 无 targetIds」认知系**测试夹具窄对象假设 + client 类型断言收窄**（App.tsx 离线 cast `{source?, cardName?}`——TS 断言不删运行时字段）叠加所致，非 wire 实证。例外：`SkillResolver` 濒死求桃/技能特效路径 L421 emit 单数 `target` 无 `targetIds`——非出牌主路径，该路径不渲染箭头（C1/C2 中央展示照常）。

## Acceptance Criteria

- [ ] AC-1: 任意玩家（人类/AI）出牌，双通道均触发中央动画展示（牌名+出牌者武将名）
- [ ] AC-2: 携带 `targetIds` 的出牌渲染出牌者→各目标箭头（**双通道均可达**——wire 字段早已存在，见通道事实修正）；无目标牌不渲染
- [ ] AC-3: 动画非阻塞——不遮挡/不禁用响应窗与出牌操作（prompt 交互永远优先）；快速连发事件**排队串行**不叠影不丢事件
- [ ] AC-4: 动画指令核为纯函数（事件流→指令队列：入队/串行/过期丢弃规则），红先绿后；挂载面 renderToString 渲染契约（零 jsdom 家规）
- [ ] AC-5: `prefers-reduced-motion` 降级为无过渡瞬显（信息不丢）

## Batches

- **批1（动画基建）**：指令队列纯函数 + 中央展示挂载 + AC-1/3/4/5（离线通道即全量可达——C1/C2 不依赖 targetIds）
- **批2（箭头，纯 client）**：C3 渲染（座位 DOM 位置锚点）+ 离线消费 cast 放宽（client 一行）+ AC-2 + operator 目验收口（OQ3 修正后**零 engine/server 改动**，批2 收窄）

## Dependencies

- **⑨ 环形排布（已放行 `cbdf8f6`+`adfd2e9`）**：座位位置锚点的前提——箭头起终点取座位元素视口位置；⑨ 槽位语义（self 锚底）与动画空间感直接咬合

## Risk

| 风险 | 对策 |
|---|---|
| 高频连发（AOE/摸牌阶段多事件）动画积压 | 指令队列串行 + 过期丢弃（动画未播完的新同类事件可替换,日志面信息保真不依赖动画层） |
| 座位 DOM 定位 × scroll 容器（`.sg-game__stage` overflow:auto）坐标漂移 | 用 `getBoundingClientRect`（视口坐标,滚动安全）非静态槽位推算;OQ1 备选 |
| 动画层遮挡 prompt 交互 | 展示层 `pointer-events:none` + 中央驻留区避让响应窗（z-index 低于 overlay 系） |
| AI 连续出牌观感（多个半秒动画拖节奏） | OQ2 节律裁决;`prefers-reduced-motion` 与未来「动画开关」留口 |

## Open Questions

- **OQ1 锚点实现**：`getBoundingClientRect`（滚动安全）vs ⑨ 槽位名静态反推——**已定案 getBoundingClientRect（管家 2026-09-05：槽位静态反推在 scroll 容器下漂移风险真实）**
- **OQ2 节律**：单张 ~600ms + 连发 200ms 紧缩起播——**已定案为合理起点（管家 2026-09-05），AI 连发观感 operator 目验定**
- **OQ3 离线 `targetIds`（已定案 2026-09-05 管家 review，前提修正）**：wire 字段双通道早已存在（见通道事实）——**engine 零改动，client 离线消费 cast 放宽（补 `targetIds?` 一行）即达 C3 双通道**；原「engine 事件构造补可选字段」方案作废
- **OQ4 范围边界**：本特性只做「使用牌」动画（⑩ 诉求原话）；响应窗出闪/无懈的交互动画不在本特性（响应窗已有专面板,叠加动画反扰交互）——**已定案同意边界（管家 2026-09-05）**
