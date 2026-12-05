---
feature_ids: [F052]
topics: [hero-expansion, jie-heroes, distance-exemption, skill-invalidation, hand-lockout]
doc_kind: spec
created: 2026-12-02
---

# F052: 界关羽入库——武圣同构+方片杀无距离+义绝多轴(界限武将批2)

> **Status**: **completed 收官·正式闭环**(批2 修单回审 2026-12-05 **无条件放行**:reviewer K6/K8/K8b 三刀独立复刻精准咬合[砍钩点③恰 1 红=黑g/整块移除 playAs 补口恰 2 红=实勘b+混区钉/回退 candidates[0] 旧逻辑恰 1 红=混区钉]+全仓 **1648 绿**(engine 990/server 278/client 380)+四包 typecheck 零错;修单 `ac76540`[P1 黑g 夹具伤害 2→1 判别面根治假绿+P2 playAs 锁态先剔手牌素材再取首张、空集维持整技拒 fail-close+新增混区钉]+`c30863e`[nit3 钩点①迁址+nit4 涅槃可达缺口升级记档]已推;批2 回审定性=放行附修单 2 条[reviewer 000009 九刀+补一刀:dev 四刀独立复刻全吻合,加刀 K5-K9 补齐钩点②③/清理/playAs/AI 收口,K6 零红暴露黑g 假绿+探针实锤 playAs 混区误拒];遗留:nit4 涅槃缺口已兑现(nit4 收尾批 2026-12-05,见 Status 尾段)/nit4b playAs 授权面缺口已兑现(nit4b 收尾批 2026-12-05,回审同族审计 G1/G2,见 Status 尾段)/nit4c 显式驱动器失效门缺口(流离 G3 实战可达/颂威 G4/行殇 G5)已兑现(nit4c 收尾批 2026-12-05,见 Status 尾段)/nit5 可选补钉留观察/server 瞬态(fetch failed/bad port、waitFor 家族)留观清单)｜ Owner: @宪宪_研发 ｜ 链: co-creator 000342「继续开发」→ 自决立项(2026-12-02,F051 OQ3 拆批定案兑现[F032 双留档「界限武将转化族」第二将],F049/F050/F051 先例)→ reviewer 000347 spec v1 **放行**(OQ 六裁定+两批切分认可+5 条勘正随批1 清)→ 批1 落码送审 → **reviewer 000354 批1 放行**(三承重[豁免位置序/♦️条件/恒常语义]亲读实锤+突变双刀独立复刻恰 3/恰 1;两 nit:server 单红留观+validate 允许性注释)→ **批2 义绝落码**(2026-12-03,commit `19eeb21` 红+`0e8c693` 绿)→ **reviewer 批2 放行附修单 2 条**(000009,九刀+补一刀全承重)→ **修单+记档落库**(`ac76540`+`c30863e`)→ **reviewer 修单回审无条件放行 → 收官**(000015,2026-12-05)→ **nit4 收尾批补口**(2026-12-05,批2 回审遗留兑现,`f36c7a6`)→ **nit4b 收尾批补口**(2026-12-05,reviewer 000043 回审无条件放行+同族审计 G1/G2 兑现)→ **nit4c 收尾批补口**(2026-12-05,reviewer 000050 回审无条件放行+同类审计「驱动器×失效门」全量清点 G3/G4/G5 兑现) ｜ 侦察证据: BWIKI 一手亲读(2026-12-02,api.php parse 渲染 text;reviewer 独立复采实锤站内两页不一致,以修改记录页正式版为准)+引擎锚点 12 处亲读实锤(见机制面盘点) ｜ **批1 实现证据**(2026-12-02): 红相 7 红→绿相 12 钉(f052-wusheng.test.ts)+突变双刀+engine 960 全绿+client 380+四包 typecheck/build;顺手根治 effects.test 借刀既有偶发 ｜ **批2 实现证据**(2026-12-03): 红相 27 红 2 保留绿(f052-yijue.test.ts 29 钉:AC-1 DSL/AC-2 红分支 7/AC-3 黑分支三态 10/AC-4 伤害 6/AC-5 限一次/AC-6 AI 3/实勘b 1)→绿相 **41/41**(含批1 12 钉)+**突变四刀全真**(砍 canTrigger 失效 gate 恰 2 红[黑a+黑c]/砍封手钩点①恰 2 红[黑d+黑e]/砍♥️条件恰 2 红[伤b+伤e]/砍加性展开恰 1 红[伤d 三者同中=3 专钉],负钉零误伤)+全仓 **1647 绿**(engine 989/server 278/client 380)+四包 typecheck/build 零错 ｜ 界关羽=F051 OQ3 显式拆批项(义绝依赖面深不混批,reviewer 裁定认可) ｜ **nit4 收尾批**(2026-12-05,`f36c7a6`):涅槃显式驱动窗失效补口——nirvanaAvailable 资格单源补 `!isYijueSkillDisabled`(义绝黑牌「所有非锁定技失效」覆盖限定技涅槃[nirvana 非 locked];濒死窗选项下发 Game.ts:2218/执行复检 Game.ts:2282 双路同源封闭,server 只编组零改动;lianhuan 值导入 yijue 无环亲核),红相 nit4-a 真流恰 1 红(黑牌锁定→♥️杀+1 濒死→窗不提案+强答拒+死亡未耗)→绿相 f052-yijue 33/33+f026 17/17 零回归+突变刀恰 1 红+全仓 **1651 绿**(engine 993/server 278/client 380)+四包 typecheck 零错;nit5 可选补钉/server 瞬态留观仍留后续 ｜ **nit4b 收尾批**(2026-12-05,reviewer 000043 回审无条件放行+同族审计):失效轴×声明式 playAs 授权单点补口——G1 探针实锤(黑分支全态华佗濒死窗仍下发急救 transformOptions+装备红牌救人成功)+G2 读码推定(解围装备当无懈同根),批2「唯涅槃可达」前提废止;修法=`authorizeTransform`/`deriveTransformOptions` 两循环跳过「holder 失效且 `type!=='locked'`」+**双雄动态授权分支同单点补口**(effect 空=静态循环零命中,动态登记授权独立补口,授权单点零旁路);红相 **5 红/34 绿**(下a 下发面/下b 授权面直调/下c 真流 G1 期望反转/下d 解围双面 G2 实锤/下f 双雄动态面;下e locked 豁免负钉绿[合成 hero 注册表靶,池内 5 locked 技均无 playAs])→绿相 **39/39**;黑h 布景降级仅封手键(回审预告「黑h/混区钉连带翻红」实勘修正:混区钉本就仅封手键零翻红,唯黑h 需降级,钉义「封手不波及装备素材」保住);nit1 两注释(Game.ts nirvanaAvailable 资格三轴/SkillResolver 显式窗授权面受门)+nit2 本 bullet 更正+Game.ts:2217 同段随批落档;全仓 **1657 绿**(engine 999/server 278/client 380)+四包 typecheck 零错 ｜ **nit4c 收尾批**(2026-12-05,reviewer 000050 回审无条件放行+同类审计):失效轴×显式驱动器全量收口+单源谓词——G3 流离 tryLiuliRedirect(实战可达 P2:黑分支全态大乔杀目标窗链照开[确认→弃牌→转移成功,正中义绝「封技再补刀」主用例])/G4 颂威 doSongweiWindow(五轴门无失效轴)/G5 行殇 doXingshangWindow(修前零门)三门接线,失效判定统一迁**单源谓词 isSkillInvalidated**(yijue.ts,唯一键名知情地+locked 豁免同形,既有 4 处手写补口全部迁入);§批2 设计补充 失效轴 bullet 换「驱动器×失效门」全量矩阵关账(主公技代出经 canTrigger Game.ts:667+涯角/据守/观星/双雄自身 confirm 天然不可达[nextTurn 三键复位 :402-407]均亲核);SkillResolver 显式窗注释补全(nit2)+双雄动态分支 locked 子句 KB 零红补合成 hero 负钉(下j);红相恰 **3 红**[下g 流离真流/下h 颂威真流/下i 行殇真流,探针期望反转形态+解锁对照同钉]→绿相 f052-yijue **43/43**;近邻 9 文件 218 绿(f026 涅槃/f032 武圣/f036 双雄/f039 流离·颂威·行殇/f042 主公门/census)+全仓 **1661 绿**(engine 1003/server 278/client 380)+四包 typecheck 零错;坑记两条(vitest 探针实证):①真流双轮钉第一轮消耗每回合限一次杀→第二轮 useCard 被拒(两轮间重置 slashUsedThisTurn);②3 人名册 victim 设 'renegade' 非 Identity 枚举值(内奸实为 'spy')→!rebelsAlive&&!spyAlive 第一轮 checkVictory 提前终局→第二轮 killPlayer 调用者 status 门拦截零窗(victim 改 'rebel' 保 rebelsAlive);家族治理:nit4/nit4b/nit4c 三批 fix: 命中 hotfix 分类器,均实为根因正式修复档(资格单源/红绿/突变+跨猫回审),2 周升级 review 预登记「已是正式修复」 ｜ **nit4d 卫生小批**(2026-12-05,批序=000112 修单回审裁定+F052 nit-a..d 与 F053 面一次送审,`80250c0`):**nit-a**=canTrigger 失效 gate 迁单源谓词 isSkillInvalidated(手写 `def.type!=='locked'`+裸键名收口唯一知情地,K-can 刀复刻恰 2 红[黑a/黑c] 守护迁移,零行为差);**nit-b**=本节失效轴矩阵补解围翻面窗行(nit4c 回审 nit:枚举漏行,己回合结束阶段窗与据守同族,天然不可达结论不变);**nit-c**=颂威/行殇 find 条件折入谓词多座择优(首座失效折第二座而非整窗放弃;下k 行殇双座钉红[修前首座失效即零窗零夺]→绿,双曹丕名册;颂威同折不另钉=identity-5 单主公不变量下真局**不可达**[回审勘正:原措辞「不可观测」不成立——合成名册令非主公曹丕前座失效+主公曹丕后座即可观测,真局名册同将不重复故不可达;留观裁定=接受不补钉,reviewer 加刀 Xs 颂威还原旧形 0 红印证未钉,补钉收益低]。既有缺口记档:find 只折失效谓词未折 F042 身份门(身份门在 find 之后 Game.ts:2193 只判当选者,假想多座下首座非主公未失效时主公座仍被整窗跳过,同样不可达;**1v1/kof 批2 扩身份门时把身份门一并折进 find**));**nit-d**=名册注释勘误(「行殇 victim=p2 内奸身份」与代码 p1/p2 均 rebel 不符);小批全仓 **1694 绿**(engine 1032[+2 钉 下k/AIe-b]/server 278/client 384[+2 钉 costSuit])+四包 typecheck/build 零错+四刀全真(K1 行殇 find 还原恰 1 红=下k/K3 砍迁移 gate 恰 2 红=黑a/黑c)→**卫生小批回审放行零阻断**(2026-12-05:reviewer 以仓库为准独立审[送审原文延迟可见未落读路径,同 F053 先例];门禁 1694 逐数吻合+四刀独立复刻全吻合+加刀 Xs 颂威还原旧形 0 红/X6 双弃砍乐弃置恰 2 红;留观裁定=颂威多座择优**接受不补钉**,记档两处勘正[不可观测→不可达+find 未折 F042 身份门随 1v1/kof 批2,见 nit-c 段];nit-A 落账缺口=`80250c0` 自身 fix: 命中 hotfix 分类器,三处落档只登记 `144ba6f` 未登记本笔——上批刚补的缺口同批复现,随本笔 docs-only 补落;家族治理:nit4d `80250c0` fix: 命中 hotfix 分类器,定性「已是正式修复」[nit-a 单源收口/nit-c 可达面修复+红钉/其余判别面与镜像],2 周升级 review 预登记「已是正式修复」档;cosmetic 两处可选留观[f053 双弃 fail-loud 显式 throw/client costSuit 提交镜像文案]随下一代码批清;fix: 批收口三件套[Status/BACKLOG/家族治理句]已入 docs/SOP.md 收口清单)

## Why

- **F032 双留档 + F051 OQ3 定案**:「界限武将转化族」第二将,F051 OQ3 显式拆批(义绝四轴依赖深,不混批)——本批是拆批定案的兑现。
- **operator 可感**:武将池 28 将→29 将(F051 刚落 27→28,验收队列自然增补)。
- **轴深度新档**:义绝黑牌=本仓首个「**他技失效**」轴(非锁定技禁用)+首个「**封手牌**」轴(不能使用或打出手牌)——交互惩罚面从「数值/资源」扩展到「能力剥夺」,引擎技能系统的权威链路首次被跨玩家技能改写。

## 官方口径(F218 provenance: BWIKI api.php?action=parse&page=界关羽 渲染 text 一手亲读 2026-12-02)

> **勘正1(reviewer 000347 独立复采)**:BWIKI 主页(列表式「若此牌为:…」排版)黑牌分支**漏「本回合」三字**,同站「武将修改相关记录页面」**正式版(新版)**原文带「本回合」——**站内两页不一致,以修改记录页正式版为准**(义绝效果持续时间=本回合,nextTurn 清理点成立);旧版义绝为拼点机制(新版改展示),本 spec 基于新版 ✓。

- **界关羽·武圣**:①「你可以将一张红色牌当【杀】使用或打出」——**与标准版武圣逐字同**(标准 DSL 描述「你可以将一张红色牌当杀使用或打出」,仅排版括号差);②「你使用♦️【杀】无距离限制」——新增距离豁免轴。
- **界关羽·义绝**:「出牌阶段限一次，你可以弃置一张牌，令一名其他角色展示一张手牌。若此牌为红色，你获得此牌且你可以令其回复1点体力；若此牌为黑色，本回合：其所有非锁定技失效且不能使用或打出手牌、你使用♥️【杀】对其造成的伤害+1。」
- **体力/势力**:4 血、蜀、男性(BWIKI 面板;与标准关羽同面板),并存入库(独立 id `jieguanyu`,F036/F039/F051 名册先例=新增不移除)。

## 机制面盘点(侦察实证 2026-12-02,锚点全亲读)

| 前提 | 现状锚 |
|---|---|
| 武圣① DSL(零改动复用) | standardHeroes.ts `guanyu` L226-235:`cost:[{type:'playCard',filter:{color:'red'}}]` + `effect:[{type:'playAs',cardName:'杀',asNames:['杀']}]`——界版逐字复制(F051 龙胆同款先例,**界版技能 id 可与标准同键**:jiezhaoyun 的龙胆=`id:'longdan'` L294) |
| 界版技能 id 注册 | jiezhaoyun L286-295 先例:hero id 独立+技能 id 可同键复用(逐字同语义无害);义绝=新 id `yijue` |
| 距离权威单点 | CardEffectResolver.isInRange L1669;canUseCard 杀分支 L500 `targets.every(isInRange)` 单点校验 |
| modifier 轴先例 | 咆哮 L488 `getActiveModifiers(game,player,'unlimitedSlash')`(F001 Phase 1)——武圣②同机制新键,花色条件在消费点判 |
| **转化花色保持(承重)** | useCard L1896 **不构造虚拟卡**:ctx.card=素材牌原 suit 直通 resolve 全链;SkillResolver 虚拟卡构造 L672-676 `{...sourceCard,name,type}` 花色点数随素材;V2-F suits 权威校验同源(火攻 takeResponseCard `suits:[shownCard.suit]`)——♦️/♥️ 判定对「红色牌当杀」的转化杀**天然成立**(官方转化规则同构) |
| 义绝展示窗 | askForFireAttackShow ResponseManager L707-727:`chooseFromRevealed` 窗(target 自选手牌→权威校验∈目标手牌→缺省兜底首张)——F051 涯角翻顶同窗型,**零新窗** |
| 红牌获得 | 真牌单源通道:fanjian(展示=skillTriggered 全载荷广播 L70 先例)/F043 黄天 giveCards/gainDamageCard 真牌单源教训——splice+push+事件广播 |
| 回复1体力 | Game.heal L1639 `heal(info: HealInfo)` 先例+optionalConfirm 可选窗(颂威/据守/涯角先例)——「你可以令其」=确认窗拒则只获得不回复 |
| 出牌阶段限一次 | limitOncePerTurn 通用轴(F021 声明式收口,SkillResolver L212 resolve 入口统一门+成功路径自动占用) |
| **非锁定技失效轴(新)** | 全仓零先例(grep 失效/disableSkill 零命中)——hook=canTrigger 单点(SkillResolver L148,`(skillId,event,holderId?,game?)`,F042 身份门/F044 相位门同挂点权威):holder 本回合被禁→return false,`def.type==='locked'` 豁免(咆哮/克己 locked 先例 DSL 已有 type 轴) |
| **封手牌轴(新)** | 无现成先例(乐不思蜀=整相位跳过 jumpTo('discard'),语义不同)——三钩点:①canUseCard 入口(手牌源使用含装备上装)②takeResponseCard hand 分支(打出响应)③askForPeach hand 分支(濒死自救桃);弃牌阶段/装备区效果/判定不受扰 |
| ♥️杀伤害+1 | 酒 F010 M1 同构:wineBonusPending extra-state+resolveSlash L693 消费单点(方天画戟多目标同享/被闪抵消同耗)——义绝+1 同点消费,turn-scoped 态 |
| 回合域状态清理 | slashUsedThisTurn_${id}/wineUsedThisTurn nextTurn 清理单点 Game.ts L368-373——义绝黑牌三态(yijue 前缀)同点清理 |
| 名册/纹章/client | F051 全链同款 checklist:jieguanyu 注册+export 表 L876 同位+server lineup 白名单+HeroArt glyph(F019 完整性护栏)+名册断言面(F039 批5c 口径:7 length+4 Set,F051 后 28→29) |

### 实现前置实勘申报(送审显式,非 spec 前提缺口)

1. **resolve 层 asName 消费面**:useCard 层已亲读(素材 suit 直通);resolve() 对 `opts.asName` 的有效名消费链与 resolveSlash 的 suit 读取批1 实勘(预期=素材花色权威,与 V2-F 同源)。
2. ~~义绝弃置区域轴~~ **勘正2(reviewer 000347):已闭,无需扩展**——`discardCards` cost L105 **已有** `zones:['hand','equipment']` 轴;批2 照抄注意轴值为 `'equipment'`(≠`playCard` cost 的 `'equip'`,L158/L210 两种 cost 轴值不同,踩坑面已钉)。
3. **canTrigger 失效门对手动通道覆盖序**:F044 手动门(type 门+phase_gate)与失效门的先后序——失效技手动提交走哪个拒面批2 实勘(canTrigger 合成相位先例提示单点即可覆盖,需证)。
4. **AI 消费面**:AIDecisionEngine L533/L598 用 isInRange 做目标偏好过滤——♦️杀超距目标会否被偏好过滤提前排除(AI 永不超距出♦️杀=功能对 AI 静默),批1 实勘同构消费。→ **批1 定案(reviewer 000347 采纳=偏好认豁免)**:AI 出牌通道 decidePlayPhase 不传 asName(AI 零转化,武圣①对 AI 静默=F034 保守家族不动);武圣②对真♦️杀生效,findBestTargets 杀 case 豁免成立时不按射程收窄(同源消费引擎 `hasDiamondSlashUnlimitedRange` 判定单点,relation.ts 防镜像漂移同哲学);超距击杀形态变化 v1 接受(spec 风险面记档)。

### 批2 实勘清单增补(reviewer 000347 勘正5,批1 顺手立)→ **三定案已随批2 落码**(2026-12-03)

- **(a) canTrigger `game` 可选参 fail 方向 → 定案 fail-open 已落码+钉**:gate 形态 `if (game && holderId !== undefined && def.type !== 'locked')`——缺参跳过(legacy 直调 `canTrigger(skillId,event)` 红线零误杀);黑b 钉(缺参直调在失效态下仍 true)+黑a 钉(locked 豁免/unlock 复原)。
- **(b) 封手牌 gate 覆盖面 → 实勘结论:playCard cost 不经 canUseCard,补口已落**——声明式 playAs 通道(唯一可达=playAs 桃自足语义,F032 批2a fail-close 已关其余)在 applyEffect 消费点补 gate(手牌素材拒返回 false→resolveFromDefinition 零副作用拒);装备素材轴不受扰(zones 轴同源)。实勘b 钉=jijiu 直调 resolve 面(封手拒/解锁对照双断言)。交互式转化(武圣/龙胆族)全走 useCard+asName→钩点①已覆盖,无缺口。
- **(c) L915 伤害公式展开 → 加性已落+专钉**:嵌套三元改 `1 + (wineBonus?1:0) + (yijueBonus?1:0)`(酒消费单点/被闪抵消同耗语义零扰动);伤d 专钉三者同中=3,突变刀4(回嵌套形态)恰 1 红咬合。

### 批2 设计补充记档(实现定案,非 spec 偏离)

- **♥️+1 pair 键控**:spec 原案 `yijueSlashBonus_${t.id}` per-target 键,实现改 **pair 集合键** `yijueSlashBonusPairs`(元素 `${发起者}:${目标}`)——双界关羽边角(自定义武将面)下加成只归锁定发起者,消费点 `hasYijueBonusPair(game,source.id,target.id)` 零 hero 查找;nextTurn 三键同位复位。
- **失效轴 v1 终版(批2 回审 nit4 升级记档 → nit4b 同族审计再更正 → reviewer 000050「驱动器 × 失效门」全量清点,nit4c 关账 → nit4d canTrigger gate 亦迁谓词+nit-b 补枚举行)**:canTrigger 单点 gate 覆盖自动链/手动/AI 三路(SkillResolver,fail-open 缺参不误杀 legacy 直调;nit4d 起该 gate 本体亦走谓词,手写 locked 豁免+裸键名收口到唯一知情地);显式驱动器不经 canTrigger,失效判定 nit4c 起统一走**单源谓词 `isSkillInvalidated`**(yijue.ts,唯一键名知情地 + locked 豁免同形,既有 4 处手写补口全部迁入,新增显式驱动窗一律先过谓词再开窗)。全量矩阵(每行经探针/钉实证):

  | 显式驱动器 | 失效门 | 状态 |
  |---|---|---|
  | playAs 授权/下发(authorizeTransform/deriveTransformOptions 双循环+双雄动态分支) | nit4b(判定 nit4c 迁谓词) | ✓ |
  | 涅槃显式驱动窗(nirvanaAvailable 资格单源,下发/执行双路同源) | nit4(判定 nit4c 迁谓词) | ✓ |
  | 流离(tryLiuliRedirect,实战可达 P2——义绝「封技再补刀」主用例被流离解掉,G3 探针实锤) | nit4c | ✓ |
  | 颂威(doSongweiWindow,五轴门补失效轴,G4 直调实锤;nit4d find 折谓词多座择优) | nit4c | ✓ |
  | 行殇(doXingshangWindow,修前零门,G5 直调实锤;nit4d find 折谓词多座择优,下k 双座钉) | nit4c | ✓ |
  | 主公技代出(护驾/激将,findActivatableFactionPlay) | 经 canTrigger(Game.ts:667,亲核) | ✓ |
  | 涯角/据守/解围翻面窗(doJieweiFlipbackWindow,己回合结束阶段窗与据守同族,nit4d nit-b 补枚举)/观星/双雄自身 confirm | 无门=天然不可达(封手轴/「本回合」时限——nextTurn 三键复位 Game.ts:402-407 亲核) | 记档 |

  审计教训记档:「轴 × 通道」必须交叉,单轴单通道审计有盲区(nit4b 回审自纠);同类审计终态=「失效轴 × 显式驱动器」全量清点(枚举关账,后续新增显式驱动窗接谓词即获得失效轴)。钉面与突变刀证据见 Status 尾段。
- **钩点①迁址定案(批2 回审 nit3 记档)**:spec 原案「canUseCard 入口」→ 实现落 `Game.useCard` 手牌查找后(gate 先于 canUseCard 调用)——canUseCard 是资格判读/AI 偏好过滤/势力代出虚拟探针的共用面,入口盲锁会误伤非「使用手牌」路径(探针面不受扰);实现位 zone 感知单点,「使用手牌」语义(含 asName 转化)不变,§What 三钩点表述以本定案为准。
- **AI 封手决策层收口**:decidePlayPhase 手牌出牌循环跳过(useCard 钩点①权威兜底)——防 20 轮无效迭代(F007 上限前的体验面);义绝自身提案含 onceSet 防重复(限一次态同源读取)。
- **回复窗条件**:受伤才开窗(满血免窗免噪声);拒/超时=只获得不回复(F034 纪律);AutoResponseProvider 对 optionalConfirm 缺省 none=AI 不回复(保守天然)。

## What(设计)

- **jieguanyu 入库**:hero def(4血蜀男)+武圣①逐字复制(同键 id 先例)+武圣②独立加性段+义绝新技;标准关羽零改动并存;名册/选将/白名单/纹章 F051 checklist 全走。
- **武圣②距离轴**:canUseCard 杀分支 L500 前加豁免——`suit==='diamond' && getActiveModifiers(game,player,'diamondSlashUnlimitedRange')非空 → 跳过距离校验`(咆哮同机制新键,花色条件在消费点);仅使用面(②文本「使用」不含打出,响应窗零触碰)。
- **义绝 handler 链**(显式驱动,F051 涯角同哲学——不补 emit 防响应窗语义污染):limitOncePerTurn 声明 → cost 弃置(zones 实勘申报②) → chooseTarget(一名其他角色) → chooseFromRevealed 展示窗(目标自选,火攻同款) → skillTriggered 全载荷广播 → 分支:红=真牌获得(splice+push+事件)+optionalConfirm 回复窗(拒=只获得);黑=三 extra-state(`yijueSkillDisabled_${t.id}`/`yijueHandLocked_${t.id}`/`yijueSlashBonus_${t.id}`)本回合生效,nextTurn L368 清理点同挂。
- **失效轴**:canTrigger 单点 gate(holder 本回合被禁→false,locked 豁免)——自动链/手动/AI 三路同源消费(F042/F044 权威先例);client affordance v1 不做(F042 先例:引擎拒+`❌ 操作失败` 通用面)。
- **封手牌轴**:三钩点 gate(canUseCard 入口/takeResponseCard hand 分支/askForPeach hand 分支),只锁手牌源;弃牌/装备效果/判定零扰动。
- **♥️杀+1**:resolveSlash 酒消费点同构(conditions:source=界关羽&&target=黑牌目标&&card.suit==='hearts');与酒 wineBonus **叠加**(OQ2)。
- **测试**:红先绿后+突变刀 ≥3(候选:砍②距离豁免→超距♦️杀红;砍失效 gate→禁技仍触发红;砍封手 gate→封手牌仍可出红;砍♥️条件→任意杀+1 红)+名册断言面 28→29。

## Dependencies

- F032 asNames 双向/zones 素材轴(零改动复用);F021 limitOncePerTurn 通用轴;F010 extra-state+nextTurn 清理+resolveSlash 消费单点(酒同构);F044 canTrigger 权威+手动门;F051 名册链(名册 28→29+HeroArt 护栏)。
- 全部既有通道挂点,零新窗型(chooseTarget/chooseFromRevealed/optionalConfirm 三窗组合,F051 同款)。

## Risk

- **失效轴宽面(最大风险)**:canTrigger 是全技链咽喉(F042/F044 已实证)——失效 gate 缺陷=全技能系统回归风险;缓解=gate 白名单式最小面(仅查 disabled 态)+存量钉族全绿+突变刀专钉。
- **封手牌三钩点漏面**:响应窗打出/濒死自救任何一处漏钩=封手语义破洞;AC-6 逐点钉。
- **转化花色组合面**:武圣①红桃素材→♥️杀→触发义绝+1(同回合自连招)——官方转化规则下合法,测试专钉防误修。
- **AI ♦️超距杀改变对局形态**:AI 若同构消费②,超距击杀频率上升(v1 接受,记档观察)。
- **名册断言面**:7 length+4 Set 共 11 处 28→29(F039 批5c 口径),漏一处=假绿(F051 纹章陈旧 dist 同族教训:client 前置 dist 重建)。

## Open Questions

- **OQ1** 义绝展示选择权:文本「令其展示」未写谁选——推荐**目标自选**(火攻 askForFireAttackShow 同款形态,展示窗既有语义;若裁定技能主选则窗权反转,改动面同构)。reviewer 可裁。
- **OQ2** 酒+义绝伤害叠加:同一杀两者皆中=+2?推荐**叠加**(官方伤害加成叠加原则,文本无互斥声明)。
- **OQ3** 黑牌目标出牌阶段形态:阶段照常走(可摸牌/弃牌/用装备区已装效果/触发锁定技)vs 整相位跳过(乐不思蜀语义)——推荐**照常**(文本字面=「不能使用或打出手牌」非「跳过出牌」)。
- **OQ4** 转化杀花色判定 → **勘正3(reviewer 000347):降级为引擎事实,非 OQ**——useCard L1919/L1932(素材牌真牌+asName 只覆盖名,suit/number 原样直通)+authorizeTransform 虚拟卡 spread 继承(C5)实锤,♦️/♥️ 判定对转化杀**天然成立**;批2 义绝 ♥️+1/♦️ 判据直接读 `card.suit` 即可,留档免再勘。
- **OQ5** 义绝弃置区域:含装备区(官方「弃置一张牌」无限定)——推荐 `zones:['hand','equipment']`(**勘正2:轴值 `'equipment'`**,原 `'equip'` 为 playCard cost 轴值,L105 `discardCards` cost 实锚;若裁定仅手牌则删 equipment 轴)。
- **OQ6** AI v1 策略:义绝主动技——推荐 v1 简单保守(对敌方目标发动:目标有手牌且为敌方时发动,弃最低值牌;无合适目标不发动)vs F051 OQ2「不发动留痕」先例(界赵云涯角是触发技,义绝是主动技,不发动=功能对 AI 零存在感)。倾向前者,reviewer 可裁保守。

## 批切分

- **推荐两批**:批1=入库+武圣(①逐字复制+②距离轴+名册/纹章/client——薄,F051 全链同构);批2=义绝(展示窗+三新轴+伤害+1——厚,本 feature 风险面集中地)。理据=F051 OQ3「义绝依赖面深」同款逻辑+F046 三批先例;可合可拆,reviewer/operator 裁。
- 两批均红先绿后+突变刀+全仓绿;批1 先行(名册链独立可验)。
- **批1 已落**(2026-12-02,证据见 Status):jieguanyu 入库+武圣①②+名册 29+lineup+纹章+申报①④ 定案;**批2 已落**(2026-12-03/05,证据见 Status):义绝全链+实勘三定案(a/b/c)+修单 P1/P2——**F052 收官**(批2 修单回审无条件放行,遗留 nit4 涅槃缺口/nit5 可选补钉留后续批)。
