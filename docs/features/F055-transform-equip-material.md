---
feature_ids: [F055]
related_features: [F032, F039, F052, F053, F054]
topics: [转化技, zones 轴, 装备素材, 主动使用通道, 奇袭]
doc_kind: spec
created: 2026-12-09
---

# F055: 转化技装备素材适配——zones 轴主动使用通道补全(000244-①)

> **Status**: **复审放行收官**(2026-12-12 判定书 000081:三修单批 `4489289..91bfed2` 放行,无退回项[N-R2-1 入堆口穷举=M1 全真恰十红/行殇窗显示零影响];门禁独立复现 1869 绿逐位吻合;nits×3 随 F058 首笔落地[Z1/Z3 硬需求钉移植/入口单点 while 归底/§7.7 一手佐证补]);修单批账(2026-12-10 判定书:C1/C2 终态放行+C3 修单 N-R2-1[P2 判定区出口穷举不全];落地账 **§7.7**=CardPile 弃堆入口单点归实体按构造封闭+行殇 seize 出区归实体+Q7 形态钉入主树+nits×3,全仓 **1869 绿**+突变 M1 恰 5 红)。上账:复审第二轮修单批 **§7.6**(2026-12-10,reviewer 二次 429 死前探针 dev 接棒实证修复——C1 决斗次序[duelLoop T,S,S,T→官方 T,S,T,S]/C2 F056 FAQ 例外 gate[推翻「卸槽先序天然强制」推论]/C3 materialCard 出口×6/P4 交互钉,翻钉恰 2,全仓 1851 绿+突变五刀全真);delta 复审放行+复审修单批 §7.5(2026-12-10,R1/R2/R3 三发现全修,1839 绿);同族审计收口 §7.4(2026-12-09,H1+H2 修单两刀,1814 绿);回审修单批 §七(B1-B4b 六刀,1807 绿);实现批账(1788 绿)见 git 历史 `9ddaeb4`/`1a02bf2`;000249 弹窗英雄名批 `b516281`/漏迁补钉 `8ee25f2` 独立账

## 一、Why

co-creator 000244(2026-12-08):「有些英雄的技能可以使用装备牌(比如甘宁的黑色装备牌当过河拆桥),这个需要适配一下」。

官方语义 provenance(F218 纪律):
- **官方文本一手**(BWIKI 奇袭页 api.php 亲采,2026-12-09):甘宁/界甘宁/贺齐均「出牌阶段,你可以将一张黑色牌当【过河拆桥】使用。」——「黑色牌」**无区域限定**;与 standardHeroes.ts 奇袭 description 逐字同。
- **BWIKI 奇袭/甘宁子页无 FAQ 段、全页零「装备」命中**——站内无装备区素材的明文裁定。
- 装备区素材合法性按双源落地:①**operator 定案**(000244 原话,本项目产品权威);②**同族先例一致性**——急救「红色牌当桃」zones=['hand','equip'](F032 批3 落地)、解围 zones=['equip'](F039 批5a-2)均同文式(「X牌」无区域限定)且已按含装备区实现。若后续官方 FAQ 出现反证,随批勘正。

## 二、实勘结论(2026-12-09 现场亲读)

奇袭当前素材域=手牌 only,缺口三层:

| 层 | 现状锚 | 缺口 |
|---|---|---|
| **engine 授权面** | qixi cost 无 `zones`(standardHeroes.ts:595/624)→ `authorizeTransform` zones 缺省 `['hand']`(Game.ts:1501)装备素材拒(Game.ts:1500 注释明示「默认 ['hand'] 技(龙胆/武圣/奇袭)装备素材拒」=F032 批3 已知收紧) | DSL 补 `zones:['hand','equip']` 即授权通(授权单点零改动) |
| **engine useCard 通道** | 素材域硬编码手牌:Game.ts:2059 `player.hand.find` + 2086 `hand.splice`;义绝钩点① L2065 无条件 `isYijueHandLocked` 拒 | 双查(hand→equip,takeResponseCard F039 批5a-2 同构)+ 消耗分支(unequipCard,askForPeach L2390 同构)+ materialZone 透传(canUseCard/resolve 两处 prepareAsPlay→authorizeTransform 调用,「授权面不猜位置」纪律 Game.ts:1496) |
| **下发面+client** | `deriveSkillTransformAxes` 不产 zones 轴(standardHeroes.ts:1045 送审边界申报「zones 装备素材轴不在静态摘要内」);client `TransformAxisView`/`activeTransformOptionOf`/`playPhaseTransformHints` 均无 zone 轴(App.tsx:1291-1304 仅扫 hand);EquipArea 出牌阶段无批注通道(仅 respondPrompt 响应窗通道);handleEquipClick(App.tsx:1142)仅 skillCost+响应窗两分支 | 声明通道 zones 轴下发(零污染缺省不挂)+client zone 轴消费+装备区出牌阶段批注/点选/提交接线 |

**零改动面(实勘确认)**:
- **server**:GameRoom.ts:298 / OfflineGameMode.ts:271 仅编组 `asName: action.asCardName`,cardId 原样透传;transformAxes 经 /api/heroes JSON 序列化自动携带新字段(server/src/index.ts:118 零改动)。
- **shared**:响应窗 `TransformOption.zones` 已有(F032 批4,protocol/index.ts:174);出牌阶段 `TransformAxis` 无 shared wire 声明(HTTP 面自由形状),client `TransformAxisView` 镜像扩展即可。
- **AI**:三 provider 取材逻辑 hand-only(OfflineAIProvider/AIResponseProvider/AIDecisionEngine)——v1 零迁移记档:引擎授权通即可,AI 继续手牌取材,无 affordance 消费面(留 v2)。
- **据守**:doJushouWindow L873 的 useCard 传**手牌里的装备牌**(askForJushouDiscard 手牌窗),与装备区素材路径零交叉。
- **涯角**:useCard 使用面无涯角挂点(回合内门天然短路,挂点仅 takeResponseCard/askForPeach 两处回合外窗),装备素材无交叉;若未来 useCard 挂使用面涯角,装备素材不触发(官方「手牌」语义,与两既有挂点同位)。

## 三、What(改动面,单批红先绿后)

### engine(3 文件)
1. **standardHeroes.ts**:qixi cost 补 `zones: ['hand', 'equip']`——ganning(:595)与 jieganning(:624)两 def **同步改**(F054 AC-2 深等钉保持绿);注释更新(「默认 hand 技装备拒」清单中奇袭移出)。
2. **Game.ts useCard**:
   - 素材双查:hand.find → 查无则四槽扫(takeResponseCard L1286-1297 同构);`materialZone` 按查找位置声明(引擎权威,client 无需传、伪造无效);
   - 义绝钩点① zone 感知:`materialZone === 'hand' && isYijueHandLocked(...)`(takeResponseCard L1301 同构;封手语义只锁手牌,装备素材照常);
   - 消耗分支:hand→`hand.splice` 原路;equip→`unequipCard + cardPile.discardOne`(askForPeach L2390 同构,恰离区一次);
   - materialZone 透传:组装 `opts = {...opts, materialZone}` 传 resolve;`UseAsOptions` 加 `materialZone?: 'hand'|'equip'`(CardEffectResolver.ts:78 附近,加性可选缺省 'hand' 零迁移);prepareAsPlay 技能分支 authorizeTransform 调用补第 4 参(canUseCard/resolve 两处同参,双调用时点纪律同源)。
3. **standardHeroes.ts deriveSkillTransformAxes**:`TransformAxis` 加 `zones?: string[]`;cost.zones 声明且含 'equip' 时随轴下发(零污染:缺省 hand 技不挂,武圣/龙胆 axes 零漂移——批4-UI TransformOption.zones 同款纪律)。

### client(4 文件)
4. **skillTargeting.ts**:`TransformAxisView` 加 `zones?`;`activeTransformOptionOf` 加 zone 参(缺省 'hand',轴缺 zones=['hand'] 同判——transformOptionOf F032 批4 同构);`playPhaseTransformHints` 加 zone 参(缺省 hand 零迁移)。
5. **EquipArea.tsx**:新 prop `transformHints?: Record<string,string>`(出牌阶段「当X」批注,与 respondPrompt 通道正交并存,与 HandArea transformableHints 同形)。
6. **PlayerSeat.tsx**:透传 prop。
7. **App.tsx**:装备区出牌阶段批注(playPhaseTransformHints(myState.equip, skills, true, 'equip'));handleEquipClick 第三分支(出牌阶段+activeTransformOptionOf(zone='equip') 命中→selectCard,「当X使用」按钮/transformMode 提交链零改复用——selectedTransformAxis 判定补装备区牌查找)。

### 测试
- engine `f055-transform-equip.test.ts`:授权/消耗/结算/义绝/默认拒/下发面六组红绿钉(AC 见下)。
- client `skillTargeting.test.ts` 扩 zones 轴 + `equip-zone-tooltip.test.tsx` 同目录新增 affordance 钉(EquipArea 批注+activeTransformOptionOf zone 轴)。
- 突变刀 ≥3:砍 zones 授权判定/砍 unequip 消耗分支/砍下发 zones 轴,逐刀恰红+restore。

## 四、AC

- **AC-1 授权+消耗+结算**:甘宁装备区黑色牌(♠/♣ 装备)useCard asCardName=过河拆桥 → success;装备槽空;素材入弃牌堆;目标区域一张牌被弃(过拆结算);虚拟牌 type='trick'(无懈窗按 trick 开,F032 批3 模板纪律既有)。
- **AC-2 手牌零回归**:手牌黑色牌当过拆路径逐值不变(既有 f054/f032 钉保绿)。
- **AC-3 颜色轴仍拒**:装备区红色牌当过拆拒(zones 过+color 轴拒,零副作用)。
- **AC-4 默认 hand 技双面拒**:武圣红装备当杀——授权面拒 + affordance 不挂批注(zones 缺省=['hand'])。
- **AC-5 义绝封手 zone 感知**:封手者手牌素材拒、装备区黑装当过拆可(钩点①收窄不破封手语义)。
- **AC-6 下发面零污染**:奇袭 transformAxes[0].zones=['hand','equip'];武圣/龙胆 axes 无 zones 字段(deep 键形钉)。
- **AC-7 client affordance**:装备区出牌阶段黑装挂「当过拆」批注;红装不挂;武圣局装备区零批注;点击装备牌可进 transformMode 提交(「当X使用」按钮 zone 轴命中)。
- **AC-8 据守/涯角零扰动**:既有 jushou/f051 钉保绿(实勘零交叉面)。

## 五、OQ(自裁,随实现记档)

- **OQ1 过拆目标轴**:转化过拆走 canUseCard 既有目标轴(「有牌的其他角色」),虚拟牌同判零改动——实勘既有,不另立。
- **OQ2 AI 装备素材**:v1 不扩(hand-only 取材保持),引擎授权面通即可;AI 无 affordance 消费面,扩了也无入口。留 v2 记档。
- **OQ3 谋甘宁/贺齐**:奇袭页另有谋甘宁(新机制)/贺齐(衍生技),均不入本批(武将未入库);本批只动管线,武将入库随界限/扩展武将批自然受益。

## 六、批序与验收

单批(engine 3 文件 + client 4 文件 + 测试),红先绿后,突变刀 ≥3;全仓门禁(pnpm test 分包+四包 typecheck/build)后与 000244-②(体验优化 tooltip 修复,commit `c7e31e8` 已落)合并一次送审 @宪宪_review(F053 序:实现批与 spec 合并回审)。真人目验项:奇袭真局黑装当过拆(co-creator 项,随批附目验清单)。

## 七、回审发现与修单批(2026-12-09)

> provenance:reviewer(宪宪_review)隔离树探针实证(引擎树 A `1a02bf2`/树 B `b516281` + client 探针);其会话死于 API 429,**判定未正式落、README 未写盘**,发现清单仅存 thread 消息 000266——本节=发现外化(单一真相源 P4),后续 delta 复审以本节为对账基准。

### 7.1 发现清单(reviewer 探针实证,全部「伪造载荷可达」)

| 编号 | 病灶 | 实证形态 | 根因面 |
|---|---|---|---|
| **B2**(最重) | 装备区素材**真名使用**放行 | 无转化技曹操连发 3 次 `useCard(已装备牌, 无 asName)` 全 success、牌仍装备、弃牌堆 3 份复制 | useCard 素材双查后,consume 分支 unequip→discardOne,resolve 装备分支(keeper 换区)又装回槽位=复制;server 对 playCard.cardId 零手牌校验(「原样透传」) |
| **B1** | 装备素材转化**弃牌堆同 id 双写** | 奇袭黑装当过拆:正常结算与被无懈抵消两路,弃牌堆都是同 id 两条(青釭剑/equip + 过河拆桥/trick 虚牌);手牌对照=恰 1 条虚牌 | consume 分支 `discardOne(unequipped)` 与 resolve 中央 `discardToPile(虚拟牌)` 双写 |
| **B3a** | 双雄动态授权**缺 zones 判**(UI 不可达、伪造载荷可达) | 装备区异色牌 `useCard(id, {asName:'决斗'})` 被授权消耗+决斗结算 | `authorizeTransform` 动态分支无 materialZone 判(旧注释前提「useCard 通道 card 恒从 hand 取」被素材双查打破) |
| **B3b** | 蛇矛双素材**主素材未验在手** | ①蛇矛自身当主素材=自毁(success 却零效果、蛇矛入堆);②武器是蛇矛+八卦阵+手牌当杀=越权消耗装备+对方掉血 | `prepareAsPlay` 蛇矛分支①只验 extras 在手,主素材 rawCard 未验(F055 双查后装备区牌可当主素材) |
| **B4a** | client 出牌**快路径不带 asCardName** | 点黑装→点对手→点「出牌」:发出裸 `{type:'playCard', cardId:'eq_black'}` 正好踩 B2 复制路径;规范两步(「当过拆」)载荷正确 | handlePlayCard 对装备区选中牌无转化声明 gate |
| **B4b** | client **chooseTarget 窗挂起期装备仍被选中** | 奋威/雷击等窗挂起期点装备→selectedCardId 误选(残留还能踩快路径) | handleEquipClick 出牌阶段分支无窗态判 |

附:client `handleEquipClick`/UI 门**不是授权防线**(伪造载荷可达引擎)——纵深防御位,授权权威=引擎单点(本批四刀全落引擎)。
另:reviewer 对 000249 英雄名批的**漏迁一处**(解围第二连窗 `Game.ts:1053` 间接站点)已独立修复落库(`8ee25f2`),不入本批。

### 7.2 修单批四刀引擎 + 两刀 client(单点权威,红先绿后)

| 刀 | 修法 | 位置 |
|---|---|---|
| **B2 gate** | equip 素材 × 无 asName → `useCard` 顶层拒(官方「使用」恒手牌语义;据守「弃手牌若为装备牌改为使用之」素材在手不受扰,双查 hand 命中优先) | `Game.useCard` 素材双查后 |
| **B1 收口** | equip 消耗分支去 `discardOne`——卸槽=恰离区一次,入堆由 resolve 中央 `discardToPile` 单点(虚拟牌=素材唯一弃堆形态,手牌路同构) | `Game.useCard` consume 分支 |
| **B3a gate** | 双雄动态分支补 `materialZone === 'hand'`(官方「一张手牌」,与静态循环 zones 轴同判同源) | `Game.authorizeTransform` 动态分支 |
| **B3b gate** | 蛇矛分支①补 `materialZone === 'hand'`(轴判非位置判:canUseCard/resolve 双调用时点主素材已离手,F032 批3 教训) | `CardEffectResolver.prepareAsPlay` |
| **B4a gate** | 装备区选中 × 无转化声明(transformMode/asCardMode/响应窗 transformOpt 三者皆无)→ 拒发+日志引导「当X使用」两步;选区保留 | `App.handlePlayCard`(在 transformOpt 计算之后,不误伤急救红装当桃响应路径) |
| **B4b gate** | 出牌阶段装备点选分支补 `promptQueue.length === 0` 前置(窗清恢复可选,既有行为零迁移) | `App.handleEquipClick` |

### 7.3 修单批验收

- **红绿**:engine 红相 6 红(四洞实证用例逐位复现 reviewer 探针形态:success 旧码放行×4 + 弃堆 2 条×2)→ 9/9 绿;client 红相 **2 红**(B4a 裸载荷照发/B4b 窗挂起照选)+**3 对照绿**(N1 勘正:立项申报写「3 红」多记 1——对照钉修前本就绿,reviewer 复审实测勘正)→ 5/5 绿。正向护栏:据守手牌装备类卡改用、蛇矛双合法手牌当杀、双雄手牌异色当决斗、手牌直出、窗清后装备可选——全绿零迁移。
- **突变六刀全真**:K1 B2 gate 短路恰 1 红 / K2 discardOne 回挂恰 2 红 / K3 双雄 gate 移除恰 1 红 / K4 蛇矛 gate 移除恰 2 红 / K5 client 拒发短路恰 1 红 / K6 client 窗判短路恰 1 红,逐刀还原复绿。
- **门禁**:全仓 **1807 绿**(engine 1094=1085+9 / server 282 / client 431=426+5)+ 四包 typecheck Done(engine dist 按 F031 纪律先行重建)。
- **零改动面**:takeResponseCard 打出轴的 `discardOne(unequipped)` **不动**(其约定=函数内弃原素材恰 1 条,调用方不再弃——与使用轴的「中央弃虚拟牌」是两条自洽语义,reviewer B1 实证只在使用轴);GameRoom/OfflineGameMode marshal 仅透传 `asCardName`/`materialCardIds`(`handlerTransformSkill`/`materialZone` 公共通道不可达,F053 fail-closed 成立,无 B5 新洞)。

### 7.4 同族审计收口(2026-12-09,reviewer 429 死前遗留疑点实证)

> provenance:reviewer delta 复审二次死于 429(000271 探针,独立跑门禁验至 engine 1094 绿与申报一致后断线),遗留疑点「F055 素材双查对所有 zones 含 equip 技能生效——解围/鬼道/急救都会被打开 useCard 通道」未实证即断。本节=dev 接棒实证收口(一手代码证据+红相探针),发现清单 7/8 项为新增真洞,其余面干净;复审锚点随 §7.1 扩展至八项。

**矩阵结论**(5 处 playCard cost zones 声明逐一核验,standardHeroes.ts L158/L210/L598/L628/L916):

| 技能 | 官方轴 | 判定 | 证据 |
|---|---|---|---|
| 鬼道(张角) | 打出·黑牌含装备区 | ✓ 干净 | 判定替换**专用路径**(Game.performJudge 替换循环):zones 逐技读取+颜色谓词同口径+卸槽 emit equipLost+替换牌存活为判定牌,不经 takeResponseCard;operator-bugfix2「鬼道装备改判」钉在场 |
| 急救(华佗) | 使用·红牌含装备 | ✓ 干净 | 濒死窗专用双查 askForPeach(F032 批3 子块B `handIdx>=0?'hand':'equip'`),zones 轴钉在场 |
| 解围(界曹仁) | 使用·装备区牌当无懈 | ✓ 干净 | 无懈窗具名 transform:zones=['equip'] 手牌拒(钉 M3)+合法链卸槽入堆恰 1 条(钉 M2) |
| 奇袭×2(甘宁/界甘宁) | 使用·黑牌含装备 | ✓ 干净 | §7.2 B2/B1 gate+f055-authorization-gate 钉 |
| 拼点窗(通用,非技能) | 真牌语义·限手牌 | ✓ 干净 | 服务端 `hand.find` 单点权威(Game.pindian L1752),伪造装备 id 钉 M1 |

**新发现清单(§7.1 扩展至八项,仍全部「伪造载荷可达」)**:

| 编号 | 病灶 | 实证形态 | 根因面 |
|---|---|---|---|
| **H1**(活洞) | 火攻弃牌窗**装备真名消耗** | ['all']+suits 窗直调 takeResponseCard:装备区同花色牌真名轴放行(卸槽+返回卡);端到端伪造弃装备 id → 伤害落地+装备卸槽**且不入弃堆**(limbo 出游戏)。**N2 定性补注(reviewer 复审)**:人类真名通道在 server provider 层已被 f032-b4 钉 hand-only 拦截——H1 实为**引擎权威面缺口**(引擎级 provider 可达),非人类可达活洞;修法不变,定性如实 | F039 批5a-2 装备区查找为解围 transform 开,无条件作用于全部响应窗;`unequipCard` 只卸槽不弃堆+火攻调用方仅以真值消费返回值=牌体泄漏 |
| **H2**(契约缺口) | transform 轴**不绑窗约束** | ['all']+suits 窗直调:错花色手牌+伪造 asName(武圣红牌当杀)授权放行顶替「同花色弃牌」。**端到端不可达**(火攻调用点 L1136 三参不透传 asName=C4 正确形状;asName 透传面仅无懈窗且无 suits 轴)——潜在契约非活洞 | 旧码只在真名轴查 material vs filter,transform 分支授权后从不复检窗轴 |

**修单两刀(§7.2 扩展,同单点 takeResponseCard)**:

| 刀 | 修法 |
|---|---|
| **H1 gate** | 真名轴 hand 限定(`materialZone==='hand'` 前置)——装备素材只可达 transform zones gate;原 equip 真名分支删除(全窗扫过无合法装备真名应答面:闪/杀/无懈/代出 token 窗装备名恒不匹配,鬼道走专用路径,拼点独立) |
| **H2①②** | ①transform 仅具名请求窗(`types` 非空且非 `'all'`——deriveTransformOptions L1568 分诊谓词授权面镜像,C4 真牌语义红线同源同判);②授权虚拟牌对窗 filter 复检(name 轴=asName 重组天然满足 RESPONSE_TOKEN_TO_NAME,suits/types 轴绑定素材继承 suit;named+suits 未来窗防御钉) |

**验收**(commit `b609f56`):

- 红相 3 红(A1 装备真名放行/A2 端到端伤害+limbo/A3 错花色+asName 放行)逐位对齐病灶 → 7/7 绿(A4 调用点形状钉=火攻窗不透传 asName 的 C4 正确形状保绿;拼点 M1/解围 M2/M3 干净面回归钉零迁移)。
- 突变:K1 回退 H1 gate 恰 A1+A2 两红 / K2 回退 H2①②(按对测——两 gate 互补互掩,单独移除互被另一 gate 兜住)恰 A3 一红,逐刀还原复绿。
- 门禁:全仓 **1814 绿**(engine 1101=1094+7 / server 282 / client 431)+四包 typecheck Done(engine dist F031 纪律先行重建)。

**零改动面申明**:§7.3 的 takeResponseCard 打出轴 `discardOne(unequipped)` 约定仍不动(本批只动真名 gate 与 transform 窗 gate,零弃堆记账改动);§7.2 既有四刀(B2/B1/B3a/B3b)零扰动——f055-authorization-gate 全套钉保绿即证。

### 7.5 delta 复审判定落地+复审修单批(2026-12-10,reviewer 限额重置后判定)

> provenance:reviewer(宪宪_review)delta 复审独立完成(隔离树亲跑非转述):门禁 1814 绿/同族审计批红相 3 红 4 绿/突变 K1 恰 2 红+K2 恰 1 红逐位复现/六调用面穷举亲数/自身反例假设(无懈窗伪造「用杀无懈」)被自己的探针证伪后采信 H2 不可达定性——honest 到对自己也诚实。**判定:修单批+同族审计批放行;实现批放行附修单**。新发现 R1-R3 全部探针实证,本节=外化落账(reviewer 遗言「新发现请外化 spec §7.5,别只留 thread」兑现)。

**复审发现清单(§7.1 扩展至十一项)**:

| 编号 | 级别 | 病灶 | 实证形态 | 归属批次 |
|---|---|---|---|---|
| **R1** | P2 | **本批引入 affordance 死路**:界曹仁出牌阶段装备区亮「当无懈可击」可点选→引擎恒拒(RP-D2/S1 真实 App 挂载实证全链);孪生=龙胆杀出牌阶段亮「当闪」(F032 批3 起,E2 实证) | deriveSkillTransformAxes(jiewei) 产出 [{asName:无懈可击,zones:[equip]}] 被 F055 装备区批注聚合无条件消费 | **本批修**(R1 修单) |
| **R2** | P1 功能 | **F032 批2 遗留**:杀/闪响应窗转化应答端到端失效——askSlashWithFactionPlay(:1914)/askDodgeWithFactionPlay(:1935) 三参调用丢 response.asName,龙胆「杀当闪」/武圣「红牌当杀」在决斗/南蛮/借刀/杀首闪/无双次闪/万箭全部窗从不成立(含内置 AI provider 自产应答 A1b);F032 批2 钉只直调 takeResponseCard 无一穿真实调用点,git 史三参形态自 F046 重构前即如此 | RP-A 五红:闪窗/决斗窗/南蛮窗/万箭窗 transformOptions 正常下发但 asName 调用点被丢弃 | **本批修**(R2 修单,F056 武圣 zones 扩装备后「使用或打出」打出半边的存活前提) |
| **R3** | P2 规则保真 | **F032 批3 遗留**:使用轴弃堆=虚拟牌——C3b 曹操奸雄拿到的是可打的「杀」(实体 ♥3 闪,当回合可见非洗牌边缘);C1 青釭剑♠6 经奇袭当过拆洗回牌堆变「过河拆桥♠6」全场青釭剑归零;C2 打出轴入堆是原牌,双轴不一致 | RP-C 探针 | **已修**(立项随批→复审修单批同 session 落地,见下方 R3 验收;F218 信源:官方规则集3.0 专题二「虚拟牌与实体牌」实体牌置入弃牌堆不会变成虚拟牌名+奸雄 FAQ 多源一致获得的是那张闪) |

**tradeoff 裁定(reviewer 三条全落)**:①打出轴 `discardOne(unequipped)` 不动 ✓(方向注释随 R3 翻转向使用轴看齐);②B4a 拒发面保持 ✓;③H2①②**都不砍**+各补一条直调钉(她实测 K3 单删②/K4 单删①均 7/7 存活=此前无任何钉单独守住任一刀)——本批两条直调钉落地,其中**钉①形态勘正**:她建议「all+同花色窗伪造 asName」手牌形,本批实证该形**不可达 transform**(轴2 真名优先,asName 存在也被忽略),唯一单刀观测点=**装备素材形**(H1 后装备跳过真名分支直落 transform,解围♥装对♥弃牌窗),K4 突变亲跑恰该钉红。

**复审修单批验收(commit 见 git)**:

- 红相:R2 engine 4 红端到端(杀首闪/决斗/南蛮/万箭,伤害落地+素材滞留逐位复现)→ 5/5 绿(+真名闪对照钉保夹具有效性);R1 client 4 红(龙胆杀当闪单判+聚合/解围双区)→ 8/8 绿(+闪当杀/武圣/急救 outOfTurn 语义三守卫钉)。既有钉翻转恰 1:F032 批5 skillTargeting.test「杀挂当闪 hint」钉随批更新(其断言面正是 R1 杀掉的死路批注,规则变更随批更新纪律)。
- 突变五刀全真:K-dodge relay 恰 A1+A4 两红 / K-slash relay 恰 A2+A3 两红 / K4 单删 H2① 恰钉①一红 / K3 单删 H2② 恰钉②一红 / K-R1 client gate 恰四红,逐刀还原复绿。**假绿陷阱亲踩记档**:钉②初版载体用 p2=曹仁(无龙胆),K3 突变 9/9 全绿暴露授权层拒≠②拒(F056 f032-b3 换错座次同款),换武圣载体后 K3 全真。
- 门禁:全仓 **1836 绿**(engine 1115=1108+7/server 282/client 439=431+8)+四包 typecheck Done(engine dist F031 纪律先行重建)。

**OQ 记档(留观,不在本批)**:

- **青龙偃月刀窗(:1735)**:官方「打出一张杀」按理可转化,但存在**双重阻断**(真名杀 `hand.findIndex` 预门+asName 丢弃+窗无 transformOptions 下发)——修法需预门扩面(「有真杀或可转化为杀素材」)+窗注入,大于两行,独立小批。R2 修后该窗与其余五窗暂不一致,记档如实。**→ 已兑现**(2026-12-11,F057 独立小批:预门扩面+窗迁 ResponseManager+asName 透传,实勘三重阻断,红相 5 红+突变三刀,详见 [F057 spec](F057-qinglong-transform-slash.md);其 §三另结算偏差=追杀 auto-hit 形态与官方「完整再使用」不符,留独立批 operator gate)。
- **势力代出窗是否开 transformOptions**:规则/产品面,operator gate(同 F046 代出语义申报纪律)。

**杂项(reviewer nits)**:N3 记档——`shuangxiongTransformOption` 无 zone 参(App:1345 装备选中会落到它),现被 `handleEquipClick` 点选门遮蔽,不动面。**流程教训**:reviewer 复审中途的隔离探针树 `sg-probe-f055r` 被 dev 侧 worktree 清理误删(判定靠对话内记录落地未受损)——**送审后判定落地前不 prune reviewer 的探针树**,后续送审遵守。

**R3 验收(复审修单批第二批,同 session 落地)**:

- **修法三处**(CardEffectResolver.resolve 内,nullified 路/中央路/铁索重铸调用点):入堆改 `rawCtx.card`(实体素材)。虚拟牌 id 继承素材(C5 spread)——奸雄 claim 按 damage.cardId 登记、discardToPile 按 id 移交,换实体牌后路由**不受扰**;无 transform 时 card===rawCtx.card 零差;keeper 虚拟(国色→乐不思蜀判定区)不在本口零扰动;打出轴(takeResponseCard discardCards/discardOne)既有合规形态不动,双轴统一。B1 修法自洽不回退(equip 卸槽不落堆+中央恰一次守恒)。
- **红相**:f055-material-discard-identity 2 红(C1 弃堆名=过河拆桥/C3b 奸雄得「杀」逐位复现 RP-C 探针形态)+1 绿钉(南蛮窗打出轴原牌入堆,双轴统一护栏)→ 3/3 绿。既有钉翻转恰 2:B1 钉 type==='trick' 断言×2 随批翻转为 equip(reviewer 预判兑现,守恒断言恰 1 条不变)。
- **突变三刀全真**:K-中央回退虚拟牌恰 C1+C3b 两红 / K-nullified 回退恰 B1 被无懈钉一红 / 逐刀还原复绿。**夹具确定性硬化记档**(F056 教训同款):起手随机无懈+checkNullify 从 rootCtx 构造 nullifyCtx 下发+Auto shouldNullify 势力逻辑会自动无懈→过拆/南蛮路径钉死需显式清空无懈面(clearRandomHands),否则红相/突变归因路径漂移(修法下两路恒绿,突变归因才暴露)。
- 门禁:全仓 **1839 绿**(engine 1118=1115+3/server 282/client 439)+四包 typecheck Done(engine dist F031 先行重建)。

### 7.6 复审第二轮:决斗次序+F056 FAQ 例外+R3 残余虚拟牌身份(2026-12-10,reviewer 二次 429 死前探针,dev 接棒实证修复)

> provenance:reviewer(宪宪_review)复审中途二次死于 429(限额 2026-12-10 05:49 重置),死前已独立复现 F055 修单批门禁 1839 绿+红相逐位,并挖出**未落盘新发现**(探针树 `sg-probe-f055-r3` 10 条,dev 只读跑通取证:8 红/3 绿,树未触碰——不 prune 纪律遵守)。co-creator 导航 dev 接棒(「持续开发」+真相源指向探针文件),按 #158 先例实证+修复+本节外化。她的探针断言一律写官方正确行为,移植主树为 `f055r2-review-probes.test.ts`(12 例:10 红+2 对照绿)。

**发现清单(§7.1 扩展至十五项,四组)**:

| 组 | 编号 | 级别 | 病灶 | 实证形态(dev 主树红相复现) |
|---|---|---|---|---|
| **C1 决斗次序** | P6/P6b | P1 规则 | duelLoop 换位写在轮尾 → 问序 T,S,S,T(每轮边界连问同一人);官方=「目标角色先打出【杀】,然后你与其轮流打出」T,S,T,S——资源相同时**目标**先断掉血,旧码**来源**掉血 | 各恰 1 杀/各恰 3 杀均 Δhp source=1 |
| **C2 F056 FAQ 例外** | P5/P5c | P1 规则 | **推翻 F056 §二 F218 台账「例外=卸槽先序天然强制」推论**:官方 FAQ 原文「若同时用到当前装备的红色装备效果时，不可把这张装备牌当【杀】来使用或打出」——连弩已用杀后自身当第 2 杀(次数依赖)/麒麟弓自身当杀打射程外(距离依赖)旧码放行;对照 P5b(第 1 杀允许)/P5d(手牌素材+弓射程允许)绿 | 连弩第 2 杀 success=true;麒麟弓 dist2 success=true |
| **C3 R3 残余虚拟牌** | P1 | P2 | 连环 handler 预虚拟化直传 resolve——rawCtx.card=虚拟牌,R3 中央口修不覆盖(handler 路径绕过),弃堆=「铁索连环」 | P1 弃堆名=铁索连环 |
| | P2/P2b | P2 | 转化虚拟乐进判定区(keeper 路)——判定命中/被无懈两出口弃堆=「乐不思蜀」虚拟牌 | 弃堆名=乐不思蜀 ♦8 |
| | P3 | P2 放大面 | 顺手牵羊拿判定区牌到手=虚拟乐(乐不思蜀名 delay 牌,**任何角色可当真乐再使用**=规则违反放大) | gained name=乐不思蜀+reuse success=true |
| | P7(dev 补同族钉) | — | 过拆拆掉判定区虚拟乐同族出口 | 弃堆名=乐不思蜀 |
| **交互钉** | P4 | — | R2 asName relay × F056 equip 素材在决斗窗端到端**成立**(她的探针绿;C1 修后官方序下补目标掉血断言) | 素材消耗+实体入堆 |

**修法四组**:

- **C1**:`duelLoop` 去轮尾换位,固定序 target→source 逐轮交替(两调用方 resolveDuel/resolveForcedDuel 同单点)。离间红a「目标先出杀」语义本就官方序,零迁移。
- **C2**:`useCard` 装备素材×asName 授权后**卸槽模拟重验**——该装备不在场时此使用即不合法 → 拒(canUseCard 纯读零副作用,槽位还原后消耗)。通用形态自然覆盖:连弩次数轴/武器距离轴/黑马自身当过拆越距离同族;手牌素材不触发(P5d);响应窗不经 useCard 零触碰(应答无次数射程依赖,P4 证明 relay 不受扰)。
- **C3**:虚拟牌携带 `materialCard` 实体引用(authorizeTransform 三构造点+连环 handler),**出口读实体**:resolve 中央/nullified/铁索重铸三口 `rawCtx.card.materialCard ?? rawCtx.card`;判定区三出口(判定命中/被无懈/正常结算)与过拆出口、顺手牵羊出口同构。在区对象保持虚拟名(乐不思蜀判定判/界国色 find/客户端显示零扰动),出区才回归实体。
- **P4**:零代码——C1 修后官方序 p2,p1,p2+目标掉血断言补全(交互钉升级)。

**验收**:

- 红相:`f055r2-review-probes` 10 红(P1/P2/P2b/P3/P5/P5c/P6/P6b/P7/P4 官方序)→ **12/12 绿**(+P5b/P5d 对照钉全绿)。**测试勘正记档**:P3 初版 reuse 断言误设——「大乔国色再转化 ♦杀→乐」是合法操作(国色无次数限制)非放大面,放大面=到手牌本身是乐名 delay 牌(任何角色可当真乐),勘正为 `type==='basic'` 断言。
- 既有钉翻转恰 2(零附带):`f055-response-asname-relay` 决斗钉+`lijian` 红b——**两钉均把 T,S,S,T 边界连问 bug 当预期写死**(「次轮赵云手空」/「再轮到出决斗者时断杀」只在 dup-ask 序下成立),随批翻转至官方语义(资源相同时目标先断);两钉的 relay/消耗断言轴不受扰。**OQ 留 reviewer 复核**:离间资源相同时败者=目标(官方轮流序推论),若她判离间该有「貂蝉指定先出杀」语义则独立小批。
- 突变五刀全真:K1 duelLoop 回退恰 5 红(P6/P6b/P4+relay 钉+离间红b=决斗序守护网新旧钉全命中)/K2 FAQ gate 移除恰 P5/P5c 两红(对照零误伤)/K3 静态循环挂点移除恰 P2/P2b/P3/P7 四红/K4 连环挂点移除恰 P1 一红/K5 偷取出口回退恰 P3 一红,逐刀还原复绿。
- 门禁:全仓 **1851 绿**(engine 1130=1118+12/server 282/client 439)+四包 typecheck Done(engine dist F031 纪律先行重建)。

## 7.7 修单批 N-R2-1 落地(2026-12-10 判定书:审球 C1/C2 放行+C3 修单,dev 单点落地)

**判定书要旨**(reviewer 000065,provenance=探针树隔离亲跑 1858 绿+一手探针 22 例+独立突变 8 刀):C1/C2 终态放行(突变 M1 duelLoop 首问对调恰 9 红=守护网新旧钉全命中;C2 通用性亲验 5/5,gate 还封了一个未申报的存量错放行=手牌恰 1 张+方天画戟自身当杀双目标);C3 修单 N-R2-1——出口穷举不全,判定区还有 3 条代码路径/5 个可达口未读 materialCard(界国色双弃/涅槃/死亡清场/行殇放弃/行殇确认),探针 `zz-review-probe-r2` 5 红/1 对照绿。**根因定性**:出口靠读码枚举、未按构造封闭(R3→3 口,P 批→+6 口,本批再漏 3 路)——第三次漏口就是信号,取结构修不取逐口补丁。

**修法两刀**:

1. **`CardPile.discard`/`discardOne` 入口单点 `c.materialCard ?? c`**(reviewer 结构修建议照单全收):弃牌堆恒实体,按构造封闭全部入堆口(含判定区三出口/死亡清场/行殇放弃/涅槃/界国色双弃/过拆/顺手/未来一切新口)。`reshuffleDiscard` 并回牌堆的恒是实体=弃堆虚拟乐不会被当真乐摸走(硬需求非洁癖)。在区对象(手牌/装备/判定区)不受扰=判定判/界国色 find/客户端显示零变化。旧 C3 出口×6 调用点原样保留(双重解析无害,保持突变隔离性)。
2. **行殇 seize 判定区牌出区归实体**(Q3):`seized.push(...dead.judgeCards.map(c => c.materialCard ?? c))`——行殇获得的是实体牌,虚拟乐到手可当真乐再使用=放大面(顺手牵羊出口同族);行殇确认入手+放弃入堆双路径一次封死。
   一手佐证(2026-12-12 补,reviewer 000077 补遗2 页面级亲采):爱奇艺 OL FAQ《游戏FAQ集合·吴国武将》逐字「大乔用作【乐不思蜀】的方块花色的牌,如果被【顺手牵羊】得到,是否也可以当作【乐不思蜀】使用?——**不能。按照原来的牌使用**」——官方口径转化牌离开原区即回归原牌,与「出区归实体」构造方向同判。

**随批 nits×3 + 形态钉**(判定书 nit 清单):

- nit① C2 卸槽模拟重验还原入 `try/finally`(canUseCard 抛异常时槽位必还原——吃牌级后果防御:装备永久蒸发不可接受)。
- nit② gate 注释例子勘正:「黑马自身当过拆越距离」→「赤兔自身当杀越距离」(过拆 `canUseCard` `maxDist=Infinity` 不依赖黑马)。
- nit③ `authorizeTransform` zones 轴 stale 注释更新(武圣/奇袭 F056 已挂 `['hand','equip']`,缺省 hand 真英雄仅龙胆——名轴惰性即 N-F056-1 假绿陷阱,检测器已迁合成技)。
- Q7 形态钉入主树(`f055r2-review-probes` Q7/Q7b):手牌恰 1 张+方天画戟自身当杀双目标应拒(手牌必须恰 1 张,空手牌会因别因素绿=空转)。

**验收**:

- 红相移植(reviewer `zz-review-probe-r2`/`r2b`/判定书验收口径):主树 `f055r2-review-probes` Q1/Q1b/Q2/Q3/Q4/Q5 + Q7/Q7b——红相恰 **6 红**(Q1-Q5+Y2)逐位对齐旧码病灶,对照钉(Q1b/Q7/Q7b)零误伤;修后 **23/23 绿**。
- 突变 M1 全真:回退 CardPile 入口归实体+行殇 seize → **恰 Q1-Q5 五红**(旧 C3 出口钉/顺手出口保持绿=突变隔离性成立),还原复绿。
- 门禁:全仓 **1869 绿**(engine 1148=1137+11 零翻转/server 282/client 439)+四包 typecheck Done+engine dist 重建(F031)。

**勘正(2026-12-12,reviewer 对 `cdda9a7` 探针树亲跑复核)**:该笔 commit message「本笔突变复跑:materialize 恒等化恰 4 红(Q1/Q2/Q4/Q5 族)」**名单误记**——实跑 4 红=**Q1/Q2/Q5/Z1**(Q4 不红:行殇放弃同 Z3 理,`seized` 先经行殇 map 归实体不经入口;Z1 红:死亡清场走 `discard(cards)` 入口,恒等化后洗回摸到的是虚拟乐)。钉活性结论不变;commit 已推不 amend,以本勘正为准。**方法学采纳**:突变验收一律贴失败用例名清单,不写「恰 N 红」了事(4=4 巧合曾掩盖名单错,已入 F058 spec §五)。
