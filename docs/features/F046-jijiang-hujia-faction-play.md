---
feature_ids: [F046]
related_features: [F042, F043, F044, F014, F036]
topics: [heroes, engine, zhu, interaction-model, faction-play]
doc_kind: spec
created: 2026-10-08
---

# F046: 激将/护驾势力代出交互链——zhu 交互技族活体化(askFactionPlay 广播桩重写)

> Status: **批1 激将全时刻收官+终审放行**(2026-10-10,红先绿后真红5 账本兑现+绿相窗链落地+终审收官补钉;全仓绿 engine 854/server 266/client 348+四包 typecheck/build;spec v2 落定 2026-10-08,v1 review 退回修单①② reviewer @宪宪_review `000749`,批1 终审放行 reviewer @宪宪_review `000783`)｜ Owner: @宪宪_研发 ｜ 来源: co-creator 实机反馈「刘备的主公技似乎没法使用」(000696)+「继续下一步开发」授权(000744,优先级自决 F046 先:bug>增强,通报在案)
> **spec v1 终审(2026-10-08,reviewer @宪宪_review)**: 退回 v2——锚点亲核账本全绿(广播桩/零消费者/时机错挂/needPlay 装饰/三 ask 点/zhu×5 普查/hasPending 旁路/身份门第4参),triage 勘误处理认可;硬修单=主动面无杀入口缺口+与 F044 门真实相交(修单①),轻订正=zhu 普查措辞(订正②);OQ-B=方案 A/OQ-D=维持 confirm 窗/OQ-A=有条件确认(v2 落定即视同开闸)
> **triage 勘误(2026-10-08 实勘订正)**: F044 期 triage「jijiang 全仓零实现=黄天同族死技」**不成立**——DSL 已接通用 effect `askFactionPlay`(SkillResolver:737),engine 测试在绿(newfeatures.test.ts:239 断言 resolve 后 triggered=true)。真实断点见断层盘点:实现是**广播桩**非交互链,且时机轴错挂。教训:按技名 grep 漏通用 effect 类型(「碎片够了」家族病,勘误已记 memory tag: 勘误/F046-triage)

## Why

- **co-creator 实机可感知**: 身份局刘备主公技无任何可用入口/可感知效果(000696)
- **实勘根因①——effect 是广播桩**: `askFactionPlay` 仅 emit `skillTriggered{skillName:'势力请求',candidates}` 即返回,全仓 grep「faction_play/势力请求」唯一命中=emit 点本身——零询问窗、零代出、零虚拟牌消费,**交互链整体缺失**
- **实勘根因②——时机轴错挂**: trigger=`cardUsed` 挂在「任何人使用杀**之后**」(filter 无 selfSource,f042-zhu-identity-gate.test.ts:139 实证 p1 用杀→p0(刘备)可触发),官方语义是「刘备**需要**使用或打出杀时」的**前置**决策。现状=事后广播,且身份局每次任意杀都触发(噪声面+语义错位双重伤)
- **同族同伤**: 护驾(曹操,闪/魏,standardHeroes.ts:58-66)同 shape 同断

## zhu 技族普查(订正②后措辞,v1 review 亲核)

全量 zhu×5: **激将/护驾=广播桩死面(本 feature 范围,交互链缺失)**;其余三张**均已在活面且皆为交互型**——黄天(F043 giveCard 窗+actor 轴)、颂威(F039 performJudge 显式驱动+optionalConfirm)、救援(healAfter 自动链)。两活面交互案=本 feature 窗链设计**模式库指针**(窗型/纪律先例),非「非交互型」。

## 断层盘点(实勘 2026-10-08)

| # | 断层 | 锚点 |
|---|------|------|
| 1 | **effect=广播桩**: emit「势力请求」即 return,零消费者 | SkillResolver:737-754 |
| 2 | **时机轴错挂**: cardUsed=用后广播,官方=需要时前置询问;无 selfSource→任意人的杀都触发 | standardHeroes.ts:35 / CardEffectResolver:164(emit 点) / f042 测试:139 |
| 3 | **needPlay 语义漂移**: matchFilter 中 `needPlay` 仅=「event.data.cardName 存在」——与官方「需要使用/打出」时机语义无对应,纯 DSL 装饰字段 | SkillResolver:973 |
| 4 | **交互链缺失**: 无发动确认窗+无按座次代出扇出+无「视为刘备使用/打出」虚拟消费 | (缺失面,非错实现) |
| 5 | **主动面无杀入口缺失(v1 review 修单①增补)**: 官方激将招牌场景=刘备**无杀**时激将(空手激将/无杀应借刀)——v1 方案 A 主动面挂点=useCard 声明点,无杀→无声明→挂点永不触发,反馈最可见的一半不闭合 | (缺失面) |
| 6 | **AI 轴未定**: respondCard 应答机在位(AIResponseProvider:9-21/ResponseManager:59-64),但「蜀角色是否代出」官方可选语义无保守纪律落点 | ResponseManager:59 |

## 已有可复用基建(实勘,F043 式六层重写**不需要**)

- **响应窗原语**: ResponseManager `respondCard` 结构化窗(dodge/peach/slash/nullify/pindian/判定替换全在用)——三个「需要出杀」ask 点现成: 决斗 :254 / 南蛮 :264 / 借刀 :363,即官方「需要使用/打出杀」时刻的天然挂点
- **optionalConfirm 独立窗型**: F036 双雄先例(ResponseManager:402+,F034「你可以」保守纪律:skillOptions 不触发发动)
- **虚拟牌消费先例**: `prepareAsPlay`/`UseAsOptions.asName` 显式转化出牌(CardEffectResolver:143)+桃型代救 virtualCard(SkillResolver:672)
- **身份门零改动**: F042 zhu 身份门=canTrigger 第4参(Game:2083);1v1/kof 死技维持(F042 批2 OQ-A gate 未决)
- **非自己回合响应无守卫冲突**: 响应窗走 hasPending 旁路回合守卫(F043 spec OQ 注记,GameRoom:273-275 先例)——蜀角色代出天然合法
- **F044 OQ-③ 预留轴**: DSL manual 轴「新技立项起声明」——本 feature 正是兑现时刻(修单①修法)

## 官方口径(F218 provenance: 转载级收敛;OQ-A 已有条件确认,seal 随 v2 落定视同开闸)

**收敛文本(标准版/OL 通行)**:

> 激将——主公技，当你需要使用（或打出）【杀】时，你可以发动——其他蜀势力角色按行动顺序依次选择是否打出一张【杀】，若有角色打出此【杀】，视为你使用（或打出）了【杀】。

- **语义五轴**: ①发动权=刘备本人(可选);②时机=需要使用/打出杀时——响应面(决斗/南蛮入侵/借刀杀人被问杀)+主动面(有杀声明拦截+**无杀主动发起**,修单①);③代出权=其他蜀势力活体,按行动顺序依次可选;④消费=代出者手牌-1,该牌视为刘备使用/打出(虚拟牌,官方非「交给」);⑤唯一性=首家打出即止,全员未出=未发动
- **护驾同构**: 闪/魏势力(曹操),时机=需要使用/打出闪时(批2)
- 现行 DSL description(standardHeroes.ts:33/:61)与收敛文本一致,不动
- **OQ-A 裁定(v1 review)**: 五轴与标准版口径独立对照零分歧;seal 待修单①落定(v2 已落),视同开闸(卡实现不卡 spec,F043 OQ-D 先例语义内)

## 方案(review 已裁定 OQ-B=**A**)

| 方案 | 形状 | 优点 | 代价 |
|------|------|------|------|
| **A. 时机重挂+显式窗链(已定)** | 移除 cardUsed 自动链挂载;四入口显式窗链: 响应三 ask 点(决斗/南蛮/借刀)+主动面(**有杀声明拦截+无杀 useSkill 手动入口**,两路汇一扇出窗链) | 官方全时刻含无杀招牌场景;复用三窗原语零新机械;拆除现状伪广播 | 四挂点侵入(ResponseManager 三 ask+useCard 声明路径),回归面=杀族全量+F044 门判据扩展,由逐点回归钉+AC-7/8 承接 |
| ~~B. 仅响应面~~ | — | — | **已驳回**(review 裁定:留死主动面=反馈不完全闭合,且无杀入口恰是招牌) |
| ~~C. 专用 action~~ | — | — | **已驳回**(违「规则引擎优先/数据驱动」家规,F043 OQ-A 方案 C 同款) |

批切分: **批1=激将全时刻**(窗链+虚拟消费+manual 轴+钉族红先绿后);**批2=护驾同构**(机制泛化到闪轴);**批3=AI 轴**(代出/发动策略)。

## 修单①(v1 review 硬修单,v2 兑现)——主动面无杀入口+F044 门 manual 轴扩展

- **v1 缺口定性**: 方案 A 主动面挂点=useCard 声明点前置 confirm,只能拦**手里有杀**的声明;官方招牌=无杀激将,挂点永不触发。且 v1「F044 门不相交」注记只对窗链成立:无杀入口必走 `useSkill{jijiang}`,F044 定案2 门(`active ∪ zhu∧actor='others'`)会拒之(reviewer F044 收官突变亲手验过此门)
- **修法(F044 OQ-③ 预留轴兑现)**: jijiang/hujia DSL 加 `manual: true` 声明轴;三通道 F044 门判据 `active ∪ zhu∧actor='others'` 扩为 **`active ∪ manual ∪ zhu∧actor='others'`**——显式声明制 fail-closed 哲学不变,未声明技判据**等价**(存量零破坏,回归钉守护)
- **两路汇一窗**: 无杀入口=useSkill{jijiang,targetIds}→**直接进扇出窗链**(主公自己发动无需 confirm 窗,官方「你可以发动」的决策即发起动作本身);有杀声明拦截照 v1 原设计(confirm 后进同一窗链);同一次声明**零双窗**(拦截即替代,不再可达手动入口)
- **手动入口 V2-A 验证集**(spec 显式): 身份门(F042 谓词)+相位断言 play(F044 相位轴如实上报复用)+manual 轴(F044 门扩展判据)+holder 活体+目标合法(出牌阶段杀目标轴)
- **trigger 装饰化**: manual 轴技进手动通道家族(Game:2046 先例「active/zhu 手动技 trigger 字段仅时机装饰」),真实门=相位+身份+manual 轴,与 active 家族同构

## 定案(v2 落定)

1. **拆除旧挂载**: jijiang/hujia 移除 cardUsed 自动链触达(trigger 重定义或 interaction 标记门禁,F014/F036 先例同构),广播桩代码删除;newfeatures.test.ts:239 旧桩测试重写为拆除钉(红先绿后证据)
2. **窗链形态**: 发动决策→ respondCard 扇出(蜀活体,按行动顺序,首家打出即止,全员未出=未发动回退);响应面=optionalConfirm(刘备)先行(F034「你可以」纪律),主动面手动入口=发起即发动(无 confirm)
3. **身份门零改动**: F042 谓词+mode gate 在全部入口原样复用(canTrigger);非主公/1v1/kof 零窗(AC-5 回归钉族在案)
4. **虚拟消费真牌单源**: 代出者手牌真牌离手→作为刘备的杀进入既有结算(复用转化出牌先例);skillTriggered 带 holder/actor 双轴(F043 giveCard 先例);伪造卡禁令(gainDamageCard 教训:伪造=弃牌堆同 id 状态分裂)
5. **needPlay 字段处置**: 广播桩拆除后该字段成为纯死装饰,随批2 同构泛化时一并清理或注释化(spec 不预支)
6. **client 预期零 diff 面**: optionalConfirm/respondCard 通用渲染在线链路在案(双雄分诊窗/闪响应实证),实现批 grep 实勘确认后落「零 diff」结论
7. **manual 轴(修单①兑现,F044 OQ-③)**: jijiang/hujia DSL `manual:true`;F044 门判据扩 `active ∪ manual ∪ zhu∧actor='others'`,显式声明制零默认放宽;手动入口 V2-A 验证集见修单①节;trigger 装饰化与 active 家族同构
8. **两路汇一窗零双发(修单①)**: useCard 声明拦截与手动入口互斥(拦截触发时手动入口不可达;同一时刻单窗链),AC-8 零双窗钉

## Acceptance Criteria(批1 兑现账本 2026-10-10)

- [x] AC-1: 决斗链(f046-jijiang-faction-play.test.ts:决斗问杀→发动窗→蜀活体代出→续转+代出者手牌-1+holder/actor 双轴;非蜀零窗钉)
- [x] AC-2: 南蛮(打出轴:代出≠自身应答,代出者随后自身南蛮窗照常)+借刀(使用轴:虚拟杀打借刀指定目标,武器不收)各一钉
- [x] AC-3: 声明拦截(代出成功=虚拟杀按原选目标结算,刘备自身杀留手,使用计数记刘备名下)+拒绝发动=原路径零变化钉
- [x] AC-4: 全员未出回退三面(决斗=按无杀受伤/手动入口=false 零状态变化/声明=用自己杀)+零 skillTriggered
- [x] AC-5: 身份门/触发界零窗(非主公 loyalist 零发动窗零代出窗+无 zhu 技零窗)+f042 钉族全绿(载具换相后门语义不变)
- [x] AC-6: 拆除钉 AC-6a(墓碑钉,见勘误③)+AC-6b(trigger 装饰化 cardUsed 失配,真红兑现)
- [x] AC-7: 全仓绿 engine 854/server 264/client 348+四包 typecheck/build(红相 commit 先证 15红/49绿)
- [x] AC-8: ①无杀手动入口端到端(引擎面+离线通道面 f046-faction-play-channel.test.ts)②通道等价性(救援/奸雄 play 相位 useSkill 恒拒)③零双窗(拦截成功后限一次门拒+扇出窗数不增)④相位拒(引擎面 jumpTo draw+通道面 actionResult success:false)
- [ ] 批2(护驾同构:闪轴+魏势力,hujia trigger/filter 随批泛化,FACTION_PLAY_TOKEN 扩表)
- [ ] 批3(AI 轴 OQ-C:蜀 AI 代出策略+刘备 AI 发动策略,批1 三 provider 代出窗一律拒绝在位)

## Dependencies

- F042(zhu 身份门+批2 OQ-A mode gate 未决项,已收官)
- F044(相位轴/type 门+OQ-③ manual 轴预留,已收官——修单①兑现依赖)
- F036 optionalConfirm 窗型 / F034 「你可以」保守纪律 / F014 askTarget 显式询问先例
- F043 交互模型先例(actor 轴/giveCard 重写/批切分家风)

## Risk

- 三 ask 点 hook 侵入 ResponseManager 既有窗序(决斗轮转/南蛮座次/借刀武将轴)——逐点回归钉
- **F044 门判据扩展波及面**: 三通道判据改动=全手动技回归面——等价性钉(AC-8②)+F044 全量钉族回归(AC-5/7)双守护
- 虚拟牌 id/弃牌堆一致性——真牌单源禁伪造(gainDamageCard 教训在案)
- 主动面拦截在 useCard 声明路径,误伤=杀族全量回归——AC-7 承接
- operator 目验成本: 激将全时刻需身份局多角色配合,目验清单实现批随收官投递
- 1v1/kof mode gate(F042 批2 OQ-A)未决——本 spec 沿用「维持死技」现状,不抢跑

## 批1 红相前置实勘(2026-10-10,开工日设计注记)

- **编排形状**: 窗链走 **Game 级编排**(如 `Game.tryFactionPlayAsk(skillId, askedPlayer, ctx) → CardResponse | null`),**不进 SkillResolver effect**(扇出窗链返回牌响应,与 resolve 的 executed/事件语义不匹配);调用方=CardEffectResolver 三 ask case(决斗 :223→askForSlashInDuel :251 / 南蛮 :229→:261 / 借刀 :243→:357)+useCard 声明路径+手动通道。代出窗=respondCard+`title:'激将'`(F027 拼点 title 结构化分流先例 :62),cardFilter types:['slash']
- **AI 保守分支必配(红相设计发现)**: AutoResponseProvider generic slash 分支(:84-89)会自动应答**任何** slash 窗——代出窗若无 title 前置分流,蜀 AI 会无条件代出(资敌面,违反 F034 保守纪律)。批1 AI 轴=代出窗 title 分流一律 'none'(拒绝),OQ-C 策略批3
- **发动窗**: optionalConfirm(askForSkillConfirm :409 先例;三 AI provider 对该窗型 default 不发动=保守天然);主动面手动入口=发起即发动无 confirm(v2 定案7)
- **trigger 装饰化机制取舍(绿相定案点,两案)**: **方案 i**=DSL trigger 改 `phaseStart:play`——自动链 isPhaseEvent 双门(:2067 只放行 passive/locked)天然跳过 zhu,手动通道 trigger 匹配自然过;**波及面: f042 钉族 :82/:124/:139/:190/:198 以 cardUsed 事件为载具,需随批换事件合成(钉的门语义不变,载具换相)——送审显式申报,reviewer 知情**。**方案 ii**=trigger 不动+interaction 显式标记跳自动链(:2075 askTarget 先例)+手动通道 manual 轴技 trigger 匹配豁免——多一处豁免逻辑。绿相定夺,倾向 i(机制更少)
- **消费语义 v1**: 代出者真牌离手走既有响应消费路径(takeResponseCard 族单点权威),结算归 asked(刘备);skillTriggered 带 holder/actor 双轴(F043 giveCard 先例);决斗/南蛮=视为打出,借刀=视为使用(虚拟杀打借刀指定目标)
- **红绿账本计划**: 真红=AC-1(决斗链)/AC-2(南蛮+借刀)/AC-3(声明拦截)/AC-6(拆除钉,现状伪广播)/AC-8①(无杀手动入口);绿钉=AC-5(身份门+mode gate 零窗,f042 门语义钉在位)/AC-8②(判据等价性,F044 钉在位)/AC-8④(相位拒,F044 相位轴在位);AC-4(全员未出回退)+AC-8③(零双窗)随绿相落

## 批1 收官落账(2026-10-10,绿相兑现+红相勘误)

- **绿相定案兑现**: trigger 装饰化=**方案 i**(jijiang trigger `phaseStart:play`,f042 钉族载具换相 7 处门语义不变;**hujia 载具批1 不动**——spec 定案5 批2 同构泛化时随批,红相首跑实证换相过宽翻红缺省零扰动钉后回退);manual 轴三通道判据 `active ∪ manual ∪ zhu∧actor='others'`(GameRoom/OfflineGameMode/OfflineAIPlayer 同构);factionPlay 交互技通道分诊→Game 级编排(受理=return true,actionResult 异步如实上报,离间 async 契约同款);filter{cardName,needPlay} 删除(定案5 提前兑现 jijiang 半边:phaseStart 载具无 cardName 轴,matchFilter 恒拒手动入口)
- **编排落地形状**: `Game.tryFactionPlayForResponse(askedPlayerId) → Card|null`(响应面三 ask 点)+`Game.activateFactionPlayManual(holderId, skillId, targetIds) → Promise<boolean>`(手动入口,V2-A 验证集=manual 轴+interaction 形状+canTrigger 相位/身份门单源+canUseCard 虚拟杀目标轴单源)+`tryFactionPlayDeclaration`(useCard 声明拦截,canUseCard 过后 splice 前)+`runFactionPlayFanout`(扇出=行动顺序自持有者下家起,首家打出即止,takeResponseCard 真牌单源)+`CardEffectResolver.resolveVirtualSlash`(虚拟消费收口:emit cardUsed+resolveSlash 既有结算,**禁再 discardToPile**——双入堆=弃牌堆同 id 状态分裂)
- **红相勘误③(实勘发现,勘误家族第 3 笔)**: 全仓 `on('cardUsed')` 订阅为**零**——Game.triggerSkills 只挂 damageAfter/cardResolved/healAfter/judge*/phase*/equipLost,cardUsed 事件流**从未接入**。断层②「现状=每次任意杀都触发的伪广播噪声面」**不成立**:广播桩仅 resolve 直调可达=端到端死链(v1 review 锚点账本核的是 canTrigger 语义层,未核事件流布线层——「碎片够了」家族病又一次;批1 终审 reviewer 亲证采纳并**自账同犯**:v1 锚点核在 canTrigger 层(f042:139 直调)未核布线层,勘误账两猫各半——家族病账本诚实注记)。AC-6 实际兑现=AC-6a 墓碑钉(现状即绿,守护拆除后零复活)+AC-6b trigger 装饰化(真红)。**不影响方案有效性**(交互链缺失+时机轴错挂两断层照旧成立,拆除+窗链照做);F192 签名若复验此面按本勘误追
- **OQ-E 闭环**: 「势力请求」/faction_play 全仓(client/server src 非测试)消费面=**零**,拆除无未知消费方 ✓
- **定案6 闭环**: client respondCard 通用渲染在位(App.tsx:915/1082/1502/1534),prompt.title 优雅回落(ChooseCardPanel:42),激将代出窗零 client diff ✓
- **批1 终审落账(2026-10-10,reviewer @宪宪_review 000783)**: **放行**——OQ①勘误③亲证成立采纳/OQ②弃牌堆一致性亲读代码通过(takeResponseCard 离手落堆单源,resolveVirtualSlash 无二次 discardToPile)/OQ③扇出行动顺序口径认可;附赠亲证两笔=假成功面结构性不可达(三通道分诊前置,常规 resolve 永远收不到 jijiang)+回合所有权探针实证闭合(幽灵动作防线 GameRoom:280,hasPending 旁路=响应窗专用)。**唯一放行条件=收官补钉,已兑现**:终审突变抽验(砍 GameRoom 门 `def.manual === true`→离线 3 钉全绿)实锤在线主通道 manual 轴+factionPlay 分诊零钉守护(F044 收官砚砚突变同款盲区)→在线轴补钉 2 落盘(f046-faction-play-channel.test.ts「在线轴补钉」describe:正钉=identity-5 房 lord 刘备无杀 useSkill 受理+异步 success:true+虚拟杀落目标+代出者真牌离手;负钉=owner 提交 passive 奸雄+zhu 护驾批1 未开 manual 恒拒 silent——护驾钉兼批2 边界哨兵,批2 开闸翻红强制显式化),突变复验双刀接住(砍 manual 轴→正钉红/砍分诊→正钉红),server 266/266+四包 typecheck 绿
- **批2 指针**: hujia trigger 换相+filter 删除+FACTION_PLAY_TOKEN 扩 'dodge'+同构三入口(响应面=万箭/杀闪窗,主动面=曹操),f042 护驾钉族载具随批换相

## 批2 红相前置实勘(2026-10-10,开工日设计注记)

- **泛化缝① token 失配(实勘发现,批2 机制轴)**: `findActivatableFactionPlay`/`tryFactionPlayForResponse` 不筛代出牌名——直接接闪窗会让刘备的激将在闪窗误激活(蜀代出杀被当闪消费)。修法=**token 感知入口**: `findActivatableFactionPlay(holder, neededToken)` 加 `FACTION_PLAY_TOKEN[effect.cardName]===neededToken` 过滤;批1 杀窗 call site(askSlashWithFactionPlay)传 'slash' 行为等价(jijiang 杀匹配/hujia 闪排除)。**`manual!==true` 过滤从 findActivatableFactionPlay 摘除**: manual 轴语义收窄=useSkill 通道资格轴(F044 门+activateFactionPlayManual 双检,职责归通道),响应/拦截面资格=token 匹配与 manual 无关——jijiang 批1 行为零变化(有 manual),未来仅响应技不再被迫开 manual
- **泛化缝② 主动面语义收窄(勘误④候选,送审显式申报)**: 修单①「jijiang/hujia DSL 加 manual:true」批2 兑现时按官方语义收窄为 jijiang——护驾官方时机轴纯响应(「当你需要使用或打出闪时」),play 相位无闪消费面(闪不可主动声明,与杀的可声明性结构不同),手动入口无官方锚点+canUseCard 虚拟探针轴(杀目标轴)不适用:开 manual=受理后零结算槽(纯浪费=负反馈)或新造消费机械(违零新机械初衷)。**批2=护驾响应面全时刻**(万箭/杀首闪/无双次闪三窗);在线负钉 hujia 恒拒**转永久边界钉**(批1 哨兵注释随勘误④更新),无翻红
- **响应面接线形状**: `askDodgeWithFactionPlay(asked, ownAsk)` 同构 askSlashWithFactionPlay——代出成功返回牌已离手落堆(fanout takeResponseCard 单源),调用点 dodged=true+`noteDodgePlayed(asked.id)`(视为曹操打出闪:雷击事实归曹操,官方「视为你打出」语义+张角②触发面与真实打出同构,F014 单点收口纪律)。三挂点=杀首闪(resolveSlash :734)/无双次闪(:750)/万箭(:1041 askForDodgeForArrowRain)——F014 教训(侦察漏计无双次闪)三窗全接线全钉
- **AI 资敌面实锤(批1 同款发现)**: AIResponseProvider generic 分支(cardFilter dodge+手有闪=无条件应答)对 title:'护驾' 窗会无条件代出闪=魏 AI 资敌(与批1 激将发现同构)。批2 分流扩表: AIResponseProvider(:25)/OfflineAIProvider(:23)/OfflineAIPlayer title '护驾'→'none'(批3 OQ-C 前保守纪律,F034)
- **hujia DSL**: trigger `cardUsed`→`phaseStart:play`(装饰化,jijiang 同构)+filter{cardName,needPlay} 删除(定案5 另一半兑现)+`interaction{type:'factionPlay'}`;census snapshot 显式更新(批1 同款);f042 护驾钉族 2 处(:90/:213)cardUsed 载体随批换相 playPhaseStart(门语义断言原样)
- **批2 红相账本(计划)**: 真红=①杀闪窗链(曹操主公无闪被杀→confirm 护驾→魏活体出闪→免伤+代出者离手+skillTriggered 双轴+雷击事实曹操名下+扇出唯一性)②万箭窗同构③AI 资敌拒绝钉(wei AI 手有闪对护驾窗必须零贡献);绿钉=token 失配门(刘备被问闪激将零窗照吃伤)+身份门回归(非主公曹操零护驾窗);随绿相落=无双次闪钉(需自定义吕布 modifier 装配,实勘后补)+f042 换相翻红(绿相 DSL 落地时随批换相)
- **批3 指针**: OQ-C 策略(蜀 AI 代出/刘备 AI 发动),批1 三 provider title:'激将' 一律拒绝在位(资敌面封死)

## 批3 红相前置实勘(2026-10-11,开工日设计注记)

- **provider 拓扑实勘**: 人类窗=SocketResponseProvider(socket 下发,server :18);AI 补位窗=离线 OfflineAIProvider(OfflineGameMode :179 全局 setResponseProvider)+在线 **AutoResponseProvider**(GameRoom :644 无 socket 补位 500ms 延迟应答)——**三 provider 改动面=离线+在线全覆盖**
- **confirm 窗可达性缝(批1「保守天然」机制勘实)**: askForSkillConfirm 的 prompt **无 cardFilter**——三 provider 的 `!cardFilter?.types?.length → none` 提前返回=factionPlay 发动窗天然不发动(机制注解修正:非「default 分支不发动」,是 cardFilter 空门);AIResponseProvider:54 的 skillOptions→发动分支仅在 cardFilter 非空窗可达(濒死涅槃窗),批3 confirm 分流须置于空门**之前**;Auto 的 switch 无 optionalConfirm case→default none=在线 AI 主公现行不发动,批3 显式 case 开闸
- **决策层提案点实勘**: decidePlayPhase 结构=紧急青囊→制衡前移→黄天交牌→出牌循环→decideSkillUsage→endPhase;**提案插点=出牌循环后/decideSkillUsage 前**(有杀先杀,「无杀招牌场景」字面),独立方法 decideFactionPlayActivate(黄天 decideHuangtianGive 先例)——decideSkillUsage 的 `type!=='active'&&!=='limited'` 门挡 zhu 技,不走该门;目标选择复用 findBestTargets(虚拟杀评分:射程内敌人 killValue 降序)+filterEnemies+isInRange+canUseCard 虚拟探针全可达(cardEffectResolver 引用 :66)
- **资敌面消解(批1/批2 拒绝纪律的批3 解除依据)**: fanout 窗只发 faction 匹配候选(runFactionPlayFanout ordered 过滤)——AI 收窗恒为帮 holder(己方主公),开「有就出」无跨阵营资敌;**身份局反贼帮主公立场偏差 v1 接受**(蜀反贼代出帮刘备杀忠臣=借刀有利/杀反贼=资敌,不辨身份,留观 v2 身份轴)
- **批3 修单(OQ-C 兑现形状,「简单可测非最优」家风 F004/F043)**:
  - **A 代出窗开闸**: 三 provider title '激将'/'护驾' 分流 none→**手有首张匹配牌即出,无则 none**(确定性可测;R5/R7 直测钉随批翻新)
  - **B 发动窗开闸**: AIResponseProvider/OfflineAIProvider 的 cardFilter 空门前加 `skillOptions[0].skillId∈{jijiang,hujia}` →发动;AutoResponseProvider 加 optionalConfirm case 同款——三 provider 一致;发动零成本(窗仅候选活体在场时开,OQ-D 前置,候选全拒=未发动)
  - **C 主动提案**: AIDecisionEngine.decideFactionPlayActivate——条件=有 jijiang 技(zhu+manual+factionPlay)+**手无杀**+蜀活体候选在场+findBestTargets 有合法目标(canUseCard 验证);护驾无主动面(勘误④)不提案
  - **D ARCHITECTURE.md 两轴语义落档**: 「响应面资格=token 轴、manual=通道资格轴」入技能交互节(reviewer 批2 建议随批兑现)
- **批3 红相账本(计划)**: 真红=A1 蜀 AI 代出杀(引擎 provider 直测:手有杀对激将窗→出首张)/A2 魏 AI 代出闪同构/A3 AI 刘备响应面全链(AI 刘备被问杀→confirm 发动→蜀 AI 代出→杀落目标)/A4 AI 刘备主动提案(无杀 play 相位→useSkill 提案→activateFactionPlayManual→虚拟杀落目标)/A5 在线轴(Auto 补位:AI 候选代出+AI 主公发动);绿钉=G1 手无匹配牌 AI 候选仍 none(代出窗回 none=问下家)/G2 非 factionPlay confirm 窗保守面不回流(双雄/据守/涅槃链零扰动)/G3 手有杀不提案(A 出牌循环优先)
- **批3 红相落账(2026-10-11,35ce092)**: 真红 **7**(A5 实勘拆三面:A5a Auto 代出/A5b Auto 发动/A5c 两引擎 provider 发动)+绿钉3 全部与账本对齐;A3 装配勘误(注记内修):杀的闪窗 token 失配不触发激将(批2 R4 钉语义),响应面全链走决斗杀窗
- **批3 绿相落账(2026-10-11,收官)**: 四刀兑现——①代出窗开闸:三 provider title 分流 none→「有首张匹配牌即出,无则 none」(确定性可测,资敌面消解=faction 过滤窗帮己方);②发动窗开闸:AIResponseProvider **switch 加 optionalConfirm case**(实勘修正:批1「保守天然」真机制=switch 只有 respondCard 进 chooseResponse,confirm 窗掉 default——cardFilter 空门注记二次修正)/OfflineAIProvider cardFilter 空门前分流/Auto 显式 case——jijiang/hujia 发动 skillId 透传,其余技保守零扰动;③主动提案:AIDecisionEngine.decideFactionPlayActivate(黄天独立方法先例,插点出牌循环后)——条件=持 jijiang(manual+factionPlay)+手无杀+候选在场+findBestTargets/canUseCard 虚拟探针;④ARCHITECTURE.md **4.4b 交互技两轴语义**落档(reviewer 批2 建议随批兑现)。**批2 基线翻新(预期)**: R5/R7 拒绝基线→开闸语义(守护对象不变=三 provider 分流分支);批1 AC-4 两钉「全员未出」构造从 AI 拒绝改候选物理无杀(非杀哨兵牌保零扰动可见)。**突变复验三刀全接住**: 砍 Auto confirm 开闸→A5b 红/砍主动提案→A4 红/回拒绝基线→5 钉红(A1/A5a/A3+R5/R7 批2 批3 双层咬合)
- **批3 终门禁**: engine **871/871**(860+批3 10 钉+R7 翻新位)/server **266/266**/client **348/348** 全绿+四包 typecheck Done+build 4 包 Done
- **批3 终审落账(2026-10-11 回执,reviewer @宪宪_review 000811)**: **放行(无条件)——三批全兑现,feature 完结**。三 OQ 亲证裁定:①confirm 机制二次修正采纳(switch 只有 respondCard 进 chooseResponse,confirm 窗掉 default;OfflineAIProvider 平铺=空门路径,Auto 显式 case——三 provider 机制异构开闸同构,代码亲读)②主动提案目标轴亲读(插点 :406 G3 钉守护,findBestTargets+canUseCard 虚拟探针=AI 过引擎同一扇门非旁路)③R5/R7 翻新守护力实跑+突变亲证(非杀哨兵牌保零扰动可见,回退轴语义无损)。亲核账本:资敌面消解论证成立(窗只发 faction 匹配候选)+A3 全链集成钉为本批亮点(决斗问杀→AI confirm 发动→蜀 AI 代出→刘备视为打出→决斗败吃伤,skillTriggered 双轴一条链)+ARCHITECTURE 4.4b 两轴语义落档核验。reviewer 补第四刀突变:砍 confirm skillId 白名单(`sid∈{jijiang,hujia}`→`if(sid)`)→G2 精确翻红(据守误发动实锤,9 钉保持)。**轻注(不设条件)收官兑现**: A5b 补 hujia confirm 正向独立直测——发动白名单两面都钉住(本程,见收官 commit)。留观 v2=身份局反贼立场轴/代出策略精细化(点数/花色感知)

## 批2 收官落账(2026-10-10,绿相兑现)

- **绿相兑现面**: hujia DSL 换相+filter 删除+interaction 声明(**勘误④兑现:不开 manual**);`findActivatableFactionPlay(holder, neededToken)` token 感知入口(泛化缝①修复:闪窗只认代出闪技/杀窗只认代出杀技,**manual 过滤摘除**——manual 轴语义收窄=useSkill 通道资格轴,响应面资格与 manual 解耦,jijiang 有 manual 行为零变化);`tryFactionPlayForResponse` 加 neededToken 轴;`askDodgeWithFactionPlay` 三窗接线(杀首闪/无双次闪/万箭,F014 单点纪律——noteDodgePlayed 两路径同归,雷击事实归曹操);AI 三 provider(AIResponseProvider/OfflineAIProvider/AutoResponseProvider)title '护驾' 分流扩表;f042 护驾钉族 2 处换相+cardUsed 死助手清理;在线负钉哨兵注释按勘误④转**永久边界钉**(批1 预期「批2 开闸翻红」随实勘收窄,manual 轴不回流守护)
- **批2 测试账本(兑现)**: f046-hujia **6 钉全绿**——真红3 转绿(R1 杀闪窗链/R2 万箭窗/R5 AI 资敌拒绝)+绿钉2 保持(R4 token 失配门/R6 身份门)+**R3 无双次闪钉随绿相落**(实勘收窄:吕布标准池自带 requireMultipleDodge,零 mutation);R2 装配 flaky 根除(他目 p3/p4 手牌显式清空——绿相首跑实锤初始随机闪翻红,红相期被「真红」掩盖);**突变复验**:砍次闪窗接线→R3 精确翻红,还原后复绿(钉有守护力)
- **census**: hujia `cardUsed→phaseStart:play`+`interaction: factionPlay`,分布 `zhu|cardUsed` 1→0/`zhu|phaseStart:play` 2→3,diff 与意图逐位一致零意外变更
- **批2 终门禁**: engine **860/860**(859 红相基线+R3 新钉)/server **266/266**/client **348/348** 全绿+四包 typecheck Done+build 4 包 Done
- **批2 终审落账(2026-10-10,reviewer @宪宪_review 000801)**: **放行**——OQ①勘误④亲证采纳(reviewer 自认修单①字面过宽:`canUseCard` case '闪' return false=闪结构性不可主动出牌,收窄正确)/OQ②雷击归因亲读代码(两路径合流后 noteDodgePlayed,无双次闪独立记账)/OQ③R3 突变复验认可(接受型脚本非 R4 式拒绝盲区)。**突变抽验两发现(合为一枚收官补钉,test-only)**: R4 护门钉咬不住门(砍 token 门 6 钉全绿——「错误激活但被拒」与「未激活」可观测同形)+AutoResponseProvider 双分流分支零直接钉(激将仅 AC-4 间接咬住,护驾零守护)。**补钉已兑现(0c3347b)**: R4 增 optionalConfirm 零窗断言+R5 扩 Auto 直测+R7 激将三 provider 直测;突变双刀复验全接住(砍门→R4 红/砍分流→R5+R7 红);reviewer 附加建议=批3 开工时「响应面资格=token 轴、manual=通道资格轴」两轴语义落 ARCHITECTURE.md 技能交互节(随批3)。批3 动笔前三 provider 分流基线已全守护

## Open Questions

- ~~OQ-A~~ **已有条件确认→开闸**(v1 review): 五轴独立对照零分歧;seal 随 v2 落定(修单①已落)视同开闸
- ~~OQ-B~~ **已定 A**(v1 review 裁定: 官方双轴天然覆盖响应+主动面)
- OQ-C: AI 轴(批3): 蜀 AI「是否代出」+刘备 AI「是否发动」——官方可选语义,F004/F043 批3 家风「简单可测非最优」,v1 保守默认(拒绝)起步(review 维持)
- ~~OQ-D~~ **已定维持 confirm 窗**(v1 review: 引擎按官方语义询问是正确底座,「嫌扰」归 client 偏好层事后可加,不砍 scope 换安静;触发有界=身份局主公+声明杀+蜀活体在场)
- ~~OQ-E~~ **已闭环**(批1 收官 grep): 「势力请求」/faction_play 全仓消费面=零,拆除无未知消费方
