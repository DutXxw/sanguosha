---
feature_ids: [F057]
related_features: [F055, F032, F039, F056]
topics: [青龙偃月刀, 响应窗, 转化技, 武圣, 龙胆, zones 轴]
doc_kind: spec
created: 2026-12-11
---

# F057: 青龙偃月刀窗转化轴——预门扩面+窗注入（F055 §7.5 OQ 独立小批兑现）

> **Status**: **复审放行收官**(2026-12-12 判定书 000081:N-F057-1 放行[Y2 翻绿+M2 全真恰 Y2 二红;预门与 takeResponseCard 应答授权同谓词 authorizeTransform=换用授权单点没有丢失效过滤,纯读无副作用];突变 K1/K3 补跑独立复现齐全[000077 补遗1];§三结算偏差 F058 排期兑现=开工)。修单批落地账(2026-12-10 判定书 `157944d..4489289` **放行附修单 N-F057-1**[P2 预门谓词与设计意图不等价=有技无材死窗];落地账 **§七**=预门素材级 authorizeTransform 逐张扫,Y2 红→绿+突变 M2 恰 1 红,全仓 **1869 绿**;§三结算偏差已按判定书裁定自决立项 F058 独立批[非 operator gate],排期三修单之后)。上账:实现批 2026-12-11(预门扩面+窗迁 ResponseManager+asName 透传,1858 绿,突变三刀全真,§二 F218 一手信源 gltjk 规则集3.0 两页亲采)

## 一、Why

F055 复审 R2 修单批把杀/闪五响应窗的 asName 透传修通(f055-response-asname-relay),**青龙偃月刀追杀窗留观**——§7.5 OQ 原文:「官方『打出一张杀』按理可转化,但存在**双重阻断**(真名杀 hand.findIndex 预门+asName 丢弃+窗无 transformOptions 下发),修法需预门扩面(有真杀或可转化为杀素材)+窗注入,大于两行,独立小批」。

实勘阻断实为**三重**(比 OQ 描述多一处独立面):

| # | 阻断 | 病灶位 | 实害 |
|---|---|---|---|
| ① | 真名杀预门 | `tryQinglongSlash` 首 gate `hand.findIndex(名==='杀')===-1→false` | 手无真杀=**窗根本不开**。使用轴素材在 `Game.useCard` 消耗分支 resolve 前已 splice 出手——窗时手牌恒无已用杀,「手里只剩红牌」的关羽(武圣)/赵云(龙胆闪当杀)连窗都进不去 |
| ② | 窗无 transformOptions 下发 | prompt 在 CardEffectResolver 内联构造,不经 `withTransformOptions` | client 无转化入口(F032 批2 杀/闪/桃三窗同族形态缺位);AI provider 同样收不到选项 |
| ③ | asName 丢弃 | `takeResponseCard` 三参调用 | 即使 provider 自发转化应答(card+asName)也被拒(R2 同款病灶,该批修的是五窗,本窗留观) |

## 二、官方口径 provenance(F218 信源台账,一手 gltjk 规则集 3.0)

**信源等级升级**:本次 BWIKI/WebSearch 之外,**gltjk 官方规则集 3.0 两页一手亲采成功**(web_reader 通道,与 F043/F055 既定权威通道同源)——信源等级高于 F056 的降级记录。

| Claim | 一手证据 | Verdict |
|---|---|---|
| **C1 追杀允许转化杀** | 规则集框架:追杀=「使用一张【杀】」完整使用事件,受一般合法性检测约束;武圣 FAQ(F056 台账)红牌当杀使用合法;规则集**零「限真名」条款**。双权威源推导,零反证源 | **use** |
| **C2 追杀=完整一次使用,目标可再闪** | [装备牌页·青龙偃月刀条目](https://gltjk.com/sanguosha/rules/card/equipment.html)技能原文「每当你使用的【杀】被目标角色使用的【闪】抵消时，你可以对其使用【杀】（无距离限制）」+太史慈例逐字:「对A再使用一张【杀】……**A使用【闪】进行响应**，太史慈可以**再次发动**【青龙偃月刀】」 | **use** |
| 附带:次数/距离/目标合法性 | [专题一·使用条件页](https://gltjk.com/sanguosha/rules/flow/condition.html):「发动【青龙偃月刀】…使用【杀】并非于出牌阶段空闲时间点…不需考虑次数限制」;无距离限制属装备技能;◆仅原目标合法(空城例=目标合法性检测照常) | use |

**Provenance 短行**:[一手 | 官方规则集 3.0(gltjk,GitBook) | 2026-12-11 亲采 | 三国杀界限突破标准局 | 高置信]

## 三、结算偏差外化(本批侦察新发现,**不在本批**,独立批候选)

现实现追杀成功后 `dodged=false`——**原杀伤害直接落地**(贯石斧 force-hit 形态),而官方语义=完整再使用:目标可再出闪、闪掉后可**链式再追**(太史慈例明示)。即现有引擎把「再使用一张杀」实现成了「弃一张杀令原杀生效」。本批 damage 断言只选「目标手空」形态使两语义下断言同值,将来结算批不翻转 F057 测试文件。结算批改动面预估:resolveSlash 复入(resolveVirtualSlash 先例)/无双重查/酒加成绑定(官方:酒只加成第一张杀,逐鹿战队规则)/追杀链循环/伤害事件 cardId 身份。**留 operator/复审 gate 定优先级**(玩法可感,修后对局形态变化大)。

## 四、What(改动面,单批红先绿后)

### engine(2 文件)

1. **ResponseManager**:+`askForQinglongSlash`(prompt 构造自 CardEffectResolver 内联迁入,**消息文案逐字保留**;`withTransformOptions` 单点注入=阻断②收口,F032 批2 in-scope 家族第四具名杀轴窗;timeout 15 保留原值)。
2. **CardEffectResolver.tryQinglongSlash**:
   - 预门扩面:`hasTrueSlash || deriveTransformOptions(source.id, {types:['slash']}).length>0`(与授权/下发单点同源,含 `isSkillInvalidated` 失效轴过滤;义绝封手等授权不成立面不下发不开窗)=阻断①收口;
   - 窗调 `askForQinglongSlash`;
   - `takeResponseCard` 补第 4 参 `response.asName`(R2 同款)=阻断③收口。H2 两刀(具名窗 gate+虚拟牌对窗复检)在场,真名应答 asName=undefined 走原路零迁移。

### client/server/AI:零改动

prompt 形状与决斗/南蛮杀窗同型(client App.tsx 通用消费 transformOptions);AI 两 provider(AIResponseProvider/OfflineAIProvider)已通用消费 transformOptions——武圣/龙胆载体自动获得追杀转化能力,与既有窗行为一致。

## 五、验收(亲跑证据)

- **红相**(`f057-qinglong-transform.test.ts` 7 例):恰 **5 红/2 绿**,失败签名逐位对齐旧码病灶——红①④⑤=窗不开(prompt 计数 0≠1,分别钉手无真杀/龙胆载体/装备素材轴),红②=素材滞留(武圣端到端),红③=窗开但 asName 丢弃(**真名杀在场使预门通过,单独钉透传面**);对照钉=真名杀照常(修前修后均绿),负守卫钉=无技载体手无真杀窗不开素材不误耗。
- **转绿**:7/7。
- **突变三刀全真**(逐刀还原复绿):K1 预门转化臂回退→恰 ①②④⑤ 红;K2 asName 透传回退→恰 ②③④⑤ 红;K3 withTransformOptions 回退→恰 ① 红。零附带。
- **全仓门禁**:engine **1137**(1130+7 零翻转)/server 282/client 439=**1858 绿**+四包 typecheck Done+engine dist 重建(F031)。

## 六、复审锚点(给 reviewer)

1. **预门谓词等价性**:`deriveTransformOptions` 同源判定是否足以替代「有真杀或可转化」——义绝封手/失效轴面是否被正确排除(授权不成立面不开窗)。→ **判定(000066):不等价=N-F057-1 修单,§七落地(素材级 authorizeTransform 逐张扫)**。
2. **红③设计意图**:真名杀在场=预门通过+窗开,但应答转化素材被三参调用拒——单独隔离阻断③,与红①(预门)不互掩。→ 判定放行(突变 K2' 恰红②③④⑤+Y1/Y3,零附带)。
3. **timeout 15 保留**:窗扩面后覆盖面变宽(武圣/龙胆载体新被询问),15s 是否够 human 响应——OQ 留言,默认不动(原值零迁移)。→ 判定:N-F057-1 修后窗只在真有素材时才开,维持原值。
4. **结算偏差(§三)**:~~operator gate~~ → **判定(000066):非 operator gate**——docs/BACKLOG 查无「追杀=自动命中」刻意简化裁定(仅 F014 雷击改判不回滚,另一件事)=未记录的简化即规则保真缺陷;可逆、无硬排除项,按决策漏斗自决立项 **F058 独立批**,排期三修单之后。

## 七、判定书账 + 修单 N-F057-1 落地(2026-12-10)

**判定书要旨**(reviewer 000066,provenance=探针树 @`4489289` 全量门禁 1858 绿逐位吻合申报+一手探针 3 例+独立突变 1 刀):转化轴三阻断收口**成立**(Y1 武圣红闪当杀追杀/Y3 赤兔红装当杀追杀卸槽实体入堆均绿;突变 K2' asName 透传回退恰红②③④⑤+Y1/Y3;真人通道核过 `SocketResponseProvider.ts:184/206` 透传 asName+找卡域扩装备区=client/server/AI 零改动成立)。

**N-F057-1(P2,本批引入,R1 同族死窗)**:预门谓词与设计意图不等价——spec 写「有真杀或**可转化为杀素材**」,实现 `deriveTransformOptions(...).length > 0` 是**轴级**(只遍历英雄 playAs 轴对窗 filter 匹配,从不扫手牌/装备区找素材),实际判的是「有杀转化轴的技能」。**Y2 实证**:关羽被闪后只剩♠无懈可击(无任何可转化素材)→ 青龙窗照样开=死窗(真人被问一个没有合法应答的窗,timeout 15 在线局干等;AI 白跑一次决策)。负守卫钉用的是无技载体,所以没钉到「有技无材」——关羽/赵云/界关羽都是常见武将非边缘面。

**修法**(判定书口径照单全收):预门改**素材级**——手牌+装备区存在任一 `authorizeTransform(player, card, '杀', zone) !== undefined` 的牌(授权单点同源,zones/色/花色/名轴/失效轴一次到位;纯函数,手牌≤20×技能数,代价可忽略)。轴级 `deriveTransformOptions` 保留在下发面(prompt transformOptions 注记,应答合法性仍由 takeResponseCard 授权单点复检)。**timeout 15 维持原值**(修后窗只在真有素材时才开,判定书明示不动)。

**验收**:主树移植(`f055r2-review-probes` Y1/Y2/Y3,probe-r3 全三例):红相恰 Y2 一红(旧码 `asks=["p1"]` 死窗),Y1/Y3 旧码绿不受扰;修后 23/23 绿;**突变 M2 全真**——预门回退轴级恰 Y2 一红(Y1/Y3/全文件零附带),还原复绿。
EOF
echo done
