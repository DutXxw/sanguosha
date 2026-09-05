---
feature_ids: [F001]
related_features: [F002, F006]
topics: [engine, rules, audit, card-effects, skills]
doc_kind: audit
created: 2026-08-27
---

# F001 规则覆盖盘点（v1 审计 + v2 对表定案）

> Status: **completed 收官**（2026-09-05 收官审计 §九：v1 盘点 → v2 逐项对表定案 → §七无懈窗 → §八剩余面盘点 → owner 裁定收官）| Owner: @宪宪_研发
> 方法：逐文件读源码，结论全部带代码锚点；v1 覆盖五大主干面，存疑项标 ⚠️ 留给 v2 对表 → v2 已逐项读码定案（见第二节）。

## 结论概览

**实装度远超 Decision Packet 时的预估**。卡牌数据、效果结算、出牌合法性、延时锦囊判定、胜负判定五大主干均有实质实装(带 Phase 1/Phase 2 分期痕迹)。真正的缺口集中在：

1. **多人局实战验证空白**(不是实装空白)——合法性/特效逻辑存在但从未在 5/8 人真实路径下被 E2E 验证；
2. **交互型技能**(观星/缔盟/离间等)——F001 doc 明示未实现；
3. 若干规则细节未对表(v2 待验清单)。

## 一、已确认实装(代码锚点)

### 牌堆与卡面(`cards/standardDeck.ts`)
- 标准牌堆 **108 张全量**(runtime `getDeckStats()` 实证 `{total:108, basic:55, trick:36, equip:17}`):基本 55(杀31/闪16/桃8)、锦囊 **36**(即时 10 种共 31 张 + 延时 5 张:闪电2/**乐不思蜀3**)、装备 17(9 武器 + 八卦阵×2 + ±1马×3+3)。~~v1 初稿误记 107/锦囊35,预审 runtime 实锤更正~~
- EX 扩展有意排除(寒冰剑/仁王盾),注释在案

### 效果结算(`effects/CardEffectResolver.ts`,1000+ 行)
- **17 种牌名全部有 resolve 分支**(L122-153 switch 全覆盖),无"有牌无效果"的空壳
- 无懈可击反制层:`checkNullify` 挂在所有非无懈锦囊的通用路径(L109)
- 武器特效实装:青釭剑破防具(L302)/贯石斧弃2强制命中(L350,prompt 走 ResponseManager)/雌雄双股剑(L366)/麒麟弓弃马(L384)
- 八卦阵:红色判定视作闪、判黑后仍可手动响应闪(L305/L1006-1032),judgeBefore/judgeAfter 事件齐全

### 出牌合法性(`canUseCard` L202-265)
- 杀每回合限一次;诸葛连弩豁免;张飞咆哮 `unlimitedSlash` modifier 豁免(locked-skill, L205-209)
- 方天画戟最后一张手牌多目标杀(L210-213)+ 多目标独立循环结算(L271-277)
- 空城 `cannotBeTarget` modifier 对杀/决斗生效(L215/L230)
- 攻击范围校验 `isInRange` 杀的所有目标(L220);顺手牵羊距离 1、过河拆桥任意距且需有可拆物(L238-245);借刀杀人要求武器在场(L248)
- 桃限残血(L225);丈八蛇矛两牌当杀判断(L259)

### 判定体系(`core/Game.ts handleDelayedTricks` L535-580)
- 闪电:黑桃2~9 → 3 点雷电伤害 + 死亡结算;**未命中传下家**(`findNextAlivePlayer`)——标准规则正确
- 乐不思蜀:非红桃 → `jumpTo('discard')` 跳过出牌阶段
- judgeBefore/judgeAfter 事件对(张角鬼道可挂钩)

### 胜负判定(`checkVictory` L475-506)
- 身份局三分支完整:主公死→内奸独活则内奸胜否则反贼胜;反贼+内奸全灭→主公方胜
- 1v1 单独分支(lord/rebel 二元)

### 响应体系
- `ResponseManager.askForDodge/prompt` 结构化 GamePrompt(超时30s、cardFilter 类型约束)——client 端 promptQueue 直接消费此结构

## 二、v2 对表定案(2026-08-27,六项疑点逐一读码)

| # | 疑点 | 定案 | 关键锚点 |
|---|------|------|---------|
| 1 | 濒死求桃链 | **半实装**:`while(hp<=0)` 多轮求桃+不救即死 ✓;缺口=**只问濒死者本人**,官方应按座位序全员可救 | Game.enterDyingState L444-455 / askForPeach L457 / ResponseManager.askForPeachInDying L137 |
| 2 | 击杀奖励 | **真缺**:全仓无 killReward 字样 + killPlayer 全文零奖励分支(只有 dieBefore/dieAfter 事件+清场+checkVictory)。杀反贼摸3/主公杀忠臣弃全均未实现 | Game.killPlayer L293-315(dieAfter 是将来挂奖励的唯一挂点) |
| 3 | 弃牌手牌上限 | **实装且三处同源**:上限=当前体力 `hand.length - hp` ✓。细节缺口:超限自动弃前 N 张(`slice(0, excess)`),真人玩家无自选弃牌交互(AI 有 discardValue 排序挑选) | Game.endDiscardPhase L159-172 / getDiscardRequirement L174 / AIDecisionEngine L181 |
| 4 | 装备唯一性替换 | **正确实装**:同栏旧装 → 弃牌堆,新装入栏,官方替换语义一致;equipAfter 事件齐全 | CardEffectResolver.resolveEquip L824-846 |
| 5 | 丈八蛇矛 | **失效实装(死代码)→ ✅ 已重设计**:原两处分支在 switch default(可卡 L259 / 解算 L157),要求非标准牌名才可达而标准堆全是标准名=不可触发;已按五节 #2 以显式 `asCardName` 入口重建并删除死分支 | 见下方展开 + 五节 #2 |
| 6 | AI 合法性同源 | **单源确认**:AI tryPlayCard 直调 `resolver.canUseCard`,杀/决斗选目标亦复用 `isInRange`。server 无第二套合法性实现 | OfflineAIPlayer L36 → AIDecisionEngine.tryPlayCard L258 / findBestTargets L278,L314 |

### #5 丈八蛇矛失效机理展开

1. **可达性断裂**:`canUseCard` 的蛇矛判断在 switch **default 分支**(L255-263)——17 种标准牌名各自有 case 且全部提前 return,蛇矛分支只对"牌名不存在于 switch 的 basic/trick 牌"开放。standardDeck 108 张全是 17 种名字 ⇒ 纯引擎路径零可达。
2. **假阳性测试伪装覆盖**:`newfeatures.test.ts` L346-376 的两条"蛇矛"用例双双测错路径——
   - 用例①打出【无中生有】断言 true:命中的是 `case '无中生有'`(L226)自身的 return true,**与蛇矛无关**;
   - 用例②名称叫 "fails when no other cards to combine",断言却 `expect(...).toBe(true)`(**断言与用例名语义反转**),且打出【杀】走的也是正常 case '杀'。
   - 结论:"锦囊当杀"实为 **0 条有效覆盖 + 2 条绿色僵尸测试**,比 v1 预估的"零测试覆盖"更糟。
3. **即使修通可达性仍有两处偏离**:素材过滤 `(basic||trick)` 排除手牌中的装备牌(官方=任意两张手牌);resolve 侧 `hand.find()` 自动抓第一张合法素材(L158),玩家无选择权、无 prompt。
4. 时序上无重复扣牌问题:playPhase 循环先 `splice` 主卡再 resolve(L83→L92),extraCard 不会抓到自身。
5. **元素/花色继承备忘(复审 O2)**:`prepareAsPlay` 虚拟杀构造 `{...rawCard, name:'杀', type:'basic', subType: undefined}`——suit/number **继承主素材**(playAs 先例同款),subType 显式置空=转化杀恒普通杀(官方裁定:元素不随素材转移)。未来若出现看"打出的杀花色/元素"的效果,需回头定案继承口径。

### v2 增量新发现(审计过程顺带暴露)

| ID | 发现 | 锚点 | 风险 |
|----|------|------|------|
| V2-A | **濒死白嫖洞(双层叠加,可触发)**:①引擎侧 `askForPeach` 对 response.card 不在手的情况(idx===-1)跳过扣牌但仍 `heal(+1)+return true`;②provider 侧 SocketResponseProvider.handleResponse 的找卡域含 **hand+equipment+judgeCards 三区**且 response.type 仅按 prompt filter 打标、从不验卡名——手里无桃但装备栏/判定区有任何牌时,回其 ID ⇒ 卡在手外 ⇒ 触发① ⇒ 白嫖回血且该牌不耗不弃(濒死反复触发)。注:虚报完全不存在的手滑 ID 反而安全(卡=undefined 被引擎拒),洞的入口是"跨区错牌"而非"空 ID" | 引擎 Game.askForPeach L462-469 + server SocketResponseProvider L76-108 | 高(server 权威完整性) |
| V2-B | ~~**方天画戟多目标在 playPhase 协议层不可达**~~ ✅ **已闭环**(随排序 #6 出牌 client 触发通道补齐同批):`CardResponse` 增 `targetIds?: string[]` 多目标字段,playPhaseLoop 收窄改 **targetIds 数组优先 / targetId 单值兜底**——provider 返回数组时方天画戟多目标杀在协议层真正可达。红先绿后:1 用例对旧码确定性红(provider 返回 targetIds 数组被丢弃→targets=[]→canUseCard false→杀留手不断言空),修后转绿 + engine 293 全量。**可达性注记**:生产在线路径(client playCard action → server 透传 → `Game.useCard(targetIds[])`)本就数组直通,本修覆盖的是 provider 循环路径(playPhaseLoop,现零生产调用方,协议一致性对齐,防止将来 provider 驱动的 UI/AI 复用时踩同洞);client UI 多选通道见排序 #6 | CardEffectResolver.playPhase L79 / ResponseManager.CardResponse | ✅ 已闭环 |
| V2-C | 濒死代救只存在于急救类技能 handler('playAs':红牌当桃),其素材同样自动取 `candidates[0]`,无选择权;两条濒死救援路径行为不一致 | SkillResolver L293-330 | 低 |
| V2-D | ~~**闪电致死绕过濒死链**~~ ✅ **已闭环**(定稿序 V2-D→V2-F→V2-E 之首):①闪电命中改走正规 `damage()`/`enterDyingState` 链——濒死按座位序求桃可救(官方口径);来源=自源占位,自源不满足击杀奖励凶手判定,与原 killPlayer 无 killerId 口径一致;②**同步链异步化**(审计预估的回合循环涟漪照单落地)——`handleDelayedTricks` 转公开 async,回合装配重排为 `beginPlayerTurn`(摸牌→判定→出牌)+`finishTurnSetup`,**无延时锦囊时全同步零微任务**(调用方可观察时序不变),有则透传 Promise 由 start/nextTurn→server await/.then 逐层感知;③**真实流可达性缺口随修闭合**——原 `beginPlayerTurn` 直接 `jumpTo('play')` 跳过 judge 相位,`phaseStart:'judge'` 监听在真实对局流**永不触发**(延时锦囊只在测试手动 emit 时才结算;一节"判定体系已确认实装"漏判可达性),现改为回合装配显式驱动并删除事件监听;乐不思蜀命中跳过出牌不跳摸牌(官方;摸牌先于判定保证弃牌 prompt 计数含本回合摸牌)。**注:摸牌先于判定是非官方相位序**(官方=判定→摸牌;取舍理由=乐不思蜀命中中段 jumpTo('discard') 会同步触发 server 弃牌 prompt,判定先行则在摸 2 前算错弃牌上限),观星族落地需回头对表。判定阶段死亡回合移交下家;④**死亡路径双重入堆防**(修单过程新发现):killPlayer 清判定区已把闪电卡入堆,结算分支再入堆=同卡两笔,改 indexOf 查位补账恰一次;⑤制衡手动 emit('discardBefore') 删除(R4 非阻塞修单,discardCards 内部为单点权威)。server 异步感知三站点:GameRoom start/pass/断线跳过、OfflineGameMode start/pass、OfflineAIPlayer discardPhase。红先绿后:4 用例对旧码全红(直杀不问桃/双重入堆/真实流跳过判定/真实流不结算闪电);红相后真实流两测驱动重构为开局后布置+回合移交。**复审 R1 打回更正**:上句"4/4 全红"与"红结论不受影响"**失实**——真实流两测单张播种被 p2 回合 draw-2 从尾 pop 吞掉,实际判定牌随机(乐 25% 红桃 flake;闪电 ~85% miss 时三断言全过零覆盖,旧码上第 4 条不红,实为 3/4;砚砚探针+各 20 跑实锤),且闪电测 hp 数学错(maxHp=1 时 1 桃救不回,'1-3+1'注释失实)。**R1 闭环(纯测试零 src 改动)**:①两测改**三张法播种**(真判定牌先 push、两张假人沉底被回合摸牌吃掉);②闪电测 p2.hp=3(曹操 maxHp 4 免 hack)→3-3=0→1 桃→hp 1,恢复对旧码判别力;③补断言 judgeCards 清空 + lt4 入堆恰一次(初版对 lt4 命运零断言)。修后对旧码 **4/4 确定性真红**(第 4 条红在 hp/判定区/入堆三断言),真实流两测 **20× 连跑全绿**(flake 清零),全量复验 361 + 四包 typecheck | Game.handleDelayedTricks / beginPlayerTurn / finishTurnSetup;GameRoom·OfflineGameMode·OfflineAIPlayer 异步感知站点 | ✅ 已闭环 |
| V2-E | ~~**顺手牵羊判定区落空**~~ ✅ **已闭环**(与砚砚 V2-H R1 修单同 commit,定稿序收官):官方口径顺手牵羊可拿判定区牌——`canUse` 经 `hasRemovableCards`(含 judge zone)放行,`resolveSnatch` 却只处理 hand/equipment 分支,随机选中判定区牌时整体落空(canUse 与 resolve 的断层)。修法取**补 judgeCards 分支**而非 getRemovableCards 收窄——收窄=效果降级偏离官方,且过河拆桥同源先例即含 judge 分支:拿走的判定区牌进攻击者**手区**(非判定区),离判定区后该延时锦囊不再结算。红测一条:目标 hand/equipment 清空+判定区唯留乐不思蜀 → removable 唯一免 stub 必然选中,旧码红在"sn1 易主进手"断言(result.success/pileHas 守卫双绿);全量 378(engine 282+server 96)+四包 typecheck+根 build(dist 含 judge 分支) | CardEffectResolver.resolveSnatch / getRemovableCards | ✅ 已闭环 |
| V2-F | ~~**主 askForDodge 路径无在手校验**~~ ✅ **已闭环**(定稿序 V2-F→V2-H→V2-E 之首):新增 `Game.takeResponseCard(playerId, cardId, filter)` **单点权威收口**——两轴校验 `card ∈ 应答者手牌 && 名匹配 cardFilter`(语义 token→名映射 dodge→闪/slash→杀/peach→桃/nullify→无懈;'all' 放行;suits 约束支持),**校验先行零副作用**(错名牌不被白烧),通过才离手入堆返回被耗牌,任一不过返回 undefined 由消费方按"未出牌"分支处理。**六消费点统一换用**:主闪/无双第二闪/南蛮杀/万箭闪/借刀杀(武器收走分支)/决斗双侧;已 gate 处按复审定保留存在性 gate 现模式(无懈/青龙两处;八卦阵闪实为 judge 驱动——引擎自抽判定牌入堆,无 response 消费面,原"已 gate 三处"表述失真,V2-F 复审观察②更正)。8 条红测(伪造 id 六站点 + 错名牌双断言 + 决斗真杀守卫)红先绿后,369 全绿(engine 273+server 96)。**残留注记(2026-08-28 Commit A 全部收口,见 V2-F-R 残留收口行)**:①两处存在性 gate 不验名——已升两轴;②suits-only 语义缺口——已收紧 | Game.takeResponseCard / CardEffectResolver 六消费点 | ✅ 已闭环 |
| V2-F-R | **V2-F 残留收口(Commit A,V2-G 批次机械先行)**:①无懈/青龙两处存在性 gate 升两轴——`checkNullify`/`tryQinglongSlash` 换 `takeResponseCard(types:['nullify'/'slash'])`,真手牌冒名(拿闪冒充无懈/追加杀)不再通过且冒名牌零副作用不白烧;②`cardMatchesResponseFilter` suits-only 缺口收紧——`types` 为空不再 early return true,仍校验 suits(与 'all' 分支对齐)。红先绿后 3 用例:**3/3 真红**(suits-only 卡被交出 / 无懈冒名锦囊被抵消 / 青龙冒名追加杀吃伤),青龙用例首跑绿系用例设计漏了预检查——`tryQinglongSlash` 要求在手有杀名卡才询问,补人质真杀后可达(与 V2-F 伪造 id 用例同一模式);红相细节按新守则以 verbose 留证。终态 **381 全绿**(engine 285 + server 96)+ 四包 typecheck。设计案两条修单同批落:§2 替换口径修正为官方口径(替换后仍可被后续未发动者再替换,循环不 break+已发动 set)+ 补"牌堆耗尽 → 判定取消"空抽守卫 + 询问起点=当前回合角色座位序(findNextAlivePlayer 复用) | Game.cardMatchesResponseFilter / CardEffectResolver checkNullify·tryQinglongSlash | ✅ 已闭环 |
| V2-G | ~~**鬼道实为无效技能**~~ ✅ **已闭环**(判定族统一入口,commit `45c1fcf`;设计案 `F001-V2G-judge-flow-design.md` 砚砚 18:56 放行+Q3 修正官方替换口径后落地,砚砚代码门复核放行):`Game.performJudge` 统一入口——真抽牌堆顶 → judgeBefore → **替换询问窗(官方口径**:起点=当前回合角色座位序,循环不 break+已发动 set,每技能每判定至多一次,后手可反制**)** → settleSuccess 定 success(消费方语义:八卦=红/闪电=♠2-9/乐=非♥/刚烈=非♥) → judgeAfter(owner 键统一 payload) → 天妒 gained 同步免入堆 → 判定牌入弃牌堆;牌堆+弃牌堆全空 → 判定取消(judgeCard null,空抽守卫同层保留)。**三处迁移**:延时锦囊(handleDelayedTricks)/刚烈·雷击(SkillResolver judge case——hand[0] 占位+randomCardSuit+旧 Game.judge 签名整体删除,`then.excludeSuit/suit` 原样搬进 settleSuccess)/八卦阵(askForBaguaJudge 切统一入口,顺带消灭 drawCards 入手再 splice 包袱+旧 payload 键三处三样);鬼才/鬼道经替换窗真正可反制(两轴引擎硬校验:轴1 牌在手+轴2 cost.filter 颜色,provider 不可信;DSL replaceJudgeCard 保留为能力声明,performJudge 据此枚举)。**异步链确定性**:judge 闭包经 EventBus 同步上下文 fire-and-forget 启动+trackPendingChain 登记,damage()/useCard() 终点 drainPendingChains(二轮 snapshot 捕获链内新伤害,await damage() 观察反噬落定)。**红相**:V2-G 块 11 用例对 Commit A 旧码 **10 红+1 绿**(空堆守卫天生绿;砚砚退码至 a4792e3 复跑独立复验一致)。**测试迁移**(设计案 §6 churn 声明):判定随机面=Math.random stub → 真牌堆顶,V2-H 组 stub 用例迁移播种法(单牌播种/三张法/2091 四张法)——旧 stub 对新真抽失锚曾致刚烈组概率性 flaky(全量跑 vs 单跑结果分裂暴露),播种后 3 轮连跑零波动;3 处旧架构用例删除(Game.judge 占位语义/裸 emit judgeBefore 触发技能/resolve('guidao') 旧内部路径),judgeBefore 事件契约并入 V2-G 基本流。终态 **388 全绿**(engine 292 + server 96)+ 四包 typecheck。**余留注记**:①~~替换窗对无合法手牌的挂技者仍发一次 prompt~~ ✅ **已闭环**(commit `6d1cd62`,server prompt 打磨批):替换窗询问发起前前置守卫——挂技者手牌无任何满足 cost.filter.color 约束的牌(鬼才空手/鬼道全红)不发无效询问;颜色判定提取 matchesJudgeColor 谓词与响应后轴2校验单一口径,响应后两轴纵深防御保留(轴1在手+轴2颜色),修在引擎层四家 provider 统一受益;窗内手牌单调只减,守卫安全。红相 3 用例对旧码 2 红 1 绿(鬼道全红零 prompt/鬼才空手零 prompt/含黑仍询问对照守卫;砚砚退码复跑一致),V2-G 全组 14 绿,终态 **399 全绿**(engine 296+server 103);②V2-H 余留注记②(致死伤害不触发被打者 damageAfter,官方遗计对致死伤害仍触发)属 damageAfter 族不随判定族本批处理,仍开放 | Game.performJudge/trackPendingChain·drainPendingChains / SkillResolver judge·damage case+canTrigger judgeAfter owner 过滤 / CardEffectResolver askForBaguaJudge / ResponseManager askForJudgeReplace / standardHeroes 天妒补 effect / types.PerformJudgeResult | ✅ 已闭环 |
| V2-H | ~~**闪电自源伤害触发 damageAfter 技能族全族 misfire**~~ ✅ **已闭环**(V2-F 后继,同属引擎单点权威收口;砚砚 R1 复审划修复面,本 commit 落地):三轴修复——①**canTrigger 自伤语义**:签名增 `holderId`(triggerSkills 传持有者),damageAfter 事件只触发 `event.data.target===持有者` 的技能,`filter.anyTarget===true` 为观察者型技能显式逃生舱——全族(奸雄/反馈/刚烈/遗计)不再在他人伤害上误发;②**无来源伤害建模**:`DamageInfo.source` 可缺省,闪电命中删自源占位(`source:player.id` → 不传;damage 链/enterDyingState/killPlayer 无 killerId 口径不变,击杀奖励不结算;damage() 内 pre-existing 未使用的 `getPlayer(info.source)` 死变量随修删除);③**刚烈官方口径**:DSL 改 `excludeSuit:'heart'`(反置修正,官方=非红桃才生效)+ `targetFrom:'damageSource'`(反噬指向伤害来源——旧 targetId 解析恒落持有者自己;无来源时反噬静默跳过不误伤)。**红相加码发现**:旧刚烈红桃判定=自伤,且自伤再触发 damageAfter → **自伤死循环至死**(T6/T8 实测 hp 直落 0 无救致死,比审计预估的单次误发更重)。红先绿后:8 用例(6 攻 + 2 守卫/回归)对修复前代码 **6 确定性真红 + T7 确定性绿**;**R1 复审更正**——初声明"2 守卫双绿"**失实**:T2(被打者本人遗计)未 stub,旧码刚烈 misfire 判定走真实随机,25% 红桃命中反置条件→夏侯惇自伤→damageAfter→遗计连带再误发,`hand===before+2` 断言概率性红,即 T2 旧码绿相实为 **~75% 概率绿**(砚砚 checkout 680f2a5 复跑落 25% 分支实锤);修单已给 T2 加 stub 锚定非红桃,对齐 V2-D-R1"判定随机面必须锚定"的账目教训。判定花色以 Math.random stub 锚定(Game.judge 走 randomCardSuit 随机,判定体系统一归 V2-G 不扩 scope),V2-H 组砚砚复跑 10× 全绿(新码零随机面);全量 377(engine 281+server 96)+ 四包 typecheck + 根 build(dist 含新码)。**余留注记**:①刚烈"弃2牌或受伤"二选一简化为固定受伤(DSL 无 choose 分支);②~~致死伤害不触发被打者 damageAfter~~ ✅ **已闭环**(commit `8615d82` + R1 修单):死亡路径 damageAfter 前移——enterDyingState 内死亡确认后、killPlayer 清牌前 emit(官方"触发资格在伤害时判定、清牌前结算"流序;签名增 damageInfo 参 payload 与存活路径同构,返回 boolean 防双 emit);否决"死亡后开窗"方案(drawCards L297 isDead 守卫须再开 effect 洞+清尸补丁)。**R1 修单(砚砚复审退回)**:前移使刚烈链 fire-and-forget 落在已终局棋盘可翻转 winner——damage() 入口 finished 守卫单点切断终局后伤害结算(兼消终局后濒死 prompt)+ checkVictory 顶部防御双保险;flip 红测(主公杀最后反贼+刚烈反噬,旧码 winner 翻转 'rebel' 实锤)兼即刚烈致死路径首条覆盖。红相:余留② 2 用例 1 红 1 绿 + R1 flip 1 红(砚砚退码复跑一致);终态 **402 全绿**(engine 299+server 103) | SkillResolver canTrigger/applyEffect(judge·damage) / standardHeroes 刚烈 / Game.handleDelayedTricks·triggerSkills / types.DamageInfo | ✅ 已闭环 |
| V2-I | ~~**借刀对无武器目标 `hand.push(undefined)`**~~ **误报关闭(2026-08-28 V2-G 设计案前置复核实证)**:两处 push 锚点真实存在,但**不可达**——`resolveBorrowSword` 顶部守卫(目标无武器 → return,自原始实现 cc46151 即存在)拦截全部路径;探针实证两分支(无武器+chooseTarget+slash 未出 / cancelled)均 `useCard {success:false}`、借刀留手、零 undefined 进手;既有用例 "borrow sword fails when target has no weapon" 早已覆盖该路径。**过程教训入账**:session #12 入账时只核了 push 锚点未核可达性(砚砚复核亦未抓出)——缺陷入账必须带可达性论证(红测或控制流路径),已并入 README 测试守则 | CardEffectResolver resolveBorrowSword | ✅ 误报关闭 |
| V2-J | ~~**天妒 judgeAfter 零可达**~~ ✅ **已闭环**(随 V2-G 统一入口同批,commit `45c1fcf`):四轴修——①judgeAfter 进 triggerSkills 监听(订阅侧缺口补上);②canTrigger 增 judgeAfter owner 过滤(官方"当**你的**判定牌生效后"=仅判定者本人,与 damageAfter 族 holder 过滤同模式);③standardHeroes 天妒补 `effect:[{type:'gainJudgeCard'}]`(定义侧死结解开);④gainJudgeCard 效果原语:judgeAfter 事件携带判定牌卡引用(EventBus 对象引用语义),同步入手+置 gained 标记,performJudge 据此免入弃牌堆(官方"你可以获得之")。红相:V2-G"天妒获得判定牌免入堆"/"非本人判定天妒不获得"两用例对旧码红(砚砚退码复跑确认);八卦阵迁移回归用例红点精确落在天妒获得断言 | Game.triggerSkills 监听面·performJudge / SkillResolver canTrigger·gainJudgeCard / standardHeroes 天妒 | ✅ 已闭环 |
| V2-K | ~~**出牌伤害 fire-and-forget:useCard 在濒死结算中途提前 settle**~~ ✅ **已闭环**(identity-8 行动合法性 E2E 首跑抓到,排序段 #5 护栏即红相的教科书剧本):`CardEffectResolver` 四处 `this.game.damage(dmg)` 无 await——**杀**(resolveSlashSingleTarget L422)/**决斗**(resolveDuel L472)/**南蛮入侵**(L500)/**万箭齐发**(L529)。`damage()` 是 async(濒死链跨微任务),fire-and-forget 下 useCard 的 Promise 在濒死询问(座位序求桃→死亡结算/击杀奖励)落定**之前** settle:server 端 `useCard().then(broadcast)` 广播的是 hp<=0 中间态,救活/死亡终态(含击杀奖励摸3/弃全)永不下发——socket 探针实证 statesRx=0(杀打出后零条 state 广播携带终态)。**为何 engine 侧 292 绿却漏过**:engine 测试的 ResponseProvider 为同步 stub(askForResponse 立即返回),fire-and-forget 的续体恰在断言前落定,断裂被时序掩盖——"多人真实路径零 E2E"(§四)的直接代价,与方向 A 首跑抓 game:state 泄同款剧本。**修复**:四处加 `await`;全仓 sweep 分类——SkillResolver L273 技能伤害走 `trackPendingChain`(V2-G drain 机制设计内归宿,不动),闪电已在 handleDelayedTricks 内 await(V2-D 已修),无第五处漏网。**红相**:identity-8 行动合法性组 4 用例对旧码确定性红(濒死救活/V2-A 回归/击杀奖励双分支全卡 waitState 5s 超时);修后 7 新增用例全绿+3 轮连跑零波动。终态 **395 全绿**(engine 292 + server 103)+ 四包 typecheck + 根 build(dist 含新码) | CardEffectResolver resolveSlashSingleTarget·resolveDuel·resolveBarbarianInvasion·resolveArrowRain | ✅ 已闭环 |
| V2-L | **回合装配序偏离官方序:摸牌先于判定**(PhaseMachine PHASE_ORDER 声明序已是官方序,但 beginPlayerTurn 装配摸2先于 handleDelayedTricks,机器被 jumpTo('play') 绕过)——观星族"顶牌喂判定/次序喂摸牌"语义不可表达,是排序 #9 的硬前置。**已闭环**(2026-08-28):装配改判定→摸牌→跳转收口(乐不命中不再就地 jumpTo('discard'),落 skipPlay 标记由装配摸牌后统一收口——旧偏离根因即"就地跳转吞摸牌"的装配约束,非规则立场);无延时锦囊回合零微任务纪律保持;弃牌计数/相位序列可观察行为两序等价;4 处真实流播种序镜像反转(乐不×2+闪电×2)+ 顺序判别红测钉死官方序(设计案 §3.3)。红相:判别测对旧码确定性红('discard' vs 'play');server 侧首跑暴露**server 测试吃 engine 旧 dist** 的工作流坑(改 engine src 后须先 build 再跑 server 测试)。终态 **403 全绿**(engine 300 + server 103)+ 四包 typecheck + 根 build;设计案 docs/features/F001-V2L-phase-order-design.md | Game.beginPlayerTurn·finishTurnSetup·handleDelayedTricks | ✅ 已闭环 |

## 三、缺失面(F001 doc 未勾选扩展 + 本审计确认)

- ~~交互型技能 handler:观星/缔盟/离间(F001 doc "尚未实现复杂效果"清单仍有效)~~ ✅ **三项全闭环**:观星(#9 viewTopRearrange 交互窗+AI v2 智能留顶)、离间(甲项 `23b6dce`,强制视为使用+SkillHandler async 化;**P1 退回修单 2026-09-02**:主效果纠正为【决斗】——官网一手双源核实,pre-existing def 写"杀"未经核实即实现,review 抓出;`resolveForcedDuel` 原语=虚拟决斗+复用 duelLoop 轮流打杀+无懈窗口同真实锦囊(标准版可响应,界版"不能被响应"为加限制反证)+不计杀次数;P2a cost 含装备区(ownIds 范式);P2b GameRoom/OfflineGameMode useSkill `.then` 链补 `.catch` 对称 useCard)、缔盟(乙项,手牌差动态弃牌 X=|两目标手牌差|+交换原语+AI 联合规划 planDimeng,离间 AI 缺 cardIds 死分支同批顺修)。离间修单测试 9 例:5 红 4 绿(红f 曾被 p5 距离 2 掩蔽成空转绿,修单换距离 1 目标钉真轴)
- 特殊机制:翻面/连环/兵粮寸断(doc 已列;兵粮寸断已闭环,丁项)
- 1v1 三武将轮换制(当前 1v1=普通对局,无轮换)
- 英雄杀(酒)、火攻等 EX 牌堆(有意排除,非遗漏)

## 四、验证空白(比缺失更优先的风险面)

- engine 11 个测试文件(core/effects/skills/e2e/locked-skills/newfeatures/newheroes/phase3-coverage 等)= 208 用例。**v2 行为映射抽样核对结果**:
  - ✅ **有直接护栏**:弃牌手牌上限(effects.test.ts L633-778,三档 hand-hp gap 断言 + endDiscardPhase 自动推进);
  - ❌ **零断言**:濒死求桃链、击杀奖励、装备替换语义(resolveEquip 无直接行为断言,仅经 fixture 间接经过)、AI 合法性单源;
  - ⚠️ **假阳性**:蛇矛两条(newfeatures.test.ts L346-376,详见二节 #5.2);
  - 结论维持 v1 判断成立:**208 绿 ≠ 规则有护栏**,六项疑点中过半无验证。
- 测试基数更新:**420 total**(engine 312 + server 108;V2-A 净增 2、蛇矛重设计净增 5、击杀奖励净增 7、濒死链升级净增 8、复审 R2 话术修复净增 1、打出牌入弃牌堆系统修复净增 19、R4 全仓 sweep 补漏净增 11、V2-D 闪电濒死链净增 4、V2-F 响应单点收口净增 8、V2-H damageAfter 族收口净增 8、V2-E 顺手牵羊判定区净增 1、V2-F-R 残留收口净增 3、V2-G 判定族统一入口净增 7(新增 11 删旧架构 4)、V2-K 同批 identity-8 行动合法性 E2E 净增 7、#6 出牌 client 触发通道同批 V2-B 净增 1、V2-G 余留①替换窗前置守卫净增 3、V2-H 余留②致死伤害 damageAfter 前移净增 2 + R1 终局守卫 flip 红测净增 1、V2-L 官方相位序迁移净增 1(402→403)、#9 观星族本体净增 5(403→408)、operator 实测 4 连 bug 净增 12(engine 7 + server 5,408→420;bug② 南蛮链路实机复验全通无码修),v1 文档成文时的 271 已过时,BACKLOG 同步修正)
- ~~**5/8 人真实路径下,一至四节的全部逻辑从未 E2E 过**~~ **8 人侧已补**(排序段 #5:identity-8 行动合法性组 7 条,含濒死座位序求桃/V2-A socket 回归/击杀奖励双分支/延时锦囊真实流+V2-G 判定/杀限次单源透传;护栏首跑即抓出 V2-K,"同族风险"警告应验)。5 人侧行动合法性未单独建(8 人覆盖面为其超集,身份表差异面已由开局组覆盖);原"随 server prompt 打磨一并排期"的 prompt 打磨(V2-G 余留①替换窗守卫)已闭环销账,~~5 人侧 E2E 本身仍为独立排期项,未随之销账~~(**已销账** 2026-09-05 owner 裁定降非目标,见 §九 9.1——砚砚复审提醒留痕保留至销账时点)方向 A 的教训:真实路径首跑曾抓出 game:state 泄漏洞——本批再验一次

## 五、建议开发排序(v2 后刷新,复审定稿)

1. **V2-A 濒死白嫖洞堵漏** —— ✅ 已完成:引擎侧收口(`askForPeach` 校验 `card ∈ hand && card.name==='桃'`)+ provider 找卡域收窄回手牌、无效响应统一按放弃(none)处理;红先绿后——引擎濒死攻守双用例活体复现白嫖(修复前 isDead=false 续命成功)、server 两条既有"特性测试"实为漏洞固化已断言反转。306 全绿
2. **蛇矛重设计** —— ✅ 已完成:shared `GameAction` 增 `asCardName`/`materialCardIds` 显式字段;`Game.useCard` 第四参透传;resolver `prepareAsPlay` 校验白名单('杀')/蛇矛在场/双素材真实在手且互不重复,转化后进原生 `case '杀'` 结算(限次/范围/空城全量复用=单源红利);素材语义修正官方口径"任意两张手牌"(手中装备类卡可作素材);旧隐式死分支双删除;server 双转发点透传,AI 路径维持不动。六条真覆盖替换僵尸测试
3. **击杀奖励实现** —— ✅ 已完成:killer 信息穿线(审计预估外的前置缺口——原 `killPlayer` 签名只有 playerId、dieBefore/dieAfter 事件不带凶手,`damage()` 手里的 `DamageInfo.source` 断在 `enterDyingState`)+ 奖励分支挂清场后/checkVictory 前(官方死亡结算末步=奖惩):任何角色杀 rebel→凶手摸3(闪电等无来源路径不穿 killer、天然不结算);lord 杀 loyalist→主公弃手牌+装备区(官方奖惩口径**不含判定区**——复审 R1 信源审计定案:判定区是悬置结算区,乐不思蜀/闪电不随惩罚清除,死亡清场才含判定区)。dieBefore/dieAfter 事件增补可选 killer 字段(将来死亡类技能挂点)。七条用例(5 攻 2 守卫)红先绿后,318 全绿
4. **濒死链升级为座位序全员求桃** —— ✅ 已完成(经典规则口径:从当前回合角色开始按行动顺序,每名存活角色一次用桃机会,一轮未脱困重新询问;官方规则集 3.0 有简化变体"从濒死者起逆时针至当前回合角色上家"——已作版本差异注记,引擎现按经典口径,切换是一处策略点):`enterDyingState` 重写为显式座位序询问表,`askForPeach(responderId, dyingId)` 泛化(应答者/受救者分离);**每个应答者仍过同一 V2-A 收口**(`card ∈ 应答者手牌 && name==='桃'`,询问面扩大≠校验放松,虚报他人桃被拒有守卫钉死)。**V2-C playAs 代救三修一并落地**:①真扣=离手+入堆(原 splice 后无弃牌入账=素材蒸发,O1 家族);②无濒死目标不消耗素材(原实现白扣);③颜色过滤真源改自 `def.cost`(原 `effect.costFilter` 恒空,cost 验红、effect 扣任意第一张的错位)。余留注记:链上救援不发 cardUsed 事件(skill 层对链上救援盲视;直接发事件有 playAs 重入风险)——as-桃 类转化入口已在 #6 **定设计**:统一走 prepareAsPlay 显式模式,事件可见性将来由濒死链结算事件补足,实现归 skill DSL 批次(见排序 #6)。**增量发现 V2-D**:闪电致死绕过濒死链(见 v2 增量表)。8 条用例(7 攻 1 守卫)红先绿后,326 全绿。**复审 R2 闭环**:链升级把应答者泛化后,`askForPeachInDying` 的 prompt 话术仍用 `player.name`——救人者收到"你自己濒死了"(SocketResponseProvider 会把 prompt 原文发玩家,在线真实路径可见错位)。修法:签名增濒死者参数,prompt 改 `dying.name`;红测断言应答者收到的 message 含濒死者名、不含应答者名(修复前"张角 濒死"活体复现)。行为层零影响(cardFilter/校验/扣牌不动),纯交付面话术。净增 1 用例,327 全绿
5. **多人局行动合法性 E2E**(identity-8 骨架扩招) —— ✅ 已完成:护栏建在 1-4+V2-G 修复后的实装面上,布景经 ServerHandle.getRoom()/GameRoom.getGame() 可观察点(matchQueue 先例同款)直改引擎状态(手牌/体力/牌堆顶播种,与 engine 侧 seedPile 同源姿势),动作与响应全走 socket 协议(prompt-response 逐条驱动+默认应答路由:弃牌 prompt 自动弃够补 pass,其余一律 pass;expectPrompt 显式认领关键询问)。7 条用例:①濒死链座位序求桃(救活即 break,其余 7 人不被问) ②V2-A socket 层回归(装备牌 id 冒充桃被拒,provider 找卡域收窄端到端验证,顺带钉死杀 spy 无奖励) ③击杀奖励惩罚分支(主公有桃不救杀忠臣→弃全手牌+装备,官方口径不含判定区;prompt 话术"濒死"指向濒死者=R2 socket 层护栏) ④击杀奖励奖励分支(rebel 杀 rebel 凶手摸 3,advanceTurnTo 驱动 3 回合真实轮转) ⑤乐不思蜀命中跳 play(三张法播种:判定牌+两假人,回合摸牌吃假人判定吃真牌;phase 序 prepare→discard 无 play) ⑥乐不命中守卫(红桃→含 play) ⑦杀每回合限一次 socket 层生效+非法不扣牌(canUseCard 单源透传护栏)。**首跑红相即抓出 V2-K**(见增量表)。闪电 E2E 有意不建:engine 侧 V2-D 已有真实流两测,E2E 边际价值=3 伤濒死链已被①②③覆盖,驱动成本(闪电目标=自己,需轮转整轮)不值
6. **出牌 client 触发通道补齐** —— ✅ 已完成(独立小 feature,不并进 E2E):三段齐落。①**engine(V2-B 闭环,见增量表)**:`CardResponse` 增 `targetIds` 数组、playPhaseLoop 数组优先/单值兜底,红先绿后 1 用例(对旧码确定性红);②**client 出牌交互重构**:目标选择从"锁死 chooseTarget prompt"放宽——轮到我出牌且已选主卡即可点选玩家座位为目标(**旧码 playCard 恒带空 targetIds,在线 UI 根本出不了杀**,#5 E2E 裸 socket 绕过 UI 才一直未暴露);`selectedPlayerIds` 数组化 toggle 多选,方天画戟+最后手牌+杀时放开多选(UI 层宽松提示,合法性权威校验在 server `canUseCard`:范围/空城/数量);目标座位绿色高亮+提示区已选列表;③**丈八蛇矛 client 触发(复审 O3 闭环)**:装备丈八蛇矛+手牌≥2 时出"当杀(蛇矛)"入口按钮——主卡选中后进入当杀模式,点其他手牌作素材(紫色虚线高亮),出牌携带 `asCardName:'杀'+materialCardIds`(online socket / 离线 fetch 双通道同带,server `GameRoom` 与 `OfflineGameMode` 转发点蛇矛重设计(#2)已就绪零改动;engine `prepareAsPlay` 校验白名单/素材在手/限次范围全量复用)。client 无组件测试基建(spec Phase4 已知缺口),验证=四包 typecheck + 根 build + engine/server 全量 396。**as-桃 类转化入口设计定案**(排序 #4 余留"同归 #6 定设计"在此销账):链上救援(急救类 playAs 红牌当桃)与蛇矛统一走 **prepareAsPlay 显式转化入口模式**(主卡+素材真实在校验→虚拟牌→标准结算,技能层不自建 splice 语义);链上救援不发 cardUsed 的可见性洞保留现状(直接发有 playAs 重入风险),将来由濒死链结算事件携带救援牌信息补足(server 日志/客户端展示从链事件取数)——**实现归 skill DSL 批次,不阻塞本批**
7. **打出牌入弃牌堆系统修复** —— ✅ 已完成(复审 O1):`useCard`/`playPhaseLoop` 只 splice 主卡、全链无弃牌堆入账——**所有打出的牌都蒸发**。修法采用**中央收口 + keeper 显式白名单**(对"各 resolve 分支自理"预案的偏离,理由:①发现 `useCard` 与 `playPhaseLoop` 是**两个**splice 主卡的入口,分支自理覆盖不住未来新入口;②新分支默认消耗入堆是 fail-safe 默认,分支自理的默认=蒸发,正是本病根源):`resolve()` 路由后统一 `discardToPile(card)` 直入堆,keeper 三类显式 opt-out(装备→装备区/闪电·乐不思蜀→目标判定区);直入堆**不走三区查找**,复审担心的"误卸刚装备装备"由 keeper 白名单 + 不搜区双重结构排除。新增 `Game.discardToPile` 公开方法(cardPile 本 private)。**响应牌 7 处 splice-then-discardCards 蒸发病灶同批修复**(杀被闪/无双第二闪/南蛮被杀/万箭被闪/借刀被杀/无懈响应/青龙追加杀——删手动 splice 保留 discardCards 一体完成,F1 同款正确姿势);过河拆桥判定牌、五谷剩余牌两处离手牌蒸发同修(discardToPile)。**被无懈抵消的锦囊主卡也入堆**(打出即消耗,无懈只抵效果,官方口径)。注记:五谷"剩余牌入堆"分支实为防御路径——选择环节对放弃有随机兜底(强制获牌,≈官方每人必选一张),provider 层不可达,已修复但测试改钉可直达守恒面。19 条用例(13 主卡守恒含 3 守卫 + 6 响应守恒)红先绿后,346 全绿。**复审 R4 闭环(全仓 sweep 补漏 + 守卫回归修复)**:①全仓 `grep splice` 逐一分类 sweep 出 **8 处漏网同族蒸发**——决斗攻/守方杀、八卦阵判定牌、八卦阵响应闪、闪电/乐不思蜀结算本卡、制衡类 `discardCards` 成本(3 挂载活体)、recast 重铸(零挂载休眠,蛇矛先例修+入账)、鬼道替换牌——全部同模式修复(删 splice 保留 discardCards 一体完成;已离手牌用 discardToPile/cardPile.discard 直入堆;成本分支改 peek 不预扣);②**F2 守卫回归修复**——无懈/青龙两处旧守卫 gate 的是效应本身(伪造 id = 免费无懈/免费追加杀),改用 `discardCards` 返回值 gate(`removed.length===0` 即视为未出),八卦阵闪同款;守卫钉死用例:伪造闪/无懈/追加杀 id 全部不生效。**方法教训入账**(复审定调):按分支枚举不如按模式 sweep——"已闭环"声明前必须全仓 grep 同族模式。测试红先绿后以 stash src 方式验证真红(10 红 + 1 守卫钉天生绿),净增 11 用例,357 全绿。**增量发现 V2-E/V2-F** 见 v2 增量表
8. **V2-D 闪电致死走濒死链 + 延时锦囊真实流接入**(定稿序 V2-D→V2-F→V2-E 之首) —— ✅ 已完成:见 v2 增量表 V2-D 行全文。要点:闪电命中走 `damage()` 正规链(濒死求桃可救);同步链异步化(无延时锦囊全同步零微任务,调用方时序不变);**真实流可达性缺口随修**(判定结算从测试手动 emit 驱动改为回合装配显式驱动);死亡路径双重入堆防;制衡手动 emit 删除。红先绿后净增 4 用例,361 全绿。**增量发现 V2-G(鬼道无效技能)已入账排独立修**。**复审 R1 闭环**:真实流两测三张法播种去 flake + 闪电测 hp 数学修正 + lt4 断言补口(纯测试零 src),对旧码 4/4 确定性真红复验 + 20× 连跑全绿(初版红相 3/4 失实已在增量表 V2-D 行更正);**增量发现 V2-H(damageAfter 族 misfire)入账,砚砚裁定排位 V2-F→V2-H→V2-E**——**V2-F/V2-H/V2-E 均已闭环**(见增量表);**V2-G/V2-J 亦已闭环**(判定族统一入口 `45c1fcf`,见增量表)——余队转排序 #5(多人局行动合法性 E2E)/#6(出牌 client 触发通道),V2-I 已误报关闭
9. 交互型技能(观星/离间为代表)+ UI 缓排立场不变,放最后——**前置 V2-L 官方相位序迁移已闭环**(见增量表+设计案)。**观星族本体已实现**(2026-08-29,实现级定案 docs/features/F001-guanxing-design.md §2 方案 B 单点显式):beginPlayerTurn 装配序头部按结构化 `interaction.type==='viewTopRearrange'` 标记发起询问窗(非 skill id 硬编码);协议 `GamePrompt` 增 `count`/`cards`(被查看牌面,最顶在前)+ `CardResponse`/`GameAction` 增 `topIds`/`bottomIds`;引擎权威校验(恰为被查看集划分/无重复/无外来 ID),不发动或非法响应零副作用回落原序不卡窗;重排口径=顶组逆序压回(队首=最顶先被判定吃)、底组顺序 unshift(队首=底组先被摸);三 provider 通道(server socket 透传/离线 autoProvider 落 none/AI v1 不发动留痕)+ client GuanxingPanel(点击切换顶/底分组,组内序=点击序)。红测五面(窗到达+X 值/顶序喂判定/底组隔离/守卫三连/AI 契约),408 全绿(engine 305+server 103)。~~离间仍为 #9 余留独立排期~~(**过时划销** 2026-09-04 盘点:离间已闭环,§三 甲项 P1 退回修单在案,lijian.test.ts 9 用例+dimeng.test.ts 6 用例在案)

> 边界声明(v1/v2 共用):本文档基于逐文件读源码,未跑行为级实验;"已确认"=代码路径存在且逻辑读通,"验证空白"独立成立。V2-A 白嫖链未做活体复现,红绿测试随修复补上。

## 六、v2 后增补审计（2026-09-04，F218 source-audit）

- **闪电轮转同名限制（移动路径）**：官方标准版FAQ逐字「是否可以在同一个角色面前放置多个【闪电】？——不能。如果上一个【闪电】判定结束之后下家（按照行动顺序）的判定区里已经有【闪电】，那么直接跳过下家传给再下一家（按照行动顺序）。」——同名牌限制覆盖移动路径，与置入路径（canUseCard 同名校验）同构。引擎 handleDelayedTricks 旧码无条件 push 下家可叠双雷（3+3=6 伤），已修：轮转跳过判定区已有闪电者。provenance：官方标准版FAQ全文（豆瓣 13117390 转载，逐字）+ 游卡官方国战官网牌面（guozhan.sanguosha.com，2013，「将之移动到下家的判定区里」）双源一致。verdict: use（官方FAQ全文转写 + 官网牌面一手，规则文本稳定无版本冲突）。
- **判定序（顺带实证）**：FAQ「首先判定后放置的，然后再判定先放置的」——引擎 handleDelayedTricks 逆序迭代已合规，零改动。
- **新增观察（记 BACKLOG 归 F001）**：判定阶段无懈窗未实现——FAQ 口径「当【无懈可击】抵消【闪电】的效果后，【闪电】不会被弃置，而是继续传递给下家」+「对延时类锦囊使用【无懈可击】必须在被影响角色判定阶段翻开判定牌之前」——引擎 performJudge 链无无懈询问窗，乐不思蜀/兵粮寸断/闪电三支均不可被无懈反制，系真实规则缺口非本批 scope。

## 七、判定阶段无懈窗 scope 定案（2026-09-04，实现前侦察批）

### 7.1 官方口径（claim ledger，全部一手逐字）

provenance：标准版官方 FAQ 全文（豆瓣 13117390 转载，本批亲读；闪电条款已由 dd64c77 批双源核实）。verdict: **use**。

| # | 口径 | FAQ 原文（逐字） |
|---|------|----------------|
| 1 | 窗口时机三段式 | 「使用【乐不思蜀】时，是否可以在【乐不思蜀】使用时立刻对【乐不思蜀】使用【无懈可击】？——**不可以**。要对延时类锦囊使用【无懈可击】，必须在被延时类锦囊影响的角色在自己回合的判定阶段**翻开判定牌之前**使用」+「翻开判定牌时延时类锦囊就已经生效，不能再对其使用」——出牌时不可、判定前可、翻开后不可 |
| 2 | 闪电被抵消处置 | 「若它被抵消，则将它**直接移动到下家的判定区里（而不是判定后再移动）**」+ 无懈段「【闪电】不会被弃置，而是继续传递给下家」——不判定、直接移动、不弃置 |
| 3 | 乐被抵消处置 | 效果抵消不判定；「【乐不思蜀】在结算后都将被弃置」——被抵消即弃置，skipPlay 不落 |
| 4 | 反无懈链 | 「【无懈可击】本身也是锦囊，所以也可以被抵消」+ B 无懈 A→C 无懈 B→A 受影响例 |
| 5 | 表态主体 | 「游戏中任何阶段，只要有角色使用了非延时类锦囊或者在延时类锦囊判定前，都可以对该锦囊牌使用【无懈可击】」——任意持牌角色，含受害者本人（自救权） |
| 6 | 判定序（已合规） | 「首先判定后放置的，然后再判定先放置的」——引擎逆序迭代，窗口按此序逐牌开 |

兵粮寸断（军争）被抵消处置=弃置不生效，依据=无懈通用规则（抵消效果）+乐同构。**军争 FAQ 引用已补**（实现批顺手，2026-09-04）：《三国杀大讲堂》第 70 期军争篇锦囊牌 FAQ（新浪 games.sina.com.cn/o/z/sanguosha/2011-09-23/1647425566.shtml，游卡官方专栏）兵粮条目逐字——「[Q]对角色使用【兵粮寸断】时，他是否可以立刻使用【无懈可击】？[A]不能。要对延时锦囊使用【无懈可击】，必须在该角色自己回合的判定阶段翻开判定牌之前使用」——窗口时机与标准版乐条目同构，判定阶段窗落点再获一手支撑；同源顺带实证两条已合规口径（「能否在同一角色面前放置多个【兵粮寸断】？——不能」同名牌限制 / 「【兵粮寸断】能否对自己使用？——不能」不可自挂）。verdict: use。诚实注记：该 FAQ 未单列「被抵消后处置」，弃置口径仍为通用规则+乐同构推论，非直接引用。

### 7.2 代码侦察结论（「动协议+三 provider+AI」预估证伪收窄）

送审前预估「动协议+三 provider+AI」；亲读代码后**工作量收窄至引擎单点**：

- **协议零新增**：窗 prompt 复用既有 `respondCard`+nullify filter（`ResponseManager.askForNullify` 同款），`SocketResponseProvider` L107 已按 filter 分发 `nullify`。
- **三 provider 零改动**：在线人工通道已通（client `Card.tsx` nullify 选牌窗已 operator 实测修过）；OfflineGameMode 人工通道透传；`AutoResponseProvider` 对 nullify 恒答 none——**AI v1 维持 pass**，与其主动锦囊无懈窗既有行为完全一致。
- **引擎单点收口**（全部触点）：
  1. `CardEffectResolver.checkNullify`（L221-249）现为 private 且 skip-source 硬编码——晋升 public + 参数化 `skipPlayerId`（延时窗不跳任何人）+ `askForNullify` 话术语境化（「对 X 使用了锦囊」vs「X 判定阶段【Y】生效前」）。Game 已持 `getCardEffectResolver()`（L603），取用路径现成。
  2. `Game.handleDelayedTricks` hook：L903 取牌后、L909 `performJudge` 前开窗；被抵消→按牌名处置分支；未被抵消→原流零改动。
  3. 闪电移动 helper 提取：L940-948 同名跳过移动逻辑（dd64c77 已放行）提取 `moveLightningToNext`，供「判定未中轮转」与「被无懈直接移动」双触发点复用——单一真相源。
  4. 事件面：`cardResolved {nullified:true}` 复用主动锦囊窗模板，client 日志零改动。

### 7.3 设计决策（侦察中钉死的坑）

1. **窗口不进 performJudge**：performJudge 是全体判定统一入口（刚烈/雷击等技能判定同层），技能判定不可被无懈——窗挂 handleDelayedTricks 逐牌层。
2. **闪电被抵消=不判定直接移动**：先判定再处置会把无懈退化成改判，官方明示「而不是判定后再移动」。
3. **受害者自救权**：checkNullify 的 skip-source 在延时窗会排除受害者本人（最大利益相关者）——参数化，延时窗传 null。
4. **表态序**：官方对线上实现序无硬性口径（线下自由表态）；沿用既有 checkNullify 全场座位序（同一原语同一语义，不造第二套序）。V2-G 替换窗「起点=当前回合角色」是替换窗 Q3 裁定的窗内口径，不跨窗套用——若 reviewer 认为应对齐，改动面=循环起点一行参数。
5. **skipPlay/skipDraw 标记**：被抵消不落标记（效果未发生）。
6. **牌堆耗尽边界**：空抽守卫在 performJudge 内既有——无懈窗先行不消耗判定牌，两路径无耦合。

### 7.4 红先绿后切分（一批，批内分轴）

红1 乐被无懈→不判定（牌堆顶不动）+弃置+skipPlay=false ｜ 红2 兵粮同构 ｜ 红3 闪电被无懈→不判定+移动下家（同名跳过复用）+不弃置 ｜ 红4 反无懈链 C 抵 B→效果恢复 ｜ 红5 受害者自救 ｜ 红6 无人持无懈→零 prompt（既有测试快路径） ｜ 红7 技能判定不触发窗（刚烈/雷击回归护栏）

既有测试适配：identity8「行动合法性」describe 的延时锦囊真实流测试若种子手牌含无懈需应答新窗——实现批先普查种子牌面再定适配面。预计触点：engine 3 文件（CardEffectResolver/ResponseManager/Game）+ engine 测试；server/client/shared 零改动（E2E 适配除外，量入为出）。

### 7.5 非目标

AI 无懈策略（智能自救/反制，F004 线观察）｜出牌期无懈窗（0a8fc28 门禁面不动）｜E2E 无懈窗专项（视批后适配量追加）。

### 7.6 Open Questions（均已闭合）

① 表态序——已拍板（2026-09-04 scope 放行裁决：同意默认，checkNullify 全场座位序，受害者天然首个表态位）② 兵粮军争 FAQ 引用——已补（见 §7.1 兵粮条，大讲堂第 70 期一手逐字；被抵消后处置仍为通用规则+乐同构推论，FAQ 未单列）。

## 八、F001 剩余面盘点定案（2026-09-04，普查改写 scope 第四次）

> 背景：§七观察链闭环后 F001 为 roadmap 最后一项在途；本节对 §三/§四/§五 全部未勾选项做代码普查实证，逐项定处置。测试基数历史注记：§四 记 420 系成文时点，本文档口径以本节时点为准——当前全仓 **537/537**（engine 397 + server 115 + client 25，含复现配置连跑）+ 四包 typecheck。
> 直测批后更新（2026-09-04，`69474e7`）：全仓 **541/541**（engine 401 + server 115 + client 25）——§八 #8 收尾批 +4 用例。

| # | 项（出处） | 普查实证 | 处置 |
|---|-----------|---------|------|
| 1 | 交互型技能 观星/离间/缔盟（§三） | 三项全闭环：观星 #9 + 离间（`23b6dce`+P1 退回修单，lijian.test.ts 9 用例）+ 缔盟（dimeng.test.ts 6 用例）——§五 #9「离间仍余留」注记过时，**已随本盘点划销** | ✅ 闭合 |
| 2 | 兵粮寸断（§三） | 丁项闭环在案（111 牌堆+全链） | ✅ 闭合 |
| 3 | 翻面（§三） | `turnOver` 效果原语存在（SkillResolver L577 case），但 standardHeroes **零引用**——标准 roster 无翻面技能，机制不可达 | 归扩展域：与 EX 排除声明同族，非 F001 缺口 |
| 4 | 连环（§三） | src 零引用；铁索连环属军争 EX 牌堆（未入 108/111 堆） | 归扩展域：有意排除，非缺口 |
| 5 | 1v1 三武将轮换制（§三） | ~~未实现——当前 1v1=普通对局无轮换~~ **已由拆独立 feature F007 交付闭合**（2026-09-04：批 1-4 全部跨体 review 放行 + 批 5 收官审计 claim ledger 7/7 闭环，全仓 592 绿；官方单挑轮换制=有序 3 将编队+死亡换将复活+3 灭终局+先手-1+保密投影，见 F007-1v1-rotation.md §七） | ✅ 闭合 |
| 6 | EX 牌堆 酒/火攻（§三） | 有意排除在案 | 非缺口 |
| 7 | 5 人侧行动合法性 E2E（§四，砚砚复审留痕「未随之销账」） | 8 人侧已建且为其超集；身份表差异面由 identity5 开局组覆盖（视角防作弊护栏等在案） | ~~立场：可正式降非目标——收官判定归 owner~~ **✅ owner 已裁定降非目标**（2026-09-05「同意降」，§九 9.1 落档） |
| 8 | resolveEquip 装备替换语义直测（§四 零断言清单） | ~~普查证实仍零直测~~ **收尾批已落地**（2026-09-04，`69474e7` equip.test.ts 4 用例：①入槽+equipAfter 载荷四轴（该事件全仓此前零订阅者，契约首次钉住）②同槽唯一性替换旧装→弃牌堆 ③非四槽位 subType 拒绝 ④牌堆装备 subType ⊆ 四槽位完整性护栏；红先绿后 4绿→突变2红→还原4绿，401/541 全绿，已 review 放行） | ✅ 护栏补齐非修缺陷。附带观察：非四槽位 subType 牌经 useCard 离手后游离于手牌/装备区/弃牌堆三区之外（canUseCard 只看 type 放行 + useCard 先 splice + resolved:false 无接手），标准堆不可达、护栏④封死可达面——记录不修 |

**盘点结论**（2026-09-04 F007 收官后更新）：F001 剩余面 = ~~1 个 owner 决策项（#5 1v1 轮换制去向）~~ **#5 已由拆独立 F007 落地事实闭合**（批 1-4 放行+收官审计 7/7 闭环）+ ~~1 条降非目标建议（#7，归 owner）~~ **#7 已由 owner 裁定降非目标**（2026-09-05，§九 9.1）+ 2 条扩展域归类（#3/#4）；#8 收尾批已完成（`69474e7`，红先绿后在案）。~~owner 裁定 #7 后，F001 即具备收官审计条件~~ **收官审计已执行（2026-09-05，见 §九）**（与 F002 同款：完成的判有证据，未做的记显式非目标）。

## 九、F001 收官审计（2026-09-05，与 F002/F007/F008 同款：完成的判有证据）

> **收官触发**：operator 裁定 2026-09-05（thread 01:45 UTC 原话：「A.同意降 B.时间戳+分组折叠， 不需要长文省略」）——§八 #7 正式降非目标，剩余面全部定案。
> **审计基线**：工作树 `22e7632`（体验优化⑥⑦⑧批，本地=远端零差异），全仓 **638 绿**（engine 420 + server 161 + client 57）——**本审计独立复跑三包与回执一致**（engine 22 文件 420 / server 15 文件 161 / client 12 文件 57），四包 typecheck 零错随 `22e7632` 批在案。
> **批次链补注（流程缺口显式声明，不沉默销账）**：§七 无懈窗实现批 `6f93160` 代码已落且经其后四轮全量回归绿覆盖（537→592→622→638），BACKLOG 留痕「待送审」未回写——**独立跨体 review 回执缺失，随本收官审计 commit 一并补送审**。

### 9.1 Owner 裁定落档（§八 #7 + 侧记）

| 项 | 裁定 |
|---|------|
| **#7 5 人侧行动合法性 E2E** | **正式降非目标**（operator 2026-09-05「同意降」）。依据=§八普查实证：8 人侧（identity-8 行动合法性组 7 条）已建且为其超集；身份表差异面由 identity5 开局组覆盖（视角防作弊护栏等在案）；独立建 5 人版边际价值低。§四「未随之销账」留痕就此销账 |
| ⑥ 批 2 方向（非 F001 账面，BACKLOG 侧记） | 日志可读性批 2 = **时间戳 + 分组折叠，不做长文省略**——已记 BACKLOG 体验优化⑥条，归 client 域待排期 |

### 9.2 全账面闭环核对

- **§二 v2 疑点 6 项**：#1 濒死链（§五 #4 升级座位序闭环）/ #2 击杀奖励（§五 #3 实现闭环）/ #3 弃牌上限（实装；细节缺口「真人自选弃牌交互」**已由后续批次实质闭合**——App.tsx L742-744 真人自选牌 emit `discard {cardIds}` + 弃牌 prompt 门禁/自动跳过批在案）/ #4 装备唯一性（正确实装 + §八 #8 直测补齐）/ #5 蛇矛（重设计闭环）/ #6 AI 合法性单源（确认）——全部定案。
- **v2 增量 V2-A～V2-L**：全部 ✅ 已闭环或误报关闭（V2-I），增量表逐行自带锚点与测试证据，不重复罗列。
- **§三 缺失面**：观星/离间/缔盟 ✅（§八 #1）、兵粮寸断 ✅（丁项）、1v1 轮换制 ✅（F007 交付）、翻面/连环→扩展域、EX→有意排除。
- **§四 验证空白**：identity-8 真实路径护栏 7 条已建（首跑抓出 V2-K 应验「同族风险」警告）；零断言清单逐项闭合（击杀奖励/濒死链/E2E/装备直测）；假阳性蛇矛僵尸测试已替换为 6 条真覆盖。
- **§五 建议排序 9 项**：全部 ✅（①～⑨各自「已完成」标记+证据在案）。
- **§六 source-audit**：闪电轮转同名跳过已修（`dd64c77`，官方 FAQ 双源）；判定序实证合规零改动；无懈窗观察→§七 scope→实现批落地。
- **§七 无懈窗**：官方口径六条 claim 全一手；实现批 `6f93160` 落地（红七轴→全绿）；7.6 双 OQ 闭合——**补审声明见头部批次链补注**。

### 9.3 非目标清单（显式收口，「未做的记显式非目标」）

1. **5 人侧行动合法性 E2E**——owner 2026-09-05 降非目标（超集覆盖论证在案，9.1）；
2. **翻面/连环**——扩展域：`turnOver` 效果原语存在但 standardHeroes 零引用（机制不可达）；铁索连环属军争 EX 未入堆（§八 #3/#4 归类）；
3. **EX 牌堆（酒/火攻/寒冰剑/仁王盾）**——有意排除在案（§三）；
4. **AI 无懈策略**（智能自救/反制）——§7.5 非目标，F004 线观察挂账；
5. **出牌期无懈窗**——§7.5 非目标（`0a8fc28` 门禁面不动）；
6. **#8 附带观察不修**——非四槽位 subType 牌 useCard 后游离三区，标准堆不可达 + 护栏④封死可达面（§八 #8 记录在案）；
7. **V2-C 濒死代救选择权**——playAs 素材自动取首张，将来 skill DSL 批次 + 濒死链结算事件补可见性（§五 #4 余留注记在案，记录不阻塞）；
8. **§二 #5.5 元素继承备忘**——未来出现读「打出的杀花色/元素」的效果时回头定案继承口径（备忘在案）。

### 9.4 收官后转移面（交棒清单，防失忆）

- **反馈「官方可选手牌/装备区选择交互」**——奸雄批 `3efc028` v1 从来源手牌随机取，选择交互挂技能 DSL/交互增强域（BACKLOG 已记）；
- **无懈窗实现批补审**——随本收官审计 commit 送审（头部补注）；
- **⑥ 批 2（时间戳+分组折叠）**——BACKLOG 体验优化⑥条已记方向，归 client 域待排期（依赖 `22e7632` review 回执）；
- flake「等自然红」装配七环仪表（`8415ed3`）——server 测试基建域观察项，不属 F001 账面，判读表预注册在案。

### 9.5 BACKLOG 收口

F001 行 status → **completed 2026-09-05 收官审计放行**（本节为证据锚点）；roadmap 至此全部 feature completed（F001～F008），无 in-progress 残留。
