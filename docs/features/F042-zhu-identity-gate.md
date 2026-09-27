---
feature_ids: [F042]
related_features: [F039, F008]
topics: [heroes, engine, zhu, identity-gate]
doc_kind: spec
created: 2026-09-27
---

# F042: 主公技身份门——zhu 技池级 gate(F039 OQ5 v2 另批兑现)

> Status: **批1 终审放行·批1 收官**(2026-09-27)｜ Owner: @宪宪_研发 ｜ 立项: co-creator 000571「继续下一步开发」+ F039 定案#8/OQ5「池级主公身份门=v2 另批」
> **终审**: reviewer @宪宪_review(glm_5.3) 2026-09-27 **放行,零修单,两条注记**(实现 `35d9abf`)。核验矩阵:谓词亲证 fail-closed 方向正确/调用点全景 grep 恰 5 处全传零遗漏/缺省零扰动钉守护在案/phase 双门禁教训对照判别准确/颂威轴分离双向突变确证/reviewer 独立复跑 M1 突变恰 5 红逐位一致+全仓 1392 绿(engine 807/server 252/client 333)亲验。
> **OQ-B 终定**: 挂点方案 **X' 成立**(单点收门合 P4;Y 六挂点分散批2 扩展漏改风险更高)。附注(知悉级不要求改):未来 canTrigger 调用点继续增殖时,可评估 game 从可选参转构造期注入;批1 务实解成立,批2 仅扩 mode 条件不动结构。
> 批1 交付: 谓词+canTrigger 可选第4参(X')+Game 两调用点+server 三手动通道传参+doSongweiWindow 轴+黄天偏差收敛钉;钉族 12(负向 8 先红/正向 4 放行侧)+三突变确证(M1 谓词禁用→五钉红/M2 身份反转→主公钉红/M3 颂威轴禁用→颂威钉红);engine 807+server 252 全绿,四包 typecheck 零错

## Why

- **F039 定案#8 明示欠账**:主公技身份门(isLord 消费)v1 不做,颂威同池现状(任何模式曹丕在场即可发动),池级门=v2 另批入 OQ(OQ5)
- **实勘修正 F039 漏列**:F039 OQ5/定案#8 只列「护驾/救援/黄天/颂威」四技——实勘 2026-09-27,池内 zhu 技实为**五个**,漏列**激将**(刘备,`standardHeroes.ts:31-38`,type:'zhu' + cardUsed trigger + askFactionPlay effect)。五技全不消费 isLord/identity,任何模式任何身份可发动
- **潜伏语义偏差顺带收敛**:黄天 giveCard effect 收牌人硬编码 `getPlayersByIdentity('lord')[0]`(`SkillResolver.ts:694`)而非技主——张角以非主公身份发动黄天,牌会飞给身份主公(语义偏差)。**实现批实勘修正**:该偏差在「完整手动链路」现状不可达(黄天手动通道死技拦截,见下方新发现),仅 resolve 直调可达;收敛改动照做(防御纵深:消灭「牌飞给 lord」的指向错误),giveCard 为黄天专属 effect,收敛零外溢。**终审注记#1 修正**:收敛后 splice+push 同一玩家=恒等操作——giveCard 的交牌人轴(源手牌消费+交牌询问)从来缺失,死技修复须整体重写,详见新发现节

## 机制面盘点(侦察实证 2026-09-27)

### 五 zhu 技驱动面三类

| 技 | 武将 | trigger | 驱动路径 | 门禁落点 |
|----|------|---------|---------|---------|
| 激将 | 刘备 | cardUsed(杀) | 事件路由自动(triggerSkills :2065→canTrigger→resolve) | canTrigger 层 |
| 护驾 | 曹操 | cardUsed(闪) | 事件路由自动(同上) | canTrigger 层 |
| 救援 | 孙权 | healAfter(桃) | 事件路由自动(同上,在线触发链注释 :2042-2043 明示) | canTrigger 层 |
| 黄天 | 张角 | phaseStart:play | **仅手动通道**(phase 双门禁 :2051 只放行 passive/locked,事件路由不可达;手动通道 GameRoom:358/OfflineGameMode:293/OfflineAIPlayer:127 以 canTrigger 做 trigger 匹配校验) | canTrigger 层(手动通道复用同点) |
| 颂威 | 曹丕 | 零 trigger | performJudge 显式驱动(doSongweiWindow :1812,门禁五轴 :1813-1821,**不经 canTrigger**) | doSongweiWindow 单独加轴 |

### 门禁谓词承载面实勘

- `canTrigger(skillId, event, holderId?)`(`SkillResolver.ts:95`)**无 game 引用**,拿不到 mode/identity——单点收门需加可选第 4 参
- F039 定案#8 的「zhu 技在 triggerSkills 被手动技门禁跳过 :1931-1934」实为 phase 事件双门禁(:2051,闭月批)——仅拦 phase 事件面,不拦 cardUsed/healAfter 自动链(激将/护驾/救援现状可达的根因)
- phase 双门禁不能收 canTrigger 的既有教训(:2040-2043,server offline.test 制衡 2 红实证)与 zhu 门**不冲突**:zhu 门恰好要自动+手动全拦,语义对齐;且仅命中 `def.type==='zhu'`,存量测试直调 canTrigger(无 game 参)零扰动
- identity==='lord' 既有消费:回合序(Game:189)/脱敏(:259)/主公+1 maxHp(:267)/奖惩(:274, :1435)/胜负(:1979+)/黄天 giveCard(SkillResolver:694)/`factionCompare:lord` 条件谓词(SkillResolver:970,evaluateCondition 库非 zhu 链)

### 1v1/kof 语义引擎现状(推翻 OQ5 隐含前提)

- **引擎不存在「无 lord 模式」**:F008 定案让 1v1/kof 共用 `IDENTITY_1V1=['lord','rebel']`(Game:24,:180-186)——1v1 seat0 恒有 lord 身份标签,handoff note 的「禁用 vs 恒可发动」二选一前提不成立
- **身份特权仅身份场的池内先例已在位**:主公 +1 maxHp 显式排除 1v1/kof(Game:264-269,F008「两方对抗无身份加成」)——zhu 技门与主公加血同属「身份特权」语义家族,同构先例强支撑 1v1/kof 禁用立场

## 官方口径(gate 纪律)

- **批1(身份局内门)官方语义零争议**:「主公技」=主公身份限定技,operator 历次贴文(F039 定案#4 颂威贴文带「主公技」标签)即一手锚,不需要新 gate
- **批2(1v1/kof 语义)照 F039 纪律 gate 前不落死**:官方 1v1/KOF 规则中主公技效力(通行口径=无效,因主公技发动条件「你是主公」在两方对抗中不成立)待 operator 贴文/一手页双源确认。摘要级候选仅作预警,不作 AC 依据(F218 纪律)

## 实现批新发现(2026-09-27,红相实证,另批申报;终审注记#1 已并入)

**黄天手动通道死技断层(family 级既有缺陷,非本批引入)**:黄天 `filter={sourceFaction:'qun', notSelf:true}` 由 matchFilter 消费 `event.data`,而三手动通道 useSkill event 构造(GameRoom:351-357/OfflineGameMode:286-292/OfflineAIPlayer:120-126)只含 `{phase,targetIds,cardIds}`——`sourceFaction`/`source`/`target` 缺失 → canTrigger 恒 false,**主公亦然**(红相 AC-2 主公张角钉实现前即红实证)。即黄天现状在全部链路不可发动:事件路由被 phase 双门禁拦(:2051),手动通道被自身 filter 拦。事件路由断层(engine phaseStart event 亦无 sourceFaction)同根。spec 侦察面「手动通道以 canTrigger 做 trigger 匹配校验」结论如实修正为「校验存在但恒 false」。reviewer 立场:**建议立项**(主公张角黄天全链路不可发动=玩家可感知功能缺失,主公技是身份局核心体验面);本批钉族用 filter 满足形态隔离门禁轴(单测 canTrigger 谓词本身),不受该断层假绿污染

**终审注记#1(giveCard 交牌人轴缺失——比「收牌人硬编码」更深一层,reviewer 实勘)**:giveCard case 里**交牌人轴(源手牌消费+交牌询问)从来不存在**——candidates 全程取 `player.hand`(resolve 的 player=张角本人),收敛后 splice+push 同一玩家=**恒等操作**(牌从张角手里出来又回张角手里),实际效果仅剩 skillTriggered 事件广播。官方黄天语义=「**其他群势力角色**将牌交给张角」,交牌人应为别的群角色而非张角自取。因此:①本批 AC-3 钉语义=「牌不飞给 lord」**不变量钉**(reviewer 裁定钉设计合格,死技重写后依然守护正确方向,保留);②**死技修复时 giveCard 必须整体重写**(交牌人双玩家 hand 轴+交牌询问交互模型——谁交牌/交什么牌的选择权),**不是**「补 event 构造后即正确」——另批猫勿以为收牌侧已就绪只欠 event 构造

## 定案

1. **门禁谓词** = `mode ∈ {identity-5, identity-8} && holder.identity !== 'lord'` → zhu 技禁用(批1)。谓词消费**游戏身份**(identity)而非武将 isLord 标记——曹操以反贼身份在场,护驾无效(官方语义);武将 isLord 仅武将牌可选标记,不参与门禁
2. **挂点方案 X'(主推)**:canTrigger 加可选第 4 参 `game?`——谓词内部 `if (game && def.type==='zhu' && <身份门未过>) return false`;game 缺省零扰动(存量测试直调兼容)。engine 两处传 this(Game:490 雷击链/zhu 零交集自动覆盖、:2065 triggerSkills),server 手动通道三处传 game 实例;颂威 doSongweiWindow 单独加同谓词一行(不经 canTrigger)。备选方案 Y:Game 公共只读谓词 + 六挂点逐点调用(零签名变更,六处分散,P4 弱于 X')——review 定夺
3. **批切分**:批1=身份局门(五技全覆盖+黄天偏差收敛钉,红先绿后可即刻开工);批2=1v1/kof 语义(谓词 mode 条件一行扩+钉族,待官方口径 gate)。批2 若 operator 拍「恒可发动」仅改谓词 mode 条件,返工面一行
4. **client 零 diff**:非主公点 zhu 技按钮经 canTrigger 安全拒(据守批「误点 useSkill 经 canTrigger(!def.trigger)=false 安全拒」同款);按钮 affordance 隐藏攒 client 面批
5. **AI 零 diff**:门禁收 canTrigger 层,AI 手动通道(OfflineAIPlayer:127)同被拦;AI 主动发动 zhu 技策略维持 F034 保守先例不变

## What(批切分)

- **批1 身份局门**:谓词+canTrigger 加参+颂威窗轴+server 三调用点传参;钉族:激将/护驾/救援/黄天/颂威各 1+ 非主公禁用/主公放行双轴 + 黄天偏差收敛钉(非主公张角发动黄天→牌不再飞给 lord)+1v1/kof 现状维持回归钉(批2 前行为不变)
- **批2 1v1/kof**:官方口径 gate 后谓词 mode 条件扩展+禁用钉族

## Acceptance Criteria

- [x] AC-1(批1): identity-5/8 中非主公身份玩家五 zhu 技全禁——激将/护驾(cardUsed)/救援(healAfter)事件路由零触发、黄天手动通道 useSkill 安全拒、颂威窗零弹(五 canTrigger 钉+颂威零窗钉,filter 满足形态隔离门禁轴)
- [x] AC-2(批1): 主公身份玩家五技行为与现状逐字节一致(门禁只拦非主公,零回归面)(主公激将/黄天 canTrigger 放行钉+f039-songwei 现有全套主公位守护,server 252 存量绿实证)
- [x] AC-3(批1): 黄天偏差收敛钉——非主公张角发动黄天被拒后,giveCard 的 lord 引用仅在张角=主公局可达,收牌人=张角本人(收敛实做:giveCard 收牌人=技主;偏差完整链路现状不可达见新发现节)
- [x] AC-4(批1): 1v1/kof 现状维持钉(批2 前行为不变,防批1 误伤)
- [ ] AC-5(批2): 1v1/kof zhu 技语义按官方口径 gate 后落死实现(禁用立场=谓词 mode 条件扩+五技禁用钉)
- [x] AC-6: 名册/护栏测试不回退,全仓绿+四包 typecheck 零错(engine 807=795 存量+12 新钉/server 252/四包 tsc 零错)

## Dependencies

- F039 定案#8/OQ5(欠账来源,已收官)
- F008 1v1/kof 身份表与主公不加血先例(已交付)

## Risk

- canTrigger 加参扰动 server 手动通道三调用点——可选参缺省零扰动,改动面=传参五行
- 黄天手动通道 useSkill 资格校验链与门禁协同(server 侧 useSkill 分支是否有二次校验面)——实现批首项侦察
- 批2 定案返工——仅谓词 mode 条件一行,可控
- 激将/护驾 effect 层 askFactionPlay 候选集(filter :666-671)不含身份轴——门禁收 canTrigger 层后 effect 层零改动,但若 review 认为应双层防御需补议

## Open Questions

- OQ-A: 批2 1v1/kof zhu 技语义(禁用 vs 恒可发动)——官方口径双源 gate 后定案,推荐立场=禁用(F008 主公加血同构)
- OQ-B: 挂点方案 X'(canTrigger 加参)vs Y(公共谓词+六挂点)——spec 推荐X',review 终定
- OQ-C: 主公身份玩家的武将选择合法性(主公是否必须选 isLord 武将)——不在本批 scope,现状引擎不校验;若 operator 提出另行立项
