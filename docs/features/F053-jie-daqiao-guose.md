---
feature_ids: [F053]
related_features: [F032, F051, F052, F049]
topics: [界限武将, 转化族, 乐不思蜀, 判定区, 国色, 流离]
doc_kind: spec
created: 2026-12-05
---

# F053: 界大乔入库——国色界版双分支+流离同构(界限武将批3)

> **Status**: **completed 收官·正式闭环**(2026-12-05 修单回审**放行零阻断**,3 条非阻塞 nit 转卫生小批) ｜ Owner: @宪宪_研发 ｜ 链: F052 收官续接 session(#143)自决立项(co-creator 000030「继续」→reviewer 000033 分诊=下一 cycle 立项+F052 遗留 nit4;nit4 已于 `f36c7a6`/`ed585d4` 兑现推穿,本程兑现 000037 立项承诺「下一唤醒即开侦察」) ｜ 侦察证据: BWIKI 一手亲读(2026-12-05,api.php prop=text 渲染 text 通道,F052 同款;**界大乔页+大乔页双页交叉一致**[界国色文本逐字同,无义绝式站内分歧])+界甘宁对照侦察(备选落选理由见 Why)+引擎锚点 8 处亲读实锤(见机制面盘点) ｜ **回审链**: v1 投审(补投后 reviewer 000051 **放行**:OQ1 裁双分支均摸 1/OQ2 手牌 only/OQ3 确认/OQ4 认可不入本批;勘正 B1-B5)→本版 v1.1 兑现全部勘正(OQ 裁定落面+B1 client 表述更正+AC-11/B2 显式定案+防绕行钉 AC-10/B3 摸牌时点钉/B4 OQ 编号勘正/B5 AC-6 作 nit4c 失效门回归面);v1.1 与实现批合并一次回审(reviewer Next Action 序);**实现批证据**(2026-12-05):红相→绿相 f053-jieguose **23/23**(AC-1 DSL 3/AC-2 转化 2/AC-3 双弃 2/AC-4 限一次 3/AC-5 摸牌 1[摸b=F030-b×B3 复合形态,初稿误按使用时可无懈写,实勘翻案]/AC-6 流离 2/AC-7 AI 4/AC-8 失效 1/AC-9 边界 4[边c 初稿误在 p0 回合内令 p1 发动,轴1 自己回合门拒绝是正确语义,重写=键形钉+轴1 拒面+自回合独立发动]/AC-10 防绕行 1)+census 快照扩容(`active|phaseStart:play` 17→18+`active|(none)` 3→4,配对表 +jiedaqiao 两行)+client 382/server 278 全绿+四包 typecheck/build;转化授权实勘修正:useCard+asName 必经 authorizeTransform(prepareAsPlay 双授权源),handler 归属轴 `handlerTransformSkill` 新增(公共通道不可达=AC-10 fail-closed 语义不变);spec B2 括注已随批勘误;**回审(000102,2026-12-05)**:reviewer 整窗亲证**放行附修单 3 条,无阻断级缺陷**(门禁 1686 逐数吻合+K1-K6 独立复刻逐位吻合[K5 成分勘误:第三红=边c 键形钉非 AIc,AIc 直写 extraState 不读 def]+加刀 15 把[承重 7+0 红缺口 2]+探针 P1-P11+在线 GameRoom C5 端到端 server 零改动亲证;摸b/边c 翻案均认可)→**修单批兑现**(2026-12-05):修单-1=边e 自指双弃钉(Nc 缺口闭合,刀验砍轴3 自指门恰 1 红[边b 保绿=后盾注释成立])+边b 改注「转化分支后盾面」;修单-2=边f OQ2 手牌 only 钉(P5 两断言:♦装备区素材拒/♦装备牌在手牌合法;Ne 查找轴半突变行为保持=useCard 手牌消耗后盾,钉面=全路径语义);修单-3=作用域护栏 `SkillResolver.hasCustomHandler`(二选一取结构护栏档:归属轴只认已注册 handler 技,非 handler 技经第四参 fail-closed;AC-10 护栏钉刀验砍门恰 1 红);nit-1=AI ♦ cost discardValue 择优(cheapestHandCards 同款语义,P9b/c 手牌序绕过缺口闭合,AIe 刀验恰 1 红);nit-2=相位轴措辞对齐(handler 头注+spec 本节);遗留 nit(双弃防御性返回对齐义绝/client costSuit 镜像)随 F052 nit-a..d 单独小批;全仓 **1690 绿**(engine 1030[+4 钉=边e/边f/AIe/AC-10 护栏]/server 278/client 382)+四包 typecheck/build 零错→**修单回审放行零阻断 → 收官**(reviewer 000112,2026-12-05:门禁 1690[engine 1030/server 278/client 382]逐数吻合+四包 typecheck 零错;刀验七刀独立复刻全吻合[Nc 砍自指门恰 1 红=边e/Kg 砍 hasCustomHandler 门恰 1 红=护栏钉/Kn1 砍 sort 恰 1 红=AIe/Ne 半突变行为保持/Ne 全放宽恰 1 红=边f 判别力实证/K4 整块移除 9 红=合并承重/作用域护栏先于持有失效校验 fail-closed];加刀 Nlowhp lowHp 轴强制 false **0 红**=nit-1 缺口[修单 nit-1 新引入轴零钉,commit body「低血保闪 dv=20 不再被绕过」过度声明,补钉配方探针已验:p0.hp=1+[闪♦,杀♦]+p4 +1 马→取杀(dv10<20),满血对照取闪]→转卫生小批;nit-2=hotfix 2 周升级 review 预登记未落可追溯状态[thread 消息非真相源,F052 先例=spec Status 行]→随本收官补落;nit-3=cosmetic 三处[注释 typo reviewe×3/归属轴形参序数措辞不统一[位序第 5/materialZone 默认参排第 4,统一改写形参名]/AIe 标题「低血保闪」布景实为满血]随小批;送审原文延迟可见未落读路径,审以 000105 收官账为准无碍;家族治理:修单批 `144ba6f` fix: 命中 hotfix 分类器,定性「已是正式修复」(修单-1/2=测试判别面/修单-3=结构加固/nit-1=带红绿+刀验),2 周升级 review 预登记「已是正式修复」档→**卫生小批兑现**(2026-12-05,与 F052 nit-a..d 同批一次送审,`80250c0`):AIe-b lowHp 轴判别钉[nit-1 缺口闭合,000112 探针配方落钉:hp=1+[闪♦,杀♦]+p4 +1 马→取杀(dv10<20),满血对照取闪(dv8<10);+1 马必要布景=不装则出牌循环先出杀轮不到 decideSkillUsage;刀验单点砍 lowHp 轴恰 1 红]+双弃分支契约对齐义绝「变更段起不回滚」[变更段标记+第二防御性返回移除:判定区乐 find 验在+discardCards 三区查找必中,不可达面 emit 非空断言炸响不静默,cost 已弃后谎报 executed:false 契约面消除]+client costSuit 花色轴镜像[SkillTargetSpec.costSuit+isCostCardSuitAllowed 纯函数+jieguose spec 声明 ♦+App 点选门/提交镜像双面接线,原「v1 已知限制」闭合,刀验砍声明恰 1 红]+nit-3 cosmetic[注释 typo reviewe→review×3/归属轴措辞统一写形参名 handlerTransformSkill(位序第 5,materialZone 默认参排第 4)/AIe 标题布景勘正(满血非低血)/nit-1 措辞勘正「低血保闪=♦ 内相对择优非绝对门,仅剩一张 ♦闪 照拿与义绝 cheapestHandCards 同形」];小批全仓 **1694 绿**(engine 1032[+2 钉 下k/AIe-b]/server 278/client 384[+2 钉 costSuit])+四包 typecheck/build 零错+四刀全真(K2b 单点砍 lowHp 轴恰 1 红=AIe-b/K4 砍 costSuit 声明恰 1 红=♦ 轴钉)→**卫生小批回审放行零阻断**(2026-12-05:reviewer 以仓库为准独立审[送审原文延迟可见同前例];门禁 1694 逐数吻合+四刀独立复刻全吻合+加刀 Xs 颂威还原旧形 0 红/X6 双弃砍乐弃置恰 2 红[代码重排后可达路径仍承重];nit-A 落账缺口=`80250c0` 自身 hotfix 预登记三处落档均未落[只登记了 `144ba6f`,上批刚补的缺口同批复现],随本笔 docs-only 补落;家族治理:卫生小批 `80250c0` fix: 命中 hotfix 分类器,定性「已是正式修复」[AIe-b 判别面/双弃契约=不可达面/costSuit 镜像/cosmetic],2 周升级 review 预登记「已是正式修复」档;cosmetic 两处可选留观[双弃分支 fail-loud 建议显式 `throw new Error('jieguose 双弃不变量破坏')` 替代 emit 非空断言前的 TypeError/client 提交镜像文案在 cost id 不在手牌时报「只能交方片花色牌」略偏]随下一代码批清)

## Why

- **界限第三将=转化族管线延续**：F032 六批打磨的转化全链(authorizeTransform 五轴/zones 素材/affordance/可出性投影)经 F051 龙胆/F052 武圣两级验证,第三将继承边际成本递减;乐不思蜀机制 freshly hardened(F049-乐相位守卫修单 `b540e20`+`f5b18a7` 2026-11-30 operator 实测闭环),界国色的官方形态恰好围绕乐不思蜀判定区展开——机制新鲜度与武将热度同峰。
- **候选对比定案(双采一手)**：界大乔(国色界版双分支+流离同文零成本) vs 界甘宁(奇袭同构+奋威限定技)。**选界大乔**:①国色转化分支直用 F032 管线,流离=标准大乔既有显式驱动技(`tryLiuliRedirect`)逐字同文零改动继承;②界甘宁奋威「当锦囊指定≥2目标后令此牌对任意名目标无效」是锦囊结算子集无效化**新轴**(无懈族 F049/F050 的延伸面,比子集选择更深),单将体量大于本批——**留下一将候选不丢**。武将池 29→30 将。
- **operator 可感**：控制/辅助双位(净化队友判定区乐 / 乐敌方),国色界版是官方「界限突破改变技能形态」的代表性案例(标准国色无限次纯转化→界版限一次+条件双弃+摸牌),玩法面差异可感强于前两将(龙胆/武圣同构差异小)。

## 官方口径(F218 provenance: BWIKI api.php prop=text 渲染一手 2026-12-05)

- **面板**: 3 血、吴、女性(BWIKI 界大乔页;武将包 标准-国色天香,定位 控制);与标准大乔并存入库(独立 id `jiedaqiao`,F036/F039/F051/F052 名册先例=新增不移除)。
- **国色(界)**: 出牌阶段限一次，你可以选择一张♦️牌并选择一名其他角色，若其判定区有【乐不思蜀】，则你弃置此♦️牌并弃置其判定区里的【乐不思蜀】，否则你将此♦️牌当【乐不思蜀】对其使用。若如此做，你摸一张牌。
- **流离**(标准/界逐字同文): 当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色。
- **标准国色对照**(引擎 `guose` 现行 def 与 BWIKI 标准版逐字吻合): 出牌阶段，你可以将一张♦️牌当【乐不思蜀】使用(无限一次)。
- **provenance 注**: 双页交叉一致已实证;OQ1 句构歧义已由 reviewer 000051 一手复采裁定——**双分支均摸 1**(「如此做」=发动了国色这一整体动作,非绑「否则」分支;句构依据=官方把分支局部效果写在分支内、独立句「若如此做」是技能级后置;平衡依据=限一次后双弃不摸即纯 1 换 1,被转化分支全面压制,不符改版意图;置信度中高已如实披露:修改记录页未采到,若后续一手复采得相反口径→翻转成本一行+一枚断言)。

## 机制面盘点(侦察实证 2026-12-05,锚点全亲读)

1. **注册覆盖轴(本 spec 第一设计定案)**：`Game.ts:118` 构造循环=STANDARD_HEROES 先注册+heroRegistry 后注册,`SkillResolver.register` 内 `skills.set(definition.id,…)` **同键覆盖**。武圣/龙胆同 id 复用成立是因为界 def 是标准 def 的**行为超集**(modify 按持有者消费,转化/消耗面逐字同)。**界国色带 limitOncePerTurn+双弃分支,若复用 id `guose` 会覆盖标准大乔 def=无限次被改限一次(行为腐蚀)**——故界国色必须新 id,定案 **`jieguose`**(命名对齐 `jieguanyu`/`jiezhaoyun` 前缀式)。`liuli` 同文同 def → jiedaqiao 声明同 id `liuli`,覆盖=逐字同 def 无害(wusheng 同款判据)。
2. **判定区存储**: `player.judgeCards: Card[]`(`types.ts:53`);`useCard` 中央收口延时锦囊→目标判定区(`CardEffectResolver.ts:261-267`)。
3. **同名牌守卫(「若」分支的规则地基)**: 乐不思蜀 canUseCard 守卫单点 `:578-580` = `targets===1 && !targets[0].judgeCards.some(name==='乐不思蜀')`(F001 官方「判定区不能有同名牌」)。界国色官方「若其判定区有乐→弃两张」分支**正是守卫拒绝面的官方专用替代形态**——handler 分支判定与守卫同源(按 `judgeCards.some` 判),「否则」分支走 useCard 天然过守卫(转换后目标判定区无乐)。
4. **转化通道权威性(义绝 nit3 教训在场)**: 自定义 handler 的转化分支**必须走 `Game.useCard([card], asName:'乐不思蜀', targets:[target])` 权威通道**——继承 F032 authorizeTransform、义绝封手钩点①(`Game.useCard` 手牌查找后,zone 感知)、play 相位守卫(b540e20 operator 实测修单)、F001 守卫。handler 不绕行不自拼判定区落牌。
5. **弃置原语**: `discardCards` 三区单点(F052 批2 亲核:hand/equipment 卸槽+judge 面,equipLost emit 在案)——双弃分支(自 cost♦️+目标判定区乐)复用;判定区遍历/搬迁先例=解围(`Game.ts:870-969` 场上可移动牌清单含判定区平铺)。
6. **限一次轴**: `def.limitOncePerTurn: true` 通用轴(F021 声明式收口:resolve 入口统一门+成功路径自动占用,义绝同款)——handler 不自查不重复 mark。
7. **流离零改动继承**: 标准大乔 `liuli`=F039 批5b-2 显式驱动形态(`CardEffectResolver.tryLiuliRedirect` 杀单目标结算头部,按 heroHasSkill 判)——jiedaqiao 技能表声明 `liuli` 后**引擎链零改动**全量继承(F051 涯角注释「F039 流离同款形态」互证)。
8. **AI 锚点**: `AIDecisionEngine.ts:95-99` 义绝 AI v1 简单保守先例(敌向+最低值 cost+不指队友);乐不思蜀评分/使用分支已在(`:494` 权重/`:669` case/`:749`)——界国色 AI v1 同款保守形态(见 What/AI 轴)。

## What(设计)

- **武将 def** `jiedaqiao`(3血/吴/女): skills = [`jieguose`(自定义 handler), `liuli`(同 id 同 def)]。
- **jieguose def**: `type:'active'` + `trigger:'phaseStart:play'` + `limitOncePerTurn:true` + `cost:[{type:'playCard', filter:{suit:'diamond'}}]`(v1 手牌♦️,OQ2 已确认)+目标=一名其他角色。「条件双分支+摸牌交错」非声明式 effect 可表达——走自定义 handler(`registerJieguoseHandler`,fanjian/lijian/dimeng/yijue 同款骨架构造器注册)。
- **handler 流程(先验后变,零部分执行)**: 权威校验(持有权[路由门纵深]+回合轴[真实通道=真相位→canTrigger 收口 F044;handler 轴1 自己回合为纵深——双弃分支无 useCard 相位守卫兜底,显式驱动家族惯例 yijue 同形]+cost∈手牌♦️+目标=其他存活角色)→分支判定(目标 `judgeCards.some(name==='乐不思蜀')`):
  - **双弃分支**: `discardCards(cost)`+`discardCards(判定区乐)`(同结算零响应窗,官方无窗口语义)→`drawCards(1)`(OQ1 裁定:双分支均摸 1);
  - **转化分支**: `game.useCard([cost], asName:'乐不思蜀', [target])` 权威通道→「使用」成立即 `drawCards(1)`(B3 摸牌时点语义:转化分支被无懈抵消仍摸 1,只有 useCard 拒绝才整技拒;实现批实勘 `useCard` 返回形态后落钉)。useCard 拒绝/失败=整技拒(不耗 cost 不摸牌不占限一次——限一次占用由 resolve 成功路径收口,零部分执行自动成立)。
- **不声明 playAs(显式设计定案,B2)**: jieguose 转化走 useCard+asName 权威通道——**实勘勘误(v1.1 括注「Game.ts:1973 effectiveName 通道不经 authorizeTransform」不成立)**:实现批实勘 useCard→canUseCard→prepareAsPlay 双授权源**必经** authorizeTransform 读 playAs 声明;jieguose 无 playAs 声明→公共通道(playCard{asCardName}/响应窗)直连恒 fail-closed(AC-10 防绕行钉语义不变),handler 内部转化由新增**归属显式授权轴**放行(`UseAsOptions.handlerTransformSkill` 透传 `authorizeTransform` 第四参:**作用域护栏=只认已注册 handler 技**[SkillResolver.hasCustomHandler,修单-3——回审 P3 实锤第四参原无作用域:任意持有技×任意花色×任意名全放行,现非 handler 技经第四参一律 fail-closed]+持有+失效单源谓词校验技能归属后合成虚拟牌;该字段公共通道不可达=fail-closed,新增使用面必须 handler 内部调用并注明技能归属,防滥用回退成无守卫)——限一次/分支/摸牌语义不可被声明式直连绕过,钉 AC-10。
- **分流无选择权**: 官方「若…则…否则…」=按盘面强制分流,玩家无分支选择权;handler 确定性分流。(v1 误标 OQ4,实为界甘宁立项问题,B4 编号勘正)
- **判定区乐无归属语义**: 「其判定区有乐不思蜀」按存在判(自己的/他人放的均可被双弃)——判定区是悬置结算区无 owner 轴(Game.ts:1716 奖惩口径注释同源),v1 不加归属过滤。
- **AI 轴 v1**(义绝 :95-99 同款保守): 手牌有♦️才候选;转化分支敌向(目标=敌方且其判定区无乐,权重复用乐不思蜀 :494 评分面);双弃分支仅盟友判定区有乐(净化,救场优先);onceSet 自动防重复。 client 面: def 流转即入库(F051/F052 先例 client 零新组件);jieguose **无 playAs 声明,F032 声明式 affordance/高亮/可出性投影不适用**(B1 勘正,v1 表述不成立)——affordance 走 handler 技通用 interaction 通道(义绝/离间同款:技能按钮+cardIds 选 cost ♦+chooseTarget),client 面钉 AC-11;流离 UI 标准大乔同款。

## Acceptance Criteria(草案)

- [ ] AC-1: jiedaqiao 入库(29→30 将)+def DSL 合法(skill-census 快照 `active|phaseStart:play` 17→18,`jieguose` 新技一条合法扩容,F051/F052 同款)。
- [ ] AC-2: 转化分支真流——手牌♦️→当乐不思蜀对敌使用:判定区落牌+守卫过(F001)+play 相位守卫(出牌阶段外拒)。
- [ ] AC-3: 双弃分支真流——目标判定区有乐:cost♦️+判定区乐双弃+摸 1(OQ1 裁定落面)、零转化;对照钉=判定区无乐走转化分支(判别面)。
- [ ] AC-4: 限一次轴——同出牌阶段第二次拒(onceSet 占用)+nextTurn 恢复;零部分执行钉(useCard 拒路径不占限一次不耗牌)。
- [ ] AC-5: 摸牌归属钉(OQ1 裁定落面:**双分支各摸 1**)+时点钉(B3:转化分支被无懈抵消仍摸 1——「使用」成立即摸,仅 useCard 拒绝才整技拒;**实勘落钉(F030-b 复合形态)**:延时锦囊使用时点零无懈窗[f030b-delay-nullify 既有定案,官方口径「出牌时不可」],乐照置入判定区+成立即摸;「被无懈抵消」唯一定位=判定阶段窗[官方口径「翻开判定牌之前」],抵消后已摸的 1 不回滚——摸b 钉面即此复合形态)。
- [ ] AC-6: 流离同构——jiedaqiao 成为杀目标时转移真流+弃牌 cost;与标准大乔行为逐位一致(零改动继承实证);本 AC 钉顺带作 nit4c `tryLiuliRedirect` 失效门(`97da234`)回归面(B5;nit4c 已收官,两批无依赖先后皆可)。
- [ ] AC-7: AI 轴——敌向转化+盟友净化+onceSet 防重复(AIc 形态三钉,义绝 AC-6 同款)。
- [ ] AC-8: 义绝封手交互——被封手(义绝黑牌)界大乔的 jieguose 转化分支被钩点①拒(useCard 权威通道实证,nit3 定案回归面);义绝失效轴对 jieguose 生效(canTrigger gate)。
- [ ] AC-9: 边界钉——目标死亡拒/目标无手牌非条件(国色不看手牌)/自指拒(一名**其他**角色)/双界大乔并存互不串扰(jieguose per-holder 键,limitOnce 键绑 actor=player)。
- [ ] AC-10: 防绕行钉(B2)——`authorizeTransform(界大乔,♦手牌,'乐不思蜀')` → `undefined`(声明式直连对 jieguose fail-closed,限一次/分支/摸牌语义不可被直连绕过)。
- [ ] AC-11: client 面钉(B1,F051 client 钉先例)——jieguose 技能按钮可见/选 cost ♦(cardIds)/选目标(chooseTarget)交互链真流可走通。
- [ ] 收官目验(operator 对照官方客户端): 双弃分支结算后摸 1(OQ1 裁定落面,F052 目验先例)。

## Dependencies

- 零新卡牌(乐不思蜀×3 在库 standardDeck);零新引擎轴(judgeCards/limitOncePerTurn/discardCards/useCard+asName/tryLiuliRedirect 全部既有);F049-乐相位守卫已在库。

## Risk

- **OQ1 摸牌归属→已裁定(残余风险)**: reviewer 000051 裁双分支均摸 1,v1.1 已落面。残余风险=修改记录页一手复采翻转为相反口径(置信度中高已如实披露)→翻转成本一行+一枚断言,不阻批。
- **useCard 失败语义**(return false vs throw): 实现批实勘定案(零部分执行断言随实勘落),义绝 handler 同面先例在库。
- **census 快照扩容**: jieguose 新技合法扩容(F051/F052 同款处理,回审已两度过)。
- **server 在线轴**: 结构化透传先例(F051/F052 server 零源码改动)——预期零改动,若 useSkill 透传需补字段则 engine 单点+server 编组一行量级。

## Open Questions

- **OQ1→已裁定(000051)**: 「若如此做，你摸一张牌」=**双分支均摸 1**(「如此做」=国色整体动作;句构+平衡双依据;置信度中高已披露:修改记录页未采到;若一手复采翻转→一行+一枚断言)。spec 已按裁定落面(What/AC-3/AC-5/收官目验)。
- **OQ2→已确认(000051)**: ♦️素材=手牌 only(官方「一张牌」缺省手牌,武圣/龙胆/标准 guose 同判),cost `playCard` 不变。
- **OQ3→已确认(000051)**: 先验后变、分支判定与弃置同结算原子(先验后变),不存在中间态窗口;与 F044 相位轴权威定案无冲突。
- **OQ4**: 界甘宁(奇袭+奋威)是否立项为下一将——本 spec 落选理由已记档(奋威=锦囊子集无效化新轴),倾向下一 cycle 独立勘(依赖无懈族 F049/F050 延伸面侦察),非本批 scope。(000051 认可不入本批)

## 批切分

- **单批(界大乔全链)**: spec v1.1(docs 本版)+武将 def+handler+流离同构+测试全链(红先绿后,AC-1…AC-11)+AI 轴+在线轴+落账,**v1.1 与实现批合并一次回审**(reviewer 000051 Next Action 序)。F051 单批先例(界赵云全链一批);体量与义绝四轴不同级(F052 拆批主因=义绝依赖深,reviewer 000347 裁定认可),国色双分支+流离零改动=单批可达,拆批反而碎。
