---
feature_ids: [F032]
related_features: [F001, F021, F030-b]
topics: [转化技, 响应窗, 高亮引导, 协议扩展]
doc_kind: spec
created: 2026-09-12
---

# F032 批2: 响应窗转化技全栈能力 + 转化素材高亮

> Status: 已放行(2026-09-12 reviewer `ae02a35`,OQ 四裁全落 Open Questions 段;两补正已回填) | Owner: 宪宪_研发 (cat-g52n4uq6) | 侦察定案 `0a47e35`、批1 放行 `841bc52` 后立项

## Why

operator 002428 点名 F032 案例①「赵云龙胆等转化技:按当前语境高亮可当杀/闪打出的手牌」。批1(已放行 `841bc52`)交付了案例②③(eligible 琥珀引导+响应窗真名正向绿光);批2 侦察(`0a47e35`)定性反转:**案例①不是纯 client 可视化缺口,是全栈功能缺口**——引擎按真实牌名校验响应、响应窗不带技能选项、server 无转化应答编组,批1 的灰显忠实反映引擎现状(现在拿杀应闪也无效)。UI 没说谎,高亮必须后于功能。

## 现状证据链(本 session 亲核,非凭 #85 摘要)

| 层 | 断点 | 锚点 |
|---|---|---|
| 引擎 | 响应合法性按真实牌名比对,拿杀应闪=无效按放弃处理 | `Game.takeResponseCard` 轴2 `cardMatchesResponseFilter`(core/Game.ts:658,664;谓词 :39) |
| 引擎 | 响应窗从不携带技能选项,全引擎唯一 skillOptions 注入点=濒死涅槃窗 | core/Game.ts:1241-1247(`nirvanaOption` 仅濒死者本人窗,经 `askForPeachInDying` opts) |
| 引擎 | 龙胆 `playAs` effect 是声明式自动结算通道(candidates[0] 贪心取首张),非人类交互应答流,素材无选择权 | skills/SkillResolver.ts:531-560;DSL 定义 heroes/standardHeroes.ts:239 |
| 引擎 | `playAs` 候选区与 cost zones 同源(急救红装当桃),颜色过滤真源=cost.filter | SkillResolver.ts:537-546(V2-C 三修在案) |
| server | 响应窗 useSkill 应答只认 skillOptions 列表内技能(出闪窗恒空=无效应答);通用应答路径无 asName 透传 | SocketResponseProvider.ts:103-110 |
| 协议 | 出牌阶段转化已有显式字段先例(`asCardName`+`materialCardIds`),响应窗无对应物 | shared/protocol/index.ts:14-15;server 转发点 GameRoom.ts:297 / OfflineGameMode.ts:232 |
| client | RespondPanel 技能按钮只渲染 prompt.skillOptions(出闪窗恒空=无龙胆钮) | components/RespondPanel.tsx:20,65 |
| 响应窗全景 | `askForResponse` 调用点 6 处:拼点(Game.ts:794)+无懈/闪窗/决斗/南蛮/借刀族(CardEffectResolver.ts:73,1224,1300,1318,1529) | 拼点窗同用 respondCard prompt——转化注入必须窗型分诊 |

## What

### Claim ledger(官方口径)

- **C1 龙胆**:「你可以将杀当闪,或闪当杀使用或打出」(standardHeroes.ts:239,F001 时代双源官方文本入库)。「使用」轴=被杀响应窗出闪;「打出」轴=决斗/南蛮/万箭响应窗。技能文本自带两轴=响应窗转化合法性 intrinsic,无需另寻规则条目。
- **C2 同族**:武圣「将一张红色牌当杀使用或打出」(standardHeroes.ts:202);急救「你的回合外,你可以将一张红色牌当桃使用」(:183,注意急救仅「使用」轴=濒死求桃窗,无打出轴);奇策(:439,出牌阶段,本批 out)。
- **C3 转化源技能特定**(BWIKI 赵云页 FAQ,2026-09-12 一手 fetch):蛇矛两张手牌**不可**当闪;八卦阵**不可**当杀。每技能转化面独立授权,禁止泛化「任意牌当X」——引擎校验必须按技能 cost 逐轴,不做全局白名单。
- **C4 拼点边界**:拼点=「选择一张手牌」,真牌语义,转化不可用于拼点(官方拼点规则)。窗型分诊红线。
- **C5 虚拟牌语义**(F001 rules-audit 备忘#5+设计定案#6):显式转化入口模式(主卡+素材真实在校验→虚拟牌→标准结算,技能层不自建 splice 语义);虚拟杀 suit/number **继承主素材**,subType 显式置空(官方裁定:元素不随素材转移——火杀素材转化后是普通杀)。

### 设计:asName 显式转化响应通道(蛇矛 asCardName 的响应窗对应物)

**D1 通道选型**:响应动作增 `asName` 字段(命名对齐 protocol L15 `asCardName` 同族先例),**一步式素材选择**——不做「技能按钮→再选素材」两步式。理由:转化的本质是素材选择(哪张杀当闪影响花色/点数面),涅槃的两步式先例无素材选择语义不适用;一步式与批1「点必中」哲学同构。

- **引擎**:`takeResponseCard(playerId, cardId, filter, asName?)` 增可选参。真名轴2 通过→原路(零扰动);不过→查转化授权:玩家持有技能 S ∧ S 的 playAs 目标=asName ∧ 素材满足 S 的 cost.filter(color)/cost.zones ∧ 素材在手 → 构造虚拟牌(C5 语义)→ 原有消耗+记账单点继续。伪造 asName/不满足 cost → undefined fail-closed(V2-A provider 不可信,引擎单点权威)。**实现前置(spec 复审补正 a)**:龙胆 DSL 现定义**单向**——`effect:[{type:'playAs', cardName:'杀'}]` + `trigger:'phaseStart:play'`(standardHeroes.ts:239-243),按「playAs 目标=asName」推导,「杀当闪」方向(asName:'闪')将查无授权——实现批第一颗雷=扩龙胆 DSL **双向声明**(playAs 数组或等价标记:杀当闪+闪当杀两轴)+trigger 轴同步放宽(转化响应不属出牌阶段相位,phaseStart:play 声明不得成为响应窗授权门);武圣单向当杀无此雷,但同族 DSL 形态应在实现时统一。
- **prompt 下行**:respondCard prompt 增 `transformOptions?: [{skillId, skillName, asName, color?}]`——引擎按「该玩家技能 × 当前窗 filter」推导注入;拼点窗/无懈窗不注入(C4 分诊;无懈无标准转化技天然空集)。**不复用 skillOptions**:skillOptions 语义是「发动技能按钮」(涅槃),转化语义是「这张牌可当X」(素材 affordance),client 批1 高亮基建直接吃素材语义。
- **server**:SocketResponseProvider 通用应答路径透传 `asName`(新增可选字段,与 cardId 同组);GameRoom/OfflineGameMode 转发点零改动透传(asCardName 同款)。伪造 asName 引擎单点拒,server 只编组。
- **client**:RespondPanel/Card 按 transformOptions 给素材牌挂「当X」affordance(如闪窗中杀牌显示「当闪」批注+批1 `.sg-card--eligible` 同族高亮态);点击素材牌→发 `{cardId, asName}`;点真名牌走原路无 asName。
- **AI**:双 AIResponseProvider 读 transformOptions 保守转化(窗需求牌无真牌时才用素材转化,有真牌优先真牌)——三 provider 一致性纪律。

### Scope

- **in**:龙胆双向(杀当闪/闪当杀)、武圣(红→杀)、杀响应窗+决斗/南蛮/万箭打出窗;急救濒死求桃窗人类通道(`askForPeach` peachLike 轴扩同机制)。
- **out(批3 留档)**:奇策(出牌阶段转化,需 canUse 语义另勘)、出牌阶段手牌可出性泛化高亮(批1 留档另一半)、界限武将转化族(界赵云/界关羽)、急救+涅槃同窗共存 UI 打磨。

## Acceptance Criteria

红先绿后,检测器全部对旧码必红(标注红因):

- [ ] **AC-1 转化响应合法性**:赵云手牌仅杀,闪响应窗应答 `{cardId, asName:'闪'}` → 有效响应,杀离手入堆,按闪结算(旧码:轴2 真名不符→undefined→按放弃→受伤,红因=响应被拒)。无技能玩家伪造 asName → fail-closed 无效(负面对照)。
- [ ] **AC-2 颜色轴负面断言**:关羽非红色牌当杀(asName:'杀') → 拒(cost.filter color='red' 不满足;bug 藏处恰在负面)。
- [ ] **AC-3 打出轴+记账单点**:关羽决斗红闪当杀打出 `{cardId, asName:'杀'}` → 有效;**克己计数 +1**(`slashPlayedThisTurn_${playerId}`,F021 官方「打出一张杀」含转化牌——若实现漏掉转化记账即红)。
- [ ] **AC-4 虚拟牌语义**:火杀(subType:'fire')当闪,转化响应牌 subType=undefined、suit/number 继承素材(C5 双钉;漏 subType 置空即红)。
- [ ] **AC-5 窗型分诊**:拼点窗 prompt 恒无 transformOptions(拼点者持龙胆也不注入,C4);杀响应窗对赵云注入 `{skillId:'longdan', asName:'闪'}`。
- [ ] **AC-6 急救濒死窗**:华仔回合外红牌当桃 `{cardId, asName:'桃'}` 求桃有效;黑牌当桃拒;非急救玩家 asName:'桃' 拒。
- [ ] **AC-7 provider 一致性**:AI 赵云(无真闪/有杀)被杀响应窗用转化出闪——SocketResponseProvider/OfflineAIProvider/AIResponseProvider 三 provider 同断言(有真闪时优先真牌,不耗转化)。
- [ ] **AC-8 client 可视态**:RespondPanel 对 transformOptions 素材渲染 affordance+高亮类;无 transformOptions 时零类挂载(零污染);真名牌与素材牌点击路径分发正确(asName 仅素材路径携带)。
- [ ] **回归钉**:真名响应零扰动(有真闪时 asName 缺省原路);无懈窗/拼点窗既有测试零变化;F030-b 延时锦囊窗零扰;克己真名打出计数不双记(asName 路径与真名路径同单点记账)。

## Dependencies

- 批1 高亮基建(已放行 `841bc52`):`.sg-card--eligible`/`isCardHighlightOf` 双态直接复用。
- F001 #6 prepareAsPlay 显式转化入口模式 + rules-audit 备忘#5 虚拟牌语义。
- F021 克己记账轴(takeResponseCard 内 per-player 前缀单点)。
- 协议 additive 扩展(CardResponse.asName/prompt.transformOptions 可选字段,旧 client 忽略,向后兼容)。

## Risk

- **R1 签名扩展涟漪**:takeResponseCard 调用点 6 处——asName 可选参尾插零破坏;但克己记账必须在函数内单点(asName 转化路径同样记账),禁止调用方分散补记账。
- **R2 转化×无懈链**:无懈窗无标准转化技,transformOptions 推导函数按 filter 驱动(types:['nullify'] 天然空集)而非硬编码窗型白名单——未来若出「当无懈」技能自动获得通道,不产生分诊漏配。
- **R3 AI 转化亏牌**:AI 无脑转化可能在有真牌时烧贵重素材——保守策略(AC-7 真牌优先)钉住,智能评估留批3。
- **R4 拼点窗误注入**:C4 红线,AC-5 检测器钉死;若推导函数按「有响应窗就注入」实现,AC-5 必红。

## Open Questions

- **OQ1**:transformOptions 新字段 vs 复用 skillOptions——我判新字段(D1 论证:素材 affordance ≠ 技能按钮,client 批1 基建直接吃)。**已裁(ae02a35)=新字段**——reviewer 加固:skillOptions 是「无素材纯选项」(涅槃=发动/不发动),转化是「素材+目标牌型二元组」(哪张杀当闪影响花色点数面,AC-4 suit 继承正是其下游),**数据形状不同,复用=字段重载**;两步式拆散「点必中」。
- **OQ2**:AI 转化保守度。**已裁=保守 v1 足够**(AC-7 真牌优先钉住);花色敏感场景智能评估留批3。
- **OQ3**:急救濒死窗与涅槃 skillOptions 同窗共存。**已裁=v1 并列渲染接受**(skillOptions 钮+素材 affordance),视觉打磨批3。
- **OQ4**:急救濒死窗挂本批 vs 拆批3——shares asName 机制但验证位点不同(askForPeach peachLike 轴 vs takeResponseCard)。**已裁=并批**(机制同源:asName+cost.filter 颜色轴;拆批=同一协议扩展两次送审两次回归,验证位点差异 AC-6 已单列,缩面收益 < 分家成本)。

## 批4-UI 装备提交链(2026-09-12 补段;砚砚批3 复审 OQ① 裁批4)

**背景**:批3 落账申报「UI 装备素材提交链未做」——急救红装当桃引擎授权+消耗全通(集成测在案),但响应窗选牌只列手牌。砚砚 OQ① 裁:纯 UI affordance 面、与批3 主动通道正交、入批4。

**实现发现增补(侦察增量,批3 申报时未暴露)**:缺口实为**两处**而非一处——除 UI 面外,server `SocketResponseProvider.handleResponse` 的 V2-A 找卡域收窄(白嫖链修复)把装备牌 cardId 在编组层解析为 none,引擎批3 装备消耗路径在**在线/离线双通道**都收不到装备素材(批3 集成测试系引擎层直调,绕过 provider,故未暴露)。本批连带修复。

**五刀**:
1. **协议**:TransformOption 加 `zones?: string[]`(additive)——仅含 'equip' 时下发(零污染:缺省 hand 技形状零变化,f032-b2 AC-5 精确形状即护栏);client 缺字段=hand-only 同判(与引擎 authorizeTransform materialZone 缺省同构)。
2. **engine**:deriveTransformOptions 按 cost.zones 下发 zones 轴——装备素材选牌的授权信息源,无轴不挂批注(批2a 000092 同源哲学)。
3. **server**:handleResponse 找卡域 asName 门控扩宽——真名响应保持 hand-only(V2-A 白嫖链入口原样封死);带 asName 才查装备区四槽(判定区永不入,官方素材域=手牌+装备区);合法性仍引擎单点权威。
4. **client**:transformOptionOf 加 zone 参数(缺省 'hand' 零迁移)+EquipArea respond 通道(zones 含 equip 才挂「当X」批注+选中态)+App handleEquipClick 响应分支(点必中,不合法留⚠️提示)+handlePlayCard 素材查找扩装备区+RespondPanel zones 感知文案。
5. **边界入档**:takeResponseCard(闪/杀打出窗)保持 hand-only——当前技能集唯一 zones 含 equip 的急救走 askForPeach 路径,无豁口;未来若出装备素材的打出型转化技,按同构扩轴1(显式留档,不投机泛化)。AI 应答(AutoResponseProvider 族)维持 hand 素材零改动(批3 声明延续)。

**检测器**:f032-b4-transform-zones.test.ts(engine 3)/f032-b4-respond-equip-marshal.test.ts(server 3)/f032-b4-respond-equip-client.test.tsx(client 8)——红轮 1+1+4 红(防误导钉红轮期抓到 zones 缺省误跳过检查的实现 bug,当场修正),绿后全仓 **1186 绿**(engine 676/server 235/client 275)+四包 typecheck 零错。

## 批5-出牌阶段转化语境批注(2026-09-12 补段;批1 留档①「回合内对应语境」兑现)

**背景**:批1 留档①龙胆等转化技语境高亮(「疑转化响应面本身缺 GUI 通道,先侦察再立项」)——本程侦察定案:响应窗半边已被批2/批4 顺手建成(transformOptions 通道+素材批注+zones 轴);剩余真缺口=**出牌阶段**「回合内对应语境」(哪些手牌可当杀/闪),本批兑现。

**scope 裁决**:①回合内转化语境=本批(client-only 零协议——transformAxes 批3 已下发,`playPhaseTransformHints` 聚合与 `activeTransformOptionOf` 单判同源,批2a 误导教训同一杠位);②出牌阶段手牌可出性泛化高亮=**留档另批**(需引擎可出性权威面 additive 下行——canUseCard 无目标语义/逐 viewer 投影位/性能三侦察点,不塞同批,不投机 client 镜像:单源纪律)。

**三刀**:
1. `skillTargeting.playPhaseTransformHints` 纯函数——门=isOwnTurn(非自家回合恒空集),逐张手牌跑批3 同一判定;急救 outOfTurn 技自家回合天然过滤。
2. App 接线——门=我的出牌阶段且无活动 prompt(响应窗语境由 server transformOptions 通道独占,双源互斥);GameBoard→PlayerSeat→HandArea 三层透传。
3. HandArea `transformableHints` prop——merge 响应窗优先(防御性钉),复用「当X」批注+`sg-card--transform` 同一视觉语言(语义同源=此牌可当X)。

**检测器**:skillTargeting.test.ts +4(聚合 2 真红+2 钉)/HandArea.test.tsx 新文件 +4(1 真红+3 钉:零污染/响应窗零扰动/双源优先级)——红轮 5 真红,绿后全仓 **1194 绿**(engine 676/server 235/client 283,基线 1186+8)+四包 typecheck 零错,engine/server 零触碰。

**边界入档**:批注=「axes 同判」advisory 面,与「当X使用」按钮同一杠位(批3 复审已认可该杠位)——杀限等引擎权威校验仍兜底;旧 server(transformAxes 缺省)零批注静默降级。

## 批6-出牌阶段可出性权威投影+置灰(2026-09-13 补段;批1 留档②兑现)

**背景**:批5 scope 裁决②的兑现——「出牌阶段手牌可出性泛化高亮」需引擎权威面 additive 下行,三侦察点定案:①canUseCard 需显式 targets(目标依赖分支),无目标语义=**存在量词** ∃targets(裸 canUseCard(p,c,[]) 会把杀误判不可出);②逐 viewer 投影位=game:state 的 viewer 本人 player 对象(同 hand 的 viewer-private 语义,白名单单源 playerStateView 一次透传,三下行通道自动继承);③性能=结果只依赖 (name,type),同名同型备忘,每 broadcast 一次重算,量级忽略。

**实现**:授权唯一权威仍是 canUseCard 本体,新增面零新增规则——纯存在量词包装:
1. **engine**:CardEffectResolver.derivePlayableCardIds(player)——①无目标轴([])→②单目标轴(其余存活角色逐一)→③借刀双目标轴(持械者×被杀者对);杀限/酒门/射程/空城/判定区同名等既有轴自动继承;纯投影幂等(extraState 零写,钉在案)。Game.derivePlayableCardIds(playerId) 薄包装(deriveTransformOptions 同族命名先例)。
2. **server**:三下行通道(GameRoom.broadcast/Offline.broadcast/Offline.getHumanState REST 轮询)同形状——时机门=viewer 是当前行动者且出牌阶段且对局进行中,playableCardIds 挂 viewer 本人 player 对象;其余时机字段缺席(零污染:旧 client 载荷形状零变化)。viewer 私有面不跨席位下发(可出性依赖手牌构成,泄漏面关闭)。
3. **client**:playerStateView 白名单透传(F030 单源收敛点)+App 门(与批5 批注同杠位:我的出牌阶段+无活动 prompt,双源互斥)+补集派生 unplayableCardIds→GameBoard→PlayerSeat→HandArea→Card sg-card--unplayable 置灰。

**边界入档**:置灰=advisory affordance 可点击(与 --disabled 禁点互斥语义,不吞 onClick),引擎授权校验兜底;与「当X」批注正交并存(闪不可直出但可当杀,两 advisory 面语义独立);旧 server 字段缺席零置灰(向后兼容钉);转化出牌(asName)不入本批面(批3/批4 通道独立)。

**检测器**:f032-b6-playable-projection.test.ts(engine 8:分诊红+杀限/酒门/借刀/无目标轴继承+纯度钉)/f032-b6-playable-state.test.ts(server 3:offline 红+online 红+AI 回合零污染钉)/playerStateView.test.ts +2(透传红+兼容钉)/HandArea.test.tsx +4(置灰红+零污染/正交并存/可点击性钉)——红轮 13 红,绿后全仓 **1211 绿**(engine 684/server 238/client 289,基线 1194+17)+四包 typecheck 零错。运维坑实录(F031 首录)红轮期二次实证:server 消费 engine dist,改 src 不重建不生效——dist 重建后即绿。
