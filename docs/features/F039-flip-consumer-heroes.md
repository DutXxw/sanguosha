---
feature_ids: [F039]
related_features: [F036, F003, F032]
topics: [heroes, engine, flip, skills]
doc_kind: spec
created: 2026-09-16
---

# F039: 武将池扩展批5——翻面消费者武将（曹仁·据守 / 曹丕·放逐行殇 / 大乔·国色流离）

> Status: **批5 全链收官·实现闭环**（2026-09-21 批5c 终审放行=批5 三批全部零阻塞修单放行，27 将名册齐；余 operator 目验三将后归档。终审记录见文末）｜ Owner: @宪宪_研发 ｜ 立项: co-creator 000397「继续下一步开发」（2026-09-16）+ F036 spec 非目标段「后续批」排队项

## Why

- **真相源排队项**：F036 spec 非目标段明确「曹仁据守/曹丕放逐/大乔流离等翻面消费者武将（债2 收口后自然候选，后续批）」；co-creator 000397「继续下一步开发」为排期 signal
- **机制已建、消费者缺位**：F036 批4a 翻面回合流收口（beginPlayerTurn 头部拦截+翻回正面+`turnSkipped`+递归续座）后，全池翻面写入者仅 F003 DSL `turnOver` effect 原语（效果测试钉在案）——**零真实武将消费**，机制面未经真实流验证；本批即「首个真实消费者」验证面
- **直接可玩性增量**：+3 武将（24→27），覆盖风包现行版本池（池内张角/庞统同源先例）

## 机制面盘点（侦察实证 2026-09-16）

- **turnOver toggle 原语在位**：`SkillResolver.ts` L802-808（`target.isTurnedOver = !target.isTurnedOver` + `turnedOver` 载荷事件），skills.test.ts:342 效果钉；`target` 参数化 = 可翻他人（放逐落点）
- **回合流消费在位**：beginPlayerTurn 头部拦截（翻回正面 + `turnSkipped` 事件 + 跳过该回合 + `nextTurn()` 递归续座，`f036-turnover-turnflow.test.ts` 钉族）
- **client 投影在位**：`playerStateView` isTurnedOver 透传 + 缺省 false 兼容钉（批4a 契约钉）
- **流离（杀目标转移）**：需杀结算链**新交互点**——目标窗重定向（借刀/反间目标窗同族，非新原语族）
- **国色（红牌当乐不思蜀）**：转化轴复用（F032 `authorizeTransform` 权威 + F036 双雄「当决斗」授权先例，动态轴变体）
- **放逐（受伤后触发）**：damageAfter 族入口（V2-H 收口面）+ turnOver 翻他人 + 摸 X 张（X 快照时点 = 双源核实项）
- **行殇（他人死亡获牌）**：dieAfter 事件锚在位（F015 批已附 identity，载荷 player/killer）+ 跨区获牌原语（「所有牌」范围 = 双源核实项）

## 官方口径（双源 gate——未双源不落死 AC）

**批1 首项 = 三将技能文本双源一手核实**（F218 纪律；2026-09-16 立项时 BWIKI/sanguosha.cn 域整域被网络策略挡——F021 先例，搜索摘要仅作版本分叉预警，不作为 AC 依据）。

摘要级候选（**F218 标注：非一手，仅版本分叉预警**）：

- **曹仁据守存在版本分叉**（本批最大定案项）：
  - 风包修订通行：「结束阶段开始时，你可以摸三张牌。若如此做，你翻面。」
  - OL/移动版：「结束阶段，你可以摸三张牌，然后翻面。」
  - 界曹仁（非本批 scope）：翻面+摸四张+弃置一张（装备牌改为使用之）+解围
  - 2007 原版表述曾为「跳过下个回合」后经翻面机制改写——版本史复杂，**必须双源定案**
- 大乔国色/流离、曹丕放逐/行殇候选文本（待一手）：国色「红色牌当【乐不思蜀】使用」；流离「当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】转移给另一名其他角色（非【杀】使用者）」；放逐「当你受到伤害后，你可以令一名其他角色翻面，然后该角色摸 X 张牌，X 为你已损失的体力值」；行殇「当其他角色死亡时，你可以获得其所有牌」
- **双源通道**：①operator 贴文（反间批先例 = 最高优先锚）②网络窗口期 BWIKI/官网一手页

**通道复测（2026-09-16 同日，session #104，F218 provenance 落账）**：

- BWIKI（wiki.biligame.com）WebFetch 仍被网络策略挡（与立项时一致），官网一手页通道仍未开
- WebSearch 通道可用，摘要级增量（**仍仅版本分叉预警，不作 AC 依据**）：
  - 界曹仁口径获摘要级佐证（翻面+摸四张+弃一张手牌、装备牌改为使用之+新增解围）——进一步确认界版非本批 scope
  - 据守风包/原版摘要出现第三种表述「结束阶段，你可以摸三张牌，然后将你的武将牌翻面」——与复审补强#3「同语义两种表述」假设方向一致，仍待双源定案
  - 版本族谱更全：SP曹仁（溃围）、重制版（佯北）等存在——落 AC 时须显式标注采用版本防串
  - 摘要源：百度百科（武将牌翻面/曹仁条目）、sanguosha.cn 移动版官网（界曹仁页）、sanguosha.fandom.com、游侠/知乎转述页（均非一手转述链）

## 官方口径定案（2026-09-17 operator 一手贴文 000475，最高优先锚，gate 解除）

operator 贴文（结构化 技能N 标签格式，与反间批先例同款）三将全文：

- **曹仁（界限突破）**：「据守：结束阶段，你可以翻面并摸四张牌，然后弃置一张手牌，若为装备牌，你改为使用之。」「解围：你可以将装备区里的牌当【无懈可击】使用。当你从背面翻至正面时，你可以弃置一张牌，然后移动场上一张牌。」
- **大乔**：「国色：你可以将一张方片牌当【乐不思蜀】使用。」「流离：当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】转移给你攻击范围内的一名其他角色。」
- **曹丕**：「行殇：当其他角色死亡时，你可以获得其所有牌。」「放逐：当你受到伤害后，你可以令一名其他角色翻面，并令其摸X张牌（X为你已损失体力值）。」「颂威：主公技，当其他魏势力角色的黑色判定牌生效后，其可以令你摸一张牌。」

**定案五条**：

1. **OQ1 定案 = 界限突破版**（据守+解围双技能）：贴文带明确「曹仁(界限突破)」标签，与摘要级佐证（上节复测第 2 条）逐字吻合。**scope 更正**：立项时「界曹仁非本批 scope」系按风包现行池假设的调研结论，operator 一手贴文覆盖之——批5a 从「风包据守单技能」扩为「曹仁(界) 据守+解围」；复审补强#3「表述等价」假设随之销案（非表述分叉，是版本+技能集分叉，贴文直接定案）。实现批内分两子提交（5a-1 据守 / 5a-2 解围）保 bisect，单次终审。
2. **国色色域定案 = 方片牌**：operator 一手压过摘要级「红色牌」候选——版本分叉预警命中（红色牌系旧版/他版表述），本批不采用。
3. **流离语义定案方向**：贴文「转移给你攻击范围内的一名其他角色」——改目标重定向 + 原目标免疫；「非【杀】使用者」门禁为官方 FAQ 级约束，AC-b 保留（贴文未显式排除但与其他角色并列语义一致）。
4. **批5c scope 扩 = 放逐+行殇+颂威**：贴文含颂威（主公技，其他魏势力角色黑色判定牌生效后其可令曹丕摸一张牌），随批入 scope。
5. **OQ2 维持开放**：贴文「获得其所有牌」未枚举范围——批5c 首项死亡清算侦察（复审补强#1 同窗）后按官方通行口径定案，不预写死。→ **OQ2 定案（2026-09-21 批5c 首项侦察）**：killPlayer（`Game.ts:1380`，唯一死亡出口）内 dieAfter emit（:1393）时死者**手牌/装备区/判定区三区牌均在身**（清算 :1395 才开始）——**现成拦截窗存在**，行殇=dieAfter 后、清牌前同步询问；「所有牌」按官方通行口径定案=**手牌+装备区+判定区全部移入曹丕手牌**（获得进手牌区，装备牌不直接装备）。

**批5c 驱动面定案（2026-09-21 gate 落账，三条）**：

6. **行殇 = killPlayer 显式拦截**（据守同形态，非 triggerSkills 事件链）：dieAfter 未挂 triggerSkills 挂载清单（构造器 :131-166）且 killPlayer 不 drain 异步链——事件路由存在清算竞态；显式驱动=dieAfter emit 后、:1395 清牌前条件拦截（存活+非死者+有技才进异步段=**V2-D 同步前缀契约**，无曹丕局 killPlayer 零 await 注入保持同步完成语义；唯一非 test 调用点 :1776 enterDyingState 未 await，同步前缀保持即零扰动）。KOF 换将阵亡同经 killPlayer=行殇触发（v1 定案：换将出场武将死亡可被夺牌，官方换将制收牌技先例）；死亡夺牌不发 equipLost（死亡时点不再发动技能=:888 死亡纪律同款）。
7. **放逐 = damageAfter 标准被动路由**（节命 `xunyu.ts:117-166` 同构复合窗）：holder 过滤天然满足（被打者本人=曹丕）；单窗单发（非节命逐点循环——官方「受到伤害后」每伤害事件一发）；X=已损失体力 `maxHp-hp` **handler 时点快照**；翻面=turnOver toggle 原语（F003 :802-808，已翻面目标再翻=翻回，官方翻面 toggle 语义）；窗=chooseTarget 复合窗 allowSelfTarget 省略（目标=其他角色），放弃/超时/非法目标 fail-closed 不发动（V2-A）。
8. **颂威 = performJudge 显式驱动**（zhu 技在 triggerSkills 被手动技门禁跳过 :1931-1934，事件路由不可达）：performJudge settleSuccess+judgeAfter（:1720-1726）之后条件驱动——判定者存活+非曹丕本人+判定者势力魏（`p.faction` 优先 registry 回退=askFactionPlay 双源先例 :666-671）+最终生效牌黑色（spade/club=matchesJudgeColor 口径，鬼道替换已在 settleSuccess 前收敛=语义正确）→**问判定者** optionalConfirm 窗（「其可以令你摸一张牌」决策权=判定者；窗协议不含归属校验——发动应答=useSkill skillId Socket 通用分支只校验窗匹配，client 按 promptQueue[0].type 通用渲染=零协议/client diff）；AI 判定者走 default 早退不授予（F034 保守）。**主公技身份门（isLord 消费）v1 不做**：护驾/救援/黄天现状均不校验主公身份，颂威同池现状（任何模式曹丕在场即可发动），池级主公身份门=v2 另批入 OQ。

## What（批切分建议）

- **批5a 曹仁(界)**（据守+解围，gate 定案扩面）：turnOver 原语首个真实消费者——真实流验证机制面；解围=装备区转化通道（R2「当无懈」预期面）+翻回正面钩点+场上牌移动新原语
- **批5b 大乔**（国色+流离）：转化轴复用 + 杀目标转移新交互点，交互面最重
- **批5c 曹丕**（放逐+行殇）：damageAfter + dieAfter 双事件面
- 每批红先绿后 + 突变确证 + 跨个体 review（家例同款）；名册/护栏测试随批更新

## Acceptance Criteria（草案——数字待双源 gate 后落死）

- [x] AC-a（批5a·2026-09-18 实现落地）: 曹仁(界)入池 + 据守全链（结束阶段询问窗/翻面/摸四张/弃置一张手牌/装备牌改为使用之）+ 解围全链（装备区牌当无懈——资格预检与消耗轴扩装备区素材/翻回正面时弃置一张牌+移动场上一张牌新原语及合法性）+ AI 门禁（保守不发动，F034 先例）
- [ ] AC-b（批5b）: 大乔入池 + 国色转化（方片牌→乐不思蜀，authorizeTransform 权威校验）+ 流离转移（杀目标重定向，非杀使用者门禁）
- [ ] AC-c（批5c）: 曹丕入池 + 放逐（受伤后触发 + 翻他人 + X 张快照时点正确）+ 行殇（死亡获牌范围 = 批5c 侦察后定案）+ 颂威（主公技，魏势力黑色判定牌生效摸牌）
- [ ] AC-d: 三将 ACCEPTANCE.md 追加行（初始 ⬜）+ 名册完整性护栏绿（文案表/牌堆护栏不回退）
- [x] AC-e（批5a·2026-09-18 实现落地）: 翻面机制真实流验证——`turnSkipped` 全链在真实武将对局可达（机制面首个真实消费者验收面）

## Dependencies

- F036 批4a 翻面回合流（已收口 `d7bad41` 前置批）
- F003 技能 DSL turnOver effect（已交付）
- F032 转化轴体系（已交付，国色复用）

## Risk

- 官方口径版本分叉（据守三版本）——双源 gate 前不实现（F218 纪律硬线）
- 流离目标转移 = 杀结算链新交互点，回归面（无双/烈弓等杀目标消费者）需护栏钉
- 行殇「所有牌」范围（手牌+装备 vs 含判定区）影响结算语义

## Open Questions

- OQ1: 据守采用版本（风包修订 vs OL vs 2007 原版）——双源定案 ✓（000475 贴文）
- OQ2: 行殇「所有牌」范围（手牌+装备区 vs 含判定区）——✓ 批5c 侦察定案=三区全夺（定案#6）
- OQ3: 流离转移后原目标与杀的结算关系（改目标语义，原目标免疫）——双源+引擎结算链定案 ✓（批5b）
- OQ4: AI 策略面（据守发动时机/放逐翻敌选目标/国色转化时机）——v1 保守策略沿 F036 AI 保守先例（批5c 三技同款：AI 不发动行殇/放逐，AI 判定者不授予颂威）
- OQ5（批5c 新立）: 主公技身份门——池内 zhu 技（护驾/救援/黄天/颂威）均不消费 isLord/identity==='lord'，任何模式可发动；身份局门禁=池级欠账，v2 另批（定案#8）

## 复审补强（2026-09-16 reviewer 非阻塞三条，实现批吸收）

1. **行殇死亡清算时序**（批5c 首项侦察）：dieAfter 锚在位 ✓，但「获得其所有牌」要求在死亡资产清算（弃牌堆流向）**之前**有可拦截窗——若清算先于事件则需挪序，提前知悉
2. **流离回归护栏加钉**：杀目标转移新交互点的护栏钉除无双/烈弓外，再加「借刀杀人转杀」同窗（同为目标重定向语境）
3. **据守语义等价假设**（reviewer 记忆级非一手，仅 gate 线索不作依据）：风包「若如此做翻面」与 OL「然后翻面」疑为同语义两种表述（摸牌可选、摸了必翻）——若双源证实等价，OQ1 收敛为表述选择而非语义分叉（→**已销案 2026-09-17**：operator 贴文直接定案界版，非表述分叉而是版本+技能集分叉，见官方口径定案#1）

复审放行记录：八个 load-bearing 机制 claim 逐条亲证全真（turnOver 原语 target 三源回退可翻他人/beginPlayerTurn 拦截/client 投影三件/dieAfter 锚带 identity/damageAfter 消费先例/authorizeTransform 单点/名册亲数 24 条零重名/排队谱系原文吻合）；F218 纪律形态获评 spec 层样板（摘要级显式标注+双源 gate=批1 首项+AC 不预写死）。

## 批5a 实现记录（2026-09-17~18，三子提交，全仓 1332 绿+四包 typecheck 零错）

**5a-1 据守**（`b3a86ed`，14 钉 8红→14绿+突变×2）：
- 形态定案：据守**无 interaction 字段+无 trigger**——全池「装配头部单分诊」护栏（interaction 技 ≤1）共存面，双雄 `findInteractionSkill('optionalConfirm')` 不误分诊；出牌阶段误点 useSkill 经 `canTrigger(!def.trigger)=false` 安全拒绝。结束阶段窗=endDiscardPhase **显式驱动**（phaseStart/phaseEnd 自动链双门禁只放行 passive/locked+回合主，双雄 finishTurnSetup 分诊同形态）
- **V2-D 同步前缀契约**（本批最大根因）：endDiscardPhase 存量未 await 调用方与同步断言依赖原同步推进语义——无据守技时**零 await 注入**（技能存在才进异步段），effects/e2e 回合推进族红相（相位 null/回合不推进）亲证根因后修
- 发动=翻面置位（isTurnedOver=true，据守语义=翻至背面，非 turnOver toggle）+摸四（drawCards 单点管线）+强制弃牌窗（chooseFromRevealed，非法兜底首张=反间给牌同款），装备牌改走 useCard 装备链（同槽旧装入弃牌堆，equipAfter 全事件链）；放弃/超时/伪造 fail-closed（skillId 权威复检）；AI 三 provider 保守不发动（F034）
- 护栏同步：名册 24→25 五处/f021+f026+f027+f036+newheroes/AI 编队价值表 caoren=4（AI 不发动=纯 4 血白板档）/client 纹章 BastionShieldGlyph（F019 双向完整性护栏抓漏即红，护栏工作正常实证）

**5a-2 解围(a) 装备区牌当无懈**（`532260f`，9 钉+突变×2，client 零 diff）：接线全走既有单点零新规则面——①技能声明 playAs 无懈可击+cost zones:['equip'] → `deriveTransformOptions` filter 驱动自动注入无懈窗素材选项（**Game R2「当无懈」通道注释兑现**）；②`checkNullify` 资格双通道（真无懈在手 ∨ 转化轴可出+装备区非空——transformOptions 技级推导不查库存，素材空询问=空转一并门禁）；③`takeResponseCard` 素材区双查（手牌优先零扰动/装备区素材 authorizeTransform zones 精确轴授权+unequipCard 卸槽入堆=F032 批3 子块B 消耗模式同款）；④checkNullify asName 透传（转化应答 {cardId,asName}）；⑤askForNullify 入 withTransformOptions 单点。**确定性纪律**：四方手牌开局全量钉——随机牌堆可能发真无懈/装备污染资格断言（首版红相实证）。突变确证：砍资格通道恰红 6（通道依赖面全红，反/不问面绿）/砍素材轴恰红 3（消耗面红，资格面绿）

**5a-3 解围(b) 翻回正面弃牌+移动场上牌**（9 钉+突变×2）：
- 钩点=beginPlayerTurn 翻面拦截位（turnSkipped 后、nextTurn 前），**条件异步保同步前缀**（解围技+有手牌+hasJieweiMoveFace 才进异步段，f036-turnover-turnflow 族同步语义零扰动）
- 窗链=确认→弃牌窗（v1 手牌域定案，强制，兜底首张）→源牌窗（deriveFieldCards 全场判定区+装备区平铺，消息带 owner/zone 列表=观星 listing 先例；**伪造/缺省不兜底**=移动跳过，与弃牌兜底的消耗语义显式分叉——移动语义必须显式选择，静默兜底任意场上牌属破坏性）→目的地窗（chooseTarget，allowSelfTarget=true，合法性=引擎 isValidMoveDestination 权威单点：存活+非原持有者+延时锦囊同名判定区门 canUseCard 同判/装备对应空槽）
- V2-A fail-closed：源牌/目的地伪造或非法=移动跳过（弃牌代价保留，不循环重问）；v1 定案：装备移动仅落空槽（不做替换破坏语义）
- 移动原语 moveFieldCard（验证先行+unequipCard 恰离区一次）+skillTriggered move 载荷（movedCardId/fromPlayer/toPlayer）
- 突变确证：砍目的地验证恰红 2（全链+装备搬迁）/砍手牌门禁恰红 1（无手牌钉）
- 测试坑记：延时锦囊置于真实回合将判定的角色判定区会在驱动中途被判定消费——AC-1 改用 move 事件钉+全生命周期断言（搬来的乐被 p1 下回合判定入堆=正确引擎行为）

**测试清点**：f039-jushou 14 + f039-jiewei 9 + f039-jiewei-flipback 9 = 32 新钉；engine 721→753。批5b（大乔）/批5c（曹丕，含死亡清算侦察）待续。

## 批5a 终审放行记录（2026-09-18，reviewer `@宪宪_review` 回执 000485，零阻塞修单）

**送审四重点逐一亲核全真**：①V2-D 同步前缀契约两处条件门亲证（endDiscardPhase 三轴门 L312-316 / beginPlayerTurn 五轴门 L429-435，任一不满足零 await 注入，原同步路径逐字未动）；②解围a 四单点亲证（deriveTransformOptions zones 轴自动下发/checkNullify 资格双通道含装备区空转门/takeResponseCard 素材双查+位置声明透传/asName 收口）——「client 零 diff」精确化为「解围a 子提交属实，据守批 HeroArt +8 是纹章面（F019 护栏覆盖）非接线面」；③scope 更正合法（operator 贴文 000475 原文亲见与 spec 定案#1 逐字吻合，一手贴文=最高优先锚覆盖风包池假设）；④移动物合法性——`unequipCard` 亲证**纯卸槽原语**（入堆由调用方落账）→ 移动链无入堆=纯转移 / 消耗链入堆=消耗，两条链分叉干净。

**独立验证**：engine 753/753 + client 333/333 + server 246/246（round2 全仓全绿）+ 四包 typecheck 零错；突变独立确证：A 恒拒砍据守门→恰 6 红 / B2 验证恒拒→恰 2 红，均与申报逐位一致。

**第三突变发现（方向性不对称盲区，非阻塞）**：reviewer 追加「验证恒放行」突变（`isValidMoveDestination` 对一切 destId 返回 true）→ **零红**。根因二：equip 轴「槽被占非法」钉被 `moveFieldCard` 执行层槽空防御（L702）遮蔽——行为最终正确但非验证层拦；judge 轴同名判定区门（L680-682）**零钉**且 judge 轴执行层无同名防御——该门被误删时非法同名移动真实发生且零测试红。→ **批5b 顺手补钉**：p1 判定区已有乐不思蜀 → 把 p0 的乐移给 p1 = 非法跳过（代价保留），该钉不被执行层遮蔽，锁死验证层独立价值；突变申报方向性（恒拒绝=钉合法链必须成功 / 恒放行=暴露反向盲区）如实入档。

**flake 披露（非 F039 因果）**：全仓 round1 撞红 `f023-spectate`（`fetch failed: bad port`）——server 零 diff 因果不可能；隔离×2 绿/server 单包×2 绿/round2 绿 → **跨包连跑偶发**（1红/2轮），与 identity5.e2e 超时**不同签名**新家族素材 → pacing 排查债素材池（任务 000464）。

**批5a 状态**：→**全链闭环**（双源 gate→三子提交实现→终审放行，余 operator 目验=1v1 选曹仁开局验据守翻面摸四+解围当无懈/翻回正面移牌）。**批5b 大乔 gate 已开**（终审放行+补钉建议随批捎带）。

## 批5b 实现记录（2026-09-18，双子提交+补钉，全仓 1350 绿+四包 typecheck 零错）

**5b-1 国色**（`9b8a178`，9 钉 5红→9绿+突变×2）：奇袭（F032 批3 active transform）同构复刻——转化虚拟牌经 resolve 的 asName 分支进 routeResolve（name=乐不思蜀）→ placeDelayedTrick + isKeeper 收口=**零新管线**（AC-3 端到端钉：素材离手、判定区落位、不入弃堆）。核心新增=**suit 精确轴三处同源**（color 红/黑二值表达不了单花色）：authorizeTransform 授权门（非方片 continue）/deriveTransformOptions 响应窗下行（零污染缺省不挂）/deriveSkillTransformAxes 声明通道+shared TransformOption/TransformAxis 双类型+client 两处镜像（activeTransformOptionOf/transformOptionOf——批2a「无轴不挂批注」误导 affordance 教训同源）。护栏同步：名册 25→26 九处六文件/AI 编队值 daqiao=5/client 纹章 TwinFanGlyph（F019 双向护栏抓漏即红实证=漏 dist 重建即红）。突变确证：A 砍 suit 门恒放行恰红 2（非方片拒绝钉）/B 断 keeper 恰红 1（消耗语义钉），方向性如实申报。

**5b-2 流离**（`ad07097`，8 钉+突变×3）：**新交互面**（无现成转移钩子）——杀单目标结算头部（cardTargeted emit **前**）显式驱动 `tryLiuliRedirect`（据守同形态：技能声明零 trigger/零 interaction，装配单分诊共存面+误点 useSkill 安全拒）。**钩点位=头部单次调用结构性保证每杀每目标至多一转**；窗先定最终目标，cardTargeted 只发最终目标一次（雷击等 targeted 被动归新目标），cancel 对最终目标生效。窗链=确认（askForSkillConfirm，AI 三 provider 保守不发动=F034）→弃牌窗（v1 手牌域，强制，非法兜底首张=解围弃牌同款）→转移目标窗（chooseTarget；伪造/非法=转移跳过且弃牌代价保留=解围移动 fail-closed 同款 V2-A，与弃牌兜底的消耗语义显式分叉）。**候选集权威单点**=存活+非本人+非杀使用者+目标（大乔）攻击范围内+非本杀已指定目标（v1 定案防同杀双结算）+cannotBeTarget 修改器同判（空城族）。新增 Game.isRunning 公共只读 getter（effect 层窗链终局门禁面，status 本体仍私有）。突变确证 ×3（终审方法论=双向披露）：A 恒不发动恰红 4（窗链依赖面）/B 候选恒放行恰红 2（验证层独立价值=终审盲区方向）/C 砍确认门恰红 2（拒绝态+F034 保守钉）。**纪律披露**：5b-2 红相未严格先行（实现先于测试落码，单 session 流），以三向突变确证补检测器有效性证明。

**终审非阻塞修单兑现**（`2bdb2ed`，补钉 1 钉+突变 D）：解围b judge 轴同名判定区门验证层独立钉——场景=窗开（兵粮对 p1 合法面存在）+玩家点选乐→p1=目的地门独立拦截，弃牌代价保留（与入口门禁挡窗严格可区分：弃牌已发生=窗确实开了）。突变 D 砍同名门恰红 1 钉=验证层独立价值锁定。坑记两笔：p1 判定区预置同名牌会被 p1 装配 handleDelayedTricks 判定消费（须装配后注入）；窗后 nextTurn 重装配再次判定消费（不钉末态）。

**测试清点**：f039-guose 9 + f039-liuli 8 + flipback 补钉 1 = 18 新钉；engine 762→771。全仓 1350 绿（engine 771/client 333/server 246）+四包 typecheck 零错。**批5c（曹丕：放逐+行殇+颂威，含死亡清算侦察 OQ2 定案+pacing 债 000464 捎带）待续。**

## 批5b 终审放行记录（2026-09-18，reviewer `@宪宪_review` 回执 000492，零修单两条非阻塞注记）

**送审五重点逐一亲核全真**：①流离钩点位——`resolveSlashSingleTarget` 头部单次钩（L677）→ `cardTargeted` L682 **只发最终目标一次**（雷击等 targeted 被动归新目标亲读确认）、cancel L688 对最终目标生效、同函数续结算不回钩=每杀每目标至多一转**结构性帽**（无循环计数器依赖）；②候选集权威单点——六轴 filter 亲证（存活/非本人/非杀使用者/非本杀已指定/`isInRange` 大乔参照系/cannotBeTarget 同判），`hasCannotBeTargetModifier`（L1512）与 canUseCard 杀目标轴（L374）完全同判**杀窗外复用合法**，`slashTargetIds` 循环外快照（L576）防方天画戟同杀双结算；③V2-A 分叉一致性——弃牌窗消耗语义（弱条件防御）vs 转移窗 `candidates.find` 权威复检 fail-closed（伪造 destId 不在候选=跳过、弃牌代价保留）与解围b 逐构同型；④suit 轴零污染——三处同源+两镜像逐行亲证（authorizeTransform typeof 窄化/deriveTransformOptions 缺省不挂/shared 双类型 optional/client 双镜像），color 轴技下发形状零变化；⑤补钉场景区分度——兵粮合法面开窗+judge 同名门独立拦截+弃牌已发生三元组与入口门禁严格可区分，**批5a 修单要求的验证层独立钉足额兑现**。

**独立验证**：全仓**一次全绿**（engine 54/client 45/server 35 文件）+四包 typecheck 零错（本轮无 f023 flake，维持偶发形态）；F039 全五文件 50/50（32+9+8+1）；突变独立抽验：国色 A 砍 suit 门→**恰 2 红**与申报逐位一致 / 流离 B 候选恒放行（reviewer 最宽形态：接受任意玩家 id 含死者）→**1 红**——计数差异=突变形态不同（dev=候选集扩全存活），核心结论双方一致：**流离面验证层独立拦截有钉锁定，批5a judge 轴式「恒放行零红」盲区本批不存在**。树还原零残留。

**两条非阻塞注记**：①**转移目标重复接杀角落**——方天画戟多目标+双流离持有者时 `slashTargetIds` 为原始指定快照，A 转给 X 后 B 的候选仍可含 X（X 接两次杀）；v1 定案+OQ 框架内，知悉级不构成修单；②5b-2 红相未严格先行已主动披露+三向突变补证+spec 入档，reviewer 独立抽验确认检测器实际有效（A/B 均红如申报）不构成退回事由，但**批5c 请回归红先绿后纪律**（家规测试面映射）。

**批5b 状态**：→**全链闭环**（双源 gate→双子提交+补钉→终审放行，余 operator 目验）。**批5c 曹丕 gate 已开**（放逐+行殇+颂威+死亡清算侦察 OQ2 定案+pacing 债 000464 捎带；红先绿后回归）。

## 批5c 实现记录（2026-09-21，单子提交，全仓 1373 绿+四包 typecheck 零错）

**5c 侦察定案（OQ2，首项）**：killPlayer（`Game.ts:1380`，唯一死亡出口）内 dieAfter emit（:1393）时死者三区牌均在身（清算 :1395 起）——**现成拦截窗存在无需挪序**（复审补强#1 销案）。「所有牌」定案=手牌+装备区+判定区全部夺入曹丕**手牌**（获得≠装备）。

**放逐**（handler 注册，节命 `xunyu.ts:117-166` 同构）：damageAfter V2-H holder 过滤既有族零 SkillResolver 改动（被打者本人=曹丕）；单窗单发（贴文无「每当」，异于节命逐点循环）；X=maxHp-hp handler 时点快照；翻面=turnOver toggle 同构（已翻面目标再翻=翻回）；chooseTarget 复合窗（allowSelfTarget 省略=目标限其他角色），放弃/缺省/多应答/死人/自己/伪造 id 全 fail-closed（V2-A）。**测试坑记**：identity-5 主公 +1 maxHp（曹操先例）——X 断言用 `p0.maxHp` 动态锚定，不硬编码 3。

**行殇**（killPlayer 显式拦截，据守同形态）：dieAfter 未挂 triggerSkills 挂载清单+killPlayer 不 drain 异步链=事件路由存在清算竞态（Explore 测绘实证），显式驱动为唯一安全形。夺取三区→清死者区→optionalConfirm 窗→确认入持有者手牌/skillId 权威复检 fail-closed 照常入堆（放弃与伪造同分支）。死亡夺牌不发 equipLost（:888 死亡纪律同款）。**V2-D 亲证再+1**：初版无条件 `await this.doXingshangWindow(...)` 被 AC-5 同步前缀钉当场抓红（await 表达式本身即微任务边界，即使被调函数零内部 await）——修=**同步预查持有人存在才进异步段**（据守 endDiscardPhase 正形同款）；有行殇局条件异步+enterDyingState 调用点改 await（唯一非 test 调用点，亲证）。**坑记**：identity-5 随机身份下主公杀忠臣惩罚会弃光凶手含刚夺的牌（官方正确行为）——夺牌场景测试用内奸身份隔离奖惩分支。

**颂威**（performJudge 显式驱动）：zhu 技 triggerSkills 被手动技门禁跳过（:1931）=事件路由不可达（Explore 测绘实证），显式驱动为唯一路径且零 SkillResolver diff（无需 judgeAfter anyTarget 逃生舱）。门禁五轴：持有者存活≠判定者/判定者存活/判定者 p.faction=wei/最终生效牌黑色（spade|club=matchesJudgeColor 口径，鬼道替换已在 settleSuccess 前收敛）/终局门。**决策权=判定者**（「其可以令你摸一张牌」）——optionalConfirm 问判定者，窗协议不含归属校验（发动应答=useSkill skillId Socket 通用分支只校验窗匹配，client 按 promptQueue[0].type 通用渲染）=零协议/client diff 实证；AI 判定者 default 早退不授予（F034）。主公技身份门 v1 不做（护驾/救援/黄天池现状，OQ5 v2 另批）。

**护栏同步**：名册 26→27（length 断言 7 处+Set 唯一性断言 4 处=**两形态十一定**，批5b 的「九处」实勘含 Set 形态漏计——本批补记）/AI 编队值 caopi=5/client 纹章 ImperialCrownGlyph（文帝冕冠，fill=currentColor 纪律）。

**测试清点**：f039-xingshang 8 + f039-fangzhu 7 + f039-songwei 8 = 23 新钉；**红先绿后严格执行**（终审注记#2 兑现）：14 红→23 绿，红相构成逐条与文件头预注一致（9 绿=负向钉红相预期内）。突变确证 ×3（方向性如实申报）：A 行殇恒拒恰红 4（全链依赖面）/B 放逐砍翻面+砍摸牌恰红 2（全链+X 快照）/C **颂威黑色门恒放行恰红 1**（红牌负向钉——终审要求的盲区向，验证层独立拦截有钉锁定）。全仓 **1373 绿**（engine 794/client 333/server 246，一次全绿零 flake）+四包 typecheck 零错。

**F039 批5 状态**：三将全部落地（27 将=24+曹仁界+大乔+曹丕）。**AC-c 达成待终审**（送审 @宪宪_review）；余 operator 目验三将。

## 批5c 终审放行记录（2026-09-21，reviewer `@宪宪_review` 回执 000518，零修单两条 cosmetic 注记）

**送审五重点逐一亲核全真**：①行殇 V2-D 条件异步——条件门三轴亲证（running+存活者含技+非死者本人），无行殇局 killPlayer 全同步体零 await，生产唯一调用点 :1874 已 await 亲证（其余调用点全在 server test 文件=fire-and-forget 语义保持）；**突变 X 砍条件门（恒 await）→恰 1 红落 AC-5**——dev 申报的「初版被 AC-5 当场抓红」独立复现成立；②颂威窗决策权方向——optionalConfirm 问判定者（askForSkillConfirm(owner)），AC-2 钉死 prompts 落 p1；③颂威黑色口径——鬼道替换 while 循环在 settleSuccess/judgeAfter 前收敛亲证，`judgeCard` 逐次重赋值=钩子消费最终生效牌（reviewer 附注：谓词闭包内定义+钩子处 inline 复写语义一致非字面同源，知悉级）；④三技共存面——零 interaction ×3 亲证，songwei 零 trigger=事件路由**结构性不可达**（AC-1 钉死 trigger undefined，比门禁跳过更硬），fangzhu 走 V2-H holder 过滤既有族（AC-6），放逐翻面与解围b 翻面拦截跨技能链路正确；⑤名册护栏实勘更正属实（7 length+4 Set=两形态十一定亲数）。

**独立验证**：全仓 **1373 绿**（engine 794/client 333/server 246，与申报逐位一致）+四包 typecheck 零错+零 flake；**突变独立抽验 ×2 走 dev 清单外方向**——X 砍行殇 V2-D 门恰 1 红 AC-5 / **Y 砍颂威势力门（盲区向，dev 只突变了花色门）恰 1 红 AC-4 非魏零窗钉**——两个 load-bearing 门独立钉锁定，无批5a 式「恒放行零红」盲区。树还原零残留，还原后 23/23 绿。

**两条 cosmetic 注记**：①颂威窗文案视角——判定者收到的文案「张三 是否发动【颂威】？」，他是授予方，可打磨为「是否令曹丕发动」（client 零 diff 范围，攒下个 client 面批顺手）；②名册断言旁注释滞后（值 27 注释写 25→26）——`ff30e92` 已兑现（9 注释+1 用例标题，护栏族+F039 全五文件 145/145 绿亲跑）。

## F039 批5 全链收官（2026-09-21）

**批5 三批终审全部零阻塞修单放行**（5a 回执 000485 / 5b 回执 000492 / 5c 回执 000518），红先绿后纪律批5c 完整回归（reviewer 评语：三批里质量面最干净）。三将（曹仁界/大乔/曹丕）全部落地入册，**27 将名册齐**；AC-a/b/c 全达成；翻面机制（F036 批4a 回合流）自此有真实武将消费者三面覆盖（据守翻面置位+放逐翻面他人+解围b 翻回正面拦截）。余 **operator 目验三将**（ACCEPTANCE 重点复验队列已登记，目验后 feature 归档）。

** pacing 债 000464 同日收官**（捎带载体本 feature，非 F039 因果面）：红相负载复现取证→根因=主公抽中 optionalConfirm 技武将时开局装配弹「你可以」确认窗 30s 挂起（测试 client 无应答者，game:state 广播推迟 ≥10s 判红；抽将概率与负载无关）→修 `541bee4` E2E 自动弃权器（窄白名单 optionalConfirm/viewTopRearrange→pass，产品零变更）→负载下 15/15 绿含 6 轮自然命中即时化解（命中局装配 5-13ms）→**终审放行**（reviewer 回执 000524：pass 路由安全=handleAction 首行窗分支优先亲证、独立 7 轮 4 文件组合 147/147 全绿含 **4 轮观星窗自然命中**=白名单第二类直接验到）。注记#2 勘破表述修正：identity8 attachCtx L134 既有 socket 面 defaultRespond 兜底应答器与白名单**不构成冲突**（认领面全桃窗/respondCard 型，双应答器第二 pass 漏发语义与修前一致）——「零撞车」结论维持、论据覆盖面修正入任务档案；declinePrompt 窗弃权/回合过语义分窗加固攒下个 server 面批。家族终态：identity5 超时签名=已根修闭合；f023 bad port 签名=30+ 轮未复现未定案，插桩面保持在岗自动取证。

## 终审两条注记攒批兑现（2026-09-24）

- **注记#1 颂威窗文案授予方化**：askForSkillConfirm 增可选 `granteeName`（技主显形），doSongweiWindow 传入 holder.name——判定者窗文案由主语错位的「X 是否发动【颂威】」改为「X 是否令 曹丕 发动【颂威】」；缺省形态不变（guose/liuli/据守/双雄/涅槃/节命全族=问者即技主，零受扰）。红先绿后 AC-9 钉窗文案（f039-songwei 9 用例）。client 零 diff（通用 prompt.message 渲染既有）。
- **注记#2 declinePrompt 窗弃权分语义**（server 面批，承载于 F039 攒批 commit）：`pass`=回合「过」专责；新 `declinePrompt`=窗弃权专责——provider 窗内归一化为 pass 应答（四窗型分支零改，老 client 向后兼容），GameRoom/OfflineGameMode 双轴显式 `case 'declinePrompt': return false`（迟到/漏发弃权零副作用，永不误终出牌阶段）；client 三处窗弃权（观星 skip/放弃响应/技能目标放弃）+ helpers 自动弃权器 + identity8 兜底应答器全改发 declinePrompt。红先绿后 6 用例（decline-prompt-semantics.test.ts：观星窗 cancelled 钉修前红）。全仓 1380 绿（engine 795/server 252/client 333）+ 四包 typecheck 过。

**攒批终审放行**（2026-09-24 reviewer `@宪宪_review` 回执 000552，零修单零注记）：Item A 缺省分支逐字一致+行殇窗问者=技主判别准确；Item B 归一化在 pending 检查后（承重墙位置正确）+对照钉=语义分离两侧都有钉+identity8 discard 分支保留 pass（相位语义非窗弃权，未一刀切）；独立复跑 1380 绿逐位一致+突变 Z 砍归一化恰 1 红落观星 cancelled 钉（reviewer 披露：该钉为归一化面唯一判别钉，当前在位无缺口）。F039 注记挂账清零，余 operator 目验三将。
