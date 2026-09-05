---
feature_ids: [F014]
related_features: [F012]
topics: [张角, 雷击, 被动技能询问窗, chooseSkillTarget, 交互语义]
doc_kind: spec
created: 2026-09-05
---

# F014: 雷击目标选择询问窗化（张角雷击「无法选择目标」修复）

> Status: 批A+批B 已落地待审 2026-09-05（全仓 **839 绿**=engine 517/server 174/client 148 + 四包 typecheck 零错；spec 放行=管家 001811） | Owner: 宪宪_研发

## Why

operator 12:48 续报（001788）：「张角的雷击无法选择目标」——08:46 修复批（`dbd87c8` 雷击触发 + `40ca84e` 鬼道）修通「触发不了」后的新症状。author 定性已落档（`12ae3a1`，BACKLOG 雷击续报条目）：

- **嫌疑①命中且强化**：`Game.triggerSkills`（Game.ts L1124）对被动技 fire-and-forget 全自动结算——官方「**你可以**令**一名其他角色**进行判定」的**两个玩家决策点全被吃掉**：①可选发动权（触发即强制结算，零询问）②目标选择权（`applyCost chooseTarget` 自动收集座序第一活人，SkillResolver L304-307）。
- ②③排除：三处打出闪补发点的 `cardResolved(闪)` 事件 data 均无 `targetIds` 残留（`existing` 恒空恒走自动收集）；引擎层零选择请求，client 无窗可弹（非 UI 断链）。
- 净效果：每次雷击恒判座序第一活人——08:46 修复目标（能触发）达成，但官方交互语义未兑现，operator 感知为「无法选择目标」。

**修复定性（12ae3a1 已裁定方向）**：雷击摘出自动触发链，打出闪结算点显式询问——`askForJudgeReplace`（鬼才/鬼道替换窗）同族。本 spec 将该方向落成可测批次。

## What

### 批A 引擎+server（询问链与规则）

1. **自动触发链摘除（DSL 显式标记轴）**：雷击 DSL（standardHeroes.ts L102-119）加标记（命名见 OQ-1，推荐 `resolvePolicy: 'askPlayer'`）；`Game.triggerSkills` 分发点对带标记被动技跳过自动 `resolve`（一行门禁+注释）。通用「可选被动询问」机制留 v2（12ae3a1 口径：单技能显式化即可——grep 实证 standardHeroes 唯一 passive+chooseTarget）。
2. **询问原语（编组透传，通道不含规则）**：`ResponseManager.askForSkillTarget(player, game, {skillName, count})` → prompt `{type: 'chooseTarget', message: '是否发动【雷击】…点击一名其他角色进行判定（放弃则不发动）', minTargets: 1, maxTargets: 1, timeout: 30}`。**协议零扩形**：`GamePrompt` union 已含 `'chooseTarget'` + `minTargets/maxTargets`（shared/protocol L31/L39-40），`CardResponse.targetIds` 已有（ResponseManager L14）——雌雄双股剑 `tryCixiongEffect`（CardEffectResolver L1270-1276）已是 chooseTarget prompt 上 wire 先例。
3. **补发点收口（三处降一处）**：`cardResolved(闪)` 补发现状三处（定性写「两处」漏计一处，本 spec 侦察实证更正）——杀首闪 CardEffectResolver L571 / **无双第二张闪 L590**（「每打出一张闪=一次独立触发事实」）/ 万箭 L884，全在 CardEffectResolver。收口为单一 helper（emit + 询问 hook 二合一，落点 CardEffectResolver 私有 or Game 级——落码定案），三调用点各一行，未来闪路径单一入口。
4. **询问 hook（引擎权威守卫+声明式链复用）**：emit 后执行——守卫（打出者=张角且存活 [selfSource 语义] + 其他活人 ≥1）→ `askForSkillTarget` → targetIds 权威校验（活体/≠自己/count=1，provider 不可信 V2-A）→ **放弃/非法=零副作用返回**（无 skillTriggered、无判定）→ 合法则 `event.data.targetIds = [targetId]` 后 `skillResolver.resolve('leiji', …)` 复用声明式链：`chooseTarget` cost 对非空显式目标不覆盖（SkillResolver L305-307 现成）+ `judge` effect 读 `targetIds[0]`（L400 现成）+ 判定链异步 trackPendingChain（L408 现成）。
5. **server 应答分支**：`SocketResponseProvider.handleResponse` 增 chooseTarget 分支（**置于通用手牌应答路径之前**，chooseFromRevealed/chooseFromZone 分支 L80-83 同位先例）：`pass` → `{type:'none', cancelled:true}`；`action.targetIds` → `{type:'none', targetIds}` 透传。GameRoom 零新增接线（`game:prompt`/`game:promptClosed` 通道现成，F012 online 超时 promptClosed 先例）。
6. **AI 面零改动**：`AutoResponseProvider` 已有 `case 'chooseTarget': → none`（ResponseManager L80-82，雌雄窗先例）——AI 张角不发动（官方「你可以」允许；砚砚 Q1 对 judgeReplace 的同款裁定哲学），零窗零打扰。

### 批B client（选目标窗）

1. **选目标轴已有零改动**：`handlePlayerSelect` 对 `chooseTarget` prompt 已激活座位点选（App.tsx L696-723）+ GameBoard `needsTarget` 已含 chooseTarget（L47-48，targeted 高亮）——点座位选目标链路现成。
2. **缺提交面（本批主体）**：chooseTarget prompt 专用提交 UI（独立 `SkillTargetPanel` vs RespondPanel 扩展——落码定案，OQ-4）：message 展示 + 确认钮（`selectedPlayerIds.length === 1` 门禁）+ 放弃钮；提交走 `{type:'respond', targetIds}` / 放弃 `{type:'pass'}`——双模式同一 GameAction 通道（观星 `handleGuanxingSubmit` 先例 L757-759：offline `handleOfflineAction` + online `socketClient.emit` 双路径）。
3. **清窗**：`game:promptClosed` 消费复用（F012 双清幂等同族——超时/放弃均由 promptClosed 驱动清窗）。

## Acceptance Criteria

- [x] AC-1: 张角（人类）打出闪响应杀/万箭 → chooseTarget 询问窗到达 client（offline poll + online socket 双通道）；AI 张角零窗且不发动 —— 引擎 `f014-leiji-ask.test.ts`「AC-6+AC-1」钉窗形状（min=max=1/timeout30/message 含雷击）+ server `f014-leiji-target.test.ts`「人类张角打出闪 → drain 含 chooseTarget 窗」钉 wire 通路；AI 面 AutoResponseProvider `chooseTarget→none` 既有先例零改动
- [x] AC-2: 放弃/超时 → 零副作用（无判定、无伤害、无 skillTriggered 事件） —— server「pass → 零副作用：不发动，双方 HP 不动」+ 引擎 AC-6+AC-1 用例放弃后判定牌未消耗断言
- [x] AC-3: 选定目标 → 对目标执行判定，黑桃 → 2 点雷电伤害（声明式链复用，官方语义兑现） —— 引擎「AC-3:选目标出杀者 → 判定♠对其2雷伤，座序第一 p1 不再恒中」
- [x] AC-4: 非法 targetIds（死亡/自己/越权 id）→ 零副作用拒绝（引擎权威校验，provider 不可信） —— 引擎「AC-4:非法目标(自己 p4)→ 零副作用」；`triggerAskTargetSkills` 内数量/活体/自指三门禁
- [x] AC-5: 三补发点全覆盖——杀首闪/无双第二张闪/万箭闪均触发询问（每张闪一次独立询问事实） —— 杀首闪=AC-6+AC-1 用例；万箭=「AC-5:万箭路径同触发」；无双第二张闪=「AC-5:无双第二张闪同触发」（吕布杀需两闪→恰两次独立询问窗；夹具坑修正：按 id 出闪防开局随机手牌闪污染，5 连跑稳定绿）
- [x] AC-6: 自动收集语义消亡——triggerSkills 不再自动结算雷击（「恒判座序第一活人」行为由红测试钉死消亡） —— 分发点门禁+`operator-bugfix2.test.ts` 首用例语义改写（旧断言「p1 恒吃♠2雷伤」→「放弃雷击后 p1 无伤+判定牌未消耗」）
- [ ] AC-7: 接线保真 = review 亲验 + 实机目验（001753 校准口径）：offline 一局张角弃闪响应+发动雷击选目标；online 一局同验；AI 张角局不弹窗 —— **待 review + operator 目验**

## 落地记录（2026-09-05，spec 放行管家 001811 后单批双段交付）

- **批A 引擎+server**：`Game.triggerAskTargetSkills`（逐存活持有者 canTrigger 复用→askForSkillTarget→数量/活体/自指三门禁→合法才预填 `event.data.targetIds` 复用声明式链）+ `triggerSkills` 分发点 askTarget 门禁（与询问 hook **同批配对落地**，管家 001811 观察①：中间态=双结算或零结算）+ `findInteractionSkill` 扩 askTarget 轴；`CardEffectResolver.noteDodgePlayed` 私有 helper 收口三补发点（杀首闪/无双次闪/万箭——12ae3a1 定性「两处」漏计，收口后不再漏，emit 返回事件对象贯通询问链）；`ResponseManager.askForSkillTarget`（协议零扩形，雌雄 chooseTarget prompt 上 wire 先例同型）；`SocketResponseProvider` chooseTarget 应答分支（**置于通用手牌应答路径之前**——目标非应答者手牌，通用路径误解析 none=RED 实锤；雌雄 min0/max0 共存零回归=观察②，其读 type==='none' 行为不变）；standardHeroes 雷击 DSL 加 `interaction:{type:'askTarget'}` 标记。红先绿后：engine 5 用例+server 5 用例（provider 分支缺失期 server 2 RED→落分支转绿）。
- **批B client**：独立 `SkillTargetPanel`（OQ-4 定案：chooseTarget 选目标与 respondCard 出牌不同族；确认钮 `selectedCount===minTargets` 门禁与 F012 弃牌同语义+放弃钮 pass 零副作用+进度文案纯函数）+ App 挂载（`minTargets>0` 才渲染——雌雄 min0/max0 窗零回归）+ 双 handler（confirm=respond+targetIds / giveUp=pass，双模式同 GameAction 通道，提交后清目标选择）；座位点选轴/GameBoard needsTarget/promptClosed 清窗三面**零改动复用**（spec 批B 1/3 预判兑现）。渲染契约 3 用例（react-dom/server 零 jsdom，仓内文化）。
- **测试账**：全仓 **839 绿**（engine 517=511+6 / server 174=169+5 / client 148=145+3）+ 四包 typecheck 零错。engine 第 6 用例（无双轴）为 AC-5 覆盖补齐——补测时抓到自身 flaky 一例（开局随机手牌闪被按名 find 误选，在案「开局随机手牌」坑族），按 id 精确出闪修正后 5 连跑稳定绿。

## Dependencies

无外部依赖——比 F011（judgeAfter 未上 wire）/F013（wire 载荷缺陷）立项时乐观：触发事实（cardResolved 闪 三补发点）、双通道（game:prompt 现成）、client 目标轴（chooseTarget 点选现成）全部就绪，缺的只是询问 hook + 应答分支 + 提交面。

## Risk

- **结算串行化**：ask 窗打开期间杀/万箭结算暂停（30s timeout 上限）。官方序=雷击询问即时于打出闪后（触发时点结算），串行化正是官方交错——与判定阶段无懈窗串行同构，非风险实为正确性。
- **嵌套窗**：雷击判定 → `judgeBefore` → 鬼才/鬼道替换窗（performJudge 现成循环）——provider per-playerId pending 串行应答，现成；雷伤致濒死 → 求桃窗嵌套走 `game.damage` 既有链，现成。
- **改判不回滚**：贯石斧/青龙刀改判不回滚「已打出闪」事实（08:46 已定口径）——雷击照常触发，现状保留零改动。
- **[v2 留观 · 管家 001837 review 非阻塞观察]** `triggerAskTargetSkills` 逐存活持有者串行询问并**共享覆写 `event.data.targetIds`**——当前 askTarget 技唯一（雷击）无实际影响；未来第二例 askTarget 技共存时后问覆写先问，扩展前需按（持有者，技）实例化事件数据或锁定已问技。登记即够，v2 留意。

## Open Questions（四项全定案，随批落地回写）

1. **标记轴命名** ✅ 定案=`interaction: { type: 'askTarget' }` 轴扩展（**非** spec 推荐的 `resolvePolicy`）——author 落码侦察发现 `SkillDefinition.interaction` 字段已存在（观星 F001 #9 先例），扩 type union 比新建 resolvePolicy 零新增概念、F001 #9「两例再抽象」惯例延续，管家 001827 认可（枚举轴本质一致）。
2. **八卦阵视为打出闪** ✅ v1 不扩维持（范围纪律），留 v2 观察区——armor 结算点零事件现状未触碰。
3. **AI 发动策略** ✅ v1 恒不发动已落——AutoResponseProvider `chooseTarget→none` 既有先例（雌雄窗），零改动。
4. **client 提交面形态** ✅ 定案=独立 SkillTargetPanel（chooseTarget 选目标与 respondCard 出牌语义不同族；`minTargets>0` 挂载门禁保雌雄 min0/max0 窗零回归）。
