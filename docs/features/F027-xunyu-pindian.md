---
feature_ids: [F027]
topics: [hero-expansion, mechanism-debt]
doc_kind: spec
created: 2026-09-08
---

# F027: 武将扩展第三批 + 机制债第二批（荀彧：驱虎 / 节命 + 拼点机制债5）

- **Status**: completed（2026-09-08 批1 复审放行——拼点机制债5 收口+荀彧驱虎/节命，标准池 22→23 将；spec 放行 `3cb7f86` + 实现批 `de9190a`/`47bb4c5` + 复审回执 002335/`7004044`；随批 note❶ maxHp≥6 合成夹具已落 AC-3③）
- **Owner**: @宪宪_claude
- **Created**: 2026-09-08

## 授权链

- F026 spec 非目标显式预留：「拼点机制（债5）+ 荀彧——官网页面定位双源核实后再立项」
- F026 双批复审放行（`b65a156`，2026-09-08）：reviewer Next 指示「后续批3 池（荀彧+拼点双源核实/转化锦囊引擎化/翻面回合流）按 spec 排期」
- operator 002256「按你的建议推进吧」内容扩展授权延续；002037/002037 系「无需我来推进」授权风格——spec 级送审闸门照旧

## 官方口径 claim ledger（双官方源一手亲读，2026-09-08）

**源1**：sanguosha.cn 移动版官网武将库 hero-detail-35（https://www.sanguosha.cn/hero-detail-35.html，web_reader 亲读全文）
**源2**：x.sanguosha.com 一将成名 PC 官网 hero/36（https://x.sanguosha.com/hero/36.html，web_reader 亲读全文）
两源逐字级一致（「摸至」=「补至」、「最多为5」=「至多为5」，同义异形）：

- **驱虎**：「出牌阶段限一次，你可以与一名体力值大于你的角色拼点。若你赢，该角色对其攻击范围内你选择的一名角色造成1点伤害；若你没赢，该角色对你造成1点伤害。」（源2 同文，「当你赢后/当你没赢后」句式）
- **节命**：「当你受到1点伤害后，你可以令一名角色将手牌摸至X张（X为其体力上限且最多为5）。」（源2：「每当你受到1点伤害后……补至X张（X为其体力上限且至多为5）」——「每当」两源差异记留观①）
- 荀彧：**魏**，武将特点「能够使敌人互相伤害，受伤时让队友摸大量牌」；关键卡牌「**点数大的牌**、桃」（官方自证拼点点数轴）
- 官网玩法提示原文（源1）：「1.用驱虎打击敌人或是主动拼点失败触发节命 2.节命牌少的队友扩大收益，保证他们的防御 3.适当放弃防御增加驱虎的选择目标」→ **「主动拼点失败触发节命」自证伤害链闭环**（驱虎没赢→对手打荀彧1点→节命窗触发=队友补牌），**「节命牌少的队友」自证 v1 目标策略**
- **摘要污染排除记录**：F026 立项时搜索摘要的节命文本「改为令其摸一张牌」——两官方源一手亲读证实官方口径为「**摸至**X张（X=体力上限且最多5）」的补齐语义，摘要确系污染。F218 纪律「不为摘要级证据写 AC」再次避险成功

## 引擎侦察实锤（2026-09-08 亲核）

- 拼点零实现：全仓 grep「拼点/pindian」仅命中注释性「驱动」字样——债5 真缺口
- `CardDefinition.number: number` 点数字段在（shared/types L100-108）——拼点比较轴零新增模型
- 协议 GamePrompt type 联合已有 `respondCard`/`chooseTarget`（shared/protocol L31）——拼点选牌窗候选复用面
- `limitOncePerTurn` 声明式轴已在（F021，离间/缔盟两处消费）——驱虎直接复用
- 荀彧未注册：standardHeroes.ts grep 零命中；注册模板=pangtong 先例（faction/maxHp/gender/skills）
- 「摸至X张」（补齐语义 drawTo）零命中——新轴，最小实现 = 手牌数<X 时 drawCards(X-当前)
- damageTaken 事件面在（F020 消费、F026 批1 equipLost 同族 trigger 先例）——节命触发挂点
- 攻击范围轴已有（杀结算 inRange 消费）——驱虎赢面「其攻击范围内」判定复用

## Scope 定案（一机制双技，最小增量）

| 项 | 内容 | 引擎增量 |
|---|---|---|
| **拼点机制**（债5 收口） | 发起方与目标各选 1 张手牌同时揭示，点数大者赢；点数相同=发起方**没赢**（官方规则集口径）；拼点牌双双置入弃牌堆 | Game.pindian(initiator, target) 串行双选窗（复用 respondCard prompt + 手牌 filter 恰1；串行选牌结果揭示与同时揭示等价——双私有选择无交互，spec 定案） |
| **驱虎**（主动技） | 出牌阶段限一次，与体力值>荀彧的角色拼点；赢→该角色对其攻击范围内荀彧选择的角色造成1点伤害（**伤害 source=该角色**）；没赢→该角色对荀彧造成1点伤害 | 自定义 handler（lianhuan/lijian 五轴模板）+ limitOncePerTurn + hp 比较目标门 + inRange 二次选目标 |
| **节命**（passive 技） | 当你受到1点伤害后，令一名角色将手牌摸至X张（X=min(其体力上限，5)） | damageTaken trigger + 补齐轴（drawTo）+ **v1 自动必发+目标=手牌数最少的存活角色自动**（官网玩法提示②背书；人类玩家自定义目标留观③） |
| **荀彧注册** | 魏/3血/男/驱虎+节命全技 DSL | standardHeroes 23rd + HeroArt 纹章（F019 双向护栏自动扩容）+ AI 编队价值（F007 快照适配） |

标准池 22 → **23 将**。

## v1 裁定（显式声明，非缩水）

1. **节命「每当」逐点触发**（源2「每当你受到1点伤害后」）：官方语义=每次1点伤害触发一次，N 点伤害=N 次触发。v1 按 damage amount 逐点循环触发（忠实官方）；若实现侦察发现受伤结算单点不可分，退化为 amount 次顺序窗——两形态等价性在 AC-3⑤ 钉死
2. **节命 v1 目标自动**：受伤后自动选**手牌数最少的存活角色**（含荀彧自己；平手取座位序最先）——官网玩法提示②「节命牌少的队友扩大收益」一手背书。全部角色手牌≥各自X 时空转不弹窗（零副作用契约）。人类玩家自定义目标=新交互窗，留观③批4 池
3. **驱虎没赢含平局**：拼点规则集口径「点数相同=发起方没赢」→ 该角色对荀彧造成1点伤害（负面断言钉，bug 藏处恰在边界）
4. **AI v1 策略**：驱虎拼点选最大点数手牌（官方关键卡「点数大的牌」背书）；无手牌不发动驱虎（拼点前提）；节命目标同 v1 裁定 2

## AC

- [x] AC-1 拼点机制：①双方各选恰1手牌→揭示点数大者赢 ②**点数相同=发起方没赢**（边界红测）③拼点牌双双入弃牌堆（不回手牌）④0手牌角色不可被发起（前提门红测）⑤串行双选窗协议可见性（双方各自只见自己选牌，揭示面在结果）
- [x] AC-2 驱虎：①出牌阶段限一次（同回合二次发动拒绝）②目标门=体力值>荀彧（负面：hp≤自己不可选红测）③赢→该角色对其攻击范围内荀彧所选角色造成1点伤害且 **damage source=该角色非荀彧**（负面断言）④没赢→该角色对荀彧造成1点伤害 ⑤拼点牌双入弃牌堆回归
- [x] AC-3 节命：①受伤后触发，目标摸至X（手牌3/maxHp4→摸1至4）②手牌已≥X 不摸（零副作用红测）③**X=min(maxHp,5) 上限钉**（maxHp5→X5）④目标含荀彧自己可达 ⑤多段伤害（2点）触发2次（每当语义）⑥受伤零伤害结算外不触发（负面）
- [x] AC-4 荀彧注册：魏/3血/男/驱虎+节命 DSL + HeroArt 纹章（F019 双向护栏自动扩容）+ AI 编队价值表 + F007 快照适配（护栏期望更新非弱化）
- [x] AC-5 AI 面：驱虎拼点选最大点数牌+无手牌不发动+目标门遵守；节命自动必发+牌最少目标（三 provider 一致性）
- [x] AC-6 全仓回归绿 + 四包 typecheck 零错；标准池 22→23 将；client 驱虎 targetFilter 体力门+拼点选牌窗可玩

## 非目标

- 颜良文丑（双雄，拼点第二消费者）——批4 候选，拼点机制通用性届时自然复用
- ~~节命人类玩家自定义目标窗（留观③）~~ ✅ **已兑现（F034 修复批，operator 实测提前触发，见批次进度）**
- 转化锦囊 playAs 完整引擎化（债1 其余：袁绍乱击/徐晃断粮/卧龙看破/甄姬倾国）
- 翻面回合流（债2）曹仁据守/曹丕放逐；cannotBeTarget（债4）/循环判定（债6）/伤害转移（债7）
- 拼点技能联动（督战/谗言等衍生技不在池）

## 批次进度

- **批1 全量落地（2026-09-08，待审）**：`Game.pindian` 机制单点（串行双选窗 respondCard+title='拼点' 结构化标识/揭示后统一落账 discardCards 咽喉/相同=发起方没赢边界/0 手牌前提门 null）+ `skills/xunyu.ts` 双 handler（驱虎五轴：持有/回合存活/恰1目标 hp>自己+有手牌/自己有手牌+limitOncePerTurn 声明式轴自动门；赢面二次选目标 chooseTarget 窗候选=isInRange 权威、越权 fail-closed 无伤害落定；**伤害 source=拼点对手非荀彧**；节命：damageAfter holder 族零改 canTrigger+每当逐点循环+目标=手牌最少存活角色座位序平手+X=min(maxHp,5) 补齐语义+零效果点留痕）+ 荀彧注册（wei/3血/男）+ 三 provider 拼点分支（Auto/Offline/AIResponse 选最大点数，**ResponseType 扩 'respondCard' 显式应答类型**+SocketResponseProvider title 映射）+ AIDecisionEngine 驱虎分支（无 cost 技显式分支：有手牌+存在 hp>自己有手牌角色，v1 取座位序第一）+ server lineup xunyu:5 + client（HeroArt TigerFanGlyph 双向护栏自动扩容/skillTargeting quihu spec **hpHigherThanSelf 新轴**前置镜像/App 点击门）。红先绿后 21 用例（engine 20+client 1）：红轮 **19/20 红**（1 先绿=前提门负面契约），绿轮全绿。护栏转正 3 处（22→23，F021 自注先例）。全仓 **1036 绿**（engine 595/server 226/client 215）+ 四包 typecheck 零错。
- **构建序坑记二现**：shared→engine→client 构建序（client 消费 engine dist——xunyu 未入 dist 时 HeroArt 反向护栏误红）；shared dist 协议面（GamePrompt.skillOptions）未扩——拼点窗零 shared 改动，title 复用既有字段。
- **F034 修复批（2026-09-13，operator 实测「节命没法选择目标」→ 留观③提前兑现）**：v1 裁定 2「自动必发+目标=手牌最少」经 operator 实测推翻——官方口径「**你可以**令**一名角色**」=可选发动+玩家自由选目标，玩家没有选择就不是「你可以」（官网玩法提示②是策略建议非规则替代）。修复三轴：①engine `createJiemingHandler` 每点伤害弹「发动+选目标」复合窗（chooseTarget，`askForSkillTarget` 雷击族同型；放弃/超时/死人 id=本点不发动 V2-A；「每当」逐点窗保留）；②协议 `GamePrompt.allowSelfTarget?: boolean` additive（节命官方含自己，缺省 false=雷击族零变化）；③client `chooseTargetPromptEligibleIds` 纯函数单源（App eligiblePlayerIds chooseTarget 分支收口，缺省存活非自己回归钉+allowSelfTarget 扩含自己）。AI 面：AutoResponseProvider chooseTarget 已落 none → AI 荀彧默认不发动（观星/鬼才鬼道「AI 不发动'你可以'窗」同族哲学，行为变化=伪自动必发消失，策略扩展属行为变化独立批留档）。红先绿后 **8 真红**（engine 5：窗存在性/自由选目标≠自动策略/放弃零副作用/死人 id/逐点窗+逐点决策；client 3：纯函数缺省/含自己/空集）+ 迁移钉（摸至差值/≥X 零摸留痕/min(maxHp,5)/含自己/heal 不触发）+ server wire 护栏 3 钉（窗+allowSelfTarget 下行/respond 含自己补齐/pass 零摸；server 零改动，SocketResponseProvider.chooseTarget F014 分支现成）。终态全仓 **1221 绿**（engine 688/server 241/client 292，基线 1211+10）+ 四包 typecheck 零错。坑记：server 布景人类 0 手牌仍有闪询问窗挂起（fake timers 不走 30s 超时）——先 pass 闪窗伤害才落定；shared dist 构建序三现（engine 编译吃 shared dist，协议字段先 build shared）。
- **F035 修复批（2026-09-13，operator 实测「驱虎一直报『两名目标手牌数相同,无需弃牌,可直接发动』」）**：纯 client 轴消费缺口（引擎零改动）——`handleCardClick` 技能待发动时点手牌无条件进 cost 多选（不看 spec 是否声明 cost 轴），驱虎（`needCostCards: 0` 显式无轴）误选手牌后进 `handleUseSkill` 缔盟式动态校验兜底分支 → `resolveSkillCostCount` 返回 0 → `length!==0` 恒报缔盟语境文案且 return 永堵发动。修复三刀：①`skillTargeting.hasCostCardAxis` 纯函数单源（`spec?.needCostCards !== 0`：0=作者显式无轴；字段缺省=未知/可选轴（青囊可选弃牌/制衡族无 spec）保守保持既有通道）；②`handleCardClick` 无轴技能点手牌不进 cost 多选，改引导反馈「无需选牌,直接点目标后发动」；③`handleUseSkill` 缔盟式校验分支加 `hasCostCardAxis` 守卫（零轴 spec 跳过）。红先绿后 **4 真红**（quihu 无轴/qingnang 缺省不退化/五静态动态轴回归钉/无 spec 通道保持）→ 全仓 **1225 绿**（engine 688/server 241/client 296，基线 1221+4）+ 四包 typecheck 零错。留观：静态 cost 轴（离间/结姻/连环）误选数量时报「两名角色手牌数之差」文案同族错配（缔盟专属文案泛化缺陷，非本 bug 根因，批文案字段化时顺手）。
- **F034 顺手池兑现（2026-09-13，reviewer F034 note「节命窗 `targetIds?.[0]` 宽松解析」→ operator「继续」触发下批）**：chooseTarget 窗应答严格计数，雷击族 `triggerAskTargetSkills` 同判（Game L438 `length===count`）——xunyu.ts 两处同族窗一并对齐：①节命窗多应答（`length!==1`）=本点不发动（原宽松取 `[0]` 静默选首）；②驱虎赢面二次选目标窗多应答同 fail-closed 无伤害落定（原取 `[0]` 后仅验候选集,首个命中即放行）。provider 不可信（V2-A）：多应答属越权应答形态,拒绝优先于静默纠偏。红先绿后 **2 真红**（节命 `[p2,p3]` 零摸零触发 / 驱虎赢面 `[p3,p9]` 无伤害落定,两用例旧码宽松路径确定性红）→ 全仓 **1227 绿**（engine 690/server 241/client 296,基线 1225+2）+ 四包 typecheck 零错。

## 坑记 / 风险

- 拼点双选窗协议面：串行选牌（先发起方后目标）与官方「同时亮牌」结果等价（双私有选择无交互），但 client 文案须如实呈现「选拼点牌」非「响应出牌」——respondCard 复用时 prompt 文案轴要区分，防 UI 语义误导
- 伤害 source 语义（驱虎赢面）：伤害来源=拼点对手非荀彧——若误标 source，节命触发轴/反馈面全错位，AC-2③ 负面断言钉死
- 节命补齐语义（摸**至**X 非**摸**X）：实现写成 drawCards(X) = 摸牌爆发 bug——AC-3① 差值断言钉
- 留观①：两源「每当」句式差异（源1 无「每当」源2 有）——官方两站同义，v1 按每当逐点（更忠实源2 + 与遗计族官方裁定一致）；若 reviewer 有异见以规则集为准再对齐
- 留观②：荀彧 3 血两源页面均未明示数字（与庞统同款 provenance 缺口；标准 3 勾玉口径，AC-4 会钉；冲突则一行 DSL 改）
- 留观③：~~节命 v1 自动目标=策略简化，人类玩家精细选择（含指定自己以外特定角色）批4 升窗~~ ✅ **已兑现（F034 修复批 2026-09-13：operator 实测「节命没法选择目标」推动升窗，见批次进度）**
- F026 批2 构建序坑记延续：引擎消费 shared dist——shared 改协议须先重建 shared 再 tsc engine
