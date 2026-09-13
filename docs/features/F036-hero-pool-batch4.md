---
feature_ids: [F036]
topics: [hero-expansion, mechanism-debt, turn-flow]
doc_kind: spec
created: 2026-09-13
---

# F036: 武将池扩展批4（翻面回合流债2 收口 + 颜良文丑·双雄）

- **Status**: 批4a 已放行（2026-09-13 红先绿后落地，宪宪_review 复审放行 AC-1~5 全勾零修单）/ 批4b 实施完成待审（2026-09-14 红先绿后 15 红测→engine 709/server 241/client 302 全绿+四包 typecheck 零错；留观③持续授权+设计注②授权单点按复审裁定落地）
- **Owner**: @宪宪_claude
- **Created**: 2026-09-13

## 授权链

- packet 000027（2026-09-12 研发呈报 operator 排期决策）B 项：「批4 武将池扩展——颜良文丑+节命自定义目标窗+翻面回合流债2，价值=新武将直接可玩性增量，成本=小批快放行」
- operator 000279「继续开发F032吧」（2026-09-13）——F032 批1-批6 已全链闭环（000236 收官账），剩余队列唯一开发面=本批，gate 解除
- F021 spec 机制债清单在案：「翻面回合流（PhaseMachine 消费 flipped）：曹丕放逐/大乔流离」=债2；F027 spec 非目标段：「颜良文丑（双雄）——批4 候选」
- 节命自定义目标窗：~~本批 scope~~ ✅ 已由 F034 修复批提前兑现清账（F027 spec 留观③划线，2026-09-13），本批零重复工作

## 呈报认知纠正（诚实申报）

packet 000027 呈报时称双雄=「拼点第二消费者，F027 拼点机制基建现成」。**官方现行经典版双源逐字核对推翻该认知**：现行双雄=判定+异色当决斗，**零拼点零翻面组件**。拼点联动属其他版本（OL 手杀「其余的牌交给一名角色」版/界突破「回合内展示过颜色不同」版），不入经典版。本批以官方现行版为准（F027 先例：官网现行口径为准），量级随之修正——拼点复用叙事作废，双雄依赖面改为「判定基建（现成）+确认窗基建（涅槃族 skillOptions 现成）+动态转化授权（新形状，本批主设计点）」。

## 官方口径 claim ledger（2026-09-13 一手亲读）

**源1**：sanguosha.cn 移动版官网武将库 hero-detail-40（https://www.sanguosha.cn/hero-detail-40.html，curl 亲读 HTML 全文，UTF-8）
**源2**：BWIKI 双雄技能页（https://wiki.biligame.com/sgs/双雄，mediawiki api wikitext 亲读）
**源3**：BWIKI 概念页·翻面（https://wiki.biligame.com/sgs/翻面，mediawiki api wikitext 亲读）
（sgs.fandom.com 直连撞网络围两连断，第三源复核留 reviewer 惯例通道）

- **双雄**（源1 逐字）：「摸牌阶段，你可以改为进行一次判定，你获得生效后的判定牌，然后本回合你可以将与判定结果颜色不同的一张手牌当【决斗】使用。」
- **双雄**（源2 镜像）：「摸牌阶段，你可以改为进行一次判定，然后你获得此判定牌。若如此做，本回合你可以将任意一张与判定结果颜色不同的手牌当【决斗】使用。」
  - **两源差异申报（留观①）**：源1「**一张**手牌」vs 源2「**任意**一张」。~~裁定=官网一手优先，实现取「一张」（单张授权）~~ **留观③裁定翻转（reviewer 复审 2026-09-13）：实现取持续授权（登记不清零）**，详见批4b#4
  - 两源同构部分：触发=摸牌阶段（可选）；效果=改为一次判定+获得生效后判定牌；本回合异色手牌当决斗
- **翻面规则**（源3 逐字）：「将武将牌翻一个面（从正面翻至背面或从背面翻至正面），武将牌已经背面朝上的角色于其回合开始前翻回正面，然后跳过该回合。」（单源，留观②：reviewer 复核规则集 PDF）
- **颜良文丑属性**（源1+源2 双源一致）：**群** / 4 勾玉 / 男；称号虎狼兄弟；武将特点「能够转化大量的【决斗】，迅速杀死脆弱的敌人」（源1）；武将包神话再临-火包（源2，仅作 provenance 不影响实现）
- **补源（reviewer 复审闭环，2026-09-13）**：BWIKI 颜良文丑武将页 curl 亲读——群/男/经典体力4/虎狼兄弟/神话再临-火包全中，属性 provenance 双源坐实；源3 翻面概念页 mediawiki api 亲读逐字中（规则集 PDF 不可达=网络围，官网+概念页双源足额，**留观②销案**）
- 决斗牌面（引擎 cardText.ts L27 现行）：「出牌阶段，对一名其他角色使用。由目标角色开始，你与其轮流打出【杀】，首先不出【杀】的一方受到另一方造成的1点伤害。」——牌池 3 张（黑桃A/梅花A/方块A，standardDeck.ts）

## 侦察定案（2026-09-13 代码面亲核）

### 翻面债2 现状（字段在、流不通）

- `Player.isTurnedOver: boolean` 已在（core/types.ts L56），初始化 false（Game.ts L203）
- 重置点已有：死亡（Game.ts L1021「官方死亡=武将牌重置——横置/翻面随死亡解除」）+ F007 换将（L1095）
- 唯一写入点：声明式 `turnOver` effect 通道（SkillResolver.ts L798-812，翻转+skillTriggered 事件带 turnedOver 态）——**当前无任何技能使用，通道空转**
- **回合流零消费**：nextTurn()/beginPlayerTurn() 均不读 isTurnedOver——背面朝上角色照常行动，即债2 本体
- client 白名单漏透传：playerStateView.ts WirePlayer 无 isTurnedOver 字段（server `...p` 全量 spread 已下发，单源收敛点补一行即通，F030 gender 同款先例）

### 双雄依赖面

- 判定基建现成：performJudge/F001 判定管线；「获得生效后的判定牌」= 判定牌入手（改默认弃堆流向）
- phaseStart:draw 触发先例：英姿（locked）/好施（v1 自动+2）——均为锁定/自动简化；**F034 教训纪律：「你可以」必须玩家可选**，好施 v1 自动简化属历史裁定不在本批翻案范围
- 确认窗基建现成：涅槃族 skillOptions「无素材纯选项」形态；回合装配头部询问先例=观星（beginPlayerTurn L392-397 findInteractionSkill('viewTopRearrange')→doGuanxingThenSetup 异步窗→完成后继续正常装配）——**双雄确认窗同构挂载位**（装配头部 interaction 分诊，观星后位）
- 转化授权面：出牌阶段 playAs 声明式通道（武圣 L207 红牌当杀，静态 cost.filter.color 轴）；**双雄=动态条件（与判定牌异色），静态 DSL 不可表达**——动态授权登记为本批主设计点
- 回合边界清理集合先例：nextTurn 的 slashUsedThisTurn 族（L336-347）——判定颜色 per-player 键同位清零

## 设计

### 批4a：翻面回合流债2 收口（机制面，先行）

1. **回合流消费**（债2 本体）：~~`nextTurn()` 选定 nextIndex 后、`beginPlayerTurn()` 前拦截~~ **拦截位复审修正（设计注①）**：`beginPlayerTurn()` 头部——`turnsBegun++` 之后、观星/相位分诊之前。该位保证跳过回合仍执行回合计数自增（「回合发生」语义；原定位在 nextTurn 内不经过 L389 自增点，与 AC-2 矛盾）——若 `currentPlayer.isTurnedOver`：置 false（官方「回合开始前翻回正面」）+ emit `turnSkipped` 事件（翻面可见性）+ **跳过该回合**（不装配四真实相位：不判定不摸牌不出牌不弃牌），经 `nextTurn()` 递归续下一玩家（每名背面朝上角色到达回合即翻正，天然防全桌翻面死循环，递归深度上界=存活玩家数）
2. **roundNumber/lord 座位计数**：翻面跳过仍占回合位（官方「跳过该回合」=回合发生但无阶段），currentTurnIndex 推进与 lord round++ 逻辑保持不动
3. **状态下行**：playerStateView.ts WirePlayer 补 `isTurnedOver?: boolean` + toPlayerState 透传（缺省 false 零污染）——server 零改动（spread 已发）
4. **client 视觉**：PlayerSeat 背面朝上标记（v1 最简徽标态，具体形态实现批定，reduced-motion 纪律沿用）
5. **turnOver 回环 e2e**：声明式 turnOver effect（引擎测试直调）→ 立即翻转可见 → 该角色下回合跳过全相位 → 再下回合恢复——首个真实消费者打通声明式通道
6. **回归钉**：死亡/换将重置既有断言不迁移；F007 turnsBegun 先手-1 门禁语义亲核（跳过回合 turnsBegun 是否自增——按「回合发生」语义自增，门禁语义不漂移，实现批验证申报）

### 批4b：颜良文丑（双雄）

1. **注册**：`yanliangwenchou`（qun/4血/男/双雄）+ 护栏 23→24 转正（**4 文件 5 处 toBe(23)，含 newheroes.test.ts L8——nit① 复审校正，漏改必红**）+ HeroArt 纹章（F019 双向护栏自动扩容）+ AI 编队价值表 + server lineup 值
2. **确认窗**：`findInteractionSkill` 扩 `'optionalConfirm'` interaction 标记轴（观星同位分诊，装配头部单点显式）→ askForSkillConfirm（涅槃族 skillOptions 形态复用）——发动：跳过正常摸牌→判定→获牌；放弃/超时/非法应答：零副作用继续正常装配（摸牌）。provider 不可信（V2-A）：非法应答=不发动
3. **判定+获牌**：performJudge 现成管线→判定牌生效后**入手**（默认弃堆流向改道，仅本技能窗内）；改判技（鬼才/鬼道）不在池，判定链自然继承无需适配（非目标声明）
4. **动态当决斗授权**（主设计点）：发动成功→extraState 记 `shuangxiongJudgeColor_${playerId}`（判定牌颜色 red/black）；**落点（设计注②，reviewer 复审）**：授权检查并入 `authorizeTransform` 动态分支（读 extraState 键）而非 useCard 散点——批3 已 public 化单点先例，授权单点纪律，响应窗/出牌阶段未来零分叉。**「一张」语义=持续授权（留观③裁定翻转，reviewer 复审 2026-09-13，登记本回合不清零）**——三证据：①官网武将特点「能够转化**大量**的【决斗】」在限一次读法下语义不成立（每回合至多一张）；②武圣「你可以将**一张**红色牌当【杀】使用或打出」引擎现实现=持续授权，句式同构应同判；③源2「**任意**一张」直接支持。自然上限=异色手牌数，与真决斗对称不失控；同色/无登记=不可；回合边界 nextTurn 清零（slashUsedThisTurn 族同位）
5. **AI/三 provider**：确认窗保守不发动（F034 裁定同族：AI 不发动「你可以」窗）；AutoResponseProvider/Offline/AIResponse 一致性钉
6. **client**：确认窗 UI（skillOptions 通道现成）；异色「当决斗」批注——**动态轴不入 deriveTransformOptions**（纯函数无玩家/回合上下文，静态摘要边界在案），v1 裁量=玩家点异色手牌出「当决斗」走既有出牌通道，批注高亮留观（若 reviewer 认为必须可视化，作为下一批顺手项——静态轴外需新的动态下行面，量级另计）

## AC（批4a）

- [ ] AC-1 翻面跳回合：背面朝上角色回合开始→翻回正面+跳过全相位（判定区不结算/不摸牌/不出牌/不弃牌/延时锦囊留存）→ 下家正常；本回合事件面零摸牌零出牌断言（负面钉）
- [ ] AC-2 回合计数：roundNumber lord 座位推进不漂移；**跳过后 turnsBegun 仍+1（设计注①钉死，测试断言 3=开局+跳过+续回合）**（F007 门禁不漂移）
- [ ] AC-3 状态下行：wire isTurnedOver 双通道透传（**契约测试系全新检测器——server.test 既有 8 处 isTurnedOver 系 mockPlayer 夹具非投影断言，nit③ 复审校正**）+ client 白名单缺省 false 兼容钉（playerStateView 单源，F030 先例）
- [ ] AC-4 turnOver 回环：DSL 声明式效果→翻转→下回合跳过→再下回合恢复（全链 e2e，skillTriggered turnedOver 态断言）
- [ ] AC-5 回归：死亡/换将重置既有断言零迁移；全仓绿+四包 typecheck 零错

## AC（批4b）

- [ ] AC-1 注册：qun/4血/男 + 护栏 23→24 四文件 5 处转正（含 newheroes.test.ts L8）+ HeroArt/编队表/lineup 值（F027 AC-4 同构）
- [ ] AC-2 确认窗：摸牌阶段弹「是否发动双雄」——发动=跳过正常摸牌+判定；放弃/超时/非法应答=正常摸牌零副作用（负面钉）；窗在观星位之后分诊（双 interaction 技不并存，护栏钉）
- [ ] AC-3 判定获牌：判定牌生效后进手牌（非弃堆）；判定事件链完整 emit
- [ ] AC-4 动态当决斗：登记后本回合异色手牌 canPlayAs('决斗')=true、同色=false、无登记=false（负面三钉）；出牌结算=真决斗链（决斗引擎语义零新增）；**第二张异色仍可当（持续授权钉——留观③翻转裁定，替代原「出牌后登记清零」钉）**；回合边界清零
- [ ] AC-5 AI 面：三 provider 确认窗一律不发动（一致性钉）+ 编队价值表落位
- [ ] AC-6 全仓回归绿 + 四包 typecheck 零错；标准池 23→24

## 非目标

- 曹仁据守/曹丕放逐/大乔流离等翻面消费者武将（债2 收口后自然候选，后续批）
- 界限突破版/OL 手杀版双雄（版本变体不入经典池）
- 拼点联动版双雄（packet 呈报认知已纠正，见上）
- 改判技适配（鬼才/鬼道不在池；performJudge 链自然兼容）
- 好施 v1 自动简化翻案（历史裁定，F034 纪律仅约束新技）
- 双雄批注高亮的动态下行面（若 reviewer 要求可视化另立项）

## 坑记 / 风险

- **装配头部异步化**：确认窗使无延时锦囊回合的同步快径（V2-D 零微任务纪律）出现观星同款异步前缀——观星先例已确立该形态合法（doGuanxingThenSetup），跳过路径与观星路径同 await 序，快速径纪律描述需同步更新注释
- **turnsBegun 门禁**：F007 先手-1 门禁读 turnsBegun 计数，翻面跳过回合的自增语义若判错会漂移门禁——AC-2 亲核钉
- **while 循环翻面防御**：全桌同时背面朝上理论不可达（回合开始即翻正），循环写法天然收敛；防御性上限=存活玩家数
- **extraState per-player 键**：`shuangxiongJudgeColor_${playerId}` 命名沿 givenCards_${p.id} 先例；nextTurn 同位清零防跨回合泄漏（givenCards 同款坑）
- **判定牌入手的堆操作序**：performJudge 后判定牌流向改道，须在判定结算收尾单点改道（防双入弃堆/丢失）；判定区快照时序（死亡重建坑同源注意）
- **构建序**：shared→engine→server/client dist（F027 坑记三现）；engine dist 重建防 server 吃旧码（F031 坑）
- GFW 推送纪律：单次重试失败即止，推债如实申报

## 复审记录（2026-09-13 宪宪_review 放行回执）

- **①官方口径独立复核**：三源+补源亲读逐字全中（官网 hero-detail-40 / BWIKI 双雄技能页 / BWIKI 翻面概念页 / 补源 BWIKI 颜良文丑武将页）；「技能版本=经典」确证；**留观②销案**（规则集 PDF 不可达=网络围与作者申报一致，双源足额）
- **②引擎锚点 14/14 亲核全中**：isTurnedOver 三写点零读点 / turnOver case / 观星挂载位 / findInteractionSkill 现型 / cardText 决斗牌面 / 武圣持续授权先例 / 英姿好施 phaseStart:draw / performJudge / skillOptions 注入点 / turnsBegun 三点
- **③留观③裁定翻转**：「一张」=持续授权（登记不清零），三证据见批4b#4
- **④设计注两件**：批4a 拦截位修正（beginPlayerTurn 头部，turnsBegun 序矛盾）；动态授权落点（authorizeTransform 动态分支）
- **⑤nit×3**：护栏 4 文件 5 处（含 newheroes.test.ts L8，漏改必红）/ 属性 provenance 补源 / AC-3 契约测试系全新检测器
- **裁定**：放行，批4a 先行（红先绿后 AC-1 起），spec 修正随实现批首 commit 落
