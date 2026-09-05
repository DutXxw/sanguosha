---
feature_ids: [F013]
related_features: [F009, F011, F012]
topics: [client, server, 摸牌, 动画, drawAfter, 信息脱敏]
doc_kind: spec
created: 2026-09-05
---

# F013: 摸牌动画（观察区 ⑭ 立项）

> Status: **批A+批B 已落地待审 2026-09-05**——spec 放行（管家 001797,侦察 9/9 实锤+O-1 口径补全已落）后单批交付:批A `3f23a6b`（两通道 emit 单层脱敏 {player,count}+泄漏护栏双轴测试,server 169 绿）+ 批B `0c3a797`（drawAnimation 单槽纯函数+DrawAnimationLayer 牌背飞行+App 双点接线+CSS 错峰/reduced-motion,client 145 绿）;全仓 **825 绿**（engine 511/server 169/client 145）+四包 typecheck 零错+build 过 | Owner: 布偶猫/宪宪_研发（glm-5.3-flash）

## Why

operator 三条动画诉求的第三条（F009 出牌 / F011 判定 / 本条摸牌）,同族呈现反馈面。形态定性（管家登记口径）：**移动呈现非揭示呈现**——方向=外部→手牌（与出牌对称反转）,牌面暗着=背面朝上不揭示（与 F011 判定翻牌之揭示形态相对）。

侦察（F011 教训:事件锚先验上 wire,不能靠猜）发现摸牌事件**已在 wire** 但载荷形状有两处既有缺陷：

1. **信息泄漏面（在线）**：GameRoom L596 `emitToRoom('game:draw', event.data)` 原样广播 `{player, cards}`——cards=完整牌面对象（id/suit/number/name）。身份局（identity-5/8）每个玩家的 client 都收到全场摸牌牌面=作弊向量（现状无人利用只因 client 仅消费日志;对比 F010 收官时修掉的 game:state 身份全量下发作弊洞,同族问题第二处）。
2. **摸牌日志恒 1 张 bug**：wire 载荷无 count 字段,client `formatDrawLog` 读 `d.count ?? 1`（logPresentation L215-222）→ 摸 2 张也显示「摸了 1 张牌」。offline poll（App L276）与 online handleDraw（App L408）同病。

动画本体只需要 `{player, count}`（牌背飞行不消费牌面）——批A server 侧脱敏改形**一举三得**：堵泄漏 + 修日志 + 供动画。

## 基建现状（author 2026-09-05 侦察,spec 前提）

| 面 | 现状 | ⑭ 挂点 |
|---|---|---|
| 引擎事件锚 | `drawCards` 单点原语（Game.ts L438）emit `drawAfter {player, cards}`（L445）;全部摸牌路径收口：开局发牌 L247/251、摸牌阶段 L357/412/433、击杀奖励 L697、KOF 换将 L749 | 事件锚现成,**引擎零改动** |
| wire（offline） | OfflineGameMode L449 `bus.on('drawAfter') → emitToHuman('game:draw', event.data)` 原样透传 | 批A 改形点 |
| wire（online） | GameRoom L596 `bus.on('drawAfter') → emitToRoom('game:draw', event.data)` 原样广播（泄漏面本尊） | 批A 改形点 |
| 引擎内部消费 | 技能链（遗计/好施等）经 engine 层 triggerSkills 直接吃 `event.data.cards`——不经 server emit 面 | 批A 脱敏零波及的结构保证 |
| client 消费 | 双点：offline poll App L275 / online handleDraw L408 → `formatDrawLog` 仅日志;cast 已是 `{player?, count?}` 形状 | 批B 动画入队双接线点（F009 handleCardUsed / F011 enqueueJudge 双点先例） |
| 动画基建 | F009 `cardAnimation.ts` 队列+CardAnimationLayer（座位→中央）;F011 `judgeAnimation.ts` 单槽+JudgeAnimationLayer（中央翻牌）;PlayerSeat 根节点 `data-player-id`（F009 批1 OQ1）在案 | 批B 独立层复用锚点与挂载惯例（三动画层同区挂载） |
| 牌背样式 | `sg-card-back` 在案（PlayerSeat L144 对手手牌渲染） | 批B 飞行牌背视觉复用 |
| 牌堆 DOM 锚 | **不存在**（grep sg-deck/cardPile/牌堆 零命中,管家登记同观察） | 动画起点=视口中央固定点（与 F009 中央展示同位=视觉上「从牌堆来」成立;真牌堆视觉元素超范围 v1 不做） |
| 测试覆盖 | game:draw 载荷形状**零测试钉**（两包 grep 零命中） | 批A 红先绿后新钉：形状+泄漏护栏双断言 |

## What（两批：server 一处 + client 一组）

**批A server wire 脱敏**：两通道 `game:draw` 载荷 `{player, cards}` → `{player, count: cards.length}`。

- 脱敏点=server emit 单层（OfflineGameMode L449 / GameRoom L596 各一行）,两模式同构（家规）。引擎 drawAfter 的 cards 字段不动（引擎内部技能消费不受 server emit 面影响）。
- 泄漏面关闭：身份局其他玩家 client 不再收到任何牌面;摸牌者本人的牌面本就由 game:state 手牌区权威呈现,零信息损失。**offline 同族面对称关闭**（管家 001797 观察 O-1 口径补全）：OfflineGameMode L449 系无条件 `emitToHuman`——AI 摸牌完整牌面同样到达人类 client（单机语境危害低,operator 本可读代码,但同形泄漏面）;批A 双通道脱敏恰好对称覆盖此面,防「在线修了 offline 留着」的复用视线误导。
- formatDrawLog 消费端**零改动**：count 真值到达即修恒 1 bug（AC-2）。
- 红先绿后：新 wire 测试钉形状（count===cards.length）+ 泄漏护栏断言（载荷**不含 cards 字段**）,offline/online 双轴。

**批B client 摸牌动画**：独立 `drawAnimation.ts` 纯函数 + `DrawAnimationLayer`（F011 同族独立层,不混 F009 队列——形态不同:牌背中央→座位单向飞行,无箭头无翻牌）。

- 入队纯函数单槽（F011 同款 seq 单调递增驱动 remount / 覆盖语义 / 缺字段恒等返回防御）——OQ1。
- 视觉：1..N 张牌背（sg-card-back 视觉族）自视口中央 → 目标座位中心（data-player-id 锚 + getBoundingClientRect 实测,F009 measureSeatCenterOffset 同族）;count>1 错峰起飞（OQ4）;全程 face-down——operator 原话「牌面是暗着的」,**含自己摸牌**（自己摸的牌面由手牌区呈现,动画纯装饰无信息职责）。
- 接线：双通道各自入队同一纯函数（F009/F011 双点先例,漏一点=该通道零动画）;回菜单复位（F009 O1 同款）;挂载层与 CardAnimationLayer/JudgeAnimationLayer 同区。
- CSS：`@keyframes` 飞行（translate 起点→终点）+ reduced-motion @media 降级瞬显（AC-5 同族,信息不丢=日志面保真）;z-index 见 OQ3。

## OQ（带推荐）

1. **OQ1 单槽 vs 队列**——推荐**单槽**（F011 同族）：摸牌事件粒度=每次 drawCards 调用一个事件（摸牌阶段 2 张=1 个 count=2 事件）,短窗重叠罕见;挤占时后到优先（最新摸牌最相关）,日志面信息保真不依赖动画层。开局发牌 4-5 连发只显最后一个（并入 OQ2 裁定）。
2. **OQ2 开局发牌是否动画**——开局 L247/251 摸 4 亦走 drawAfter,连发 2-5 个事件（每人一个）。推荐 **v1 不特判**：单槽自然只显最后一个,观感=「发牌收尾一闪」;若 operator 目验觉得吵,v2 加静默窗（game:start 后 X ms 内不入队）——两案成本都近零,留门。
3. **OQ3 z-index 层级**——出牌层 50 / 判定层 55。摸牌与出牌可同瞬发生（摸牌阶段结束后紧接出牌,但动画窗 1s 内重叠面窄）。推荐 **50 同层,后到覆盖**（F009 单槽同款语义,同层 DOM 后挂者在上）;CSS 变量可调,operator 目验定案。
4. **OQ4 count>1 呈现**——推荐**错峰飞行**（N 张牌背 150ms 间隔先后起飞,同达座位,CSS animation-delay 实现零 JS 计时器）,比「一张牌背+N 标注」更贴「从牌堆摸到手牌」直觉。

## Risk

| 风险 | 处置 |
|---|---|
| 触发面广（开局/击杀奖励/换将均走 drawCards→动画） | 语义正确（都是真摸牌,官方摸牌皆有呈现价值）;开局面 OQ2 单列裁定 |
| 技能摸牌（遗计/制衡/无中生有）也会动画 | 同上语义正确;频度低,单槽吸收 |
| 两通道 payload 改形波及面 | 零既有测试钉旧形（grep 实证）;client 消费面唯一（formatDrawLog）,cast `{player?, count?}` 与新形零改动吻合 |
| 三动画层同瞬重叠（摸牌+出牌+判定） | 独立层各管各的（F009/F011 先例互不干扰）,z-index 层叠定序 OQ3,operator 目验终审 |
| 测试对「动画到没到」的可验性 | F011 同款纯函数+SSR 渲染契约层全覆盖（enqueue 语义+DOM data 属性+座位坐标透传）,接线保真=review 亲验+实机目验（AC 措辞照 001753 校准口径,不再声称「缺一即测试红」） |

## AC

- AC-1 ✅ 两通道 `game:draw` 载荷=`{player, count}` 且**不含 cards 字段**（泄漏面关闭,护栏测试钉死;offline/online 双轴——`f013-draw-sanitize.test.ts` 2 用例,夹具钉开局发牌 4 张/KOF 首回合摸 1 事实）
- AC-2 ✅ 摸牌日志显示真实张数（count 真值到达,formatDrawLog 既有钉 logPresentation.test L168-169 承接——零改动闭环）
- AC-3 ✅ 摸牌时牌背自视口中央飞向对应玩家座位（measureSeatCenterOffset 复用,data-draw-player 契约）,全程 face-down 不泄漏牌面（含自己摸牌——渲染契约钉 sg-card-back 零牌面节点;飞行实机面随 operator 目验）
- AC-4 ✅ count>1 错峰呈现（animation-delay 150ms 零 JS 计时器,渲染契约钉 delay 内联）
- AC-5 ✅ reduced-motion 降级瞬显（CSS @media:无飞行过渡,牌背瞬现目标座位驻留,信息不丢=日志面保真）
- AC-6 ✅ 双通道各自接线调同一 enqueue 纯函数（App offline poll/online handleDraw 双点,接线保真=review 亲验+实机目验）
- AC-7 ✅ 回菜单复位（handleBackToMenu setDrawAnim(empty),三动画层复位惯例齐）

## 批次与验证

批A（server 2 文件各 1 行 + wire 测试新钉）红先绿后 → 批B client（纯函数+Layer+双点接线+CSS+契约测试）红先绿后 → 全仓回归 + 四包 typecheck + build。呈现类收官=operator 目验（F009/F011/F012 同族）,目验清单随收官报告附（摸 2 张错峰飞行/他人摸牌暗面/开局收尾一闪/reduced-motion 降级）。
