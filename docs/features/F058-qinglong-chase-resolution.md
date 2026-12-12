# F058: 青龙追杀结算偏差批——追杀=完整再使用（可再闪+可链式再追+雷击交叉面）

> **Status**: **实现开工**(2026-12-12,三修单批复审放行收官[000081]后排期兑现;reviewer 000084 审阅侧预研交接[r5 探针 9/9 红@`91bfed2`=验收锚点]+000087 信源补采页面级一手三条进本 spec §二 claim ledger;v1.1 补 2026-12-12:reviewer 三迟讯送达,B10 流离重定向/B11 借刀/B12 cardUsed 口径并入;**v1.2 补 2026-12-12 复审放行附修注**:①事件序坑修正——青龙落位迁至原杀 `cardEffect(dodged:true)`+`cardResolved(dodged:true)` **之后**,贯石斧留 L1009 前(§三/§四#2);②r5 探针终版 **B1-B13 13/13 红@`3cef298`**(增 B12 无双四闪/B13 火杀追杀铁索传导),v1.1 的「B12 借刀原杀 cardUsed」更名 **D3** 防撞号(r6 探针同名案);③client `cardEffect.dodged` 消费面已由 reviewer grep 核过=不上 wire 零依赖,零改动面声明坐实)
> 上账:立项 2026-12-10(F057 §三外化,review 判定书裁定自决立项非 operator gate;BACKLOG F058 行);三修单批复审放行收官 2026-12-12(`cdda9a7`)

## 一、Why

现实现(F057 批落地形态,CardEffectResolver `resolveSlashSingleTarget` L996-1001):追杀成功 → `dodged=false` → **原杀**带着原牌属性/酒/义绝加成直接落地(贯石斧 force-hit 形态)。官方语义=追杀是**对目标「使用一张【杀】」的完整使用事件**:目标可再出闪、闪掉后可链式再追、酒只加成原杀(用即消耗)、元素属性随追杀牌本身、目标合法性照常(空城/流离/取消均生效)。九处官方行为现实现全偏(reviewer 探针树 `zz-review-probe-r5` B1-B7 9/9 红@`91bfed2`,独立验收锚点)。

## 二、官方口径 provenance(F218 信源台账,reviewer 000087 页面级一手亲采)

**信源**:gltjk 官方规则集 3.0 [装备牌页](https://gltjk.com/sanguosha/rules/card/equipment.html)(web_reader 通道 2026-12-11 通,页面级逐字;与 F057 §二同源升级,F057 §二台账继续有效)。

| Claim | 一手证据 | Verdict |
|---|---|---|
| **C1 追杀=完整使用事件,目标可再闪**(B1) | 青龙条目原文「每当你使用的【杀】被目标角色使用的【闪】抵消时，你可以对其使用【杀】（无距离限制）」+太史慈例逐字「对A再使用一张【杀】……**A使用【闪】进行响应**」 | use |
| **C2 链式再追+单目标锁定**(B2) | 太史慈例逐字:「太史慈发动【青龙偃月刀】对A再使用一张【杀】（**此时不可以同时选择B为目标**）。然后对A进行结算，A使用【闪】进行响应，太史慈**可以再次发动**【青龙偃月刀】对A再使用一张【杀】」 | use |
| **C3 目标合法性不豁免**(B5/流离/取消) | ◆条目「除该目标角色以外的角色不是你使用因发动【青龙偃月刀】而使用的【杀】选择的合法目标」+马岱/大乔例逐字:「大乔**可以发动【流离】**，因为此时【青龙偃月刀】已经不能对马岱使用此【杀】的**目标的合法性**产生影响了」——「无距离限制」只豁免距离,不豁免目标合法性;空城/cannotBeTarget 照常 | use |
| **C4 酒只加成原杀,追杀恒 1**(B3) | 用即消耗(F010 既有单点语义「被【闪】抵消同样消耗」;官方逐鹿战队规则[逐鹿] 酒只加成第一张杀,F057 §三已记) | use |
| **C5 元素属性随追杀牌本身**(B4) | 火杀被闪→普通杀追杀对藤甲无效:转化追杀=authorizeTransform 按 asName 牌库模板重组(type/subType 取模板,『杀』模板 subType=undefined→普通杀);真名追杀带自身元素 | use |
| **C6 每打出一张闪=一次雷击事实**(B6) | F014 口径(打出闪即触发,武器改判不回滚「已打出」事实;追杀进完整链则内层闪窗自然发 cardResolved+闪) | use |
| **C7 八卦阵「视为使用/打出闪」触发青龙/贯石斧**(B8/B9) | 八卦条目逐字「每当你需要使用/打出【闪】时，你可以判定，若结果为红色，你**视为使用/打出**一张【闪】」×青龙/贯石斧条目「被目标角色**使用的【闪**】抵消时」文本推导(视为使用=使用一张虚拟闪);贯石斧条目「每当你使用的【杀】被目标角色使用的【闪】抵消时，你可以弃置两张牌，令此【杀】依然对其生效」 | use(诚实边界:该页无八卦×青龙逐字 FAQ 例证,推导依据=两条卡牌文本本身;若后续采到反证例,独立翻案批) |

**Provenance 短行**:[一手 | gltjk 官方规则集3.0 装备牌页 | 2026-12-11 reviewer 页面级亲采 | 三国杀界限突破标准局 | 高置信]

**独立复核面**:reviewer 预研自证约束——「预门与 takeResponseCard 应答授权是同一谓词 authorizeTransform」(000081 复审已核)+ B8/B9 由 reviewer 探针实证引擎现状(青龙窗 `[]`、贯石斧窗 `[]`=触发块位置结构性问题,非青龙独有)。

## 三、设计(修法=resolveVirtualSlash 全链复用,reviewer 结构点×3 落地)

**现成积木**(F046 先例):`CardEffectResolver.resolveVirtualSlash(source, card, targets)` = emit cardUsed + `resolveSlash` 全链(流离/八卦/无双/藤甲/雷击事实/伤害/麒麟弓/雌雄/贯石斧/**青龙链式递归**全在内)。F046 既有纪律「**严禁再 discardToPile**」成立:追杀素材已由 `takeResponseCard` 落堆(N-R2-1 入口单点)。

**canUseCard 四道门的官方对位**(reviewer 结构点2;canUseCard 门组在杀轴 L576-600):

| 门 | 官方裁定 | 处置 |
|---|---|---|
| 次数门(L582) | 「并非于出牌阶段空闲时间点…**不需考虑次数限制**」(F057 §二专题一) | 豁免 ✓(resolveVirtualSlash 不经 canUseCard,天然豁免) |
| 射程门(L599) | 「无距离限制」属装备技能 | 豁免 ✓(同上) |
| **空城门(L590)** | C3:目标合法性**不豁免** | **保留**——canUseCard 才有此门,resolveVirtualSlash 没有 → 预门显式补 `hasCannotBeTargetModifier(target,'杀')`(B5:目标打出最后一张闪入空城→追杀窗不开;链式每轮重入预门,自然覆盖中链入空城) |
| 单目标门 | C2 ◆约束+太史慈例 | 追杀恒 `[当前结算目标]` 构造保证 |

**酒绑定**(B3):外层 `resolveSlash` 入口已消费 `wineBonusPending`(置 0,F010 用即消耗单点)→追杀内层 `resolveSlash` 读到 0,恒 1 伤害。既有单点零改动。

**记账迁移**(reviewer 结构点3):`takeResponseCard` 的 F021 打出轴记录(`slashPlayedThisTurn_`)对追杀关掉——`takeResponseCard` 加 `opts?: { recordSlashPlay?: boolean }`(缺省 true,全部既有调用面零扰动);追杀经内层 `resolveSlash` 尾部 `slashUsedThisTurn_${source.id}`(使用轴,per-player)记账,**不双记**。克己(F021)判定=使用+打出双轴,追杀入使用轴 ✓ 官方「未使用或打出杀」语义成立。

**cardUsed 口径定案(reviewer B12 迟讯,裁定并批非留观)**:**使用轴的杀一律发 cardUsed、打出轴(决斗/南蛮响应)不发**。现码借刀持械者自出杀路径(`resolveBorrowSword` L1563 →`askSlashWithFactionPlay`→`takeResponseCard`→直接 `resolveSlash`)绕过 useCard 前置 emit(L261 单点)=借刀原杀零 cardUsed,与追杀经 `resolveVirtualSlash` 自带 emit 形成回放不对称(reviewer r6 探针 B12 一手实证:持械者出杀命中,cardUsed 仅借刀牌 `['jd']` 无杀)。补刀=借刀自出杀路径同 `resolveVirtualSlash` L2009 型制前置 emit(牌已真牌离手落堆 takeResponseCard 单源,严禁再 discardToPile 纪律不变);`cardUsed` 唯一消费方=client ReplayScreen 回放渲染,零游戏逻辑面,风险≈0。并批理由:口径由本批设立,不补则 D1/B11 回归钉把「追杀有、原杀没有」的不对称编码成契约。

**虚拟牌形状**(实勘):真名追杀 `consumed`=物理卡(name='杀',subType 自带);转化追杀 `consumed`=authorizeTransform 返回的授权虚拟牌(`{...material, name:'杀', type/subType 按 asName 牌库模板, materialCard}`)——takeResponseCard 转化分支返回值已是授权牌,直接喂 resolveVirtualSlash,B4 元素语义自动正确。

**B8/B9 并入裁定(v1.2 事件序修注)**(reviewer 000084 同位发现+000087 文本推导成立):并入本批;但 v1.1 的「贯石斧/青龙整块 `if(!dodged)`(L959)→`if(dodged)` 平移」会踩**事件序坑**(reviewer 复审指认):原杀 `cardEffect`/`cardResolved` emit 在后处理块之后(L1009/L1044),青龙若在 emit 前递归 `resolveVirtualSlash`,事件序倒挂成「追杀 cardEffect(dodged:false) → 原杀 cardEffect(dodged:true)」,B7 直接红。**v1.2 落位=两武器分拆**:贯石斧留 L1009 前进 `if(dodged)`(它改判 dodged=false,必须先于原杀结果 emit);青龙迁到原杀 `cardEffect(dodged:true)`+`cardResolved(dodged:true)` 落定**之后**再 `tryQinglongSlash`(追杀=独立使用事件,天然晚于原杀叙事)。八卦阵判红(dodged=true 置位点 L945-957)进武器后处理的结论不变;同块结构修,一颗钉两红(B8 青龙窗开/B9 贯石斧窗开)。

**OQ 定口径**:

- **激将代出追杀**:不开代出窗。追杀=「你可以对其使用」**自愿自用**,激将语义「当你**需要**使用(或打出)一张杀」不匹配;追杀窗已带 transformOptions(自身手牌+装备区素材轴,authorizeTransform 同源)。留观:若采到官方「需要使用」含武器技发动例证再开独立批。
- **借刀场景(reviewer B11)**:借刀杀人强制出杀被闪 → 同一 `resolveSlashSingleTarget` 路径自动覆盖,补一例回归钉;B11 双约束:追杀新流程**不得引入回合/阶段门**(借刀时杀使用者非当前回合角色)+目标对追杀**可再闪**(闪窗 ≥2 次)。provider 桩陷阱:借刀窗文案含「青龙偃月刀」四字,追杀窗判定用「**偃月刀触发**」精确子串防误命中(B10/B11 桩同此法)。
- **次数记账×出牌阶段限杀门**:追杀内层 `resolveSlash` 会 +1 `slashUsedThisTurn_`(克己需要);出牌阶段限杀门若读同值,同回合后续主动杀可能被多记限制。官方「不计次数」应指追杀本身不消耗出牌阶段次数。取舍:与既有回合外强制杀同构,先不区分;实现批跑出实害(误限)再开一刀(限杀门改相位内计数),spec 外化不阻塞。
- **八卦×无双/雷击留观(不在本批)**:八卦红=视为使用闪,无双「需两张闪抵消」是否要求第二张、张角雷击「使用或打出闪时」是否触发——同「视为」语义家族但无 B 探针、无一手 FAQ 例证,留观外化(spec 内记档,不顺手;采到例证后独立批)。

## 四、What(改动面,单批红先绿后)

### engine(2 文件)

1. **CardEffectResolver.tryQinglongSlash 重写**:
   - 预门(素材级,既有 N-F057-1)+ **新增目标合法性 gate**(`hasCannotBeTargetModifier(target,'杀')` → 窗不开,B5);
   - 消耗走 `takeResponseCard(…, response.asName, { recordSlashPlay:false })`(记账迁移,验权单点 V2-F 三 gate 不动);
   - `await this.resolveVirtualSlash(source, consumed, [target])`(完整使用事件:C1-C6 全链;流离经 tryLiuliRedirect 对追杀生效=马岱/大乔例 ✓);
   - 返回 true,**不再参与 dodged 翻转**(调用方删 `dodged=false`,原杀记 dodged=true,伤害由追杀自身结算,B7)。
2. **resolveSlashSingleTarget 后处理重构(v1.2 事件序落位)**:贯石斧块 `if(!dodged)`→`if(dodged)` **留原位**(L1009 前:改判 dodged=false 须先于原杀结果 emit);青龙块迁至原杀 `cardEffect(dodged:true)`(L1009)+`cardResolved(dodged:true)`(L1044)**之后**触发 `tryQinglongSlash`(B7 事件序防倒挂);青龙分支注释同步(结算偏差收口,F057 §三兑现)。

### Game(1 文件)

3. **takeResponseCard**:+`opts.recordSlashPlay`(缺省 true 零扰动;F021 注释补「追杀路径显式 false,使用轴单点在 resolveSlash」)。

4. **resolveBorrowSword 自出杀路径补 cardUsed emit**(D3 并批,engine 同文件):同 `resolveVirtualSlash` L2009 型制前置 emit 后走既有结算(口径见 §三;F046 代出路径已有,补齐后使用轴杀全覆盖)。

### client/server/AI(零改动面声明)

5. 追杀窗 prompt 同型(F057 已迁 ResponseManager withTransformOptions 单点);内层闪窗/濒死链既有协议;AI provider 通用消费。client 对 `cardEffect.dodged` 消费面 **reviewer 已 grep 核过**(`packages/client/src` 无 cardEffect 消费、不上 wire)=零改动面声明坐实(v1.2 复审放行项)。

## 五、AC(红先绿后,判别力即 spec)

新 test 文件 `packages/engine/test/f058-chase-resolution.test.ts`,验收锚点=reviewer r5 探针(移植主树保断言):

| # | 用例 | 官方断言 |
|---|---|---|
| B1 | 再闪 | 目标可对追杀再出闪(闪窗 ≥2 次) |
| B2 | 链式 | 追杀被闪 → 青龙窗再开(太史慈例) |
| B3 | 酒绑定 | 酒后原杀被闪+追杀:目标恰掉 1 血(酒不随追杀) |
| B4 | 元素/防具 | 火杀被闪→普通杀追杀 vs 藤甲:无伤(藤甲分支 negate) |
| B5 | 空城 | 目标打出最后一张闪入空城 → 青龙窗不开、无伤 |
| B6 | 雷击 | 每打出一张闪=一次雷击触发事实(F014) |
| B7 | 叙事 | 原杀 cardEffect/cardResolved dodged=true;追杀独立 cardUsed |
| B8/B9 | 八卦×武器 | 八卦红闪掉杀 → 青龙窗开/贯石斧窗开(C7) |
| B10 | 流离重定向 | 大乔闪掉原杀→追杀窗开→流离给邻座:大乔无伤/邻座吃 1/弃牌代价已付(马岱/大乔官方例逐字,C3) |
| B11 | 借刀回归 | 借刀强制出杀被闪 → 同路径追杀可发动且**目标可再闪**(闪窗 ≥2 次);新流程不得引入回合/阶段门 |
| B12 | 无双×青龙 | 吕布无双持青龙:原杀与追杀**各需两张闪**——四闪全出零伤害(r5 亲证;无双「需两张闪」对每张杀独立成立) |
| B13 | 火杀追杀×铁索传导 | 普通杀被闪→火杀追杀命中横置目标:火焰伤害沿铁索传导(C5 元素随追杀牌延伸面,r5 亲证) |
| D2 | 克己记账 | 追杀记使用轴不记打出轴,不双记(F021 克己判定面) |
| D3 | 借刀原杀 cardUsed | 借刀自出杀命中:cardUsed 事件含原杀牌(D3 并批=原 v1.1 B12 更名防撞 r5-B12,使用轴口径自洽) |

**既有测试不翻转保证**:F057 七例(Y1-Y3 等)目标手空形态两语义同值(F057 §三明示);突变六刀清单(v1.2 编号同步):M1 追杀回 auto-hit(dodged=false+原杀伤害)→B1/B3/B4/B5/B6/B7 红;M2 链式砍→B2 红;M3 空城预门删→B5 红;M4 recordSlashPlay 不关→D2 红;M5 武器后处理回 `if(!dodged)`→B8/B9 红;M6 借刀 emit 删→D3 红。**方法学(reviewer 勘正采纳)**:突变验收一律贴**失败用例名清单**,不写「恰 N 红」了事——`cdda9a7` 实证 4=4 巧合掩盖名单错误(Q4 误入/Z1 漏记)。

## 六、Risk/Rollback

- 复入深度=追杀素材数有限自然终止(每次窗应答消耗一张真牌;预门空=窗不开)。
- 对局形态变化大(玩法可感,F057 §三明示「留 operator/复审 gate 定优先级」→ reviewer 判定书已裁自决立项,本批即该 gate 的兑现载体)。
- 回滚=≤1 commit revert,无外部契约/生产数据面。
- 留观项(C7 反证例/激将/次数门实害/八卦×无双雷击)均显式外化,不在本批静默扩 scope。
