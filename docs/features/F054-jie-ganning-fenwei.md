---
feature_ids: [F054]
related_features: [F049, F050, F052, F053, F032, F026]
topics: [界限武将, 转化族, 限定技, 锦囊子集无效化, 响应窗]
doc_kind: spec
created: 2026-12-05
---

# F054: 界甘宁入库——奇袭同构继承+奋威限定技锦囊子集无效化(界限武将批4)

> **Status**: **spec v1 待审**(2026-12-05 立项,F053 OQ4 下一将候选兑现:reviewer 卫生小批回审批序裁定「下一 cycle 按自决锚走界甘宁」) ｜ Owner: @宪宪_研发 ｜ 链: F053 spec OQ4 记档(奋威=锦囊子集无效化新轴,倾向下一 cycle 独立勘)→本 spec 即独立勘产物 ｜ 侦察证据: BWIKI 一手亲读(2026-12-05,api.php prop=text 渲染 text 通道,F053 同款;**界甘宁页+甘宁页双页交叉逐字一致**[无义绝式站内分歧])+引擎锚点 9 处亲读实锤(见机制面盘点) ｜ 预期批序: spec v1 投审 → reviewer 放行+勘正 → v1.1 与实现批合并一次回审(F053 先例序)

## Why

- **F053 OQ4 兑现**: 界甘宁在 F053 候选对比中落选(单将体量大于界大乔)但明确「留下一将候选不丢」;本 cycle 两个收官 feature(F053/F052 卫生链)全清,自决锚兑现。
- **机制新鲜度**: 奋威=锦囊**逐目标子集无效化**——引擎现有无懈管线是整卡布尔语义(checkNullify 返 boolean→全卡 cancelled),子集跳过是全新结算轴;无懈族 F049/F050 的延伸面,比 F050 的 affectedPlayerIds(AI 感知集)更深一层:那是「谁受影响」的标注,奋威是「谁被跳过」的结算权威。
- **operator 可感**: 控制位(拆防+群体锦囊反制),限定技响应窗是首个「引擎驱动+多目标子集选择」窗型,交互新形态。

## 官方口径(F218 provenance: BWIKI api.php prop=text 渲染一手 2026-12-05)

- **面板**: 4 血、吴、男性(BWIKI 界甘宁页;武将包 标准-勇冠三军,定位 控制);与标准甘宁并存入库(独立 id `jieganning`,F036/F039/F051/F052/F053 名册先例=新增不移除)。
- **奇袭**(标准/界逐字同文): 你可以将一张黑色牌当【过河拆桥】使用。
- **奋威**(界版新增): 限定技，当一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效。
- **provenance 注**: 双页交叉一致已实证(甘宁页「界限突破版本」段与界甘宁页技能文本逐字同);台词/战功(奋勇威仪)佐证界版身份。

## 机制面盘点(侦察实证 2026-12-05,锚点全亲读)

1. **奇袭同构继承(liuli 先例判据)**: 标准甘宁 `ganning.qixi`(`standardHeroes.ts` playAs 形态,F032 asNames 统一)与界版**逐字同**且无 limit 轴——jieganning 声明同 id `qixi` 同 def,注册覆盖=逐字同 def 无害(F053 流离同款判据;F053 反例警示仅约束「界版带新 limit 轴」情形,奇袭不涉)。
2. **限定技轴现成**: `limitOncePerGame: true` def 声明+`SkillResolver.ONCE_PER_GAME_KEY='oncePerGameSkills'`(F026 涅槃先例);涅槃 DSL 形态=`type:'passive'`+伪 trigger(无对应 TimingEvent 不进自动结算链)+显式驱动窗收口(`Game.askForPeach` 濒死合并窗)。奋威同形:`type:'passive'`+伪 trigger+显式驱动窗(doFenweiWindow,resolve 锦囊位调用)。
3. **无懈管线整卡语义(本 spec 第一设计定案的地基)**: `CardEffectResolver.resolve` 锦囊位 `:232-266`——`checkNullify` 返 boolean,**true=全卡 cancelled**(主卡入弃堆,`resolved:false`);反无懈递归 counter 层返 `!counterNullified`。**引擎现有零逐目标无效化轴**——奋威子集跳过是新管线,不是无懈的参数化。
4. **checkNullify 窗原语**: public+skipPlayerId 参数化(F001 §七),rootCtx/nullifyCtx 载荷下发(F049/F050);窗口询问循环=存活者逐个(hand 有真无懈∨转化轴可出)。
5. **multiTarget 受影响集**: `computeNullifyAffectedSet`(F050)按锦囊语义算「真正受影响者」(南蛮/万箭=存活−source−藤甲/桃园=存活∩受伤/五谷=存活全员)——奋威子集是它的结算端对偶物;**nullifyCtx 语义不受奋威扰动**(见 What 时序定案:无懈窗先于奋威窗,context 计算点不变)。
6. **窗型族谱**: chooseTarget prompt 带 `minTargets/maxTargets` 轴(`askForSkillTarget` 单数先例,liuli redirect 同族);`askForSkillConfirm` boolean 窗(F036 optionalConfirm 独立窗型 lesson:三内置 AI provider 对未知窗型早退=一律不发动,F034「你可以」保守纪律)。
7. **受影响分支面(奋威 scope)**: 指定≥2 目标的即时锦囊=multiTarget 四张(南蛮/万箭/桃园/五谷)+借刀杀人(engine 双目标形态)+铁索连环(恰 2 目标时);**单目标锦囊(过拆/顺手/火攻)/延时锦囊(单目标)/无懈可击本身(目标非「至少两个角色」)/闪电(自指单目标)均不触发**(AC-7 边界面)。
8. **AI 锚点**: `NullifyStrategy`(F049 阵营感知决策核)是响应窗 AI 先例;F036 批4b optionalConfirm 三 provider 保守早退先例——奋威 AI v1 走保守不发动(F034 同族,零 AI 投入),启发式留后续。
9. **注册面**: `standardHeroes`(jieganning 条目)+`HeroArt` 纹章+`lineup` 档位(标准甘宁=6)+census 快照(新技合法扩容,F051/F052/F053 三度先例)+名册断言 30→31(9 文件,F053 同款)。

## What(设计)

- **武将 def** `jieganning`(4血/吴/男): skills = [`qixi`(同 id 同 def), `fenwei`(新技)]。
- **fenwei def**: `type:'passive'`+伪 trigger(`'trickTargeted'` 形态,不进自动结算链)+`limitOncePerGame: true`(涅槃同款三件套);执行面=`doFenweiWindow`(Game 显式驱动窗,resolve 锦囊位调用)。
- **窗序设计定案(OQ1,待 reviewer 确认)——无懈窗先、奋威窗后**: `resolve` 锦囊位现有 checkNullify 照常先跑;`nullified=true`→全卡 cancelled,**奋威不开窗不消耗**(限定技不白耗原则+信息完备:甘宁表态时已知卡是否被抵消)+F050 affectedPlayerIds 计算点不变(context 稳定性)。`nullified=false`→`doFenweiWindow`。
- **doFenweiWindow 流程(先验后变)**: 资格面(存活 holder 逐个:持有 fenwei+未失效[单源谓词 isSkillInvalidated,nit4c/nit4d 家族]+未消耗 oncePerGame[SkillResolver 通用轴])→窗询问(chooseTarget 窗,message 带锦囊名+目标集;候选=该锦囊 targets 本身;**minTargets=0:空选=放弃不消耗,≥1=发动**)→引擎权威校验 response 子集 ⊆ targets(越界/含非目标=fail-closed 视为放弃,AC-8)→消耗该 holder 一次(成功路径占用,F021 收口惯例)→子集写入 `fenweiSkippedIds` 透传 routeResolve。
- **逐目标跳过新轴(本批最深处)**: `UseCardContext` 加性扩展 `fenweiSkippedIds?`;受影响 6 分支(南蛮/万箭/桃园/五谷/借刀/铁索)循环头各加一行守卫 `if (skipSet.has(t.id)) continue`;**逐分支跳过语义表**(实现批逐分支落钉):
  | 分支 | 跳过语义 |
  |---|---|
  | 南蛮入侵 | 目标无需出杀(无效果) |
  | 万箭齐发 | 目标无需出闪(无伤害) |
  | 桃园结义 | 目标不回复 |
  | 五谷丰登 | 目标不参与择牌(余牌归属随现行分支语义,实现批实勘) |
  | 借刀杀人 | 子集含持械者=不强拆;含被杀者=打杀轴不执行(双轴语义实现批实勘落钉) |
  | 铁索连环(2目标) | 目标不横置 |
- **奋威与无懈的正交性**: 奋威子集 ∪ 无懈(若有)=最终无效面;两者独立窗、独立消耗;无懈整卡抵消吞没奋威子集(超集),奋威已消耗不退还(窗序定案下无此形态,记档供 fenwei-first 备选参考)。
- **AI 轴 v1**(F034/F036 保守纪律): 三内置 provider 对奋威窗走既有 default/早退=**一律不发动**(零 AI 投入;client 人类玩家完整可用);启发式(敌源才发动/保自己优先)留后续 cycle,AC-9 钉早退形态。
- **client 面**: chooseTarget 窗通用渲染已存在(liuli/jieguose/涯角同族)——奋威窗=message 语义+子集点选,client 零新窗型;`SkillTargetSpec` **不加条目**(非玩家主动技,skillTargeting spec 投影不适用,B1/F053 同款勘正预防);奇袭继承=标准甘宁 affordance 现成。HeroArt 纹章+名册断言 30→31。

## Acceptance Criteria(草案)

- [ ] AC-1: jieganning 入库(30→31 将)+def DSL 合法(skill-census 快照新技合法扩容,`fenwei` 新行,F051/F052/F053 同款)。
- [ ] AC-2: 奇袭同构——jieganning 黑牌当过拆真流与标准甘宁**逐位一致**(零改动继承实证:同 id 同 def,转化授权/守卫/相位全继承)。
- [ ] AC-3: 奋威窗真流——南蛮(≥2 目标)使用+无懈未抵消→窗开;选 1 名目标→该目标免于出杀,其余目标照常(子集语义判别钉:对照=不发动时全员照常)。
- [ ] AC-4: 限定技消耗轴——发动后 oncePerGame 占用,第二张 ≥2 目标锦囊不再开窗;**空选/放弃不消耗**(minTargets=0 语义钉)。
- [ ] AC-5: 无懈交互(OQ1 时序落面)——锦囊被无懈抵消→奋威不开窗不消耗(限定技不白耗);未被抵消→窗照开。
- [ ] AC-6: 逐分支 skip 语义矩阵——6 分支各一枚跳过钉(南蛮/万箭/桃园/五谷/借刀双轴/铁索),**突变刀逐分支一刀**(漏分支=静默错结算,矩阵兜底)。
- [ ] AC-7: scope 边界——单目标锦囊(过拆)/延时锦囊(乐)/无懈可击本身/闪电(单目标)不触发窗(负钉四枚)。
- [ ] AC-8: server 权威校验——response 子集 ⊆ 当前锦囊 targets;伪造越界目标=fail-closed 视为放弃(不消耗不生效)。
- [ ] AC-9: AI v1 保守——三内置 provider 对奋威窗一律不发动(F034/F036 早退钉);人类玩家窗可用(交互链真流)。
- [ ] AC-10: client 面钉——奋威窗渲染(chooseTarget 通用通道)+子集点选+越界拒(client 镜像 AC-8)+奇袭按钮标准甘宁同款。
- [ ] AC-11: 注册面全链——HeroArt 纹章/lineup 档位/census/名册断言 30→31(9 文件)。

## Dependencies

- 零新卡牌(过拆/锦囊全套在库);F049/F050 无懈族**零改动**(窗序定案下 checkNullify/computeNullifyAffectedSet 不动);新轴面=UseCardContext 加性扩展+6 分支守卫+窗函数+shared prompt 语义(minTargets=0 语义既有轴承载)——中等体量,集中 engine 单包;server 预期零源码改动(F051/F052/F053 三度先例:窗透传走既有 respondPrompt 通道,chooseTarget 响应格式现成)。

## Risk

- **逐目标跳过新轴=本批最深处**: 6 分支漏一处=静默错结算——对冲=AC-6 突变矩阵(每分支一刀,漏分支刀下翻红)+分支语义表实现批逐分支实勘落钉(五谷余牌/借刀双轴两处语义面现存实现需实勘确认)。
- **窗序 OQ1 翻转成本**: 若 reviewer 裁 fenwei-first(奋威窗先于无懈窗),需补 F050 affectedPlayerIds 扣减奋威子集的语义(context 一致性)+无懈吞没奋威已消耗的记档——一行级+一枚断言,不阻批。
- **census 快照扩容**: fenwei 伪 trigger 的 census 行形态实现批实勘(涅槃同款处理,回审三度过)。
- **多界甘宁并存**: 名册同将不重复(identity 先例),v1 按 holder 循环窗序处理(座位序逐个表态,各自消耗各自键);可达性低,不另钉。

## Open Questions

- **OQ1(窗序)**: 无懈窗先/奋威窗后(v1 立场,限定技不白耗+F050 context 稳定) vs 奋威窗先/无懈窗后——待 reviewer 裁定。
- **OQ2(子集全量)**: 「任意名」含全量目标(=1..n,选满等价整卡无效)——v1 按 maxTargets=n 实现,官方文本直读支持;若 reviewer 裁上限 n−1 需记档依据。
- **OQ3(借刀双轴)**: 子集含被杀者时「打杀轴不执行」的粒度(持械者仍被强制出杀?)——官方口径待一手复采,实现批实勘+OQ 裁定后落钉。
- **OQ4(五谷余牌)**: 目标被跳过后其未被择走的牌归属——随现行 resolveBountifulHarvest 语义实勘(奋威不改变余牌规则,只让目标不参与)。

## 批切分

- **单批(界甘宁全链)**: spec v1(docs 本版)投审 → reviewer 放行+勘正 → v1.1 兑现勘正后**与实现批合并一次回审**(F053 序先例)。体量评估: 新轴深度(6 分支+窗)大于 F053,但无义绝式四轴依赖面(F052 拆批主因不成立),奇袭零成本继承对冲——单批可达;若实现批实勘后 6 分支语义表膨胀超预期(尤其借刀/五谷),退为「奋威窗+南蛮/万箭/桃园/铁索」批1+「五谷/借刀」批2 两批切分,随实现批实勘定。
