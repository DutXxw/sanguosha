---
feature_ids: [F050]
topics: [ai, nullify, target-set, multi-target, faction-aware]
doc_kind: spec
created: 2026-12-01
---

# F050: 无懈可击 target-set 语义——多目标锦囊 AI 反制正解

> **Status**: **completed 收官·正式闭环**（2026-12-02 修单回审放行零阻断[reviewer 000325：P2 一词修 `?.length` 亲证——空集/缺失双形态归 none、非空放行极性判定；突变刀1 独立复刻恰 2 红；全仓 1606 绿+四包 typecheck+build 零错，销账修 `aaa0a35` 已推]。复审并批审：helper 与四张 resolve 分支逐锚亲核/三通道/突变刀复刻全过，OQ1 采纳/OQ2 接受/OQ3 OQ4 认可；**P2 空集边界必修已随销账 commit `aaa0a35` 落地**——beneficial 空集落 `!hasFriendly=true` 烧零效果桃园（AI-vs-AI 可达），一词修 `?.length`+空集两极性 none 钉+真流红4，突变刀1 复刻恰 2 红；知悉落档：AC-5 回落钉注释定性、AI 出桃园无受伤门禁=v2 记档。原批：spec v1 2026-12-01 立项；兑现 F049 §v2 记档头号项「target-set 语义——多目标牌 v1 miss 的正解」+ 记档副项「借刀杀人 targets 轴（OQ3 已按推荐同批收编）」）｜ Owner: @宪宪_研发 ｜ 链: co-creator 000242「继续开发吧」→ 自决立项；000264「继续开发， 后面再提醒 宪宪_review 监视」→ 委托落码（reviewer 429 断程，spec review 与实现并行，verdict 后补审）｜ 实现证据: 红相 3 钉 3 红（`6f16bbd`）→ 绿相全链 17 测试 + 突变刀 3/2 + F049 全族 32 零改写 + 全仓 1592 绿 + 四包 typecheck 零错；销账修证据：空集两极性 none 决策核钉+真流红4（红 2→绿）+ 突变刀1（砍 `?.length` 守卫）恰 2 红 + F049/F050 族 49/49 零回归；回审独立复跑：全仓 1606 绿与申报逐位一致，两 nit 随销账落账（000325 放行）

## Why

- **F049 P1 修单遗留的确定性 miss**：multiTarget 类（南蛮入侵/万箭齐发/桃园结义/五谷丰登）v1 恒 none fail-closed——敌方南蛮/万箭打全场时**受害 AI 持无懈干挨**（不自保）；敌方桃园/五谷时 AI **不反制敌方群体收益**。v2 正解已记档：「nullifyCtx 携带引擎按锦囊语义算的受影响集（harmful→any 己方出 / beneficial→all 敌方出）」。
- **玩家可感缺口**：群体锦囊是最高频对局面之一（南蛮/万箭/AOE 交互），F049 阵营感知开闸对这四张牌不生效 = 特性对最常见面缺位。
- **记档副项同批**：借刀杀人 rootCtx.targetPlayerId 取 targets[0]=持械者 ≠ 承受者（受害者 targets[1]）——F049 §v2 记档明示「target-set v2 同批考虑」，本批收编为 B 轴。

## 机制面盘点（侦察实证 2026-12-01，全部亲读）

- **卡级单窗再确认**：resolveCard L187-207 整卡一次 `checkNullify`，nullified → 整卡 `cancelled:true` + 主卡入弃牌堆；四张 AOE 的 resolve 分支**无独立窗**（南蛮 L1032 / 万箭 L1071 / 桃园 L1113 / 五谷 L1263）。
- **受影响集语义（按 resolve 分支权威逐锚）**：
  | 锦囊 | resolve 分支 | 受影响集（真正获得效果/承担后果者） |
  |---|---|---|
  | 南蛮入侵 | L1036-1066 | 存活 − source − **藤甲佩戴者**（L1047 免疫 continue：不进杀窗不吃伤） |
  | 万箭齐发 | L1075-1108 | 同构（藤甲 L1086 免疫轴） |
  | 桃园结义 | L1113-1121 | 存活 ∩ **hp<maxHp**（L1116 门禁：满血者零收益） |
  | 五谷丰登 | L1263-1318 | 存活**全员含 source**（亮 alive 数张，座序自 source 起各拣一张） |
- **窗开时点 vs resolve 时点稳定性**：无懈窗期间零伤害零死亡（窗只收应答），alive/wounded/藤甲佩戴面在窗开→resolve 启动间不变——窗开时点计算集合与 resolve 分支实际效果面一致。
- **NullifyCtx shared 形状**（protocol/index.ts L120-130）：加性扩展 `affectedPlayerIds?: string[]` 就绪——家族先例（拼点/激将 title 结构化、F007 mode 字段加性、老 client 忽略未知字段）。
- **counter 递归透传**：checkNullify L367-371 `rootCtx` 整对象透传——集合进 rootCtx 后 counter 层自动继承；策略 counter 分支不消费集合，零影响。
- **根窗唯一调用点**：resolveCard L191-196 单点（generic）——集合在同点按锦囊名计算（引擎单点 P4），helper 纯函数落 CardEffectResolver 导出（单测可直钉）。
- **wire 面零改动实证**：server/src **零** nullifyCtx 引用（结构化透传）——`affectedPlayerIds` 挂 nullifyCtx 内自动过 wire；human UI 不消费（AI 三 provider 引擎内直读 prompt 对象）。server/client 零源码改动。
- **借刀杀人 targets 形状**（L1320-1322）：官方双目标 `targets=[持械者, 被杀者]`——现 rootCtx.targetPlayerId=targets[0]=持械者（错轴），受害者 targets[1] 不入判定轴（F049 记档 miss）。

## 官方口径

- 无懈可击抵消**一张**锦囊的效果；引擎为**卡级窗**（F001 确立架构事实，F049 OQ2 实勘），一张无懈抵消整卡——策略在此约束下最大化阵营利益（逐目标窗=官方逐名抵消语义，v3 候选记档不动本批）。
- 藤甲免疫南蛮/万箭（官方锁定技，F010 M4 已实装）；桃园只对受伤者生效（官方「已受伤角色回复」语义的引擎实现面）；受影响集=引擎按自身结算语义计算的「真正获得效果/承担后果者」集合——本家口径，与 F004/F047/F048/F049 家风一致（简单可测非最优，无外部双源 gate）。

## What（设计）

### 1. shared：NullifyCtx 加性扩展

- `affectedPlayerIds?: string[]`——引擎按锦囊语义计算的受影响集；仅 multiTarget 四张的根窗下发，其余窗不下发（undefined，单目标走既有 targetPlayerId 轴）。

### 2. 引擎：受影响集计算 helper（纯函数，CardEffectResolver 导出）

- `computeNullifyAffectedSet(cardName: string, sourceId: string, alivePlayers: Player[]): string[] | undefined`：
  - 南蛮入侵/万箭齐发 → `alive.filter(p => p.id !== sourceId && p.equipment.armor?.name !== '藤甲').map(id)`；
  - 桃园结义 → `alive.filter(p => p.hp < p.maxHp)`；
  - 五谷丰登 → `alive` 全员；
  - 表外/单目标牌 → `undefined`（不下发——helper 只服务 multiTarget 四张，表驱动 fail-closed）。
- checkNullify `opts.rootCtx` 扩 `affectedPlayerIds?: string[]`；根窗调用点（L191）对 multiTarget 传入；counter 递归 `rootCtx` 原样透传零改动。

### 3. 策略核：multiTarget 分支重写（NullifyStrategy）

- 新表 `MULTI_TARGET_POLARITY`（与 NULLIFY_TRICK_CLASS 平行的极性表，表外 fail-closed）：南蛮入侵/万箭齐发 = `'harmful'`；桃园结义/五谷丰登 = `'beneficial'`。
- multiTarget 分支：`affectedPlayerIds` 缺失 → none（保守回落，同 nullifyCtx 缺失纪律）；极性表外 → none；否则：
  - `hasFriendly` = 集含 responder 或集含任一己方（`!isEnemyOf`，relation 单源，spy 清场期动态翻转继承 F049）；
  - **harmful 极性 → hasFriendly 则出**（自保/护友：卡级抵消护全场己方）；**beneficial 极性 → 全敌才出**（`!hasFriendly`：卡级抵消连己方收益一起 deny，有任何己方受益即不反=anti-self-harm）。
- 单目标 harmful/beneficial/neutral 分支与 counter 层**零改动**。

### 4. B 轴：借刀杀人承受者轴修正（1 行 + 钉）

- 根窗调用点对 `借刀杀人`：rootCtx.targetPlayerId = `targets[1]?.id ?? targets[0]?.id ?? source.id`（承受者优先，缺被杀者缺省形态回落既有行为）。
- 策略侧零改动（借刀=harmful 单目标，修正后 target 轴语义即正确：敌借刀受害己方 → harmful-on-己方 → 自保反制）。

### 5. 行为矩阵（验收面摘要）

| 场景 | v1 行为 | F050 行为 | 依据 |
|---|---|---|---|
| 敌南蛮，AI 受害持无懈 | none（干挨） | **反**（自保+护全场己方） | harmful+hasFriendly |
| 敌万箭，AI 与己方全穿藤甲 | none | **none**（无可护，不浪费） | 诚实集 |
| 敌桃园，己方全满血+敌 2 残血 | none | **反**（deny 全敌收益） | beneficial+全敌 |
| 敌桃园，己方 1 人残血 | none | **none**（anti-self-harm 保持） | beneficial+hasFriendly |
| 敌五谷（set=全员恒含己方） | none | **none**（卡级窗下反=净自损，记档） | 公式直接推出 |
| 敌借刀（持械者=敌，受害者=己方） | none（错轴 harmful-on-enemy） | **反**（B 轴修正后自保） | harmful+target 修正 |
| counter 层 | 反敌反无懈 | **零改动** | F049 继承 |

## Acceptance Criteria（草案）

- **AC-1** 策略纯函数矩阵：harmful 极性（在集反/全敌不反/含己友反）+ beneficial 极性（全敌反/含己不反）+ 集缺失 none + 极性表外 none；spy 清场期轴（relation 动态）继承钉。
- **AC-2** helper 纯函数直钉：藤甲排除（南蛮/万箭集不含藤甲者）+ 桃园 wounded 集（满血者不入）+ 五谷全员 + 表外 undefined。
- **AC-3** 引擎真流主钉（红→绿）：敌 AI 出南蛮入侵 → 受害 AI 持无懈**反制整卡**（修前干挨吃伤——红相实证）；敌 AI 出桃园+己方全满血 → 反制（deny 全敌 heal）。
- **AC-4** 回归勘定：F049 miss-守卫钉（敌南蛮+受害+持无懈→none）**有意翻转**为 counter（spec 记档行为翻转非放水，红相即旧语义实证）；F049 anti-self-harm 钉（敌桃园+己方残血→none）在集语义下**保持绿零改写**；F049 单目标三轴钉/counter 层钉/分类表完整性钉零改动通过。
- **AC-5** B 轴：敌借刀（持械者=敌方 AI、被杀者=己方）→ 己方 AI 反制（红相=修前错轴 none）；缺被杀者形态回落钉（targets 仅持械者 → 行为同修前）。
- **AC-6** 三通道一致性：三 provider 同输入同裁决（拼点窗先例）；nullifyCtx/affectedPlayerIds 缺失窗保守 none 钉。
- **AC-7** 红先绿后 + 突变刀 ≥2（候选：砍 helper 藤甲排除 → AC-2 红；翻转桃园极性 → AC-1/3 红；砍 B 轴承受者定位 → AC-5 红；砍集缺失回落按退化 target 判 → AC-6 红）。
- **AC-8** 全仓绿 + 四包 typecheck + 文档落账（spec/BACKLOG）。

## Dependencies

- relation.ts `isEnemyOf`（F047/F048/F049 单源）零改动。
- shared NullifyCtx 加性扩展（老消费方忽略未知字段——client UI 不读 nullifyCtx；AI 三 provider 引擎内直读）。
- ResponseManager askForNullify 条件 spread（L386）**零改动**——nullifyCtx 整对象透传，新字段自动挂载。
- F049 测试两文件（决策核 15 + 真流 3）勘定面见 AC-4（预期恰 1 钉翻转，其余零改写）。

## Risk

- **AI vs AI 群体锦囊互反拉长对局**：南蛮/万箭现会被受害 AI 反制——AI 打 AOE 被反频率上升，对局时长影响 v1 接受（F049 同款风险面记录）。
- **己方 AOE 自保反制**（OQ1）：队友南蛮 AI 反制=自保但放走敌人——filed 公式字面包含，确定性采纳，经济权衡 v2 记档。
- **五谷恒不反**（OQ2）：卡级窗下 set=全员恒含己方 → 恒 none——公式直接推出，非缺陷；逐目标窗才是正解，v3 记档。
- **集合时点漂移**：窗期间无状态变更（零伤害零死亡），论证在机制面盘点；防御钉（AC-6 缺失回落）兜住理论漂移形态。
- **AI 出桃园无受伤门禁**（复审知悉③=v2 记档）：AIDecisionEngine 对桃园走静态估值直出、无受伤门禁——AI 会打出零效果桃园浪费出牌动作；P2 修后不再烧无懈反制该牌，出牌面经济启发式 v2 记档（AIDecisionEngine 层，非本批 scope）。

## Open Questions

- **OQ1**：己方 AOE 自保反制（队友南蛮，AI 在集）——按 filed 公式「harmful→any 己方出」字面采纳（确定性、官方自救权合法）；「反己方 AOE 放走敌人不经济」的权衡记 v2 经济启发式，不阻塞。 **reviewer 裁定：采纳。**
- **OQ2**：五谷恒不反——接受并记档（v3 逐目标窗候选；本批不改窗粒度）。 **reviewer 裁定：接受。**
- **OQ3**：B 轴（借刀）同批 vs 拆批——推荐**同批**（F049 记档明示「target-set v2 同批考虑」；改动面 1 行+红绿钉；与 A 轴同文件同测试族），reviewer 可裁拆。 **reviewer 裁定：认可同批。**
- **OQ4**：卡级窗 vs 官方逐目标语义——引擎卡级架构为 F001 确立事实，本批策略层适配不动窗粒度；逐目标窗（含 human 无懈逐名抵消）= v3 候选记档（架构级，非本批 scope）。 **reviewer 裁定：认可。**

## 批切分

- **单批**（引擎全链）：shared 加性字段 + helper + 根窗调用点 + B 轴 + 策略 multiTarget 分支/极性表 + 测试全链（红先绿后）+ 突变刀 ≥2。server/client 零源码改动（wire 加性自动透传实证在机制面）。
