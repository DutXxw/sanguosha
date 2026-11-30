---
feature_ids: [F049]
topics: [ai, nullify, response-window, faction-aware]
doc_kind: spec
created: 2026-11-30
---

# F049: AI 无懈可击策略——阵营感知响应窗开闸

> **Status**: **spec v1 立项·送审中**（2026-11-30，co-creator「继续开发」排期 signal + F001 审计注册排队项）｜ Owner: @宪宪_研发 ｜ 立项: co-creator 000180「继续开发」+ [F001 审计 §排队项「AI 无懈策略（智能自救/反制）」](F001-rules-audit.md) + L152「AI v1 维持 pass」留痕

## Why

- **真相源排队项**：F001 审计 L176 注册「AI 无懈策略（智能自救/反制，F004 线观察）」；L152 显式声明「`AutoResponseProvider` 对 nullify 恒答 none——**AI v1 维持 pass**」。本批 = v1→v2 兑现（F048 在线轴同款留痕工作块兑现模式）。
- **阵营感知 AI 家族收尾面**：F046 批3（OQ-C 激将/护驾代出窗+发动窗开闸）→ F047（faction play 出牌立场轴）→ F048（观星 v3 阵营感知留顶）——响应窗家族最后一个「AI 永不使用」面即无懈可击。
- **三通道恒 never-nullify 实证**（2026-11-30 侦察，全部亲读）：
  1. `AIResponseProvider.chooseResponse`（engine/ai）：无懈窗走 `typeToCardName('nullify')` → 找名为 `'nullify'` 的手牌——**真牌名是无懈可击，永不匹配**，恒落 none；
  2. `AutoResponseProvider`（ResponseManager 内嵌兜底通道 L97-98）：`types.includes('nullify')` → **显式 `return none`**；
  3. `OfflineAIProvider`（engine/ai）：与 AIResponseProvider 同构、同样缺无懈分支。
- **玩家可感缺口**：AI 手中无懈成死牌（手牌价值评估仍记 6/2 双处=留存不死但永不用）；operator 的无中生有/五谷丰登/乐不思蜀对 AI 零反制；身份局 AI 队友不保护主公/同伙。

## 机制面盘点（侦察实证 2026-11-30）

- **无懈窗单点**：`checkNullify(source, targets, opts?)`（CardEffectResolver L278-323）是全引擎唯一无懈询问循环——主动锦囊窗（skipPlayerId 缺省=source.id，使用者不能无懈自己）与延时判定窗（`skipPlayerId: null`，官方口径 5 全员可表态含受害者自救）复用同一原语；反无懈递归 = `checkNullify(player, [source], judgeCtx)`（skip 回本层无懈使用者）。
- **窗载荷缺口**：`askForNullify` 的 prompt 仅含 `message`（人类可读文本）+ `cardFilter:{types:['nullify']}` + transformOptions——**无 source/target/trickName 结构化信息**，provider 端 `(prompt, player, game)` 无法判阵营。加性扩展 `nullifyCtx`（家族先例：拼点/激将/护驾用 title 结构化标识窗类型；F007 mode 字段加性扩展，老 client 忽略未知字段）。
- **递归层语义**：layer N 的无懈抵消的是 layer N-1 的牌（根层=根锦囊，反无懈层=上层的无懈）。AI 每层决策需要**根上下文**（root trick / root target / 上层无懈使用者），逐层透传。
- **0a8fc28 不动区**：出牌期无懈窗的闪电判定区同名牌校验门禁面本批不动。
- **资格门禁在位**：checkNullify L289-297 已做「真无懈在手 ∨ 转化轴可出」双通道资格过滤——AI 无牌时根本不被询问，零空转。
- **F001 留观 nit 不混批**：反无懈递归层窗话术主语漂移（纯文案无伤）F001 owner 原裁「留观」——本批窗 message 文案**零改动**，nit 维持留观。

## 官方口径

- 无懈可击抵消**一张**锦囊对**一名**目标角色的效果（官方标准解释）；反无懈可击抵消无懈可击本身，链式无限但每层消耗真实手牌（引擎链已实现并有 judge-nullify 七轴钉，F001 §七）。
- AI 策略为本家启发式（非官方规则解释），同 F004/F047/F048 家风「简单可测非最优」——无外部双源 gate。

## What（v1 设计）

### 1. 窗上下文结构化（引擎层）

- `GamePrompt` 加性扩展可选字段 `nullifyCtx?: { trickName: string; sourcePlayerId: string; targetPlayerId: string; layer: 'root' | 'counter'; counterPlayerId?: string }`：
  - `layer:'root'`：根锦囊窗（trickName=根锦囊名，target=效果承受者）；
  - `layer:'counter'`：反无懈窗（counterPlayerId=上层无懈使用者，trickName/target 沿用根上下文）。
- `checkNullify` 增 `opts.rootCtx`（根调用构造，递归原样透传）+ 每层 prompt 嵌 `nullifyCtx`（counter 层补 counterPlayerId=本层 source）。
- `askForNullify` 调用点（全引擎恰 1 处 L300）与 `checkNullify` 调用点全量适配，trickName 由各锦囊 resolve 分支传入（延时判定窗已有 judgeTrickName 通道同源）。

### 2. 决策核（新模块 `engine/src/ai/NullifyStrategy.ts`，纯函数）

- 锦囊分类单源表 `NULLIFY_TRICK_CLASS`：`harmful`（乐不思蜀/兵粮寸断/闪电/过河拆桥/顺手牵羊/决斗/南蛮入侵/万箭齐发/火攻/借刀杀人）/ `beneficial`（无中生有/五谷丰登/桃园结义）/ `neutral`（铁索连环/缔盟——v1 永不接）。表外新锦囊默认 neutral（fail-closed，扩卡显式入表）。
- 根窗规则（layer='root'）：
  - `harmful` 且 target 为己方（`!isEnemyOf(responder, target)`，relation.ts 单源；target=自己恒己方）→ **出**；
  - `beneficial` 且 target 为敌方（`isEnemyOf`）→ **出**；
  - 其余（harmful-on-enemy / beneficial-on-ally / neutral）→ **none**。
- 反无懈窗规则（layer='counter'）：`counterPlayerId` 为敌方（`isEnemyOf(responder, counterPlayer)`）→ **出**（敌方正抵消我方利益向的无懈/根锦囊）；己方或未知 → none。
- 牌选择：首张真无懈可击（确定性可测，F046「首张」家风）；**转化素材不烧**（v1 保守，窗资格含转化轴但 AI 应答只用真牌——价值损失面，记录为 tradeoff）。
- 链终止性：规则确定性 + 每层消耗真实手牌 → 链有界自然终止（双方 AI 阵营对抗时可形成有限互反，官方允许且消耗真实资源）。

### 3. 三通道接线（家族一致性）

- `AIResponseProvider.chooseResponse`：`cardFilter.types.includes('nullify')` 且 `prompt.nullifyCtx` 存在 → 决策核裁决；`nullifyCtx` 缺失 → none（保守回落，防未标记窗误触发）。
- `OfflineAIProvider`：同构分支。
- `AutoResponseProvider`（server 兜底通道 L97-98）：同构分支（在线断线兜底 + 离线通道统一）。

## Acceptance Criteria（草案）

- **AC-1** 决策核纯函数阵营矩阵：identity-5 五轴（护己方延时锦囊/护己方决斗/拒敌方收益锦囊/harmful-on-enemy 不浪费/neutral 恒 none）+ KOF 轴（敌收益必反/自保延时）+ spy 清场期轴（relation 单源翻转）。
- **AC-2** 反无懈层：counter 敌方无懈→出；counter 己方无懈→none；递归链真流收敛（双方手牌耗尽或一方放弃）。
- **AC-3** 三通道接线对称：三 provider 同输入同裁决（拼点窗 AC-5 三 provider 一致性先例）；`nullifyCtx` 缺失窗保守 none 回落钉。
- **AC-4** 引擎真流：AI 出无中生有被敌方 AI 反制（红→绿主钉）；AI 自救判定阶段延时锦囊；身份局 AI 忠臣护主（乐不思蜀挂主公被反制）。
- **AC-5** 转化轴不烧：仅持转化素材无真无懈 → none（守卫钉）。
- **AC-6** 0a8fc28 门禁面不动的回归钉不破（既有闪电判定区同名牌校验测试零改动通过）。
- **AC-7** 红先绿后 + 突变刀 ≥1（候选：砍根窗 harmful 己方轴→护主钉红；砍 counter 敌方轴→互反钉红）。
- **AC-8** 全仓绿 + 四包 typecheck + 文档落账（spec/BACKLOG）。

## Dependencies

- relation.ts `isEnemyOf` / `isSpyClearingPhase`（F047/F048 单源，零改动）。
- 既有 judge-nullify 七轴钉（F001 §七）与 f030b 无中生有回归钉——回归面，预期零改动通过（AI-none 时代钉若断言「AI 不无懈」形态需逐个勘定：行为变更 vs 放水红线=断言语义不改写，只允许 AI 侧行为翻转带来的输入面适配）。

## Risk

- **存量测试翻红面**：无懈窗既有测试若在 AI 参与的真流中隐式依赖「AI 恒 none」，红相阶段全量 sweep 逐个定性。
- **AI vs AI 互反拉长对局**：确定性规则下双方阵营可互反至手牌耗尽——官方允许；对局时长影响 v1 接受（KOF/1v1 单对手面无此效应；identity 局面观察）。
- **经济性过反**：护己方 1 张过拆烧 1 无懈 ≈ 换牌持平，v1 接受（简单可测优先，经济启发式留 v2）。

## Open Questions

- **OQ1（裁决向 reviewer）**：反无懈层规则取「counterPlayerId 为敌方→出」——是否存在应反己方的场景（如己方无懈方向错误：队友无懈了主公想吃的五谷）？v1 裁：不反己方（不背刺己方决策，简单可测；「队友打错」场景 v2 经济启发式一并考虑）。
- **OQ2**：桃园结义（beneficial 全体）多目标窗的逐目标 nullify 语义待实勘 checkNullify 调用点形态后落 AC-1 细则；v1 若为逐目标窗则按单目标规则自然覆盖。
- **OQ3**：E2E 无懈窗专项（F001 排队项括注「视批后适配量追加」）——批 1 落地后按存量 E2E 适配量定夺，不预绑。

## 批切分

- **批 1**（引擎主批）：窗上下文结构化（shared 加性字段 + checkNullify rootCtx 透传 + askForNullify 调用点）+ NullifyStrategy 纯函数 + 三 provider 接线 + 测试全链（红先绿后）+ 突变刀。
- **批 2**（可选尾巴）：E2E 专项 / 经济启发式 v2 / 对局时长观察——批 1 终审后按裁定立项。
