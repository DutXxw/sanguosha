---
feature_ids: [F049]
topics: [ai, nullify, response-window, faction-aware]
doc_kind: spec
created: 2026-11-30
---

# F049: AI 无懈可击策略——阵营感知响应窗开闸

> **Status**: **completed 收官·正式闭环**（2026-11-30 批 1 复审放行零阻断→收官硬化落地→2026-12-01 收官回审放行零阻断终态销账；立项: co-creator 000180「继续开发」+ F001 审计注册排队项）｜ Owner: @宪宪_研发 ｜ 链: v1 送审终审「修单后放行」(P1×1 AOE 多目标规则) → v1.1 修单复核放行 → 批 1 落地 `295a00e`+`a47096b` → 批 1 复审放行零阻断(16 文件亲读/门禁独立复跑 1574 逐位一致/突变三刀独立复刻/红相补证 3/3 红) → 收官 `知悉1 硬化(spy 自救无条件)+知悉3 笔误+知悉4 措辞+flake 密闭化 3 用例` → **收官回审放行零阻断(`6f6618f`,reviewer 000218) → 正式闭环**

## 收官注记（2026-11-30）

批 1 复审（reviewer 000207）**放行零阻断**：16 文件全数亲读、门禁独立复跑逐位一致（1574 绿）、突变三刀独立复刻（A 恰 6 红/B 恰 1 红/C 表刀 3 红=形态不同结论一致）、红相流程缺口由 reviewer 补证（最终形态红钉修前 3/3 红实证）。收官增量（本批）：

1. **知悉 1 硬化**：`NullifyStrategy.shouldNullify` harmful 分支加 `target.id === responder.id ||` 短路——`isEnemyOf(spy,spy)` 非自反（relation 终局分支 return true）致 spy 主公已死形态自救误判 false；自救无条件放行，其余形态真值等价零回归。红钉 1 条（主公已死形态）→ 硬化复绿；运行时该形态不可达（identity 主公死即 endGame），系防御性硬化。
2. **知悉 4 措辞**：f026-xiaoji ② 密闭化注释「吴阵营」→「identity 轴」（relation 是身份轴非势力轴）。
3. **知悉 3 笔误**：BACKLOG F049 行「bstale」→「start()」。
4. **flake 密闭化 3 用例**（全量首跑暴露间歇 3 红→单独跑绿→复跑全绿实锤间歇性，批 1 sweep 家族病漏网面，断言语义零改写）：effects `ex nihilo`（旁观 AI beneficial-on-敌方反制无中生有）/ f047 R7（p5 spy 清场期视 lord 己方无懈决斗）/ R7b（p4 loyalist+p5 spy 同轴）。
5. 终态门禁：全仓 **1575 绿**（engine 918 ×3 连稳定/server 278/client 379）+ 四包 typecheck 零错。
6. 非阻断知悉 2（离间虚拟决斗 rootCtx.source 轴）维持 v2 记档不混批。
7. **收官回审（2026-12-01，reviewer 000218）**：**放行零阻断 → F049 正式闭环**——①硬化真值等价亲证（非 spy 身份 `isEnemyOf(self,self)` 恒 false→短路等价；唯一变化=主公已死分支即修复点；beneficial 轴不需对称硬化=root 窗 target=source 恒被 skip 非自反分支永不触达）；②密闭化 3 用例零断言改动亲核；③新红钉回退硬化复刻**恰 1 红**（仅 spy 自救轴钉，零附带）=真检测器。operator 实机复验球已投（000209/000210 含路径），复验回执待 operator。本节即终态销账。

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
- **窗形态：卡级单窗（reviewer 实勘 2026-11-30）**：整张锦囊一次 `checkNullify(source, targets)` 询问（L187-198），任一人出无懈 → 整张 `cancelled: true`——**非逐目标窗**。这推翻了 v1 spec「若为逐目标窗则按单目标规则自然覆盖」的 OQ2 前提。
- **AOE/多目标牌 targets 恒空（reviewer 实勘）**：`Game.useCard` L1856 `targets = targetIds.map(...)` 原样透传调用方数组，**引擎零 AOE 自动展开**（src 零 isAoe/expandTargets）；AI `findBestTargets` 对南蛮入侵/万箭齐发/桃园结义/五谷丰登/无中生有全走 `default: return []`（L657-658）→ `checkNullify` L299 `target = targets[0] ?? source` 对 AOE **退化为 source**。**调用方数组不可信**——受影响集语义（target-set）留 v2。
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
- **实现注意（reviewer 重点核② nit）**：checkNullify L317 反无懈递归现把 `judgeCtx` 整个当 `opts` 传——加 `rootCtx` 时重构成显式对象 `{ judgeTrickName, rootCtx }`，防隐式形状耦合。
- `askForNullify` 调用点（全引擎恰 1 处 L300）与 `checkNullify` 调用点全量适配，trickName 由各锦囊 resolve 分支传入（延时判定窗已有 judgeTrickName 通道同源）。

### 2. 决策核（新模块 `engine/src/ai/NullifyStrategy.ts`，纯函数）

- 锦囊分类单源表 `NULLIFY_TRICK_CLASS`：`harmful`（乐不思蜀/兵粮寸断/闪电/过河拆桥/顺手牵羊/决斗/火攻/借刀杀人）/ `beneficial`（无中生有）/ `multiTarget`（南蛮入侵/万箭齐发/桃园结义/五谷丰登——v1 恒 none）/ `neutral`（铁索连环/缔盟——v1 永不接）。表外新锦囊默认 neutral（fail-closed，扩卡显式入表）。
  - **multiTarget 类由来（P1 修单，OQ2 实勘定案）**：卡级单窗 + AOE targets 恒空 → 按 `targetPlayerId` 判阵营对四张真多目标牌**双向出错**：敌方打桃园/五谷（beneficial，target 退化=敌方 source）→ AI 出无懈反掉己方回血/摸牌 = **确定性自伤**（−1 无懈净差 0）；敌方打南蛮/万箭 AI 是受害者（harmful，target 退化=敌方 source）→ AI 不自保。v1 fail-closed 恒 none——零行为优于确定性行为错误。
  - **无中生有留 beneficial**：targets=[] → target 退化为 source **恰好正确语义**（beneficial-on-source：敌方无中生有 → AI 反制）——AC-4 主钉不受影响。
- 根窗规则（layer='root'）：
  - `harmful` 且 target 为己方（`!isEnemyOf(responder, target)`，relation.ts 单源；target=自己恒己方）→ **出**；
  - `beneficial` 且 target 为敌方（`isEnemyOf`）→ **出**；
  - `multiTarget` → **恒 none**（v1 fail-closed，见分类表由来）；
  - 其余（harmful-on-enemy / beneficial-on-ally / neutral）→ **none**。
- 反无懈窗规则（layer='counter'）：`counterPlayerId` 为敌方（`isEnemyOf(responder, counterPlayer)`）→ **出**（敌方正抵消我方利益向的无懈/根锦囊）；己方或未知 → none。
  - **精度点（reviewer OQ1 裁定落档；批 1 按 reviewer v1.1 复核回执§三修措辞精确化）**：counter 层阵营判定**仅 `counterPlayerId` 取本层 `source`**（=上层无懈使用者，逐层变，不在 rootCtx 里）；`trickName`/`sourcePlayerId`/`targetPlayerId` 恒取 `rootCtx` 透传的根上下文——递归 L317 传 `[source]`，本层 target=上层无懈使用者 ≠ 根目标，根轴用错即镜像错位（实现 NullifyStrategy.shouldNullify counter 分支即此形状）。
- 牌选择：首张真无懈可击（确定性可测，F046「首张」家风）；**转化素材不烧**（v1 保守，窗资格含转化轴但 AI 应答只用真牌——价值损失面，记录为 tradeoff）。
- 链终止性：规则确定性 + 每层消耗真实手牌 → 链有界自然终止（双方 AI 阵营对抗时可形成有限互反，官方允许且消耗真实资源）。

### 3. 三通道接线（家族一致性）

- `AIResponseProvider.chooseResponse`：`cardFilter.types.includes('nullify')` 且 `prompt.nullifyCtx` 存在 → 决策核裁决；`nullifyCtx` 缺失 → none（保守回落，防未标记窗误触发）。
- `OfflineAIProvider`：同构分支。
- `AutoResponseProvider`（engine/src/effects/ResponseManager.ts L97-99 内嵌兜底通道；v1 原措辞「server 兜底通道」系偏差，本修单修正）：同构分支（在线断线兜底 + 离线通道统一）。
  - **接线落点留痕（reviewer 非阻断知悉①，批 1 commit body 兑现）**：本批将出现首条 `effects/`→`ai/` 跨层 import（effects/ 目前对 ../ai/ 零 import；relation/NullifyStrategy 零运行时反依赖无环，reviewer 判可接受）——批 1 时自觉三选一并留痕：接受跨层 / relation 晋升中性层 / 注入策略。

## Acceptance Criteria（草案）

- **AC-1** 决策核纯函数阵营矩阵：identity-5 五轴（护己方延时锦囊/护己方决斗/拒敌方收益锦囊/harmful-on-enemy 不浪费/neutral 恒 none）+ KOF 轴（敌收益必反/自保延时）+ spy 清场期轴（relation 单源翻转）+ **AOE 修单两钉**（P1 兑现）：敌方桃园/五谷 + AI 持无懈 → none（**anti-self-harm 守卫**，防确定性自伤）；敌方南蛮 + AI 受害 + 持无懈 → none（**v1 miss 守卫**，钉住防日后被误读为 bug）。
- **AC-2** 反无懈层：counter 敌方无懈→出；counter 己方无懈→none；递归链真流收敛（双方手牌耗尽或一方放弃）。
- **AC-3** 三通道接线对称：三 provider 同输入同裁决（拼点窗 AC-5 三 provider 一致性先例）；`nullifyCtx` 缺失窗保守 none 回落钉。
- **AC-4** 引擎真流：AI 出无中生有被敌方 AI 反制（红→绿主钉）；AI 自救判定阶段延时锦囊；身份局 AI 忠臣护主（乐不思蜀挂主公被反制）。
- **AC-5** 转化轴不烧：仅持转化素材无真无懈 → none（守卫钉）。
- **AC-6** 0a8fc28 门禁面不动的回归钉不破（既有闪电判定区同名牌校验测试零改动通过）。
- **AC-7** 红先绿后 + 突变刀 ≥1（候选：砍根窗 harmful 己方轴→护主钉红；砍 counter 敌方轴→互反钉红；砍 multiTarget 恒 none 轴→anti-self-harm 钉红）。
- **AC-8** 全仓绿 + 四包 typecheck + 文档落账（spec/BACKLOG）。

## Dependencies

- relation.ts `isEnemyOf` / `isSpyClearingPhase`（F047/F048 单源，零改动）。
- 既有 judge-nullify 七轴钉（F001 §七）与 f030b 无中生有回归钉——回归面，预期零改动通过（AI-none 时代钉若断言「AI 不无懈」形态需逐个勘定：行为变更 vs 放水红线=断言语义不改写，只允许 AI 侧行为翻转带来的输入面适配）。

## Risk

- **存量测试翻红面**：无懈窗既有测试若在 AI 参与的真流中隐式依赖「AI 恒 none」，红相阶段全量 sweep 逐个定性。
- **AI vs AI 互反拉长对局**：确定性规则下双方阵营可互反至手牌耗尽——官方允许；对局时长影响 v1 接受（KOF/1v1 单对手面无此效应；identity 局面观察）。
- **经济性过反**：护己方 1 张过拆烧 1 无懈 ≈ 换牌持平，v1 接受（简单可测优先，经济启发式留 v2）。

## Open Questions

- **OQ1（reviewer 已裁 2026-11-30）**：反无懈层规则取「counterPlayerId 为敌方→出」，**不反己方**——论证补强：v1 根窗规则是确定性的，己方 AI 永不会做出背离阵营的无懈，「应反己方」在 AI-vs-AI 面无合法触发面；人类队友打错 = v2 经济启发式；spy 动态敌我是 v1 已知盲区（与 F047/F048 同款接受）。精度点（counter 层取 rootCtx）已落 §What 反无懈窗规则。
- **OQ2（已定案，reviewer 实勘推翻 v1 前提）**：无懈窗为**卡级单窗**（非逐目标）+ AOE targets 恒空 + `targets[0] ?? source` 退化 → v1 按 targetPlayerId 判阵营对多目标牌双向出错（桃园/五谷自伤确定性触发）。v1 定案：`multiTarget` 新类恒 none（fail-closed）；target-set 语义（`nullifyCtx` 携带引擎按锦囊语义算的受影响集：harmful→any 己方出 / beneficial→all 敌方出）留 v2——**不能信调用方数组**。详见 §What 分类表由来。
- **OQ3（认可「批 1 后定夺」+ reviewer 补技法；批 1 实测落账）**：E2E 专项批 1 终审后按裁定定夺。红相 sweep 实测（绿相全量暴露形态）：翻红面 **5 文件**——bingliang×4 布景（判定窗自救）/ f046-jijiang AC-1 describe（决斗窗桩 fallback=Auto 触发自救）/ lijian describe（离间决斗窗）/ f026-xiaoji ②③（过拆/顺牵窗吴阵营护友）/ f046-ai-axis 工厂（决斗窗 AI 全链）——**全部同根**：game.start() 随机发牌遗留旁观者手牌，决策核活后按身份出无懈（新行为）干扰布景；适配=密闭化（judge-nullify 红6 同款坑防），断言语义零改写。reviewer 预量清单中 ai.test/fireattack/effects/identity8 E2E/indulgence-ai-skip 实测零翻红（布景自带密闭或桩隔离）；judge-nullify/f030b 桩 provider 零扰预期 ✓ 实证。

## v2 候选与记档（reviewer 终审非阻断知悉 2026-11-30）

- **闪电 judge 窗经济性**：♠2-9 命中率约 15%，v1 会为它烧无懈——v2 经济启发式候选。
- **judge 窗 sourcePlayerId 语义**：judge 窗 source=受害者 ≠ 原置入者（引擎不跟踪置入者）——v1 规则不用 source 轴，记档防误读。
- **借刀杀人 targets 轴**：`targets[0]`=持械者，受害者 `[1]` 不入 v1 判定轴——edge miss，v1 接受（target-set v2 同批考虑）。
- **target-set 语义**：`nullifyCtx` 携带引擎按锦囊语义算的受影响集（harmful→any 己方出 / beneficial→all 敌方出），替代「调用方数组不可信」的退化 target——多目标牌 v1 miss 的正解。

## 批切分

- **批 1**（引擎主批）：窗上下文结构化（shared 加性字段 + checkNullify rootCtx 透传 + askForNullify 调用点）+ NullifyStrategy 纯函数 + 三 provider 接线 + 测试全链（红先绿后）+ 突变刀。
- **批 2**（可选尾巴）：E2E 专项 / 经济启发式 v2 / 对局时长观察——批 1 终审后按裁定立项。
