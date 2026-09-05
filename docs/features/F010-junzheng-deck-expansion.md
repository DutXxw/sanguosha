---
feature_ids: [F010]
related_features: [F001, F003]
topics: [engine, 军争篇, 牌堆扩展, 火焰伤害, 铁索连环]
doc_kind: spec
created: 2026-09-05
---

# F010: 军争篇牌堆扩展（酒 / 火攻 / 铁索连环 / 藤甲 [+属性杀]）

> Status: spec 已放行（管家 review 2026-09-05；审点 O-a 行号校准 / O-b 酒自救不受限一次 / O-c 酒花色双源复核，消化注记随批1落库）。**2026-09-05 口径事故修正**：立项"多源交叉"停在搜索摘要层，花色点数被摘要拼接污染；批3 前置复核升级为四源原文层验证（BWIKI MediaWiki API / B站专栏 cv667905 / cv22299704 / gltjk 官方规则集 3.0），批1/批2 已落码数据同步修正（见 Batches 修正注记）。**批4 属性杀 2026-09-05 落码（BWIKI 原文定案口径零修订）——F010 四批全落地。2026-09-05 管家终审 001715 双批全放行（批4 + 四案修复），整项 completed（收官审计放行，2026-09-05 author 宪宪）**：收官形态照 F001/F002/F007/F008 同族先例（引擎类 feature 收官审计，非 F009 呈现类 operator 目验）；审计面=账账闭环核对（AC-1~7 全勾销带证据 / 口径链 108→111→116→119→127→141 完整 / review 链每笔 commit 有对应 verdict 零缺口——spec `eaf282c`→001653、批1 `98d7a8d`→001688、批2 `b60faad`→001688、口径修正 `9ca62b4`+`f23d451`→001688、批3 `6a8c61c`+`6f326c9`→001696 退回 B1/B2、修复 `90d3132`+`6967fcc`→001700、批4 `1260386`+`7c573a4`→001715 / OQ1-4 全定案消化）+ 收官基线独立复跑（全仓 **788 绿**：engine 510/server 165/client 113 + 四包 typecheck 零错，与终审 001715 基线逐数一致零漂移）。operator 实机目验清单随收官报告附上（军争五牌实机面 + 四案四场景），不阻塞销账 | Owner: 布偶猫/宪宪_研发（glm-5.3-flash）

## Why

operator 2026-09-05 07:07 拍板方向（001611 Decision Packet 选项 1）「军争篇牌堆扩展」。军争喂给引擎的是**新规则机制**而非纯内容堆量，正中「规则引擎优先」定位：

- **火焰伤害类型**：DamageInfo 的 element 轴（`'normal'|'fire'|'thunder'`）为闪电预留在案——军争激活 fire 面
- **连环横置传导**：属性伤害的跨角色传导机制（引擎全新语义轴）
- **酒三重语义**：增益牌（杀+1）+ 濒死自救（当桃）+ 每回合限一次——首个「对自己使用」的 basic 牌
- 兵粮寸断军争先例连续性（`f4bacaf` 前批已入堆）

## 基建现状（author 2026-09-05 侦察，spec 前提）

| 面 | 现状 | 军争挂点 |
|---|---|---|
| 伤害类型轴 | `Element = 'normal'\|'fire'\|'thunder'`（shared/types L13）；闪电 `element:'thunder'` 消费中 | 火攻/火杀直接用 `'fire'` |
| 杀伤害 element | resolveSlashSingleTarget L553：`card.subType==='fire' ? 'fire' : …` **轴已预留**（行号 2026-09-05 管家 review O-a 校准） | 属性杀入堆即自动生效 |
| 防具挂载 | 八卦阵硬编码于 resolveSlashSingleTarget L487（`armor?.name==='八卦阵'`） | 藤甲同款分支点 |
| AOE 结算 | resolveBarbarianInvasion / resolveArrowRain 在案 | 藤甲免疫挂点 |
| 濒死链 | `askForPeachInDying(player, dying, game)`（ResponseManager L181） | 酒自救扩展点 |
| 回合状态 | extraState `slashUsedThisTurn` 先例 | 酒 `wineUsedThisTurn` 同构 |
| 牌堆 | `add(name, suit, numbers[], type, subType?, range?)`；兵粮寸断军争注释口径先例 | 新牌同构追加 |

## 官方口径（⚠️ 2026-09-05 口径事故 + 四源原文复核定案）

> **事故记录（F218 同形态，教训入档）**：立项时"WebSearch 多源交叉"实际验证停在**搜索摘要层**——摘要把花色点数拼错（铁索"♠11"这种真实扑克不存在的写法即拼接痕迹；酒"♥3"同源），批1"双源一致"复核同样是摘要互证（回声室）。**搜索摘要只是候选线索，摘要互证 ≠ 多源验证**。
> **四源原文层复核（2026-09-05，全部亲读原文非转述）**：[BWIKI·卡牌页 MediaWiki API（主源）](https://wiki.biligame.com/sgs/)、[B站专栏 cv667905·牌堆构成军争](https://www.bilibili.com/read/cv667905/)、[B站专栏 cv22299704·标准军争牌堆](https://www.bilibili.com/read/cv22299704/)、[gltjk·三国杀官方规则集 3.0](https://gltjk.com/sanguosha/rules/info/role.html)。四源独立、原文逐字一致、内部数学自洽（160/161=基本85+锦囊43+7+装备25/26）。
> **版本差异风险如实标注**：不同发行批次个别牌花色点数存在细微差异——批4 落码前属性杀仍逐张以 BWIKI 原文复核（**原文层**，不再引摘要）。

| 牌 | 张数 | 花色点数（四源定案） | 属性 | 修正记录 |
|---|---|---|---|---|
| 酒 | 5 | ♠3 ♠9 ♣3 ♣9 **♦9**（1红4黑） | basic | 立项误作 ♥3，批1 已落码随修正 |
| 火攻 | 3 | ♥2 **♥3** ♦Q（均红） | trick | 立项误作 ♥12，批2 已落码随修正 |
| 铁索连环 | 6 | **♠J ♠Q ♣10 ♣J ♣Q ♣K**（均黑） | trick | 立项误作 ♠5♠6♠11♣5♣10♣11，批3 按定案落码 |
| 藤甲 | 2 | **♠2 ♣2**（均黑） | equip/armor | 立项误作 ♣2♦2"一黑一红"，批3 按定案落码 |
| 火杀 | 5 | ♥4 ♥7 ♥10 ♦4 ♦5（均红） | basic/杀 fire | 批4 落码（BWIKI API wikitext 原文定案 2026-09-05，候选口径零修订） |
| 雷杀 | 9 | ♠4-8 ♣5-8（均黑） | basic/杀 thunder | 批4 落码（同上原文定案，候选口径零修订） |

**兵粮寸断口径差异（不回退）**：现有牌堆 3 张（♠10 ♣4 ♣5，2012 珍藏版口径注释在案）vs 军争主流口径 2 张（cv667905/cv22299704/gltjk 原文一致为 ♤10♧4）——保持现状，spec 不改已交付口径。

## What（四机制 + 一个范围决策）

### M1 酒（basic，批1）

- **语义①增益**：出牌阶段对自己使用 → 本回合下一张**杀**伤害 +1；**每回合限一次**（canUseCard 门 + extraState `wineUsedThisTurn`，回合边界清理同 slashUsedThisTurn 先例）
- **语义②濒死自救**：濒死状态对自己使用当作桃（回复 1 点）——askForPeachInDying 响应窗扩展接受酒，takeResponseCard 同轴
- **限一次轴互不干扰（2026-09-05 管家 review O-b 定案）**：濒死自救走桃语义独立轴，**不受**「每回合限一次」约束——限一次门仅作用于出牌阶段增益用法；同回合已增益过的角色濒死时仍可用最后一张酒自救
- 牌本身不进弃牌堆外流转：增益消费用后即弃（useCard 主卡守恒链既有管廊）

### M2 火攻（trick，批2）

- 出牌阶段对**任一其他角色**（无距离轴）使用 → 目标**展示一张手牌** → 使用者**可**弃一张同花色手牌 → 目标受 **1 点火焰伤害**（`element:'fire'`）
- 不弃/无同花色 → 无事发生，牌照常打出
- 边界：目标无手牌不可被火攻（canUseCard hasHand 校验）
- 交互：人类双窗（展示窗 + 使用者同花色弃牌窗），AI 双轴自动决策

### M3 铁索连环（trick，批3）

- 出牌阶段选 **1-2 名角色**（可含自己）→ 横置/重置切换（`Player.chained` 布尔）
- **传导**：连环状态角色受到**属性伤害**（fire/thunder）→ 其余全部连环角色受到**同来源、同渠道、同属性、同额**伤害 → 全体解除连环。**官方原文（BWIKI 铁索页 2026-09-05 亲读）**："处于'连环状态'的角色受到属性伤害后，会**逆时针依次**向其他横置角色传递该属性伤害并重置武将牌……伤害来源是导致本次传导的伤害的来源，传导起点是受到导致本次传导的伤害的角色"——佐证管家 001655 逐节点完整 damage 链观察（含濒死挂点），批3 落码引用
- **防递归**：传导伤害标记 derived，不再触发二次传导
- **装备用法不实现**（OQ2 推荐 v1 不做：装备区无 treasure 槽建模成本 > 收益，线上主流实现简化先例）

### M4 藤甲（equip/armor，批3）

- **普通杀**对佩戴者无效（resolveSlashSingleTarget 分支；**属性杀不免疫**——火杀/雷杀仍可指定）
- **南蛮入侵 / 万箭齐发**对佩戴者无效（AOE 双分支）
- 佩戴者受到的**火焰伤害 +1**（damage() 内防具轴，与八卦阵判定系并行不冲突——armor 槽唯一天然互斥）

### M5 属性杀（范围决策 OQ1，批4）

火杀 5 + 雷杀 9 入堆——`card.subType` 轴已预留（L545），入堆即自动获得对应 element；**推荐纳入**：藤甲（属性杀不免疫）/铁索（属性伤害传导）的完整交互面需要属性杀才可测可达，且实现成本近零（纯牌堆数据 + 既有轴）。

## Acceptance Criteria

- [x] AC-1: 酒出牌阶段对自己使用生效，本回合下一张杀伤害 +1；第二张酒同回合被拒（限一次轴）；回合推进后状态清理（批1 `98d7a8d`：wineUsedThisTurn/wineBonusPending 双轴分离——增益消费后同回合仍不得再出酒，官方限一次语义；15 用例红先绿后）
- [x] AC-2: 濒死时酒可作桃自救（回复 1），响应窗/伪造校验与桃同轴（批1 `98d7a8d`：仅濒死者本人可酒救——他人窗无 wine 轴+引擎权威双保险；不受限一次门，O-b 独立轴）
- [x] AC-3: 火攻全链——展示→同花色弃牌→`element:'fire'` 伤害落 DamageInfo；不弃/无同花色零伤害；无手牌目标被 canUseCard 拒（批2：15 用例红先绿后 10 红起；双窗=展示窗复用 chooseFromRevealed 通道+title 区分 / 弃牌窗 respondCard all+suits 轴；权威校验 takeResponseCard 两轴——异花色/伪造 id 零伤害不误耗真牌）
- [x] AC-4: 铁索横置/重置切换 + 属性伤害传导（同来源同属性）+ 传导后全体解除 + 传导不递归；普通伤害不传导（批3：15 用例红先绿后；传导 hook 挂 Game.damage() 尾部单点——`derived` 门防递归+originChained 扣血前快照（死亡起点传导不漏）+逐节点完整 damage 链含濒死挂点（管家 001655+BWIKI 官方原文双佐证）；resolve() 统一无懈窗自动继承）
- [x] AC-5: 藤甲三轴——普杀免疫 / 南蛮万箭免疫 / 火焰伤害+1；属性杀不免疫；与八卦阵互斥不共存（armor 槽唯一）（批3：resolveSlashSingleTarget 藤甲分支前置短路（零闪窗）+AOE 双分支免疫+damage() 内 `vineArmorBonus` 单点（火攻/火杀/传导 fire 全覆盖）+传导节点逐个独立+1；AI_ARMOR_VALUES 护栏抓漏→藤甲=7 入表）
- [x] AC-6: 牌堆统计守卫——新牌全量入堆断言更新（口径随批次推进：108→111→116→119→127→**141（批4火杀5+雷杀9）**），getDeckStats 同步（批4：六文件守卫+新用例同步 141/74/48/19）
- [x] AC-7: 全链零回归——既有闪电/乐不思蜀/兵粮判定系 + 杀/濒死系全量绿；四包 typecheck 零错（**F010 收官终验（批4 时点）**：全仓 **775 绿**（engine 498/server 165/client 112）+四包 typecheck 零错+build 过）

## Batches

- **批1（酒）✅ 已落地待审**（`98d7a8d`，author 2026-09-05）：M1 全语义 + AI 决策面（自救权重无桃才用酒/增益门=有杀且射程内有敌，priority 酒6>杀5）+ AC-1/2 + 牌堆 +5（116 张）；红先绿后 15 用例（wine.test.ts），全仓 724 绿+四包 typecheck 零错+build 过；坑记档：杀限一次门拒同回合第二杀（消耗语义测试需连弩夹具）、askForPeach card 判空前置。**⚠️ 口径修正**：酒 ♥3 → ♦9（2026-09-05 四源原文复核，机制面零影响，牌堆数据+口径断言随修正 commit）
- **批2（火攻）✅ 已落地待审**（author 2026-09-05）：M2 全链 + 双交互窗（展示窗复用 chooseFromRevealed+title / 弃牌窗 respondCard all+suits，三 provider 通道全通——SocketResponseProvider 通用路径零改动）+ AI 双轴（Auto/Offline 两通道 suits 分支同策略）+ AC-3 + 牌堆 +3（119 张）；红先绿后 15 用例（fireattack.test.ts，10 红起），全仓 739 绿（engine 462/server 165/client 112）+ 四包 typecheck 零错 + build 过；坑记档：全链守恒断言须避开奸雄目标（曹操 damageAfter 主卡认领轴会让 fa1 直入其手牌，引擎正确行为——测试夹具换孙权）；火攻 3 张均红，同花色弃牌窗天然高命中。**⚠️ 口径修正**：火攻 ♥12 → ♥3（同上四源复核，机制面零影响，数据+断言随修正 commit）
- **批3（铁索+藤甲）✅ 已落地待审**（author 2026-09-05）：M3 传导 hook 挂 Game.damage() 尾部单点（闪电 thunder/火攻 fire 天然覆盖；derived 单次广播防递归；originChained 扣血前快照保死亡起点传导）+ M4 藤甲三轴（resolveSlashSingleTarget 前置短路零闪窗 / AOE 双分支免疫 / damage() vineArmorBonus 单点逐节点独立生效）+ 铁索 resolve（toggle+cardEffect chained 事件，无懈窗/O1 主卡管廊自动继承）+ AI（decideIronChainTargets 只横未横置敌人≤2 最弱优先/priority 3/cardValue 3/藤甲防具值 7——AI_ARMOR_VALUES 护栏抓漏入表）+ client（tiesuo 1-2 目标多选白名单/PlayerSeat 🔗连环 badge/isChained wire 透传）+ AC-4/5/6 + 牌堆 +8（127 张）；红先绿后 23 用例（ironchain 15+vinearmor 9 交叉，19 红起），全仓 **762 绿**（engine 485/server 165/client 112）+ 四包 typecheck 零错 + build 过；坑记档：AC-6 断言推进 3 处随批次（批1/批2 口径行同步）+ BWIKI 铁索牌面原文含**重铸轴**（v1 不做，OQ4 留档）。**口径前置复核 ✅（四源原文定案）**：铁索 ♠J♠Q♣10♣J♣Q♣K、藤甲 ♠2♣2（均黑）
- **批3 review 修复 ✅（管家 001696 B1/B2，author 2026-09-05）**：青釭剑×藤甲交互缺失两处——B1 藤甲普杀免疫分支补 `!hasQinggang` 排除（与八卦阵分支同构，官方 FAQ「藤甲三轴对青釭剑杀全不发动」）；B2 Game.damage 藤甲+1 补来源压制（非 derived + cardName==='杀' + 来源持青釭剑三条件——传导伤害独立新结算不受压制、火攻/AOE 照常 +1）。红先绿后 3 用例（vinearmor.test.ts 青釭剑×藤甲 describe，3 红起），全仓 **765 绿**（engine 488/server 165/client 112）+ 四包 typecheck 零错 + build 过
- **批4（属性杀）✅ 已落地待审**（author 2026-09-05，**F010 收官批**）：M5 火杀5/雷杀9 入堆（**141 张**；BWIKI API wikitext 原文定案——`|花色=♥️4，7，10♦️4，5` / `|花色=♠️4，5，6，7，8♣️5，6，7，8`，cv22299704/cv667905 原文交叉一致，spec 候选口径零修订）+ **引擎零改动**（subType→element 轴/藤甲属性杀不免疫/传导 hook 批2/3 已预留，批4 用**真实牌堆卡**验证全链）+ 雷杀×铁索传导（thunder 元素传导行为证明）+ 酒+火杀×藤甲=3 伤（酒增益+1 与藤甲火轴+1 双轴独立叠加）+ **O-3 普查落码**（青釭剑×藤甲×属性杀矩阵真实卡复核——普杀免疫无视/火杀+1 压制/雷杀不免疫）+ AC-6 收口 + AC-7 终验；红先绿后 10 用例（elementalslash.test.ts，9 红起），全仓 **775 绿**（engine 498/server 165/client 112）+四包 typecheck 零错+build 过；坑记：deckSlash 取牌须带 subType 轴（♦5/♣5-8 与标准杀点数重叠，find 不带轴取到先入堆的标准杀）+ `suit:number` 字符串字典序坑（'10'<'4'）+ O-3 普杀用例首写把 B1 语义写反（青釭剑在装备时普杀×藤甲=免疫无视，非免疫照旧）

## Risk

| 风险 | 对策 |
|---|---|
| 传导递归（A 连 B 连 C 连 A 环） | 传导伤害单次广播语义：触发即全体（含环）结算后全体重置，derived 标记不二次触发 |
| 酒状态清理时序 | extraState 回合边界清理（slashUsedThisTurn 同构先例）；跨回合残留即测试拦截 |
| 火攻人类双窗 provider 时序 | 单发事件监听先于触发注册（E2E 三教训在案）；AI 轴先行验证全链 |
| 藤甲与既有防具面 | armor 槽唯一互斥（装备唯一性既有语义）；八卦阵路径零改动 |
| 铁索 × 闪电交互 | 闪电 thunder 已走正规 damage 链（V2-D）——传导 hook 挂 damage() 内自然覆盖，既有 274 判定用例回归面 |
| 新防具×既有防具/武器交互面（批3 review O-3 根因：青釭剑×藤甲两处缺失同源） | 批4 落码时补「青釭剑×新防具」普查矩阵用例（八卦阵先例 effects.test L256-270）；后续新防具分支对照既有防具同构自检 |
| 口径版本差异 | 批3/批4 复核已完成（BWIKI API wikitext **原文层**定案，见官方口径节）；后续新牌沿用原文层流程（API 直拉/页面亲读，禁用搜索摘要转述）；冲突即 spec 修订再落码 |

## Open Questions

- **OQ1 属性杀纳入与否**：推荐**纳入批4**（理由见 M5）——管家审点，operator 无需再拍（属性杀是军争牌堆原生构成，非新方向）
- **OQ2 铁索装备用法**：推荐 v1 不做（treasure 槽建模成本），留档 v2
- **OQ3 酒状态挂点**：推荐 extraState（与 slashUsedThisTurn 单源同域），不做 Player 字段
- **OQ4 铁索重铸轴（批3 落码时发现）**：BWIKI 铁索牌面原文含「重铸：出牌阶段将此牌置入弃牌堆并摸一张牌」——spec M3 立项时未列。**推荐 v1 不做**（独立小机制，与传导主轴正交；补做需出牌阶段特殊动作轴+AI 决策面，收益=铁索手感优化），留档 v2 随批4 或独立小批消化

## Sources

- [BWIKI：铁索连环/藤甲/酒/火攻卡牌页](https://wiki.biligame.com/sgs/)（MediaWiki API wikitext 原文直拉，主源）
- [B站专栏：三国杀牌堆构成（军争）](https://www.bilibili.com/read/cv667905/)（原文亲读；立项引用源——其原文口径本正确，错在摘要层转述）
- [B站专栏：标准军争牌堆都有哪些牌](https://www.bilibili.com/read/cv22299704/)（原文亲读）
- [gltjk：三国杀官方规则集 3.0](https://gltjk.com/sanguosha/rules/info/role.html)（原文亲读）
- [萌娘百科：三国杀/牌堆结构](https://zh.moegirl.org.cn/zh-cn/%E4%B8%89%E5%9B%BD%E6%9D%80/%E7%89%8C%E5%A0%86%E7%BB%93%E6%9E%84)（立项引用，未做原文层复核）
