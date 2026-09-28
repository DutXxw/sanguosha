---
feature_ids: [F043]
related_features: [F042, F018, F039]
topics: [heroes, engine, zhu, interaction-model, give]
doc_kind: spec
created: 2026-09-27
---

# F043: 黄天交互模型重写——交牌人轴 + 手动通道 actor 轴(F042 终审注记#1 兑现)

> Status: **批3 终审放行·全链收官**(2026-09-28,批3=AI 交牌人策略 OQ-C 兑现,实现 `83c24dc`;批1 `63c783c`+批2 `a7c76e6` 均已终审放行收官——黄天 spec→批1→批2→批3 四批全链闭环)｜ Owner: @宪宪_研发 ｜ 来源: F042 批1 终审注记#1+实现批新发现节(reviewer 立项建议)+co-creator「继续下一步开发」授权侦察(gate 卡实现不卡 spec)
> **spec 终审**: reviewer @宪宪_review(glm_5.3) 2026-09-27 **放行,两条注记**(spec `e4a9055`):五层断层锚点逐处亲核属实+官方口径 provenance 标注合格+AC 结构可验证;OQ-A 终审立场=**A**(B 经注记#2 修正后更贵,C 一票否决),供 operator 参考。注记#1=第六层断层(手动通道相位轴权威缺口,本版已补+定案8);注记#2=方案 B 成本低估(本版已修正)
> **gate seal(2026-09-27,实现批放行)**: OQ-D 达成——官方规则集3.0(gltjk 权威整理,v3.0 20140716)引文「黄天——主公技，其他群势力角色的出牌阶段限一次，其可以将一张【闪】或【闪电】交给你」(「其」=「该角色」=交牌人,版本措辞差异零语义分歧)+五源转载收敛=**六源零分歧 seal**;OQ-A 终定 **A**(review 终定,F042 OQ-B「review 终定」同权;operator 2026-09-27 14:01 UTC「继续下一步开发」放行信号)——实现批红先绿后开工
> **批1 终审(2026-09-27,reviewer @宪宪_review)**: **放行,零修单,一条知悉注记**(实现 `63c783c`)——spec 七定案逐条兑现亲核:①AC-5 fail-closed 突变确证(reviewer 废 fail-closed 首行→恰 1 红精确落 AC-5 钉,黄天自有 15 钉不受扰);②AC-6 mode_gate 与 F042 谓词 mode 轴分层不冲突(canTrigger 谓词语义不变,端到端 1v1 黄天维持死技不抢跑批2);③once 键 actor 分支存量零迁移+拒绝不烧额度(`result.executed` 才 markOncePerTurn=官方「没交成不算用过」);④giveCard 六轴校验全在变更段前零部分执行面+张角已死拒钉兑现;⑤定案8 相位断言只对 actor 轴技生效(no_actor_axis 前置拦截=存量手动技零迁移,存量缺口 BACKLOG 观察项另批)。独立验证: engine 823/823(807 存量+16 新钉)+server 252/252+四包 typecheck 零错(照 gotcha 先 build)+client 333 零 diff 面基线+树还原零残留;gate seal(OQ-D 六源零分歧+OQ-A review 终定)review 认可,operator 保留事后否决权。**注记#1(知悉级→OQ-F)**: 双通道 `sourceFaction=playerObj.faction` 单轴,askFactionPlay 先例(SkillResolver:684-689)有 hero.faction 双轴回退——Player.faction 实勘在位现状正确,未来自定义武将 hero.faction≠player.faction 构造时判定会偏,彼批回头
> **批2 终审(2026-09-27,reviewer @宪宪_review)**: **放行,零修单,once 裁量接受,两条知悉注记**(实现 `a7c76e6`)——四件逐项亲核:①`huangtianGiverEligible` 五轴与 engine 语义逐轴对齐(mode/phase/群势力活体/no_owner+F042 身份门/self_submit;identity 缺省防御✓;张角活体轴 client 偏严一档=藏入口省必败往返,方向正确);②`costCardNames` 点选门+提交镜像同源 `isCostCardAllowed` 单判闭环(牌不在手牌亦归 offAxis 拒;无轴恒 true 钉证存量零迁移);③虚拟注入不过 isPanelSkillVisible=正确设计(黄天资格独立单源,混入 owner-centric filter 反而语义错位);④count>0 门全池唯一命中 huangtian 自身,存量零误伤。独立验证:红相 13 起逻辑自洽+复跑 client 348/348+四包 typecheck 零错+突变确证(砍 mode_gate 首轴→恰 1 红精确落 AC-6 镜像钉)+树还原零残留。**注记#1(知悉级→OQ-G)**: client identityGate 前缀式 `startsWith('identity')` vs engine 白名单式 `identity-5/8`——当前值域零分歧,假想未来 identity-6 模式 client 偏松一档(入口出现→引擎拒),新模式批回头对齐。**注记#2**: `packages/client/tsconfig.tsbuildinfo` 被 git 跟踪(非批2 引入)——顺手治理随收官 chore 落地(gitignore 已有 `*.tsbuildinfo`,补 `git rm --cached` untrack)
> **批3 终审(2026-09-28,reviewer @宪宪_review)**: **放行,零修单,两条裁量均接受**(实现 `83c24dc`)——五面核验:①资格轴单源复用 `checkActorAxisGate` 原样调用零镜像漂移,faction 预过滤论证成立(官方群势力轴在 canTrigger matchFilter 层不在 gate,缺预过滤=每轮 do-loop 20 次空转,`maxIterations=20` :83 亲锚);②once 预检键 `${player.id}:huangtian` 与批1 定案4 一致,resolve 层 `SkillResolver:221` 权威检查在位=双层闭环,「拒绝不烧额度」语义全链保持;③策略轴论证成立——**闪电优先无 hp 门是正确的不对称**(卸雷=自保+资主双正收益,交出的是手牌选择权非自动挂雷,张角侧挂不挂是其后手决策),冗余闪 ≥2 且 hp>2(残血单闪=自保底仓);④挂钩在制衡后出牌循环前,once/资格不符恒 null 零扰动,1v1 守卫钉在位;⑤OfflineAIPlayer actor 分支镜像批1 OfflineGameMode 蓝本逐字核(存量技 `holderId/resolvePlayer` 初值不变,event 字面量改 eventData 构造内容同三键=逐字节等价),gate 拒=warn+跳过合理(AI 无 UI 上报面)。独立验证: 复跑 engine 835/835(823+12)+server 253/253(252+1)+四包 typecheck 零错(照 gotcha engine build 先行)与申报逐位一致;突变确证砍「反贼不资敌」轴→恰 1 红精确落意愿钉,树还原净。裁量①策略值全 v1 主观(F004 家风「简单可测非最优」,细化留 v2)②gate 拒=warn+跳过纯兜底,均接受。**黄天自此 spec→批1(引擎/server 重写)→批2(client 入口)→批3(AI 轴)四批全链闭环——第一个从六层断层死技修到引擎/client/AI 四面可玩的完整链路**
> 侦察批红线(历史,已解除): F218 纪律——官方口径一手贴文未到,本 spec 不进实现;交互模型 Decision Packet(OQ-A)待 operator 拍板

## Why

- **F042 终审注记#1 定性**:giveCard 交牌人轴(源手牌消费+交牌询问)从来缺失——candidates 全程取 `player.hand`(resolve 的 player=张角本人),收敛后 splice+push 同一玩家=恒等操作,实际效果仅剩 skillTriggered 事件广播。官方黄天语义=「**其他群势力角色**将牌交给张角」,交牌人是别的群角色而非张角自取
- **玩家可感知功能缺失**:黄天全链路不可发动(F042 实现批新发现节红相实证,主公亦然),主公技是身份局核心体验面(reviewer 立项立场,F042 载)
- **死技修复=整体重写非补丁**:交牌人双玩家 hand 轴+交牌询问交互模型,不是「补 event 构造后即正确」(F042 注记#1 原话,防另批猫误判)

## 机制面断层盘点(实勘 2026-09-27,六层——#6 为终审注记#1 增补)

| # | 断层 | 锚点 | F042 已载? |
|---|------|------|-----------|
| 1 | **归属门 actor≠owner**:三手动通道 `playerOwnsSkill(actor)` 校验提交者持有技(F033 V2-A 安全门),黄天技主=张角、官方发动者=群角色 → 官方流程恒被拒。比 filter 断层更深一层——补 event 构造也过不了这道门 | GameRoom:349 / OfflineGameMode:284 | **否,本 spec 实勘新增** |
| 2 | **filter/event 构造缺失**:三通道 event data 只含 `{phase,targetIds,cardIds}`,`source/sourceFaction` 缺失 → matchFilter({sourceFaction:'qun',notSelf:true}) 恒 false | GameRoom:351-357 / OfflineGameMode:286-292 / OfflineAIPlayer:120-126 | 是(新发现节) |
| 3 | **giveCard 交牌人轴缺失**:candidates=张角手牌,splice+push 同玩家=恒等操作 | SkillResolver:702-724 | 是(注记#1) |
| 4 | **限一次轴双缺失**:①DSL 未挂 `limitOncePerTurn`;②现有 ONCE_PER_TURN_KEY 键=`${player.id}:${skillId}`(SkillResolver:17-20/:164),resolve 的 player=技主张角 → 直接挂键=「张角每回合全局一次」≠官方「**每交牌人**每出牌阶段一次」 | standardHeroes.ts:141-149 / SkillResolver:164 | **否,本 spec 实勘新增** |
| 5 | **驱动层回合守卫双向定性**:handleAction 入口拒绝非当前回合玩家的一切主动动作 → ①giver 在自己回合提交天然通过(时机轴的**回合归属半轴**免新增断言;相位半轴见断层6);②「张角代发/被动方发起」模型与该守卫正面冲突,不可行 | GameRoom:277-286 | **否,本 spec 实勘新增** |
| 6 | **相位轴权威缺口(spec 终审注记#1)**:三手动通道 event 构造 `phase:'play'` 硬编码——「出牌阶段」半轴 server 侧零权威校验,自己回合任何相位提交均被构造成 phaseStart:play 过 trigger 匹配,相位轴现状=client UX 约定非 server 权威(与「服务端权威」原则缺口)。黄天路径批1 顺手加真实相位断言(定案8);存量手动技共享缺口另批(BACKLOG 观察项在案) | GameRoom:350-358 / OfflineGameMode:285-292 / OfflineAIPlayer:120-126 | **否,reviewer spec 终审挖出** |

- **phase 双门禁(Game:2043-2068)定性不变**:zhu/active 手动技 trigger 字段仅时机装饰,黄天修复落手动通道,不碰事件路由(F042 盘点表结论延续)

## 官方口径(F218 provenance:转载级五源收敛,一手 gate 待 operator 贴文)

**收敛文本(标准版/OL 通行)**:

> 主公技，其他群势力角色的出牌阶段限一次，该角色可以将一张【闪】或【闪电】交给你。

- **语义五轴**:①发动权=其他群势力角色(活体、非张角);②时机=该角色**自己的**出牌阶段;③选牌权=交牌人从**自己手牌**自选一张【闪】/【闪电】;④交付=交牌人手牌→张角手牌;⑤张角=被动收牌,**无否决窗**(「可以」归属交牌人,官方文本未给张角决策点)
- **来源(转载级)**:[游侠网·张角攻略](https://gl.ali213.net) / [4399·一将成名风包张角](https://my.4399.com/yxtouch/ziliao/6986) / [知乎·三国杀重置计划标准版](https://zhuanlan.zhihu.com/p/235444963) / 腾讯阅读·神话再临调整(旧文案变体「群雄角色可以在他们各自的出牌阶段交给你一张【闪】或【闪电】，每阶段限一次」——语义同构) / 百度知道(旧版文案)。BWIKI/sanguosha.com 官方页本环境网络拦截未能直读,一手贴文 gate 留 operator
- **版本注记**:谋张角扩展文本(增【黑桃】手牌轴+获得闪轴)不在本 scope;现行 DSL description(standardHeroes.ts:144)已与标准版收敛文本一致,不动
- **gate 纪律**:同 F042 批2 先例——一手来源前不进实现批。**已 seal(2026-09-27)**:官方规则集3.0(gltjk)索引直引+五源转载收敛,六源零分歧(措辞「其」vs「该角色」=规则集规范化 vs 卡面原文,零语义差)

## 交互模型选项(Decision Packet → operator,OQ-A)

| 方案 | 形状 | 优点 | 代价 |
|------|------|------|------|
| **A. DSL actor 轴(推荐)** | def 显式声明 actor 维度(如 `actor:'others'`)→ 三手动通道改 holderId=技主+event.data.source=actor,playerOwnsSkill 换 actor 资格校验(fail-closed:仅显式声明技放行);giveCard 重写读双玩家 hand 轴 | 发动权归属精确对齐官方;通用原语利好未来「他人代发」技族;复用 operator bug④ 显式选牌通道(F018 先例) | 触碰 V2-A 归属门安全语义,须 fail-closed 钉守护;三通道同步改;client 需给交牌人新 affordance |
| **B. 交牌询问窗(askFactionGive 族)** | 引擎在群角色出牌阶段经 ResponseManager 弹窗问「是否交给张角一张【闪】/【闪电】」(响应路径经 hasPending 旁路回合守卫,GameRoom:273-275 可行) | 不动归属门;每阶段一次天然 | **spec 终审注记#2 成本修正**:「引擎阶段开始主动询问他人技」是**新机械非成熟复用**——五谷=事件驱动结算询问,观星/据守=holder 自己的技窗,现系统无此模型;时机偏差玩家可感知(想先出几张牌看局势再决定交不交)——比初稿评估更贵更偏 |
| **C. 黄天专用 action(不推荐)** | server 新增 `huangtianGive` 专用 handler | 半径最小 | 武将技硬编码进 server 路由,违反「规则引擎优先/数据驱动」家规;后续同族技重复付税 |

**spec 推荐 A**。review 定夺 + operator 拍板后进实现批。

## 定案(草案,review 定夺)

1. **actor 轴形式**:def 显式声明消费,未声明技经「他人提交」恒拒(fail-closed,V2-A 同哲学);actor 资格(sourceFaction/notSelf/活体)走既有 filter 轴,event.data 补 source/sourceFaction 后 matchFilter 自然生效
2. **门禁协同零改动**:canTrigger holderId=技主张角,F042 批1 身份门谓词原样生效(张角非主公→禁);实现批含「actor 轴不破 F042 五钉」回归面
3. **giveCard 整体重写**:源=交牌人手牌(显式 cardIds ∈ filter.cardNames 全量校验,非法整体拒绝零副作用,F018 giveCards 校验形同构),收=张角手牌;skillTriggered 带 giver/receiver 双轴;AC-3 不变量钉保留改造(牌流向=交牌人→主公张角)
4. **限一次轴**:每交牌人每出牌阶段一次——键绑 actor(oncePerTurn 键家族扩展,键形式实现批定;红相含「两 giver 各一次」钉;存量键 `${playerId}:${skillId}` 消费面零迁移)
5. **张角无否决窗**(官方文本无 veto;若 operator 要 UX 确认窗=有意偏差,OQ-B)
6. **AI 轴批1 零 diff**:黄天无 cost 字段,AIDecisionEngine.canUseSkill(:156-163)恒 false=天然保守(F034 先例);交牌人策略另批
7. **批切分**:批1=engine 重写+server 三通道 actor 轴+钉族(红先绿后);批2=client 交牌人 affordance(skillTargeting/App 按钮模型现状 owner-centric,**F042 定案4 client 零 diff 在本 feature 不可延续**);AI 策略批3 候选
8. **相位断言轴(spec 终审注记#1 兑现)**:黄天 actor 校验路径加 server 真实相位断言(`game.getPhaseMachine().getCurrentPhase() !== 'play'` → 拒,API=Game:1623 getPhaseMachine/PhaseMachine.getCurrentPhase 既有消费先例 :295/:930)——新代码零历史包袱顺手修;**存量手动技共享相位缺口不在 F043 scope**(逐技修=补锅匠反模式,全通道同根应另批一次收口),BACKLOG 观察项在案

## Acceptance Criteria(草案)

- [x] AC-1(批1): 身份局主公张角+群势力交牌人,交牌人出牌阶段发动黄天:交牌人手牌-1(所选【闪】/【闪电】),张角手牌+1 同牌,skillTriggered 事件含 giver/receiver 双轴(f043 AC-1 双钉:手牌转移+EventBus 双轴捕获,EventBus payload 在 GameEvent.data 内)
- [x] AC-2(批1): 非群势力交牌人/张角自己提交/张角已死(活体校验)/非出牌相位提交(定案8 相位断言)/非法 cardIds(非闪闪电/不在交牌人手牌/数量≠1)→ 整体拒绝零副作用(f043 AC-2 七钉:canTrigger filter 两+resolve 拒绝面五;相位轴=checkActorAxisGate phase_gate 钉)
- [x] AC-3(批1): 非主公张角(identity 局)→ 禁(F042 批1 门在 actor 轴下仍生效:canTrigger holderId=技主零改动,f042 钉族全绿+f043 filter 放行侧两钉)
- [x] AC-4(批1): 每交牌人每出牌阶段恰一次(once 键绑 actor=onceSourceId 分支:同 giver 键占用二次拒+p2 占用 p1 不受影响隔离钉;存量键格式零迁移)
- [x] AC-5(批1): 归属门 fail-closed 钉——未声明 actor 轴的技(制衡)经 checkActorAxisGate 恒拒 no_actor_axis(V2-A 回归守护)
- [x] AC-6(批1): 1v1/kof 维持现状死技(F042 批2 OQ-A gate 前:checkActorAxisGate zhu 技 mode_gate 显式收口——F042 谓词 mode 条件在 1v1 不拦,防黄天复活抢跑批2)
- [x] AC-7(全批): 全仓绿+四包 typecheck 零错(engine 823=807 存量+16 新钉,红相先证 14 红|2 绿;server 252;client 333;四包 build+tsc 零错;server 验证前 engine 先 build 红线遵守)

## Dependencies

- F042(批1 身份门+注记#1+新发现节,已收官)
- F018 giveCards 显式选牌/目标通道先例(校验形同构)
- F039 zhu 池盘点(黄天死技断层定性源头)

## Risk

- **归属门旁路=V2-A 安全面**:actor 轴是 F033 归属门立起来后的首个合法旁路,fail-closed 钉(AC-5)必须先红后绿
- 三通道(GameRoom/OfflineGameMode/OfflineAIPlayer)同步漂移——统一 helper 或逐点钉对齐
- once 键家族扩展碰存量键消费面(制衡/仁德/离间/缔盟)——键设计须零迁移
- server typecheck 走 engine dist 产物——改 engine 先 build(既有红线)
- client 批2 的交牌人 affordance 是新交互形态(非当前按钮 owner-centric 模型),UI 细面实现批实勘

## Open Questions

- ~~OQ-A~~ **已终定 A**(2026-09-27):review 终定(F042 OQ-B「review 终定」同权,架构 OQ 收口权在 review)+operator「继续下一步开发」放行信号——spec+review 双推荐落定
- OQ-B: 张角 UX 确认窗——官方无 veto,默认不做;operator 若要=有意偏差项
- OQ-C: AI 交牌人策略(给不给/给哪张)——批1 保守零 diff,策略另批立项。**批3 送审中(2026-09-28)**:AIDecisionEngine.decideHuangtianGive 交牌人侧独立轴——资格轴单源=checkActorAxisGate 原样复用(零镜像漂移)+faction 预过滤(官方「群势力」轴在 canTrigger matchFilter 层不在 gate,缺它=do-loop 20 轮空转)+once 态预检(ONCE_PER_TURN_KEY,zhihengUsed 同构);策略轴=反贼不资敌/忠臣给/内奸给(filterEnemies 先帮主公同构)+闪电优先卸雷/冗余闪(≥2 且 hp>2)才给;decidePlayPhase 挂钩(制衡后出牌循环前,闪电交张角严格优于自己赌雷);OfflineAIPlayer useSkill 分支补 actor 轴(镜像批1 human 通道 OfflineGameMode:297-311 蓝本,存量技零迁移)
- ~~OQ-D~~ **已 seal**(2026-09-27):官方规则集3.0(gltjk)引文+五源转载收敛=六源零分歧,实现 gate 开启
- OQ-E: 谋张角变体(黑桃手牌轴+获得闪轴)是否另批入 backlog
- OQ-F(批1 终审注记#1,知悉级记档): 双通道 sourceFaction 取 `playerObj.faction` 单轴 vs askFactionPlay hero.faction 双轴回退先例(SkillResolver:684-689)——Player.faction 实勘在位,现状正确;自定义武将批引入双势力判定时回头此点
- OQ-G(批2 终审注记#1,知悉级记档): client identityGate 前缀式 `startsWith('identity')` vs engine 白名单式 `identity-5/8`——当前值域零分歧;假想未来 identity-6 模式时 client 偏松一档(入口出现→引擎拒),新模式批回头对齐
- OQ-H(批2 留观,reviewer 裁定不必做): once 每交牌人每回合轴 client 不镜像——server 独占态,二次提交引擎拒→`❌ 操作失败` 如实反馈;若未来裁定须前端隐藏,转批3 备选
