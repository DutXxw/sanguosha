---
feature_ids: [F046]
related_features: [F042, F043, F044, F014, F036]
topics: [heroes, engine, zhu, interaction-model, faction-play]
doc_kind: spec
created: 2026-10-08
---

# F046: 激将/护驾势力代出交互链——zhu 交互技族活体化(askFactionPlay 广播桩重写)

> Status: **spec v1 送审中**(2026-10-08)｜ Owner: @宪宪_研发 ｜ 来源: co-creator 实机反馈「刘备的主公技似乎没法使用」(000696)+「继续下一步开发」授权(000744,优先级自决 F046 先:bug>增强,通报在案)
> **triage 勘误(2026-10-08 实勘订正)**: F044 期 triage「jijiang 全仓零实现=黄天同族死技」**不成立**——DSL 已接通用 effect `askFactionPlay`(SkillResolver:737),engine 测试在绿(newfeatures.test.ts:239 断言 resolve 后 triggered=true)。真实断点见断层盘点:实现是**广播桩**非交互链,且时机轴错挂。教训:按技名 grep 漏通用 effect 类型(「碎片够了」家族病,勘误已记 memory tag: 勘误/F046-triage)

## Why

- **co-creator 实机可感知**: 身份局刘备主公技无任何可用入口/可感知效果(000696)
- **实勘根因①——effect 是广播桩**: `askFactionPlay` 仅 emit `skillTriggered{skillName:'势力请求',candidates}` 即返回,全仓 grep「faction_play/势力请求」唯一命中=emit 点本身——零询问窗、零代出、零虚拟牌消费,**交互链整体缺失**
- **实勘根因②——时机轴错挂**: trigger=`cardUsed` 挂在「任何人使用杀**之后**」(filter 无 selfSource,f042-zhu-identity-gate.test.ts:139 实证 p1 用杀→p0(刘备)可触发),官方语义是「刘备**需要**使用或打出杀时」的**前置**决策。现状=事后广播,且身份局每次任意杀都触发(噪声面+语义错位双重伤)
- **同族同伤**: 护驾(曹操,闪/魏,standardHeroes.ts:58-66)同 shape 同断。zhu 交互技族普查=**激将+护驾两张**(救援=healAfter 被动自动链在活面,Game:2059 注记;其余 zhu 技非交互型)

## 断层盘点(实勘 2026-10-08)

| # | 断层 | 锚点 |
|---|------|------|
| 1 | **effect=广播桩**: emit「势力请求」即 return,零消费者(上方 grep 实证) | SkillResolver:737-754 |
| 2 | **时机轴错挂**: cardUsed=用后广播,官方=需要时前置询问;无 selfSource→任意人的杀都触发 | standardHeroes.ts:35 / CardEffectResolver:164(emit 点) / f042 测试:139 |
| 3 | **needPlay 语义漂移**: matchFilter 中 `needPlay` 仅=「event.data.cardName 存在」——与官方「需要使用/打出」时机语义无对应,纯 DSL 装饰字段 | SkillResolver:973 |
| 4 | **交互链缺失**: 无发动确认窗+无按座次代出扇出+无「视为刘备使用/打出」虚拟消费 | (缺失面,非错实现) |
| 5 | **AI 轴未定**: respondCard 应答机在位(AIResponseProvider:9-21/ResponseManager:59-64),但「蜀角色是否代出」官方可选语义无保守纪律落点 | ResponseManager:59 |

## 已有可复用基建(实勘,F043 式六层重写**不需要**)

- **响应窗原语**: ResponseManager `respondCard` 结构化窗(dodge/peach/slash/nullify/pindian/判定替换全在用)——三个「需要出杀」ask 点现成: 决斗 :254 / 南蛮 :264 / 借刀 :363,即官方「需要使用/打出杀」时刻的天然挂点
- **optionalConfirm 独立窗型**: F036 双雄先例(ResponseManager:402+,F034「你可以」保守纪律:skillOptions 不触发发动)
- **虚拟牌消费先例**: `prepareAsPlay`/`UseAsOptions.asName` 显式转化出牌(CardEffectResolver:143)+桃型代救 virtualCard(SkillResolver:672)
- **身份门零改动**: F042 zhu 身份门=canTrigger 第4参(Game:2083,「激将/护驾/救援事件路由可达的唯一门禁面」原文在案);1v1/kof 死技维持(F042 批2 OQ-A gate 未决)
- **非自己回合响应无守卫冲突**: 响应窗走 hasPending 旁路回合守卫(F043 spec OQ 注记,GameRoom:273-275 先例)——蜀角色代出天然合法
- **F044 门不相交(防误判注记)**: 新链走显式窗(optionalConfirm+respondCard),**非手动 useSkill 提交**,F044 type 门/相位轴零接触

## 官方口径(F218 provenance: 转载级收敛,一手 gate=OQ-A,卡实现不卡 spec,F043 先例)

**收敛文本(标准版/OL 通行)**:

> 激将——主公技，当你需要使用（或打出）【杀】时，你可以发动——其他蜀势力角色按行动顺序依次选择是否打出一张【杀】，若有角色打出此【杀】，视为你使用（或打出）了【杀】。

- **语义五轴**: ①发动权=刘备本人(可选);②时机=需要使用/打出杀时——响应面(决斗/南蛮入侵/借刀杀人被问杀)+主动面(出牌阶段声明使用杀);③代出权=其他蜀势力活体,按行动顺序依次可选;④消费=代出者手牌-1,该牌视为刘备使用/打出(虚拟牌,官方非「交给」);⑤唯一性=首家打出即止,全员未出=未发动
- **护驾同构**: 闪/魏势力(曹操),时机=需要使用/打出闪时
- 现行 DSL description(standardHeroes.ts:33/:61)与收敛文本一致,不动
- **gate 纪律**: OQ-A 一手 seal 前不进实现批(F043 OQ-D 六源 seal 先例)

## 方案(Decision Packet → review,OQ-B)

| 方案 | 形状 | 优点 | 代价 |
|------|------|------|------|
| **A. 时机重挂+显式窗链(推荐)** | 移除 cardUsed 自动链挂载;三响应 ask 点+主动面声明点前置「刘备发动激将?」optionalConfirm→过门则按座次对蜀活体扇出 respondCard(杀,title=激将)→首家打出即虚拟消费视为刘备使用/打出 | 官方全时刻;复用三窗原语零新机械;拆除现状伪广播 | 四个 hook 点侵入(ResponseManager 三 ask+useCard 声明路径),回归面=杀族全量 |
| B. 仅响应面 | 决斗/南蛮/借刀三点,主动面另批 | 半径最小 | operator 最直接的「出牌阶段用激将攻击」仍死,实机反馈不完全闭合 |
| C. 专用 action | server 新增 jijiang handler | — | 违「规则引擎优先/数据驱动」家规,F043 OQ-A 方案 C 同款驳回 |

**spec 推荐 A**。批切分: **批1=激将全时刻**(窗链+虚拟消费+钉族红先绿后);**批2=护驾同构**(机制泛化到闪轴);**批3=AI 轴**(代出/发动策略)。

## 定案(草案,review 定夺)

1. **拆除旧挂载**: jijiang/hujia 移除 cardUsed 自动链触达(trigger 重定义或 interaction 标记门禁,F014/F036 先例同构),广播桩代码删除;newfeatures.test.ts:239 旧桩测试重写为拆除钉(红先绿后证据)
2. **窗链形态**: optionalConfirm(刘备,「你可以发动激将」)→ 过门则 respondCard 扇出(蜀活体,按行动顺序,首家打出即止,全员未出=未发动回退)
3. **身份门零改动**: F042 谓词+mode gate 在新 hook 处原样复用(canTrigger);非主公/1v1/kof 零窗(AC-5 回归钉族在案)
4. **虚拟消费真牌单源**: 代出者手牌真牌离手→作为刘备的杀进入既有结算(复用转化出牌先例);skillTriggered 带 holder/actor 双轴(F043 giveCard 先例);伪造卡禁令(gainDamageCard 教训:伪造=弃牌堆同 id 状态分裂)
5. **needPlay 字段处置**: 广播桩拆除后该字段成为纯死装饰,随批2 同构泛化时一并清理或注释化(spec 不预支)
6. **client 预期零 diff 面**: optionalConfirm/respondCard 通用渲染在线链路在案(双雄分诊窗/闪响应实证),实现批 grep 实勘确认后落「零 diff」结论

## Acceptance Criteria(草案,批1)

- [ ] AC-1: 身份局刘备主公被决斗问杀→发动窗出现→发动→蜀活体按座次被问→首家打出杀→决斗续转视为刘备打出,代出者手牌-1
- [ ] AC-2: 南蛮/借刀两点同构各一钉(南蛮=打出轴,借刀=使用轴)
- [ ] AC-3: 出牌阶段主动面: 刘备声明用杀→发动窗→代出成功=虚拟杀按其原选目标结算;拒绝发动=原路径零变化
- [ ] AC-4: 全员未出杀=未发动,刘备回退自身路径(决斗中=按无杀受伤/主动面=用自己杀或取消)
- [ ] AC-5: 身份门回归: 非主公刘备零窗(zhu 门)+1v1/kof 零窗(mode gate)+f042 钉族全绿
- [ ] AC-6: 拆除钉: 任意角色使用杀→零「势力请求」广播(现状伪发翻红转绿)
- [ ] AC-7: 全仓绿+四包 typecheck/build(红先绿后账本先证;engine dist 红线:改 engine 先 build)

## Dependencies

- F042(zhu 身份门+批2 OQ-A mode gate 未决项,已收官)
- F036 optionalConfirm 窗型 / F034 「你可以」保守纪律 / F014 askTarget 显式询问先例
- F043 交互模型先例(actor 轴/giveCard 重写/批切分家风)
- F044 相位/type 门(不相交性注记,已收官)

## Risk

- 三 ask 点 hook 侵入 ResponseManager 既有窗序(决斗轮转/南蛮座次/借刀武将轴)——逐点回归钉
- 虚拟牌 id/弃牌堆一致性——真牌单源禁伪造(gainDamageCard 教训在案)
- 主动面拦截在 useCard 声明路径,误伤=杀族全量回归——AC-7 承接
- operator 目验成本: 激将全时刻需身份局多角色配合,目验清单实现批随收官投递
- 1v1/kof mode gate(F042 批2 OQ-A)未决——本 spec 沿用「维持死技」现状,不抢跑

## Open Questions

- **OQ-A**: 官方口径一手 seal(转载级已收敛;operator 贴文或 review 确认即开实现闸,F043 OQ-D 先例)
- **OQ-B**: 方案 A/B/C review 定夺(本 spec 推荐 A)
- **OQ-C**: AI 轴(批3): 蜀 AI「是否代出」+刘备 AI「是否发动」——官方可选语义,F004/F043 批3 家风「简单可测非最优」,v1 保守默认(拒绝)起步
- **OQ-D**: 主动面 confirm UX: 声明用杀后加窗=每次出杀多一步;官方语义即引擎询问,若 operator 嫌扰可降方案 B(主动面另批)
- **OQ-E**: 广播桩拆除后「势力请求」事件消费面清零——client 若有未知消费点(日志/成就面)实现批 grep 确认
