---
feature_ids: [F012]
related_features: [F009, F007]
topics: [client, server, 弃牌, 多选交互, discardPrompt]
doc_kind: spec
created: 2026-09-05
---

# F012: 弃牌阶段多选交互（观察区 ⑬ 立项）

> Status: **spec 放行（管家 001762，侦察 8/8 实锤）→ 批A+批B 已落地 2026-09-05**——引擎超选权威拒绝（OQ3 采纳管家更优解=引擎单点）+ offline 数量提示上 wire（B' 形态）+ client 多选全链；红先绿后 11 用例（引擎 1/server 2/client 8）；全仓 **812 绿**（engine 511/server 167/client 134）+四包 typecheck 零错+build 过 | Owner: 布偶猫/宪宪_研发（glm-5.3-flash）

## Why

operator 2026-09-05 07:14 点名（BACKLOG 观察区 ⑬）：「弃牌阶段应提示需要弃多少张牌，并且可以多选弃牌；客户端要对玩家的弃牌数做校验，不能选中比需要弃的数量多的牌」——三点诉求：①数量提示 ②多选弃牌 ③超选上限校验。

管家 07:14 三面取证 + 本程侦察（2026-09-05）确认一处比 operator 感知更深的缺口：**offline 模式数量提示是零呈现**（见基建现状表第 4 行）。

## 基建现状（author 2026-09-05 侦察，spec 前提）

| 面 | 现状 | ⑬ 挂点 |
|---|---|---|
| req 计算单源 | engine `Game.getDiscardRequirement(playerId)`（core/Game.ts L288） | server 消费，client 不重算（P4；AC-4） |
| 引擎数量校验 | `playerDiscard`（L487）门禁三轴（running/相位/当前行动者）后 `discardCards`——**无数量校验**（超选会被全弃；欠选不推进） | client 超选门禁=诉求③正主；server 权威校验见 OQ3 |
| online 弃牌窗 | GameRoom phaseStart（L561-581）：req>0 合成 discardPrompt{minCards=maxCards=req, timeout:30} → `askForResponse` → `game:prompt` → client promptQueue → GameBoard 默认 prompt 条（L61-86，纯文案无交互联动）；req=0 自动移交（体验优化①） | 文案已有，缺交互联动 |
| **offline 缺口** | OfflineGameMode phaseStart（L412-419）**仅做 req=0 autoEnd，req>0 不合成 prompt**——数量提示零呈现（pass 被拒 L323，但玩家不知道要弃几张） | 批A 补齐；修法先例=judgeAfter「与 GameRoom 在线通道同构」（L441-446 注记在案） |
| offline discard 响应面 | case 'discard'（L240-254）直走 `playerDiscard`+`autoEndDiscardIfSettled`，**不经 responseProvider**（与 GameRoom case 'discard' L280-293 现状同构） | 提示形态选型见 OQ1 |
| client 弃牌操作 | GameToolbar `canDiscard`/`onDiscard`（App L1019/1029）→ `handleDiscard`（L851-859）单值 selectedCardId 发 `[selectedCardId]` | 批B 扩多选 |
| 多选先例 | 制衡 skillCostCardIds toggle 通道（toggleSkillCostCard/clearSkillCostCards + HandArea `skillCost` prop → Card 高亮） | 形态复用，专用 state 隔离（AC-5） |
| req=0 兼容 | 两模式 req=0 免窗自动移交（GameRoom L577-580 / OfflineGameMode L416-418） | 多选态须兼容无窗无按钮 |

## 方案（What）

**server 一处 + client 一组合一批次交付**（互锁：client req 消费依赖批A offline prompt 到达）。

### 批A · server：offline 数量提示补齐（+ 权威超选校验）

1. OfflineGameMode phaseStart：req>0 时合成 discardPrompt（message/minCards/maxCards/timeout 形状同 GameRoom L564-570）→ `emitToHuman('game:prompt', ...)`。**提示语义（OQ1 B' 形态），不挂 askForResponse**——offline case 'discard' 不经 provider（与在线现状同构），挂窗则 pending 只能靠 30s 超时兜底=假生命周期
2. AI 回合天然隔离：`emitToHuman` 定向 human + AI 弃牌由 OfflineAIPlayer.discardPhase 自行推进（L383 注记在案）
3. OQ3（推荐做）：两模式 case 'discard' 加 `cardIds.length > req 拒绝`（req 现查 getDiscardRequirement）——server 权威超选防线（client 门禁对绕过 UI 的恶意客户端无效）；欠选不拒（推进靠既有 autoEnd 门禁）
4. req=0 路径零触碰（体验优化①保持）

### 批B · client：多选弃牌全链

1. store 增专用 `discardSelection: string[]` + toggle/clear——**不混用** selectedCardId（出牌单选）/skillCostCardIds（技能 cost 多选），三语义隔离
2. handleCardClick 顶部 `isMyDiscardPhase && req>0` 分支 → toggle 弃牌多选；**req 恒取 `promptQueue[0]`（type='discard'）的 minCards**——批A 落地后两模式同源（AC-4 单源）
3. 超选门禁：toggle 时 length≥req 拒绝并提示（诉求③）
4. GameToolbar：`canDiscard` = 选中数===req（欠选防误提交）；按钮文案「弃牌 (X/N)」
5. handleDiscard 发 `cardIds: discardSelection`（一次多张，引擎 discardCards 原生支持），成功即 clear
6. 清窗：discard 成功（game:actionResult）或离开弃牌阶段时 dequeue discard 型 prompt（批A prompt 的 client 生命周期收口）
7. 高亮复用 Card 既有选中形态（OQ2）

## AC

- [x] **AC-1** offline req>0 进入弃牌阶段呈现「需要弃 N 张」（prompt 条）；req=0 自动移交零回归（f012-discard-prompt.test 2 用例：req>0 合成+形状 / req=0 零 prompt 护栏）
- [x] **AC-2** 弃牌阶段多选点牌 toggle 高亮，确认一次提交 N 张（discardSelection 纯函数 + App handleDiscard 数组提交；接线保真=review 亲验+实机目验，F011 AC-5 校准同款）
- [x] **AC-3** 已选满后再点被拒+提示；确认按钮仅 ===N 可用（纯函数超选门禁 toBe 引用恒等钉死 + **引擎 playerDiscard 超选权威拒绝**——OQ3 落点采纳管家 001762 更优解=引擎单点，两模式 case failed 路径现成继承）
- [x] **AC-4** client req 单源 promptQueue，不本地重算规则（discardReq 派生）；取不到=0 降级态多选不激活、保留旧单选路径（零硬依赖）
- [x] **AC-5** online 既有链路零回归；制衡等多选场景零波及（专用 discardSelection state 隔离；全仓 812 绿 = 基线 801 + 11 全新用例）
- [x] **AC-6** 红先绿后 11 用例：引擎超选全拒/恰好 req 双面（operator-bugfix 补 1）+ server offline prompt 双面（新文件 2）+ client 纯函数 6 + GameToolbar 契约 2；清窗=离相 effect（phase 离开 discard 时 dequeue discard 型 prompt，幂等）

## OQ

| # | 问题 | author 推荐 |
|---|---|---|
| OQ1 | 提示形态：B' 裸 emit 提示条 vs A 真响应窗（askForResponse + 工具栏/响应窗双路径合一） | **B'**——弃牌窗本质是操作提示非阻塞响应窗；A 需两路径合一（online 现状 provider 弃牌窗 client 从不走、挂 30s 超时是既有噪音），两路径合一超出 ⑬ 范围，留观察 |
| OQ2 | 多选高亮：复用 skillCost 同款 vs 独立配色 | v1 复用同款（CSS 变量可调） |
| OQ3 | server 权威超选校验（两模式 case 'discard'） | **批A 顺手加**（各 +4 行）——server 是权威防线，成本极低；若认为超范围可砍至 v2 |
| OQ4 | prompt 条加「已选 X/N」联动 | v1 不做，工具栏按钮文案承载（GameBoard 通用渲染不动） |

## Batches

- **批A+批B 单批交付 ✅（author 2026-09-05）**：引擎 `playerDiscard` 超选权威拒绝（OQ3 引擎单点，req 现查同文件单源；欠选不拒=部分弃既有语义）→ OfflineGameMode phaseStart req>0 合成 discardPrompt 裸 emit（B' 形态，仅人类回合，形状同 GameRoom L564-570）→ client `discardSelection.ts` 纯函数（toggle 门禁/确认门禁/进度文案）→ store `discardSelection`+`setDiscardSelection`（三语义隔离）→ App 六处接线（discardReq 派生/handleCardClick 弃牌分支/handleDiscard 双路径/Toolbar 双 prop/离相清窗 effect/订阅）→ GameBoard→PlayerSeat→HandArea 穿线（Card 复用 selected 高亮，OQ2）。红相：引擎超选红+server promptEv undefined 红+client resolve 红 → 全绿；全仓 **812 绿**（engine 511/server 167/client 134）+四包 typecheck 零错+client build 过。

## Risk

- discard prompt 占 promptQueue[0] 期间若其他窗入队会顶位显示错序——弃牌阶段 human 无其他合法窗（不能出牌/主动技），实际面窄；批B 清窗逻辑收敛暴露面
- offline 双臂并发：B' 不挂 provider，无 .then 双臂；autoEnd 仍由 case 'discard' 触发（现状不变）
- 「过」按钮在弃牌阶段语义不变（req>0 被 server 拒绝，现状保持）
