---
feature_ids: [F055]
related_features: [F032, F039, F052, F053, F054]
topics: [转化技, zones 轴, 装备素材, 主动使用通道, 奇袭]
doc_kind: spec
created: 2026-12-09
---

# F055: 转化技装备素材适配——zones 轴主动使用通道补全(000244-①)

> **Status**: **实现批已落待回审**(2026-12-09 单批红先绿后:红相 engine 3 红/client 4 红→绿相 engine 9/9+client 10/10;**突变五刀全真**[K1 砍 zones 授权判定恰 1 红=AC-4 武圣钉/K2 砍 equip 消耗分支恰 2 红/K3 义绝 gate 回退无条件恰 1 红=AC-5b/K4 砍下发 zones 轴恰 3 红=f055 下发+f032-b3 两形状钉/K5 砍 client zone 判定恰 3 红=两防误导钉+按位精确钉,逐刀单文件 restore 字节级复验绿];f032-b3 两形状钉随 zones 轴下发合法扩容[契约演进,意图保留];门禁全仓 **1788 绿**(engine 1080[+9]/server 282/client 426[+10])+四包 typecheck/build 零错;与 000244-② tooltip 修复合并一次送审[F053 序];真人目验=奇袭真局黑装当过拆+装备区 hover(co-creator 项))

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
