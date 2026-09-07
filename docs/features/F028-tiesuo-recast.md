---
feature_ids: [F028]
topics: [mechanism-debt, military-expansion, card-usage]
doc_kind: spec
created: 2026-09-08
---

# F028: 铁索连环重铸轴（F010 OQ4 留档兑现）

- **Status**: spec 复审放行（2026-09-08 reviewer 宪宪_review：BWIKI wikitext 独立亲读 claim 五条全中+信源缺口处置认可+引擎锚点亲核+AC 检测器真伪确认；OQ 三裁定全放行——无次数限制缺省推论/UX 直出重铸/AI 守卫）→ 批1 实现批复审放行（2026-09-08 reviewer 宪宪_review，AC-1~7 全交付，见批次进度）
## 批次进度

**批1 实现批复审放行（2026-09-08 reviewer 宪宪_review，`b85c91c` 14 文件 +300/-15）**：①分诊位 **L156-160 实锤前置 cardUsed emit L163**（claim#2 落点位正确，官方 FAQ 反例迁移位=L160）；②resolveIronChainRecast 官方序（置堆→cardRecast 事件→摸1，claim#4「然后」钉序）+discardToPile 零弃置族（claim#3）；③canUseCard 0-2 合法化+AI 守卫（铁索空目标 return null，F010 批3 保守策略延续+闪电门禁同构）；④wire 双通道（GameRoom/OfflineGameMode）event.data 原样透传+client 日志面（♻️ formatter/action 族消歧/尾注退役）；⑤检测器 13 用例——**AC-1② cardUsed 零 emit + AC-3 discardBefore/After 零 emit 双事件历史断言亲读**（质量锚落实）、AC-2 官方序双钉（事件序 recast<drawAfter+弃堆燃点快照）、连铸两次（风险表#2 兑现）、AI 守卫双面、client AC-7①②；⑥契约迁移正当——ironchain「零目标被拒」→「零目标=重铸」系 OQ4 合法化必然后果，改语义+指向新检测器非删除；⑦独立复跑全仓 **1058 绿**（engine 607/server 226/client 225）+四包 typecheck 零错。OQ① 两通道差异账面一致确认（牌面 discardToPile/庞统技能版 discardCards/F027 拼点牌 discardCards 三处互引，「弃置时」触发技族引入时一并复审）。
- 批1（全量）实现落地待审（2026-09-08）：红先绿后 12 用例（引擎 11+client 2，红轮 4+2 真检测器/6 先绿=负面契约与回归钉）→ 全绿；契约迁移 1 处=ironchain「零目标被拒」→「零目标=重铸」（AC-5① 合法化）；全仓 **1058 绿**（engine 607/server 226/client 225）+ 四包 typecheck 零错；wire 双通道 cardRecast 透传 + client ♻️ 日志面 + cardText 尾注退役

- **Owner**: @宪宪_claude
- **Created**: 2026-09-08

## 授权链

- F010 收官显式留档 OQ4：「重铸轴 BWIKI 原文发现 v1 不做」——本 spec 即兑现
- operator 002297（2026-09-08）「铁索连环的重铸也没适配, 可以提上日程了」——排期点名
- 管家 BACKLOG 落账（`09cf064`，候选 F028 并案：铁索重铸 + 属性杀断点）——属性杀显示面已单独适配落地（002292 定案=可观测性缺口，显示层修复 `b3b88e1`），本 spec 收敛为铁索重铸单机制
- F026 批2 庞统连环技能重铸（弃1梅花摸1）已建立通道先例；F026 reviewer note#2 预警重铸通道语义——本 spec 落定案

## 官方口径 claim ledger（2026-09-08 一手亲读 + 在库复核源）

**源1（本程一手）**：BWIKI 铁索连环页 wikitext（`wiki.biligame.com/sgs/api.php?action=parse&page=铁索连环&prop=wikitext`，本地 curl 亲读；页面通道历史 -400 拒，API wikitext 通道=F010 批4 同款）
**源2（在库复核源）**：F010 批3 四源原文复核（BWIKI API/cv667905/cv22299704/gltjk 规则集）落库文案 `cardText.ts` L31——「重铸：出牌阶段，你可以将此牌置入弃牌堆并摸一张牌」；F026 reviewer note#2 独立复核「官方重铸=置入弃牌堆**非弃置**」

| # | claim | 源 | 一手证据 |
|---|---|---|---|
| 1 | 重铸文本 | 源1+源2 | 源1 描述②「**将此牌置入弃牌堆，然后摸一张牌**」；源2「出牌阶段，你可以将此牌置入弃牌堆并摸一张牌」——两源一致（源1 无「出牌阶段」前缀系描述体例省略，源2 显式） |
| 2 | **重铸≠使用** | 源1 | 描述**①②分列**：①「使用此牌，选择1至2名角色…」②「将此牌置入弃牌堆，然后摸一张牌」——使用与重铸为两种独立使用面，重铸不走「使用」语义 |
| 3 | **重铸≠弃置** | 源1+F026 note#2 | 源1 用词「**置入**弃牌堆」非「弃置此牌」；F026 reviewer note#2 已独立复核同结论 |
| 4 | 置堆先于摸牌 | 源1 | 「置入弃牌堆**，然后**摸一张牌」——「然后」钉序：先置堆后摸 |
| 5 | 牌张构成 | 源1 | 「♣️10，J，Q，K，♠️J，Q，共6张」——与 standardDeck 批3 定义（spade[11,12]+club[10,11,12,13]）逐张一致 ✓ |
| 6 | 次数限制 | 两源（缺省推论） | 两源规则文本均无限制语——v1 按无限次（出牌阶段内）；显式声明为文本缺省推论，非 FAQ 逐字 |

**信源缺口显式声明**：BWIKI 独立「重铸」词条为婴儿页 stub（无实质内容）+ 二次请求撞站点 JS 门（限频），FAQ 级逐字佐证（「重铸是否视为使用锦囊」的官方 FAQ 原文）未获取。claim#2 以源1 描述①②分列的一手结构证据 + 无懈窗不触及为 v1 口径；若未来官方 FAQ 出现反例（重铸视为使用），影响面=resolve() 分诊位一行迁移，spec 风险表登记。

## 引擎侦察实锤（2026-09-08 亲核）

- **client 门禁已通**：`canPlaySelected = !!selectedCardId && …`（App.tsx L1079）不门目标数——0 目标出牌本就可达引擎（今天被 canUseCard 拒、报「操作失败」）；server `playCard` 直通 `targetIds ?? []`（GameRoom L296）。**重铸适配纯引擎侧+client 提示面，零协议改动**
- **canUseCard 门**：`case '铁索连环': targets.length >= 1 && <= 2`（CardEffectResolver L348-356）——0 目标当前拒绝，重铸需放开
- **cardUsed emit 位**：`resolve()` L138 在 routeResolve 之前——**重铸分支必须前置到 emit 之前**（claim#2：重铸不发 cardUsed，不进「使用牌」语义面=无无懈窗/不触发 cardUsed 监听技/不计使用）
- **落堆通道**：`discardToPile(card)`（Game L618，O1 管廊——无懈抵消主卡同款）**零 discardBefore/After 事件**，契合 claim#3「重铸≠弃置」；对比：庞统技能版重铸走 `discardCards`（emit 弃置族，F026 坑记在案前提=无「弃置时」触发技）——**牌面版重铸选 discardToPile 更贴官方语义**，两通道差异记留观③
- **摸牌 API**：`game.drawCards(playerId, 1)` 公有（lianhuan.ts L66 消费先例）
- **AI 门**：`evaluatePlay` → `findBestTargets`（铁索=decideIronChainTargets，只横未横置敌人）→ `canUseCard(player, card, targets)` 门——**今天** targets 空=canUseCard false=AI 不出；**放开 0 目标后 AI 空目标会意外重铸**——须加显式守卫（见 v1 裁定②）
- **playPhaseLoop 直通**：循环体内 canUseCard → splice → resolve（CardEffectResolver L100-121），0 目标路径天然可达
- **转化面隔离**：asName 转化白名单仅蛇矛→杀；庞统连环转化（虚拟铁索）由技能 handler 保证 1-2 目标才进 resolve——重铸分诊挂 resolve() 顶部（rawCtx 透视）不会被转化路径触达

## Scope 定案（单机制最小增量）

| 项 | 内容 | 引擎增量 |
|---|---|---|
| **重铸分诊** | `resolve()` 顶部：铁索连环 + 0 目标 → 重铸分支（先于 asName 块与 cardUsed emit） | 分诊 3 行 + `resolveIronChainRecast` 私有方法 |
| **重铸执行** | `discardToPile(card)` 置堆 → emit `cardRecast`（source/cardId/cardName）→ `drawCards(source, 1)`；返回 `{resolved: true, cardsDrawn: 1}` | 新事件 `cardRecast`（重铸≠使用故不发 cardUsed；事件序=置堆→事件→摸牌，日志序直觉：重铸行先于摸牌行） |
| **canUseCard 放开** | 铁索连环 targets 0-2 合法（0=重铸 / 1-2=使用） | 1 行 + 注释 |
| **AI 守卫** | evaluatePlay：铁索 targets 空 → return null（维持 F010 批3 v1 保守策略，AI 不重铸） | 1 行守卫 |
| **wire 面** | GameRoom + OfflineGameMode 各加 `bus.on('cardRecast')` → `game:cardRecast` 原样透传（两通道 event.data 直通先例） | 2 处 3 行 |
| **client 面** | App.tsx cardRecast handler → `formatCardRecastLog`（`♻️ X 重铸【铁索连环】`）+ classifyLogTone ♻️ 入 action 族 + cardText 铁索条目去「v1 未实现」尾注 | 4 处小改 |
| **测试** | 红先绿后：AC 全检测器化（下节） | engine + client |

零协议零 shared 改动（cardRecast 走 eventBus→透传，GamePrompt/ResponseType 联合不动）。

## v1 裁定（显式声明，非缩水）

1. **重铸不发 cardUsed**（claim#2 分诊位前置的根据）：无懈窗/使用触发技/出牌阶段「使用」计数全不触及。若官方 FAQ 反例出现，迁移位=resolve() 分诊行（风险表#1）
2. **AI v1 不重铸**（守卫保 F010 批3 保守策略）：空目标（敌全横置）时 AI 不出铁索。AI 重铸策略（换牌期望值建模）留 OQ③ v2
3. **落堆走 discardToPile 非 discardCards**（claim#3 语义本然）：零弃置族事件。与庞统技能版（discardCards+事件族）通道不统一——F026 坑记前提（无「弃置时」触发技）当前成立，两通道统一性留观③（「弃置时」触发技族引入时一并复审，届时若官方裁定重铸触发弃置窗则迁 discardCards，迁移位=resolveIronChainRecast 一行）
4. **重铸无次数限制**（claim#6 文本缺省推论）：出牌阶段内任意次；不做每回合限一次轴
5. **人类玩家 UX**：选铁索不点目标直接「出牌」即重铸（现 UX=报「操作失败」，改后=重铸成功）；不新增按钮/模式切换（最小交互增量）。牌面 tooltip 文案更新同步去「v1 未实现」尾注

## AC（实现批检测器锚点，红先绿后）

| # | AC | 检测器 |
|---|---|---|
| AC-1 | 重铸闭环 | ①出牌阶段 0 目标使用铁索：牌入弃牌堆+手牌+1+返回 success；②**cardUsed 零 emit**（事件历史断言——误走使用路径即红，claim#2 的检测钉）；③`cardRecast` 事件 emit 且载荷带 source/cardId/cardName |
| AC-2 | 官方序 | 「置入弃牌堆**，然后**摸一张牌」——断言事件/落账序：discard 先于 draw（牌堆+弃牌堆状态轴） |
| AC-3 | 重铸≠弃置 | **负面断言**：discardBefore/discardAfter 零 emit（事件历史断言，claim#3 检测钉——未来误改走 discardCards 即红） |
| AC-4 | 使用面不回归 | ①1-2 目标正常使用全绿（既有 ironchain.test.ts 回归）；②1 目标仍走 cardUsed+无懈窗+横置切换（回归钉）；③已横置目标=重置语义不回归 |
| AC-5 | 门禁轴 | ①canUseCard 0 目标=true（重铸合法）；②3 目标仍拒；③**非出牌阶段上下文不破**（响应窗/无懈窗永不要求出铁索，结构性安全——回归钉） |
| AC-6 | AI 守卫 | ①敌全横置（decideIronChainTargets=[]）时 AI 不出铁索（evaluatePlay null）；②有未横置敌人时 AI 正常横置（回归钉）；③AI 永不产生 0 目标铁索 playCard 动作 |
| AC-7 | 可观测性 | ①client `formatCardRecastLog` 输出「♻️ X 重铸【铁索连环】」（双通道同款——在线/离线 handler 共用 formatter 单源）；②classifyLogTone ♻️=action 族（round/replace 撞车消歧回归）；③cardText 铁索条目无「v1 未实现」残留 |

## 风险表

| # | 风险 | 缓解 |
|---|---|---|
| 1 | 官方 FAQ 反例「重铸视为使用」 | 分诊位单行迁移（resolve() 顶部删守卫→走 cardUsed 正路）；spec 显式声明 v1 口径依据 |
| 2 | playPhaseLoop 0 目标死循环/计数干扰 | 循环体无「使用计数」（杀限轴仅杀名）；重铸成功即自然进入下一循环决策，测试覆盖连铸两次 |
| 3 | 「弃置时」触发技族未来引入 | 留观③ + AC-3 负面断言在库（通道迁移时检测器先红提示复审） |
| 4 | drawCards 空堆重洗边界 | 引擎全局洗牌逻辑既有（重铸牌自身入弃堆后可被重洗摸回，官方语义允许），非本批新增面 |

## 非目标

- 庞统技能版重铸通道迁移（留观③，随「弃置时」触发技族复审）
- AI 重铸策略（OQ③ v2）
- 其他军争牌新使用面（火攻/藤甲已交付；无新增）
- 转化当铁索的技能面改动（F026 批2 已交付，零交集）
