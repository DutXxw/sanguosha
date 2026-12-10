---
feature_ids: [F056]
related_features: [F055, F032, F039, F052, F053]
topics: [转化技, zones 轴, 装备素材, 武圣, 国色, 官方普查]
doc_kind: spec
created: 2026-12-09
---

# F056: 转化技 zones 轴官方同族普查——武圣/国色装备素材适配

> **Status**: **回审判定书落地+修单 N-F056-1 已落待复审收官**(2026-12-10 判定书:DSL 三刀放行[信源亲核:武圣 FAQ 百度百科/官方 FAQ 打印版,国色补核官方 FAQ+fangdom 一手;K1/K2 突变独立复现;翻钉 6 处 4 形状正当]+修单 N-F056-1[P3 测试覆盖回退]已落地账 **§七**;OQ1 离间无「貂蝉指定先出杀」语义/OQ3 界武圣♦装→♦杀无距离限制确认)。上账:实现批 2026-12-09(三处 DSL 补 zones,1821 绿,突变 K1/K2,全链见 §二-§六);立项 2026-12-09(co-creator「持续开发」授权内,F055 同族审计延伸)

## 一、Why

F055(000244-①)只适配了奇袭。F055 修单批的同族审计(F055 spec §7.4)普查发现:全池 `playCard` cost 声明中仍有 **color/suit 轴技 zones 缺省(=hand-only)**,而其官方文本同文式「X牌」**无区域限定**——与奇袭 F055 的适配判据(「黑色牌」无区域限定→含装备区)完全同构。

operator 000244 原话:「**有些英雄**的技能可以使用装备牌(**比如**甘宁的黑色装备牌当过河拆桥),这个需要适配一下」——「比如」=奇袭是**类例**而非穷举枚举;官方文允许装备素材的同族技属于原始诉求射程。本批把普查到的官方同族技一次适配完毕。

## 二、官方口径 provenance(F218 信源台账)

**普查范围**:全池 7 处 `playCard` cost 声明(standardHeroes.ts)。逐技裁定:

| 技 | 引擎文本(=入库时 BWIKI 校准官方文) | zones 现状 | 官方裁定 | 本批动作 |
|---|---|---|---|---|
| 武圣(标准关羽 L226) | 「你可以将一张红色牌当杀使用或打出」 | 缺省 hand | **装备区红色牌可武圣**,例外=「同时用到当前装备的红色装备效果时不可转」 | **+zones ['hand','equip']** |
| 武圣(界关羽 L329) | 同上+「你使用方片杀无距离限制」 | 缺省 hand | 同上(①与标准版同文式) | **+zones ['hand','equip']** |
| 国色(标准大乔 L934) | 「你可以将一张方片牌当【乐不思蜀】使用」 | 缺省 hand | **「大乔可以将自己面前的方片装备牌当【乐不思蜀】使用」**(FAQ 明示) | **+zones ['hand','equip']** |
| 界国色(界大乔 L374) | 「出牌阶段限一次…一张♦️牌…」 | 缺省 hand | 未采到 FAQ 明示 | **不动**(operator 000051 OQ2 裁定 hand-only,翻案需新裁定+采源,§五 OQ1) |
| 龙胆×2(赵云/界赵云) | 「你可以将杀当闪，或闪当杀使用或打出」 | 缺省 hand | 名轴技:装备牌名恒不为杀/闪,zones 轴**行为惰性**(materialNames 逆轴已拒) | 不动(记档) |
| 鬼才(司马懿) | 「打出一张**手牌**代替之」 | 缺省 hand | 官方**明示手牌** | 不动(引擎已正确) |

**信源**(WebSearch 多源交叉,BWIKI api.php 二次亲采因 GFW 567 未成——本次以多独立源交叉替代一手页面,provenance 如实降级记录):

- 武圣:官方 FAQ 多源一致——[三国杀官网英雄页](https://www.sanguosha.cn/hero-detail-2.html)/[三国杀维基(fandom)](https://sgs.fandom.com/zh/wiki/%E5%85%B3%E7%BE%BD?variant=zh-cn)/[官方FAQ打印版](https://ks3-cn-beijing.ksyun.com/attachment/74ad98665ac744c138ba8c988d85d149)/[爱奇艺FAQ合集](http://g.iqiyi.com/sanguosha/news/321009.html)。裁定原文(维基转写):「若同时用到当前装备的红色装备效果时，不可把这张装备牌当【杀】来使用或打出」。
- 国色:[三国杀官网国战大乔](https://www.sanguosha.com/hero/2035)(文本「一张方片牌」无区域限定)+[百度百科·国色 FAQ](https://baike.baidu.com/item/%E5%9B%BD%E8%89%B2/8954394)(「大乔可以将自己面前的方片装备牌当【乐不思蜀】使用」明示)+[知乎界限突破武将志](https://zhuanlan.zhihu.com/p/601873211)(界版对照)。
- **FAQ 例外(武圣「同时用到装备效果」)工程实现**:~~引擎消耗序=素材**先卸槽后结算**——「同时用到」不可达,**天然强制零新代码**~~ **⚠️ 本推论被 F055 §7.6 复审推翻(2026-12-10,reviewer P5/P5c 探针实证)**:「同时用到」判的是**使用合法性时点**的依赖(次数轴:已用杀后第 2 杀靠连弩才合法;距离轴:射程外目标靠弓才合法),非结算时点——卸槽先序不构成强制。修法=useCard 装备素材×asName 授权后**卸槽模拟重验**(F055 §7.6 C2,通用覆盖连弩/射程/黑马过拆同族),随 F055 复审第二轮修单批落地。

## 三、What(改动面,单批红先绿后)

### engine DSL(1 文件)
1. `standardHeroes.ts` 三处 cost 补 `zones: ['hand', 'equip']`:guanyu wusheng(:231)/jieguanyu wusheng(:334)/daqiao guose(:939),注释带本 spec provenance 摘要。管线(F055 授权单点/useCard 通道/下发面/client zone 轴消费)**零新代码**——本批纯 DSL 声明,同族管线已通。

### 既有钉翻转(预期红,规则变更随批更新)
2. `f055-transform-equip.test.ts` AC-4 钉(武圣红装当杀拒→**允许**):hero 换 zhaoyun/longdan(名轴+缺省 hand 双 gate 仍拒装备,保 AC-4「缺省 hand 技拒装备」意图)。
3. `f055-transform-equip.test.ts` 零污染钉(:154 guanyu axes 无 zones 键):guanyu 移出循环(其 axes 现应挂 zones),新增正向钉 guanyu axes zones=['hand','equip'];zhaoyun/jiezhaoyun(龙胆)保无 zones 断言。
4. `f032-b2-transform-response.test.ts`(:286/:525)+`f032-b2a-transform-axis-hotfix.test.ts`(:96):响应窗武圣 option `toEqual` 形状补 `zones: ['hand', 'equip']` 字段(F032 批4 下发纪律:含 equip 才挂)。

### 新钉(f056 官方同族适配.test)
5. 红:标准关羽装备区红装(麒麟弓♥)useCard asCardName=杀 → success+卸槽+素材入堆恰 1+结算掉血。
6. 红:界关羽红装当杀同轴(+♦装转♦杀吃 modify 无距离限制的素材继承 C5 形态注记)。
7. 红:大乔装备区♦装(方天画戟)当乐不思蜀 → success+卸槽+入堆恰 1。
8. 钉:响应窗(决斗)红装打出当杀通(「使用或打出」双语境,takeResponseCard transform zones gate)。
9. 钉:龙胆装备素材仍拒(名轴惰性实证);鬼才装备拒(operator-bugfix2 钉在场引用)。
10. 钉:界国色 handler 仍 hand-only(operator 000051 边界保持,handler 先验 cost∈手牌♦)。
11. 钉:麒麟弓当杀结算后槽空+入堆(FAQ 例外=卸槽先序天然强制的形态证据)。
12. 突变:K1 武圣 zones 移除恰红/K2 国色 zones 移除恰红,逐刀还原复绿。

## 四、AC

- **AC-1 武圣双版装备素材**:标准/界关羽装备区红色牌(♥/♦ 武器防具马)useCard 当杀(使用面)与响应窗打出面双通道通;白装/黑装拒。
- **AC-2 国色装备素材**:大乔装备区♦牌当乐通;非♦装拒。
- **AC-3 缺省 hand 技不扩散**:龙胆/鬼才/界国色装备素材仍拒(钉 9/10)。
- **AC-4 FAQ 例外形态**:红装当杀结算后装备槽空+素材入堆恰 1(卸槽先序→「同时用到装备效果」不可达)。
- **AC-5 下发面+client 自动跟随**:武圣 axes 挂 zones(['hand','equip'])→装备区红装自动挂「当杀」批注(F055 client zone 轴消费零改动);龙胆 axes 零漂移。

## 五、OQ(自裁,随实现记档)

- **OQ1 界国色**:operator 000051 OQ2 裁定「素材=手牌 only(官方『一张牌』缺省手牌)」——本批不翻案(裁定权在 operator;且界版 FAQ 未采到明示)。留观:若后续采到界版官方 FAQ 允许装备素材,随 operator 新裁定开单。
- **OQ2 AI 取材**:三 provider hand-only 保持(F055 OQ2 同判),引擎授权通即可,AI 无 affordance 消费面。留 v2。
- **OQ3 界武圣♦装×无距离限制**:♦装转♦杀(suit 素材继承 C5)自然吃 `diamondSlashUnlimitedRange` modify——官方 FAQ 未采到反证,按转化牌花色=素材花色通判,随批记档待 delta 复审确认。

## 六、批序与验收

单批(engine DSL 3 处+钉翻转 4 处+新钉 1 文件),红先绿后,突变 2 刀;全仓门禁(pnpm test 分包+四包 typecheck;engine dist F031 先行重建)后送审 @宪宪_review(排队 F055 delta 复审之后,同 thread 串行)。真人目验项:关羽真局红装当杀(装备区批注+出牌)+大乔真局♦装当乐(co-creator 项)。

## 七、回审判定书 + 修单 N-F056-1 落地(2026-12-10)

**判定书要旨**(reviewer 000065):DSL 三刀**放行**——信源亲核(武圣 FAQ=百度百科/FAQ 打印版上程已采;国色本程补核[官方 FAQ sanguosha.com.cn「大乔能否用装备区的牌发动国色?可以,视为使用乐不思蜀而非打出」+fandom·大乔];BWIKI 降级申报接受);突变独立复现(K1 标准武圣 zones 移除→已提交钉 ≥8 红[申报「恰 4」是 F056 时点新钉口径,其后 relay/形状钉加了依赖面,不矛盾]/K2 国色恰 1 红);翻钉 6 处中 4 处形状更新正当,2 处负面钉换主体**不具检测器等价性 → 修单 N-F056-1**;N1/N2 勘正核验 ✓;OQ1 离间裁定:无「貂蝉指定先出杀」语义,无需独立批(技能原文+决斗「由目标角色开始轮流」→目标=协议序第二位=先出杀,引擎与 client 提示文案一致;官方客户端惯例「先点的=目标=先出杀」与本引擎点击序相反属产品口味非缺陷);OQ3 界武圣♦装→♦杀无距离限制确认(转化牌花色=素材花色 C5 自然覆盖,与 C2 gate 交互正确)。

**N-F056-1(P3,测试覆盖回退,零产品行为影响)**:负面钉「缺省 hand 技拒装备素材」主体从武圣换龙胆后检测器失效——龙胆是**名轴技**,红装当杀先被逆轴 materialNames 拒(authorizeTransform L1497-1503 名轴在 zones 轴之前),zones 刀根本没被观测。**M4 实证**(reviewer 一手):把 `authorizeTransform` 缺省 zones 放开为含 equip → f032-b3 子块B 负面钉+`f055` AC-4 钉+F056 新钉 **35/35 全绿**(全 engine 无一已提交钉变红)——这正是本 spec §六「检测器意图」自记档过两次的假绿陷阱同款。

**修法**(判定书口径照单全收):现池已无「缺省 hand+色/花色轴」真英雄(急救/奇袭/武圣×2/国色均已挂 zones,龙胆名轴,界国色走 handler 轴不带 playAs)→ 三处负面钉主体改用**测试内合成技能**(`HeroRegistry.register` 注入:`playAs` 杀+`filter:{color:'red'}`、无 zones;单轴逆集空=名轴不拦截,zones 成唯一闸门),涉及 `f032-b3` 子块B 负面钉+`f055` AC-4+`f056` AC-3a 三文件。合成技钉附「同素材手牌轴授权成立」对照(拒因确证是 zones 刀而非色/名轴)。

**验收**:三文件 35/35 绿;**突变 M4 全真**——缺省 zones 放开为 `['hand','equip']` → **恰三钉红**(检测器复活;旧龙胆主体同刀 35/35 假绿),还原复绿。龙胆行为面由 AC-5b 形状钉+名轴族既有钉覆盖,本钉专守「缺省 hand 拒装备素材」zones 刀。
