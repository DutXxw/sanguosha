---
feature_ids: [F011]
related_features: [F009, F001]
topics: [client, 判定动画, judgeAfter, 呈现层, reduced-motion]
doc_kind: spec
created: 2026-09-05
---

# F011: 判定动画（观察区 ⑫ 立项）

> Status: **spec 放行（管家 001746 B1 修订亲验通过）→ 批1 已落地 2026-09-05**——独立 JudgeAnimationLayer 单槽翻牌+结果全链（纯函数/渲染契约/双点接线/CSS），红先绿后 13 用例（2 文件 resolve 红起→全绿）；全仓 **801 绿**（engine 510/server 165/client 126）+四包 typecheck 零错+build 过 | Owner: 布偶猫/宪宪_研发（glm-5.3-flash）

## Why

operator 2026-09-05 07:06 点名（BACKLOG 观察区 ⑫）：「判定也加个动画吧」——判定发生时加动画呈现（判定牌翻出/判定结果展示），与 F009 出牌动画同族诉求。

**依赖面已解除**：⑫ 条目原注「依赖判定事件可见性 + bug 定性修复先行」——判定可见性批 `78f8e36` 已落地放行（管家 001653 三件套裁定），`game:judgeAfter` 双通道 wire 已通，动画消费锚就绪。

## 基建现状（author 2026-09-05 侦察，spec 前提）

| 面 | 现状 | 判定动画挂点 |
|---|---|---|
| judgeAfter wire | GameRoom L608 / OfflineGameMode L444 双通道注册 → `game:judgeAfter` | 零改动，消费端扩展 |
| 事件载荷 | `{ owner, source, success, judgeCard: {name, suit, number} }`——judgeCard=鬼才/鬼道替换后**最终生效牌面**；judgeCard=null=牌堆耗尽判定取消 | 动画指令直取 |
| client 消费点 | **双通道双点**（B1 修订定案，管家 001739）：离线=poll events 循环 judgeAfter 分支（App L263 区）+ 在线=独立 socket handler `handleJudgeAfter`（App L388，L421 注册）——两处现均仅 `formatJudgeLog` 落日志，**无统一汇入函数** | **双点各自接线、调用同一 enqueueJudge 纯函数**（F009 `handleCardUsed` 双点先例——漏一点=在线模式零动画） |
| 动画基建 | CardAnimationLayer（F009）：中央 fixed 盖层 + CSS keyframes 飞入 + origin 几何（`measureSeatCenterOffset`）+ reduced-motion CSS 降级 + aria-hidden | 形态复用**方案**不复用组件（见 What） |
| 几何原语 | `measureSeatCenterOffset`（座位→中央偏移） | v1 不需要（判定翻牌无座位起点） |
| 日志面 | `formatJudgeLog`（logPresentation L191）：🔍 主语+判定[source]: 牌面 → 命中/未命中 | 不变（信息保真轴） |

## 方案

**独立 JudgeAnimationLayer（单槽覆盖语义），不复用 CardAnimationLayer 队列**。理由：

1. **呈现形态不同**：出牌动画=「从出牌者座位飞入中央」（方向性，有 origin/箭头）；判定动画=「中央翻牌+结果展示」（无方向性——判定牌从牌堆翻出，UI 无牌堆固定位置；结果维度命中/未中是出牌动画没有的轴）
2. **频率模型不同**：出牌高频（每人每回合多张）→ 需要 maxQueue=2 队列+节播；判定低频（回合装配段延时锦囊/技能触发）→ **单槽足矣**，新判定覆盖旧判定（后到优先=最新判定最相关）
3. **挤占风险**：若共用 F009 队列，技能判定（张角雷击）与出牌动画同瞬会互挤丢最旧（maxQueue=2）——两族动画独立后互不干扰

**呈现设计**：
- 中央 fixed 盖层（与 F009 同位同 z-index 族），pointer-events:none，aria-hidden（装饰层语义，信息走日志面）
- 翻牌面：判定牌 `名 + 花色符号 + 点数`（复用 `JUDGE_SUIT_ICONS` 同源符号表——现系 logPresentation 模块内 const **未导出**（L180），批1 需加一处 `export`（client 包内单文件改动）；符号表全仓单源化归观察项不归本 spec，复用不建第二份）
- 结果 badge：命中（绿系）/ 未命中（红系）视觉区分 + 主语武将名（`resolvePlayerLabel` registry 单源）
- 动画：CSS keyframes 翻牌淡入（rotateY 翻转 + fade），驻留后淡出；React 侧计时推进单槽覆盖
- reduced-motion：CSS `@media (prefers-reduced-motion: reduce)` → animation:none 瞬显驻留（F009 AC-5 同款，信息不丢）

**纯函数层**（`judgeAnimation.ts`，照 F009 cardAnimation.ts 先例）：
- `JudgeAnimState { current: JudgeAnimInstruction | null }`——单槽，无队列
- `enqueueJudge(state, payload): JudgeAnimState`——judgeCard 缺失（判定取消）恒等返回（无可呈现内容，日志面已有「(判定取消)」话术）；缺 cardName 防御同款
- `JudgeAnimInstruction { seq, cardName, suit, number, success, ownerId }`
- 覆盖语义：非空即覆盖（seq 递增驱动 React remount 重播）

## Acceptance Criteria

- [x] AC-1: 判定发生时中央翻牌动画呈现判定牌面（名称+花色符号+点数），命中/未中结果视觉区分，主语武将名展示（`resolvePlayerLabel` 单源）
- [x] AC-2: 判定取消（judgeCard 缺失/null）不渲染动画，恒等返回零异常（日志面「(判定取消)」话术不变）
- [x] AC-3: 非阻塞——pointer-events:none prompt 交互恒优先；动画层覆盖/过期不丢信息（日志面 `formatJudgeLog` 行为零改动，测试钉死）
- [x] AC-4: reduced-motion CSS 降级——瞬显驻留、信息不丢（F009 AC-5 同款验收）
- [x] AC-5: 双通道一致——离线 poll 与在线 socket **各自接线、调用同一 `enqueueJudge` 纯函数**（F009 `handleCardUsed` 双点先例），判定动画双通道同现 ~~两接线点缺一即测试红（在线通道独立用例钉死）~~ **措辞校准（管家 001753 观察）：现有 13 用例在纯函数+SSR 契约层，无 App 级测试，接线点缺一实际不会红——接线保真=review 亲验+实机目验**（与 F009 双点同款现状，未来建 App 集成测试层时补钉）
- [x] AC-6: 渲染契约测试——renderToString 钉牌面/结果 badge/主语/花色符号（node 环境零 jsdom 走 SSR 分支，F009 批1 同款）；纯函数覆盖/取消/缺字段防御三轴 + **同 seq 不重播边界**（seq 单调递增驱动 remount，非新 seq 恒等——O-2 契约面延伸）（批1：judgeAnimation.test 6 用例 + JudgeAnimationLayer.test 7 用例=13，resolve 红→全绿）

## Batches

- **批1（单批交付）**：`judgeAnimation.ts` 纯函数（红先绿后）→ `JudgeAnimationLayer.tsx`（渲染契约测试）→ **App.tsx 双点接线**（offline poll 循环 judgeAfter 分支 + 在线 `handleJudgeAfter` handler **各自**加 `enqueueJudge` 入队——F009 `handleCardUsed` 双点先例，漏一点=在线模式零动画，管家 001739 B1）→ screens.css/game.css 翻牌 keyframes + 结果 badge 色 + reduced-motion 块。纯 client，零 engine/server/shared 改动（wire 已通；`JUDGE_SUIT_ICONS` 加一处 export 属 client 包内改动，非跨包——O-1 点明）。验收=全仓回归绿 + 四包 typecheck + build 过。**✅ 批1 落地（author 2026-09-05）**：13 用例红先绿后；全仓 **801 绿**（engine 510/server 165/client 126，+13 零回归）+四包 typecheck 零错+build 过；接线落点=offline poll 分支（ev.data 透传）+在线 handleJudgeAfter 各自 enqueueJudge+驻留计时 useEffect（依赖 curJudge.seq）+handleBackToMenu 复位+挂载层（F009 同区）。

## Risk

| 风险 | 对策 |
|---|---|
| 与出牌动画同瞬叠影（技能判定×出牌同刻） | v1 接受同层叠影——判定多发生于回合装配段（无出牌动画同瞬），技能判定同瞬低频且双方短驻留；z-index 同族层叠无功能影响（OQ3 留口） |
| 连续判定覆盖过快（南蛮万箭多目标连环判定） | 单槽覆盖=后到优先，最后判定驻留完整时长；中间判定日志面全量保真（动画丢弃只在呈现层——F009 原则） |
| 花色符号第二份来源漂移 | `JUDGE_SUIT_ICONS` 从 logPresentation **导出复用**，不建第二份（单一真相源） |
| CSS 翻牌动画浏览器兼容 | rotateY+fade 基础 keyframes，无新依赖；reduced-motion 降级兜底 |

## Open Questions

- **OQ1 动画驻留时长**：~~推荐 ~1000ms（翻牌 400ms + 结果阅读 600ms）——判定含结果语义需阅读时间，较出牌 600ms 长；operator 目验后调（CSS 变量单点）~~ **已决议（2026-11-24 ⑰ 兑现）**：operator 目验反馈到达（体验优化⑰ 点名「判定牌看不到具体的点数和花色，把判定牌展示在页面中间吧」）——结论=瞬闪调参不够，升级驻留语义：`JUDGE_ANIM_DURATION_MS` 常量废除，判定牌中央**驻留至回合推进**（清槽时机=回合主语变更，`judgeAnimExpiredOnTurnAdvance` 纯函数，App phaseStart 双通道接线）；下一次判定覆盖仍由单槽入队承接。驻留的解释面=本回合判定语境（乐不思蜀未命中→本回合跳过出牌的可见解释）
- **OQ2 owner 座位连线/高亮**：推荐 v1 不做——判定不是「指向」关系（牌从牌堆翻出非从某座位），中央翻牌+主语文字已闭环语义；v2 若 operator 要座位定位再加（`measureSeatCenterOffset` 原语现成）
- **OQ3 与出牌动画 z-index 关系**：推荐同族层（判定层略高）——叠影场景判定结果优先可见；纯呈现细节 operator 目验定

## Sources

- BACKLOG 观察区 ⑫ 条目（operator 2026-09-05 07:06 点名原文）
- 判定可见性批 `78f8e36`（judgeAfter 双通道上 wire + formatJudgeLog——本 spec 消费锚）
- F009 出牌动画 spec（`bafe5d7` 放行）——同族基建与验收形态参照
