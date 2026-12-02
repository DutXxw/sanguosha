---
feature_ids: [F051]
topics: [hero-expansion, jie-heroes, transform, out-of-turn, yajiao]
doc_kind: spec
created: 2026-12-02
---

# F051: 界赵云入库——龙胆同构+涯角触发技(界限武将批1)

> **Status**: **completed 收官·正式闭环**(2026-12-02 修单回审放行零阻断[reviewer 000325：P1 链路端到端闭合亲证(prompt `allowSelfTarget:true`→socketClient→App→skillTargeting `=== true`)/突变刀2 独立复刻恰 1 红/全仓 1606 绿+四包 typecheck+build 零错,修单 `e0af05b` 已推]；复审「修单后放行」：显式驱动选型/takeResponseCard async 化零漏网/涯角链/突变刀1 复刻全过；OQ1 维持含自己/OQ2 接受 v1 不发动/OQ3 认可拆批；**P1**=askForYajiaoTarget 窗面漏 `allowSelfTarget:true`——client `=== true` 缺省排除自己，引擎放行+桩 provider 钉绿但人类 UI 点不了自己；修单=一行+client 反面钉+AC-4 空豁免异类钉+confirm 拒绝堆顶断言，突变刀2 复刻恰 1 红。原批：spec v1 同日放行前并行落码——co-creator 000305「继续开发」委托,F049/F050 先例「reviewer 断程不阻塞落码,verdict 后补审」;scope `013594c..54c7cc5`(实现批)+`54c7cc5..e0af05b`(修单))｜ Owner: @宪宪_研发 ｜ 链: co-creator 000292「继续下一步开发」→ spec 立项(6b169d0)→ 000305「继续开发」→ 委托落码 ｜ 实现证据: 突变双刀(砍回合外门 1 红/砍移交 4 红)→ 绿 9 测试全链 + 全仓 1601 绿(engine 944/server 278/client 379)+四包 typecheck+build 零错；修单证据：prompt 钉+空豁免异类钉+堆顶断言（红 1→绿）+ 突变刀2（砍 allowSelfTarget）恰 1 红 + F051 族 11/11 + F049/F050 族零回归；回审独立复跑：全仓 1606 绿与申报逐位一致（000325 放行）

## Why

- **F032 两处显式留档**：批1 留档「界限武将转化族(界赵云/界关羽)」+ batch3 留档「out(继续留档):…界限武将转化族(界赵云/界关羽)」——转化技全链(authorizeTransform 五轴/zones 素材/affordance/可出性投影)六批打磨完毕,界赵云是链条边际成本最低的官方扩容。
- **operator 可感**:武将池 27 将→28 将(风包界限热门),龙胆转化 UI(高亮/批注/可出性)已由 F032 全链优化,新将直接继承体验。
- **验收线协同**:operator 武将验收清单(ACCEPTANCE.md)逐将推进中,新将入库=验收队列自然增补。

## 官方口径(F218 provenance: 一手亲读 2026-12-02)

- **源**:BWIKI `api.php?action=parse&page=界赵云&prop=text`(渲染 text 本程 curl 一手亲读;主 wikitext 为 `{{界武将}}` 模板引用,技能文本取渲染面)。
- **界赵云·龙胆**:「你可以将一张【杀】当【闪】、【闪】当【杀】使用或打出。」——**与标准版龙胆文本逐字相同**;界赵云升级全在二技,龙胆 DSL 零改动复用。
- **界赵云·涯角**:「当你于回合外使用或打出手牌时,你可以**展示牌堆顶的一张牌并将之交给一名角色**,然后若这两张牌类别不同,你弃置一张牌。」
  - 「交给一名角色」**无「其他」限定**→目标含自己(一手文本缺省语义,显式定案)。
  - 「这两张牌」=你使用/打出的一张手牌 + 翻出的堆顶牌;「类别」=牌大类(basic/trick/equip 族,引擎 `Card.type` 现轴,实现批实勘枚举对齐)。
- **体力/势力**:界赵云 4 血、蜀、男性(BWIKI 面板);与标准赵云并存入库(独立 id,标准版不移除——界限版与标准版同池可选,F036/F039 名册先例=新增不移除)。

## 机制面盘点(侦察实证 2026-12-02,已勘锚点全亲读)

| 前提 | 现状锚 |
|---|---|
| 龙胆 DSL | standardHeroes.ts `zhaoyun` 块:`playAs 杀 asNames:['杀','闪']` 双向(F032 批2 补正 a),界赵云**逐字复制**该技定义 |
| 回合外消费轴 | `filter.outOfTurn` 轴在位(急救先例:standardHeroes `jijiu` = `trigger:'cardUsed' + filter.outOfTurn:true`,L200-214 亲读);授权推导两路消费(Game L1309/L1374) |
| cardUsed emit | CardEffectResolver L206 使用面单点;**打出面 emit 待实勘**(takeResponseCard L1186 离手单源在,响应窗是否 emit cardUsed 未勘——见实现前置实勘申报) |
| 给牌通道 | F043 黄天/F021 反间 `giveCards` 通道在位(skills/fanjian.ts 亲引;F033 收口 useSkill 路由补持有权校验后为安全公共通道) |
| 翻顶牌原语 | 判定族 performJudge 统一入口(F001 V2-G)翻顶在位;涯角翻顶=读堆顶一张(展示)后移交,非判定替换语义,实现批按 Deck 现轴实勘 |
| 窗型三件套 | optionalConfirm(F046)/chooseTarget(杀目标轴)/cardIds 显式选牌通道(operator bug④ 批建,制衡 max 缺省先例)——涯角链**零新窗型**,三窗组合 |
| 协议面 | interaction 结构化标记驱动(F001 观星先例);新窗组合走既有 prompt 通道,server 结构化透传 |

### 实现前置实勘申报(送审显式,非 spec 前提缺口)

1. **打出面挂点**:响应窗(闪/杀/无懈打出,takeResponseCard 通道)是否 emit `cardUsed`——涯角「使用或打出」双语境触发面;若打出窗无 emit,方案=打出离手单源补 emit 或涯角双挂点(cardUsed+takeResponseCard 调用点),实现批红相前置实勘定案(F046 批2 同款开工日设计注记先例)。
2. **代出/转化牌语义**:响应窗代出的**真牌**离手(F046 真牌单源)=「打出手牌」成立→涯角可触发;虚拟牌本身(asName 转化)不是手牌不触发。定案建议+实现批钉。
3. **类别枚举**:Card.type 现轴枚举与官方「类别」对齐(基础/锦囊/装备——延时锦囊归 trick 族?)实勘定案。

## What(设计)

### 1. 武将定义(heroes/standardHeroes.ts)

- 新增 `jiezhaoyun`:`id:'jiezhaoyun', name:'界赵云', faction:'shu', maxHp:4, gender:'male'`,skills=[`longdan`(逐字复制标准版技,含 asNames 双向), `yajiao` 新技]。
- 名册导出/选将 UI/server 白名单沿 F036/F039 新增将接线(零新机制)。

### 2. 涯角触发技(DSL+引擎链)

- DSL:`type:'passive', trigger:'cardUsed', filter:{ outOfTurn: true }`,interaction 标记驱动引擎询问(观星先例形态;打出面挂点按实勘申报①定案可能双载具)。
- 引擎链(四步,全既有窗型组合):
  1. **发动窗**:optionalConfirm(「发动涯角?」);
  2. **翻顶**:牌堆顶展示一张(公开信息,事件面渲染——体验优化⑰ 判定牌中央驻留域外,普通 cardEffect 事件即可);
  3. **给牌**:chooseTarget(「交给一名角色」,含自己)+giveCards 单牌移交(黄天通道);
  4. **比对弃置**:翻出牌 vs 触发手牌类别同→链终止;异→发动者 cardIds 选牌通道弃一张(可弃 0?官方「你弃置一张牌」=义务弃置,但手牌空时自然豁免——定案:手牌空免弃,有牌必弃一张,选牌窗必选)。
- 可选技语义:任意步骤前可放弃(confirm 窗拒=不触发;官方「你可以」)——链内无中止语义,confirm 即全权委托。

### 3. 行为矩阵(验收面摘要)

| 场景 | 预期 |
|---|---|
| 回合外响应窗打出闪,界赵云发动 | 翻堆顶给一名角色;类别异→界赵云弃一张 |
| 回合外出牌(急救转化当桃等),界赵云发动 | 同上(outOfTurn 轴) |
| 回合内打出手牌 | **不触发**(outOfTurn 轴门) |
| 给自己 | 合法(缺省语义定案);类别异仍自弃一张 |
| 类别相同(如手牌杀→翻出闪,同 basic?实勘枚举) | 不弃置 |
| confirm 拒绝 | 零效果,堆顶牌不翻 |
| AI 三 provider | 同输入同裁决(拼点窗先例);v1 策略=default 发动+给价值最高己方(队友>自己>敌),弃牌=手牌价值最低(保守启发式,OQ2 可裁) |

## Acceptance Criteria(草案)

- **AC-1** 界赵云入库:名册注册+选将 UI+server 白名单;标准赵云零改动并存。
- **AC-2** 涯角触发矩阵:回合外使用/打出手牌双语境窗开;回合内零窗;confirm 拒零效果(上表 7 行全钉)。
- **AC-3** 翻顶+给牌全链:堆顶牌公开展示→chooseTarget 含自己→giveCards 离堆入手牌(目标手牌数+1,堆序不变除翻走一张)。
- **AC-4** 类别比对:同类别不弃;异类别发动者必弃一张(手牌空豁免钉);弃牌经 cardIds 通道权威校验(在手牌)。
- **AC-5** 三 provider 一致性+AI v1 策略=**不发动留痕**(OQ2 定案,reviewer 接受——F034/F046/F048 保守先例；立项原文「发动/目标/弃牌三面」与实现不一致,随修单勘正,策略面=v2 记档)。
- **AC-6** 在线轴:GameRoom 同构透传+断线重连窗恢复(F024 先例面);客户端渲染翻牌公开信息+给牌动画既有事件面。
- **AC-7** 红先绿后+突变刀 ≥1(候选:砍 outOfTurn 门→回合内触发红;砍类别比对→异类别不弃红;砍 giveCards 移交→牌未离堆红)。
- **AC-8** 全仓绿+四包 typecheck+文档落账(spec/BACKLOG/ACCEPTANCE 28 将)。

## Dependencies

- 龙胆 F032 批2 asNames 双向(零改动复用);outOfTurn 轴(急救先例);giveCards 通道(黄天/反间);窗型三件套(confirm/target/cardIds)全现成。
- 实现前置实勘三项(上申报)不依赖新基建——全为现通道挂点选择。

## Risk

- **打出面 emit 缺位**:若响应窗无 cardUsed emit,涯角打出半边需补挂点——改动面 1 处 emit+钉,风险低(spec 申报①)。
- **AI 给牌目标启发式**:v1 保守(己方优先),智能评估留档(同 F032 R3 AI 保守策略先例)。
- **代出牌触发语义**:响应窗代出真牌=「打出手牌」扩大涯角触发频率(闪窗高频)——官方语义如实开闸,对局时长影响 v1 接受(F049/F050 同款风险记录)。

## Open Questions

- **OQ1** 「交给一名角色」含自己(一手文本缺省定案)——reviewer 可裁收窄「其他」(需官方补源)。 **reviewer 裁定：维持含自己**（P1 窗面必须显式 `allowSelfTarget:true`，否则定案对人类 UI 落空——已随修单落地）。
- **OQ2** AI v1 策略(发动 default+目标己方优先+弃最低值)vs 不发动留痕(观星 v1 先例)。 **reviewer 裁定：接受不发动留痕。**
- **OQ3** 界关羽(武圣②方片杀无距离+义绝展示窗/失效轴/封印轴/条件伤害多轴)→ **F052 候选另勘**(义绝依赖面侦察深,不混本批)。 **reviewer 裁定：认可拆批。**

## 批切分

- **单批**(界赵云全链):武将定义+涯角引擎链+三窗接线+测试全链(红先绿后)+AI 轴+在线轴+落账。server 预期零/近零源码改动(结构化透传先例,实勘申报①若需补 emit 则 engine 单点)。
