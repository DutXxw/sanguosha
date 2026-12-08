---
feature_ids: [F054]
related_features: [F049, F050, F052, F053, F032, F026]
topics: [界限武将, 转化族, 限定技, 锦囊子集无效化, 响应窗]
doc_kind: spec
created: 2026-12-05
---

# F054: 界甘宁入库——奇袭同构继承+奋威限定技锦囊子集无效化(界限武将批4)

> **Status**: **completed 收官·正式闭环**(2026-12-07 delta 核对 000209 放行;2026-12-05 立项;2026-12-06 reviewer 回审「放行附 B1-B4 勘正+OQ1-4 全裁定」→v1.1 兑现(`aa806b7`)→实现批 `161296b` 红先绿后落地:**红相 20 红/8 保留绿**(负钉窗不存在时空真,窗落地即承重)→**绿相 f054 28/28**;门禁全仓 **1729 绿**(engine 1060[+28: 74→75 文件]/server 278/client 391[+7])+四包 typecheck+engine build 零错;**突变十四刀全真**(六分支守卫×6/窗写入整块 12 红/限一次 3/AC-8 越界门 2/B1 派生 8/B4 更名 1/client B2 三刀 1/2/1,逐刀单文件 restore 字节级复验绿),与 v1.1 合并一次回审[F053 序];2026-12-07 回审 000166「**放行附修单 4 条(无阻断)+4 nit+2 留观**」→**修单批 `169c509`**(B3 可见日志到玩家眼前[client formatter 奋威分支 trickName+skippedIds 全载荷,cardEffect fenwei 标记注明引擎内部面不上 wire]/AC-10 点选面镜像门[候选集外座位点选拒绝并留日志]+确认门成员单源谓词 isChooseTargetSelectionValid[消除「已确认」假象]/修单-2 窗形契约钉四分支[candidates 深等+allowSelfTarget+min/max+timeout]+server wire 钉 PR-S1·S3/修单-3 义绝禁技不开窗不消耗+解除对照/nits: 误点 fail-closed+南蛮判别力[有杀零询问]+AC-9 另两 provider 真实例+头注勘正+区间窗 x/max 文案;client 红相 7 红→绿 38/38;App 内联点选/确认门无单测钉面→真人离线目验兜底);门禁全仓 **1751 绿**(engine 1071[+11]/server 280[+2]/client 400[+9])+四包 typecheck+engine build 零错;**突变六刀全真**(义绝门 1/candidates 下发 4/allowSelfTarget 1/formatter 2/成员轴 1/进度上限 1,逐刀 restore 字节级复验);2026-12-07 回审 000173「**放行附新修单 2 条(无阻断)+3 nit**」→**三轮修单批**(N1 残留选区死锁修复[reviewer 真实 <App/> 探针实证: promptClosed 只清队列不清选区→上一窗残留×镜像门=选区不可清唯一出口「放弃」白耗限定技窗/候选内残留零点击成真目标;修法=enqueuePrompt 窗挂载单源清选区[离线 poll/在线 socket 两路同 action]+promptClosed 双通道同步 clearTargetSelection+镜像门放行「已选中候选外 id」退出[防御纵深,UI 不可达不落钉];N2 App 级契约钉 6 枚[真实 <App/> jsdom 挂载,零新增依赖: AC-10a/b 镜像门放行/拒入+N1a/b/c 修复面+存量窗零迁移];R1 确认门成员轴钉[预审 000196 补:直塞候选外选区 UI 不可达形态 store 注入,KN-RH 刀恰红];存活边界 2 钉[窗存活期非窗事件不清选区/窗间状态不泄漏真实 poll 事件序];nit 三条: PR-4 skippedIds 唯一去重钉[used/hp 断言对去重零判别力,skippedIds 是唯一可观测面]/GameRoom 在线 relay 载荷钉 PR-S4[trickName·skippedIds 透传,f036 GameRoom 轴同款夹具]/App 两通道 skillTriggered 行内类型补 trickName·skippedIds;**B1 阻断修**(预审 000196 抓出): IS_REACT_ACT_ENVIRONMENT 改 Object.assign[TS7017 globalThis 索引签名]+vite.config.ts test.env config 层钉死 NODE_ENV='test'[nit-b:本机全局 NODE_ENV=production 下 externalized CJS react 无 act 导出,裸跑必红→config 层收口裸 `pnpm test` 可用,reviewer 隔离树亲验 client 全量+vite build 不受影响];作者 429 中断 20h 三处 nit 落盘一刀未跑,reviewer 快照预审(rev3 patch sha256 钉死)隔离树亲跑补验+8 刀+红相重放 3 红/3 绿吻合);红相 3 红/3 绿(旧码×新钉重放);门禁全仓 **1761 绿**(engine 1071/server 281/client 409[+9: 406→409])+四包 typecheck+engine build 零错;**突变九刀全真**: reviewer rev3 隔离树 8 刀(N1a 2 红/N1b 1 红/镜像门 KN-RG 2 红/去重 KN-RJ 1 红/relay KN-RS3b 1 红/确认门 KN-RH 仓内 0 红→R1 钉落库后本程复验恰 1 红/在线通道与退出子句 0 红=读码同构确认)+字节级还原复验绿;卫生小批: nit-a 在线通道清选区钉**已兑现**(2026-12-08 `fc591b4`:f054-online-wiring 3 钉,真实 <App/> jsdom+刷新自愈驱动[mock SocketClient 存根 App 调用面,sessionStore 存档塞 jsdom sessionStorage——App 挂载 effect 会 setSessionStorage(window.sessionStorage) 覆盖注入式 fake];N1c-online fire promptClosed 双清/N1a-online fire prompt 窗挂载清/effect 活性对照;KN-N1c-ONLINE 刀恰 1 红通道专属判别力[离线 N1c 不翻],client 412 绿)/留观(已清): f023-spectate 存量 flake 已根治(2026-12-08 `ebb555c`:server E2E fetch 通道 node:http 单源收口——integration.helpers httpJson **24 处**迁移[f008×4/f022×14/f023×2/f025×3/roomList×1;原报 23 为合计笔误,000229 勘正],本机动态端口池 1024-15000 含 **19 个** WHATWG 封禁端口撞上即红[rev5 探针逐个实测,原报 18 勘正],socket.io 同栈无此校验;封禁端口 6665 确定性红绿对照双证[fetch reject/httpJson 200],f022 轴1a 裸..段 404→400 语义勘正[undici 客户端 URL 规范化副作用→server 白名单自身拒面]);2026-12-08 回审 000229「**放行附修单 1 条(无阻断)+强 nit**」→**回审修单批**(test: 前缀零产品代码):残留 4 处迁移[f017-debug-online×2/f017-debug-endpoint×1/f025:173×1——批A 人眼普查漏,f025 同文件迁 3 漏 1,教训=普查必须机器化]+**通道守卫钉 `httpChannelGuard.test.ts`**(reviewer 强 nit 提案采纳:扫 server 全部 *.test.ts 剥注释后 fetch 调用形状即红指向 httpJson,注释豁免+「://」协议位防误切;刀验恰 1 红[真调用行命中/两处注释提及全豁免]还原绿——人肉扫描不可靠,不变量交机器[P5])+数字勘正两处(24 处/19 个);门禁 server **282 绿**[281+守卫钉,44 文件]/client 412 绿零回归/四包 typecheck Done;附记:根目录裸 `npx vitest run` 非合规全仓门禁(不加载各包 vite.config,client 钉撞 nit-b 全局 NODE_ENV 形态 12 红,合规入口=根 `pnpm test`=pnpm -r test 或分包跑;留意:engine/server 的 test script 为裸 vitest 无 run,交互 TTY 进 watch 模式,CI/非 TTY 或显式加 run 才一次退出,rev6 观察-3 留痕);2026-12-08 rev6 delta 核对 000237 **无条件放行**(卫生小批全链闭环)+3 条知悉观察两兑现一留痕:守卫钉块注释剥除改保行数[原实现吞多行注释换行致报错行号偏小,刀验 :8 恰中]+扫描面注释如实[src/ 面,test/ 不在面内与 000229 提案原文一致]+TTY watch 留痕;家族治理: 修单批 `169c509` 与三轮修单批 `eae3a15` 均为 fix: 命中 hotfix 分类器,送审即跨猫 review(169c509=000173 本审;eae3a15=000209 delta 核对放行),**2 周升级 review 预登记「已是正式修复」档**(单源谓词/判别面/镜像面,非止血);**收官(2026-12-07)**: delta 核对 000209 放行[reviewer 提交态隔离树亲跑:提交内容−快照字节级一致+9 钉×`38cea24` 旧码重放 4 红/5 绿+门禁 1761 逐位吻合],销账 4 处(nit-a 归卫生小批候选/eae3a15 hotfix 治理补档/目验清单理由句更新/TS7017 勘正),剩余目验=真人离线手打奋威窗+借刀轴真局(co-creator 项) ｜ Owner: @宪宪_研发 ｜ 链: F053 spec OQ4 记档→本 spec 独立勘产物→回审 000127 勘正落 v1.1→实现批 161296b ｜ 侦察证据: BWIKI 一手亲读(2026-12-05,api.php prop=text 渲染 text 通道,F053 同款;v1 双页交叉逐字一致)+reviewer 回审一手复采(2026-12-06,**版名勘正**:技能文本在子页 `奋威/甘宁`、`奇袭/甘宁`,`界甘宁` 页本体=`{{界武将}}` 模板壳——v1 所引双页交叉实为同内容异路径,结论不变;**复采硬证据**:奋威界版前缀「限定技，当一张锦囊牌指定至少两个目标后，你可以…」逐字命中+战功页「一局游戏中对至少 3 名角色发动奋威」佐证 OQ2;567 反爬止手未采:奋威尾句/奇袭全文/借刀五谷 FAQ→**随收官复采进目验清单**)+引擎锚点 v1 9 处+reviewer 回审实锚(CardEffectResolver.ts :553-557/:1133/:1172/:1212/:1362-1363/:1409 等,见机制面盘点)

## Why

- **F053 OQ4 兑现**: 界甘宁在 F053 候选对比中落选(单将体量大于界大乔)但明确「留下一将候选不丢」;本 cycle 两个收官 feature(F053/F052 卫生链)全清,自决锚兑现。
- **机制新鲜度**: 奋威=锦囊**逐目标子集无效化**——引擎现有无懈管线是整卡布尔语义(checkNullify 返 boolean→全卡 cancelled),子集跳过是全新结算轴;无懈族 F049/F050 的延伸面,比 F050 的 affectedPlayerIds(AI 感知集)更深一层:那是「谁受影响」的标注,奋威是「谁被跳过」的结算权威。
- **operator 可感**: 控制位(拆防+群体锦囊反制),限定技响应窗是首个「引擎驱动+多目标子集选择」窗型,交互新形态。

## 官方口径(F218 provenance: BWIKI api.php prop=text 渲染一手 2026-12-05+reviewer 复采 2026-12-06)

- **面板**: 4 血、吴、男性(BWIKI 界甘宁页;武将包 标准-勇冠三军,定位 控制);与标准甘宁并存入库(独立 id `jieganning`,F036/F039/F051/F052/F053 名册先例=新增不移除)。
- **奇袭**(标准/界逐字同文): 你可以将一张黑色牌当【过河拆桥】使用。
- **奋威**(界版新增): 限定技，当一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效。(前缀经 reviewer 复采逐字命中;尾句一手未采到,按双页交叉+前缀一致采信,收官目验清单复采兜底)
- **provenance 注**: v1 双页交叉一致已实证;reviewer 复采给出真页名(`奋威/甘宁` 子页,`界甘宁` 本体=模板壳)——内容结论不受影响,通道勘正记档。台词/战功(奋勇威仪)佐证界版身份。

## 机制面盘点(侦察实证 2026-12-05,锚点全亲读;reviewer 回审实锚 2026-12-06)

1. **奇袭同构继承(liuli 先例判据)**: 标准甘宁 `ganning.qixi`(`standardHeroes.ts` playAs 形态,F032 asNames 统一)与界版**逐字同**且无 limit 轴——jieganning 声明同 id `qixi` 同 def,注册覆盖=逐字同 def 无害(F053 流离同款判据;F053 反例警示仅约束「界版带新 limit 轴」情形,奇袭不涉)。
2. **限定技轴现成**: `limitOncePerGame: true` def 声明+`SkillResolver.ONCE_PER_GAME_KEY='oncePerGameSkills'`(F026 涅槃先例;reviewer 实锚 `markOncePerGame`/`isOncePerGameUsed`,涅槃 DSL 同形 standardHeroes.ts:740-750);涅槃 DSL 形态=`type:'passive'`+伪 trigger(无对应 TimingEvent 不进自动结算链)+显式驱动窗收口(`Game.askForPeach` 濒死合并窗)。奋威同形:`type:'passive'`+伪 trigger+显式驱动窗(doFenweiWindow,resolve 锦囊位调用)。
3. **无懈管线整卡语义(本 spec 第一设计定案的地基)**: `CardEffectResolver.resolve` 锦囊位 `:232-266`——`checkNullify` 返 boolean,**true=全卡 cancelled**(主卡入弃堆,`resolved:false`);反无懈递归 counter 层返 `!counterNullified`。**引擎现有零逐目标无效化轴**——奋威子集跳过是新管线,不是无懈的参数化。窗插入点在 routeResolve 之前(reviewer 实锚 :266-268)。
4. **checkNullify 窗原语**: public+skipPlayerId 参数化(F001 §七),rootCtx/nullifyCtx 载荷下发(F049/F050);窗口询问循环=存活者逐个(hand 有真无懈∨转化轴可出)。
5. **multiTarget 受影响集**: `computeNullifyAffectedSet`(F050)按锦囊语义算「真正受影响者」(南蛮/万箭=存活−source−藤甲/桃园=存活∩受伤/五谷=存活全员)——奋威子集是它的结算端对偶物;**nullifyCtx 语义不受奋威扰动**(见 What 时序定案:无懈窗先于奋威窗,context 计算点不变)。
6. **窗型族谱**: chooseTarget prompt 带 `minTargets/maxTargets` 轴(`askForSkillTarget` 单数先例,liuli redirect 同族);`askForSkillConfirm` boolean 窗(F036 optionalConfirm 独立窗型 lesson:三内置 AI provider 对未知窗型早退=一律不发动,F034「你可以」保守纪律);**GamePrompt 无候选集字段**(仅 `allowSelfTarget`,reviewer 实锚)——B2 勘正新增加性字段 `candidateTargetIds`(shared 面)。
7. **受影响分支面(奋威 scope)**: 指定≥2 目标的即时锦囊=multiTarget 四张(南蛮/万箭/桃园/五谷)+借刀杀人(engine 双目标形态)+铁索连环(恰 2 目标时);**单目标锦囊(过拆/顺手/火攻)/延时锦囊(单目标)/无懈可击本身(目标非「至少两个角色」)/闪电(自指单目标)均不触发**(AC-7 边界面);六分支清单对标准牌堆完备(路由表 :302-324,reviewer 实证)。
8. **「指定目标集」派生(B1 回审勘正,v1.1 新增地基)**: 四张 AOE 的 `canUseCard` 直接 `return true`(CardEffectResolver.ts:553-557),分支循环遍历的是 `getAlivePlayers()`(:1133/:1172/:1212),F049 已记档「AOE targets 恒空」——**奋威触发门与候选集不可读 `ctx.targets`**(否则 AOE 窗永不触发,v1 表述的致命缺陷)。新增按牌名派生的「指定目标集」: 南蛮/万箭=存活−source,桃园/五谷=存活全员,借刀/铁索=`ctx.targets`。**与 `computeNullifyAffectedSet` 不是同一集合**(该处桃园=存活∩受伤);触发门槛=派生集 ≥2,残局派生集仅 1 名不开窗。
9. **AI 锚点**: `NullifyStrategy`(F049 阵营感知决策核)是响应窗 AI 先例;F036 批4b optionalConfirm 三 provider 保守早退先例——奋威 AI v1 走保守不发动(F034 同族,零 AI 投入),启发式留后续;AI 对 chooseTarget 窗走 default 返回 none(AIResponseProvider 通道 reviewer 亲核,另两通道家族同构推定)。
10. **注册面**: `standardHeroes`(jieganning 条目)+`HeroArt` 纹章+`lineup` 档位(标准甘宁=6)+census 快照(新技合法扩容,F051/F052/F053 三度先例)+名册断言 30→31(9 文件,F053 同款)。

## What(设计)

- **武将 def** `jieganning`(4血/吴/男): skills = [`qixi`(同 id 同 def), `fenwei`(新技)]。
- **fenwei def**: `type:'passive'`+伪 trigger(**`'fenweiExplicitGate'`**——B4 回审勘正:v1 草名 `'trickTargeted'` 与真实事件 `cardTargeted` 仅一词之差,passive 型会被自动链按名放行,改无 TimingEvent 同名可能的名字)+`limitOncePerGame: true`(涅槃同款三件套);执行面=`doFenweiWindow`(Game 显式驱动窗,resolve 锦囊位调用);**自动链零触发负钉**(triggerSkills 对 fenwei 零分派,AC-7 第 5 枚负钉兜底)。
- **窗序设计定案(OQ1 已裁定:无懈窗先、奋威窗后)**: `resolve` 锦囊位现有 checkNullify 照常先跑;`nullified=true`→全卡 cancelled,**奋威不开窗不消耗**(限定技不白耗原则+信息完备:甘宁表态时已知卡是否被抵消)+F050 affectedPlayerIds 计算点不变(context 稳定性)。`nullified=false`→`doFenweiWindow`。**前置债记档(OQ1 裁定附言)**: 官方时序实为奋威(指定目标后)先于无懈(生效前);引擎无懈=整卡抵消,照官方序会令一张无懈吞掉限定技——此为既有简化下的最小偏差,**F050 v3(逐目标无懈)落地时翻回官方序**。
- **doFenweiWindow 流程(先验后变;B1/B2 回审勘正后)**: 资格面(存活 holder 逐个:持有 fenwei+未失效[单源谓词 isSkillInvalidated,nit4c/nit4d 家族]+未消耗 oncePerGame[SkillResolver 通用轴])→**触发门=「指定目标集」派生(B1)**:按牌名派生(南蛮/万箭=存活−source,桃园/五谷=存活全员,借刀/铁索=ctx.targets,见机制面 8),派生集 **≥2 才开窗**(残局仅 1 名不开窗)→窗询问(chooseTarget 窗,**min=1/max=派生集 n + 既有放弃[pass/超时]路径**——B2 勘正:v1 的「minTargets=0 空选=放弃」在 client 三处挂载门 `minTargets>0`[GameBoard.tsx:74/App.tsx:1477/App.tsx:1598]下窗根本不渲染,人类玩家只剩超时弃权;min1/maxn 天然过挂载门,放弃走既有 pass 通道;prompt 带锦囊名+派生集作 `candidateTargetIds` 下发)→引擎权威校验 response 子集 ⊆ 派生集(越界/含非目标=fail-closed 视为放弃,AC-8)→消耗该 holder 一次(成功路径占用,F021 收口惯例)→子集写入 `fenweiSkippedIds` 透传 routeResolve。**OQ2 已裁定**: 1..n 合法,选满=整卡无效。
- **逐目标跳过新轴(本批最深处)**: `UseCardContext` 加性扩展 `fenweiSkippedIds?`;受影响 6 分支(南蛮/万箭/桃园/五谷/借刀/铁索)逐分支落守卫——**B3 回审勘正:守卫形态随分支定,守卫先于 `cardTargeted` emit**(四循环分支=循环头 continue;五谷=索引循环跳过该索引;借刀=非循环双轴判);**每处跳过落一条可见日志**(「发动奋威,令【某牌】对某角色无效」——否则玩家看不到为何没弹窗);**逐分支跳过语义表**(实现批逐分支落钉):
  | 分支 | 跳过语义 |
  |---|---|
  | 南蛮入侵 | 目标无需出杀(无效果) |
  | 万箭齐发 | 目标无需出闪(无伤害) |
  | 桃园结义 | 目标不回复 |
  | 五谷丰登 | **OQ4 已裁定**: 张数不变(现码 `count=alivePlayers.length`,:1362-1363)、被跳过目标不参与择牌、余牌照旧入弃堆(:1409 `discardToPile`) |
  | 借刀杀人 | **OQ3 已裁定**: 子集含持械者=不出杀、不收武器(确定);含被杀者=**暂定**整牌不问杀、不收武器(置信低,翻转成本=一个分支+一枚钉,随 `奋威/甘宁` 复采落收官目验清单) |
  | 铁索连环(2目标) | 目标不横置 |
- **奋威与无懈的正交性**: 奋威子集 ∪ 无懈(若有)=最终无效面;两者独立窗、独立消耗;无懈整卡抵消吞没奋威子集(超集),奋威已消耗不退还(窗序定案下无此形态,记档供 fenwei-first 备选参考——该备选已随 OQ1 裁定转前置债)。
- **AI 轴 v1**(F034/F036 保守纪律): 三内置 provider 对奋威窗走既有 default/早退=**一律不发动**(零 AI 投入;client 人类玩家完整可用);启发式(敌源才发动/保自己优先)留后续 cycle,AC-9 钉早退形态。
- **client 面(B2 回审勘正:v1「零改动」不成立,实际=窗型复用+三处门+一个字段)**: chooseTarget 窗通用渲染复用(liuli/jieguose/涯角同族)——奋威窗 min1/maxn **天然过既有三处挂载门**(GameBoard.tsx:74/App.tsx:1477/App.tsx:1598,`minTargets>0` 语义零改);**确认门改区间**(App.tsx:1061/SkillTargetPanel.tsx:36 现 `=== minTargets` 精确计数→[min,max] 区间;min===max 存量窗行为零差);**GamePrompt 加性字段 `candidateTargetIds`**(现仅 allowSelfTarget;无它=任何活体可点,点错=静默放弃限定技窗;client 点选面收窄到派生集,镜像 AC-8);**雌雄窗不渲染回归钉**(min0/max0 窗保持不渲染——挂载门语义未变,B2 改动面回归守护);`SkillTargetSpec` **不加条目**(非玩家主动技,skillTargeting spec 投影不适用,B1/F053 同款勘正预防);奇袭继承=标准甘宁 affordance 现成。HeroArt 纹章+名册断言 30→31。**server 预期仍零改动**(F049 nullifyCtx 透传先例:prompt 加性字段走既有 respondPrompt 通道)。

## Acceptance Criteria(草案 v1.1)

- [ ] AC-1: jieganning 入库(30→31 将)+def DSL 合法(skill-census 快照新技合法扩容,`fenwei` 新行,F051/F052/F053 同款)。
- [ ] AC-2: 奇袭同构——jieganning 黑牌当过拆真流与标准甘宁**逐位一致**(零改动继承实证:同 id 同 def,转化授权/守卫/相位全继承)。
- [ ] AC-3: 奋威窗真流——南蛮(派生集=存活−source ≥2)使用+无懈未抵消→窗开;选 1 名目标→该目标免于出杀,其余目标照常(子集语义判别钉:对照=不发动时全员照常)。**B1 派生集两钉**: 不带 targetIds 的南蛮照开窗(ctx.targets 恒空实证)+残局南蛮派生集仅 1 名不开窗(<2 不触发)。
- [ ] AC-4: 限定技消耗轴——发动后 oncePerGame 占用,第二张 ≥2 目标锦囊不再开窗;**放弃不消耗**(B2 勘正后=pass/超时路径;OQ2:选满=整卡无效合法)。空选形态已消除(min1/maxn 窗下不可达),以放弃路径语义钉承载。
- [ ] AC-5: 无懈交互(OQ1 时序落面)——锦囊被无懈抵消→奋威不开窗不消耗(限定技不白耗);未被抵消→窗照开。
- [ ] AC-6: 逐分支 skip 语义矩阵——6 分支各一枚跳过钉(南蛮/万箭/桃园/五谷/借刀双轴/铁索),**突变刀逐分支一刀**(漏分支=静默错结算,矩阵兜底);守卫先于 cardTargeted emit 的落位随 B3 形态勘正逐分支实勘。
- [ ] AC-7: scope 边界——单目标锦囊(过拆)/延时锦囊(乐)/无懈可击本身/闪电(单目标)不触发窗(负钉四枚)+**自动链零触发负钉**(B4 伪 trigger 更名 `fenweiExplicitGate` 后,triggerSkills 对 fenwei 零分派)。
- [ ] AC-8: server 权威校验——response 子集 ⊆ **派生指定目标集**(candidateTargetIds 下发面,B1 勘正:非「当前锦囊 targets」,AOE 该字段恒空);伪造越界目标=fail-closed 视为放弃(不消耗不生效)。
- [ ] AC-9: AI v1 保守——三内置 provider 对奋威窗一律不发动(F034/F036 早退钉);人类玩家窗可用(交互链真流)。
- [ ] AC-10: client 面钉(B2 勘正面)——奋威窗渲染(min1/maxn 过既有挂载门)+确认门区间化(min===max 存量窗零差钉)+candidateTargetIds 点选限制+越界拒(client 镜像 AC-8)+**雌雄窗不渲染回归钉**+奇袭按钮标准甘宁同款。
- [ ] AC-11: 注册面全链——HeroArt 纹章/lineup 档位/census/名册断言 30→31(9 文件)。

## Dependencies

- 零新卡牌(过拆/锦囊全套在库);F049/F050 无懈族**零改动**(窗序定案下 checkNullify/computeNullifyAffectedSet 不动);新轴面=UseCardContext 加性扩展+「指定目标集」派生(B1)+6 分支守卫(B3 形态)+窗函数(min1/maxn+pass 放弃)+shared prompt 加性字段 `candidateTargetIds`+client 确认门区间化(B2)——中等体量,集中 engine 单包+client 两处确认门+shared 一字段;server 预期零源码改动(F051/F052/F053 三度先例:窗透传走既有 respondPrompt 通道,chooseTarget 响应格式现成)。

## Risk

- **逐目标跳过新轴=本批最深处**: 6 分支漏一处=静默错结算——对冲=AC-6 突变矩阵(每分支一刀,漏分支刀下翻红)+分支语义表逐分支实勘落钉(五谷已随 OQ4 现码坐实;借刀被杀者轴仍暂定,翻转成本已记档)。
- **窗序 OQ1 前置债**: 已裁定无懈先、奋威后(既有整卡无懈简化下的最小偏差);官方序为奋威先于无懈——**F050 v3(逐目标无懈)落地时翻回官方序**(奋威窗移至 checkNullify 之前+吞没形态记档随翻)。
- **census 快照扩容**: fenwei 伪 trigger 的 census 行形态实现批实勘(涅槃同款处理,回审三度过)。
- **多界甘宁并存**: 名册同将不重复(identity 先例),v1 按 holder 循环窗序处理(座位序逐个表态,各自消耗各自键);可达性低,不另钉。
- **client 确认门区间化外溢(B2 新增)**: [min,max] 区间门是共享改动面,min===max 存量窗行为零差须回归钉守护(雌雄窗不渲染钉同族);存量窗全量抽测随门禁,异常即回退精确计数+fenwei 专用门。

## Open Questions(v1 全部裁定落定,2026-12-06 reviewer 回审 000127)

- **OQ1(窗序)**: **已裁定:无懈窗先、奋威窗后**(前置债=F050 v3 落地时翻官方序,见 Risk)。
- **OQ2(子集全量)**: **已裁定:1..n 合法,选满=整卡无效**(官方文本「任意名」直读+战功页「一局游戏中对至少 3 名角色发动奋威」佐证——限定技每局一次,单次发动必可覆盖 ≥3 名)。
- **OQ3(借刀双轴)**: **持械者轴已裁定:不问杀、不收武器;被杀者轴暂定:整牌不问杀、不收武器**(一手未采到奋威尾句与借刀 FAQ,567 反爬止手;另有「持械者仍须出杀否则交武器」读法待复采。翻转成本=一个分支+一枚钉;随 `奋威/甘宁` 复采落**收官目验清单**)。**复采落定(2026-12-07)**: parse 通道单请求采到子页完整 wikitext(证据 `%TEMP%/fenwei-refetch.json`,pageid 4885)——官方文本逐字复确认「当一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效。」+`界限技能类型=限定技`(与实现 limitOncePerGame 一致);**该页无 FAQ 段**,search 端点两连超时止手(与 reviewer 000127 同形:首批通→墙成形),被杀者轴官方口径仍未采到→暂定档维持,真局目验兜底(见收官目验清单)。
- **OQ4(五谷余牌)**: **已裁定:张数不变、被跳过目标不参与择牌、余牌入弃堆**(现码坐实:count=alivePlayers.length :1362-1363,余牌 discardToPile :1409)。

## 收官目验清单(2026-12-07 回审 000166 裁定增设)

- [ ] **真人离线手打奋威窗一次**: UI 链(handlePlayerSelect 候选集镜像门/确认门成员校验/SkillTargetPanel 区间文案)已落 9 枚 App 级契约钉(三轮修单批入库,真实 <App/> jsdom 挂载),单测面已钉;真人目验项保留,理由=真人体验面(视觉手感/交互顺滑)+借刀轴真局验证,真人离线对局点候选集外座位应见「⚠️ 该目标不在本技能可选范围内」+越界选区确认不可达提交+进度文案 x/max 形态;**借刀轴真局验证并入本项**(真人手打借刀+奋威选被杀者,验「不问杀不收武器」暂定档)。
- [x] **OQ3 `奋威/甘宁` 复采**(2026-12-07 已落): 官方文本逐字复确认+`界限技能类型=限定技`;该页无 FAQ 段,被杀者轴维持暂定(详见 OQ3 段复采落定)。

## 批切分

- **单批(界甘宁全链)**: spec v1 投审 → reviewer 放行附勘正(000127:B1-B4+OQ1-4 全裁)→ **v1.1(本版)与实现批合并一次回审**(F053 序先例:红先绿后+逐分支突变矩阵,行首 @ 宪宪_review)。体量评估: 新轴深度(6 分支+窗+B2 client 面)大于 F053,但无义绝式四轴依赖面(F052 拆批主因不成立),奇袭零成本继承对冲——单批可达;若实现批实勘后 6 分支语义表膨胀超预期(尤其借刀被杀者轴复采翻案),退为「奋威窗+南蛮/万箭/桃园/铁索」批1+「五谷/借刀」批2 两批切分,随实现批实勘定。
