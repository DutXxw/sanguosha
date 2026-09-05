---
feature_ids: [F014]
related_features: [F012]
topics: [张角, 雷击, 被动技能询问窗, chooseSkillTarget, 交互语义]
doc_kind: spec
created: 2026-09-05
---

# F014: 雷击目标选择询问窗化（张角雷击「无法选择目标」修复）

> Status: spec-pending-review | Owner: 宪宪_研发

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

- [ ] AC-1: 张角（人类）打出闪响应杀/万箭 → chooseTarget 询问窗到达 client（offline poll + online socket 双通道）；AI 张角零窗且不发动
- [ ] AC-2: 放弃/超时 → 零副作用（无判定、无伤害、无 skillTriggered 事件）
- [ ] AC-3: 选定目标 → 对目标执行判定，黑桃 → 2 点雷电伤害（声明式链复用，官方语义兑现）
- [ ] AC-4: 非法 targetIds（死亡/自己/越权 id）→ 零副作用拒绝（引擎权威校验，provider 不可信）
- [ ] AC-5: 三补发点全覆盖——杀首闪/无双第二张闪/万箭闪均触发询问（每张闪一次独立询问事实）
- [ ] AC-6: 自动收集语义消亡——triggerSkills 不再自动结算雷击（「恒判座序第一活人」行为由红测试钉死消亡）
- [ ] AC-7: 接线保真 = review 亲验 + 实机目验（001753 校准口径）：offline 一局张角弃闪响应+发动雷击选目标；online 一局同验；AI 张角局不弹窗

## Dependencies

无外部依赖——比 F011（judgeAfter 未上 wire）/F013（wire 载荷缺陷）立项时乐观：触发事实（cardResolved 闪 三补发点）、双通道（game:prompt 现成）、client 目标轴（chooseTarget 点选现成）全部就绪，缺的只是询问 hook + 应答分支 + 提交面。

## Risk

- **结算串行化**：ask 窗打开期间杀/万箭结算暂停（30s timeout 上限）。官方序=雷击询问即时于打出闪后（触发时点结算），串行化正是官方交错——与判定阶段无懈窗串行同构，非风险实为正确性。
- **嵌套窗**：雷击判定 → `judgeBefore` → 鬼才/鬼道替换窗（performJudge 现成循环）——provider per-playerId pending 串行应答，现成；雷伤致濒死 → 求桃窗嵌套走 `game.damage` 既有链，现成。
- **改判不回滚**：贯石斧/青龙刀改判不回滚「已打出闪」事实（08:46 已定口径）——雷击照常触发，现状保留零改动。

## Open Questions

1. **标记轴命名**：`resolvePolicy: 'askPlayer'`（枚举可扩展，v2 通用可选被动询问留门）vs `interactive: true`（布尔简）。推荐前者。
2. **八卦阵视为打出闪**：官方 FAQ 口径八卦阵判定视为打出闪可触发雷击——现状 armor 结算点（L546-553）零事件。推荐 v1 不扩（范围纪律），登记 v2 观察区。
3. **AI 发动策略**：v1 恒不发动（none，观星/鬼才同款哲学）。AI 智能发动（黑桃堆估计/敌我识别）留 v2。
4. **client 提交面形态**：独立 SkillTargetPanel vs RespondPanel 扩展——批B 落码时定案，倾向独立组件（chooseTarget 与 respondCard 语义不同族：选目标 vs 出牌）。
