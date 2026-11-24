---
feature_ids: [F047]
topics: [faction-play, ai-strategy, identity-mode, 反贼不资敌]
doc_kind: spec
created: 2026-11-24
---

# F047: faction play AI 立场轴(反贼不资敌)

> **Status**: **completed 2026-11-24**(红相 `94b7780` → 绿相 `4560c8c` → AC-3 kof 补钉 `1b68a40` → 终审补钉 R1b+落账;合并审改道管家放行,原 reviewer 宪宪_review 5×529 不可达,first-verdict-wins 消歧在案)

## 一、背景与动机

F046 留观 v2 兑现:身份局中 faction play 代出窗按势力发放(fanout faction 过滤),AI 候选批3 开闸「有首张匹配牌即出」——**不辨身份立场**。实测偏差面:蜀**反贼**手有杀时,被问刘备主公激将窗会代出——帮敌方主公杀**反贼同伙**(资敌实锤);魏反贼同构(护驾代出闪保敌方主公命)。人类候选不受影响(代出与否=玩家自主权,官方语义);本 feature 仅修 **AI 决策面**。co-creator 2026-11-24 授权「按你自己的节奏继续下一步开发」,本 feature=进展报告候选 A(推荐项)。

## 二、现状基线(2026-11-24 立项实勘,锚点全亲读)

1. **fanout 构造单点**(Game.ts `runFactionPlayFanout` :667-714):候选序=自 holder 下家起 faction 匹配环绕;prompt=`respondCard + title(激将/护驾) + cardFilter([token])`,**无结构化 holder 轴**(holder 名仅在 message 文本);AI 拒绝/无牌=`continue` 问下家,全员未出=未发动(:713)
2. **三 provider 代出分支同构**(F046 批3 开闸面):AIResponseProvider:40-44 / OfflineAIProvider:24-28 / AutoResponseProvider(ResponseManager.ts:71-75)——`title==='激将'||'护驾'`→手有首张匹配牌即出,无则 none
3. **provider 拿得到权威 game**:接口 `askForResponse(prompt, player, game)`(ResponseManager.ts:53);AIResponseProvider:7 与 Auto:57 现以 `_game` 未用形参持有(立场门将激活,签名零改动);OfflineAIProvider:14 已用 game
4. **holder=lord 结构性保证**(零协议改动的根据):全仓 factionPlay 技=jijiang+hujia 两张(F046 批2 census),均 zhu 技;F042 批1 身份门(Game.ts :2036 `mode∈{identity-5,8}&&identity!=='lord'`→禁用)⇒identity 模式中 factionPlay holder**恒为主公**
5. **mode 只读面现成**:Game.getMode():82(F042 批1 为 canTrigger 身份门谓词而建,provider 可直达)
6. **身份信息可达且无泄漏面**:provider 运行在权威 Game 侧(非客户端投影,F015 遮蔽面在 broadcast 不在对象);gate 仅消费 actor 自己的 identity+mode——lord 身份本就公开(F015/F042)
7. **敌我判定双源互证**(立场语义):AIDecisionEngine.filterEnemies :684-700——rebel 视 lord/loyalist 为敌;spy(内奸)在 lord 活着时打 rebel/loyalist=**帮主公**;areAllies :147-155 同向。F043 批3 黄天 AI 先例:「反贼不资敌(`if (player.identity === 'rebel') return null`,AIDecisionEngine :320)/忠臣给/内奸给」——**单行 rebel 门是本家先例形状**
8. **非 identity 模式现状**:1v1/kof 中 zhu 技恒可发动(F042 批2 OQ-A operator 待拍板);1v1 仅两名玩家, faction 候选=对手(若无同势力武将则 fanout 候选集为空,资敌面理论窄)——本 feature 不动该模式(见非目标)

## 三、修单形状(单批:红相→绿相→终审)

**三 provider 代出分支头部加同构立场门**(每处 2 行,复刻 F043 :320 形状):

```ts
if (prompt.title === '激将' || prompt.title === '护驾') {
  // F047 反贼不资敌:identity 模式中 factionPlay holder 恒=主公(F042 zhu 门保证),
  // 反贼候选代出=资敌(帮敌方主公杀同伙/保敌方主公命);忠臣/内奸帮(F043 黄天先例
  // +filterEnemies spy 帮主公语义);非 identity 模式零扰动(v1 行为)。
  if ((game.getMode() === 'identity-5' || game.getMode() === 'identity-8') && player.identity === 'rebel') {
    return { playerId: player.id, type: 'none' };
  }
  // ...v1 有首张匹配牌即出(原样保留)
}
```

- **零协议改动**:不加 prompt holder 轴——holder=lord 由 F042 门结构性保证,gate 只问「我是不是反贼+是不是 identity 模式」
- **拒绝语义=窗内 none**:fanout `!response.card → continue` 问下家(:699)——反贼拒=跳过反贼问后续候选,扇出语义零改动;全员未出(含反贼拒)=未发动,与官方一致
- **AIResponseProvider/Auto 的 `_game` 形参转正**(去下划线),OfflineAIProvider 原样
- 三 provider 同构纪律沿用(F046 批3 形状),不抽共享 helper——分支体本就三处同构,突变三刀逐一验咬合

## 四、红相账本(计划)

| 钉 | 断言 | 预期 |
|---|---|---|
| R1 | identity-5:AI 蜀**反贼**手有杀,激将窗→`none`(AIResponseProvider 直测) | 红(v1 出杀) |
| R2 | 同构:AI 魏**反贼**手有闪,护驾窗→`none`(OfflineAIProvider+Auto 直测) | 红 |
| R3 | AI 蜀**内奸**手有杀,激将窗→出(F043 内奸帮先例) | 绿钉(现状即绿) |
| R4 | AI 蜀**忠臣**手有杀,激将窗→出 | 绿钉 |
| R5 | **1v1 模式**同装配→v1 行为不变(mode 门零扰动守卫) | 绿钉 |
| R6 | AI 主公发动窗(confirm)不受立场门影响(lord=self,非代出窗) | 绿钉 |
| R7 | 集成钉:identity-5 装配 lord 刘备+蜀反贼候选+蜀忠臣候选,lord 激将→反贼拒→忠臣出(扇出跳过语义端到端) | 红 |

- 装配先例:f046-ai-axis `makeAiFactionGame` + identity 显式设置(F043 批3 A4/A1 先例:p5 显式 rebel);identity 默认分配随机面**必须显式装配**全座 identity(反贼随机化=flaky 雷,批2 R2 教训)
- 突变复验:①砍 rebel 门→R1/R2 翻红 ②砍 mode 门(恒闸)→R5 翻红(1v1 翻红=门过宽实锤) ③砍 provider 任一分支门→对应直测钉翻红
- 新测试文件 `packages/engine/test/f047-faction-play-stance.test.ts`(镜像 makeAiFactionGame 装配)

## 五、非目标

1. **人类候选窗**:代出与否=玩家自主权,官方语义,零改动
2. **AI 主公发动窗/主动提案**(批3 面):holder=self 无立场问题
3. **1v1/kof 模式**:mode 门零扰动;1v1 zhu 语义归 F042 批2 OQ-A(operator 拍板),届时若放开再重审立场门适用性
4. **target-aware 借刀**(留观 v3):反贼不辨目标一律拒——「主公杀忠臣时代出=借刀有利」的收益面放弃;现实约束=AI lord 提案目标恒敌方(findBestTargets),借刀场景在 AI-vs-AI 局几乎不可达;prompt 亦无 target 轴,显式补轴属协议改动不值 v2 scope
5. **fanout 候选序/事件流**:零改动

## 六、Open Questions(送审请裁)

- **OQ-A 内奸立场**:本 spec 裁「内奸帮」(F043 黄天批3 先例 :320 反贼单行门+filterEnemies :692 spy 帮主公语义双源)——与 areAllies :154(内奸无盟友)存在表述层分歧,以策略层先例为准;reviewer 若裁「内奸拒」需给黄天 v2 同步改的联动账
- **OQ-B 无条件拒**:rebel 拒不辨 holder 具体身份(依赖 holder=lord 结构保证,见基线4)——未来非 zhu factionPlay 技或 F042 OQ-A 1v1 放开时须重审;是否接受此耦合换零协议改动
- **OQ-C 突变三刀覆盖面**:三 provider 同构门逐一突变 vs 抽验两刀(引擎 provider 两刀+Auto 一刀)

## 七、AC

- [x] AC-1 identity-5/8:AI 反贼候选对 faction play 代出窗恒 none(三 provider 直测)——R1/R2(identity-5 三 provider)+R1b 终审补钉(identity-8 AIResponseProvider 直测,管家复审建议)
- [x] AC-2 AI 忠臣/内奸候选行为不变(v1 出牌语义,绿钉保持)——R3 内奸/R4 忠臣(F043 :320 先例同族)
- [x] AC-3 1v1/kof:AI 候选 faction play 行为零变化(mode 门守卫)——R5 1v1/R5b kof 显式钉(门条件枚举式防改写)
- [x] AC-4 扇出语义不变:反贼拒→问下家;全员未出=未发动(集成钉 R7)——R7 集成+R7b 账本+1(第二子句)
- [x] AC-5 人类窗零改动(Socket 通道无 diff)——改动面=engine 三 provider+两测试文件,server/client 零 diff(管家 numstat 亲核属实)
- [x] AC-6 突变复验三刀全接住(账本对齐)——dev 三刀(3/2/1 红逐位)+管家独立复刻(红相「真红4」移除三道门恰 4 红 R1/R2/R7/R7b)
- [x] AC-7 全仓门禁绿+四包 typecheck/build(改动面=engine 三 provider,server/client 零 diff 预期)——独立复跑 engine 880 + server 266 + client 352 全绿+四包 typecheck+build ✓(管家实测)

## 八、终审(2026-11-24 管家,合并审改道)

**双批合并审改道背景**:原 reviewer 宪宪_review 2h13m 连续 5 次 API 529(open.bigmodel.cn 网关过载),与体验优化⑰ 同批改道管家(cat-klss3ayi,deepseek vs glm 异 family 跨个体铁律满足);first-verdict-wins 消歧在案,宪宪_review 复活后 skim 本段即可。

**放行结论:零阻塞修单,四条非阻塞记录**:

| # | 发现 | 处置 |
|---|---|---|
| 1 | AC-1 写 identity-5/8 但 R1/R2 只直测 identity-5(直测缺口) | ✅ 本批补钉 R1b:identity-8 八座直测+突变单刀确证(门收窄成 identity-5 单枚举→恰 R1b 翻红) |
| 2 | f046 测试注释「全座显式钉非反贼身份」overstate(p4 实际钉 rebel,表序巧合值无消费) | ✅ 本批措辞修正(p4/p5 表序值无消费+A4 场景按需覆盖 p5,如实表述) |
| 3 | BACKLOG 无 F047 立项行+spec 无 Status 字段 | ✅ 本批落账补齐(BACKLOG 行+Status 头) |
| 4 | engine 880 vs 申报 879(R5b 补钉测量时机滞后) | 申报精度 nit,不修(历史申报按当时测量如实,管家实测 880 为准) |

**管家独立验证面**(非口头确认):红相「真红4」独立复刻逐位命中(移除三处门→恰 4 红 R1/R2/R7/R7b);F047 突变三刀(3/2/1 红)+⑰ 突变三刀(2/1/1 红)全部独立接住;F046 翻新隔离亲核(IDENTITY_5 表序实勘,仅动 p3 候选座);全仓 engine 880+server 266+client 352 复跑+四包 typecheck+build ✓;OQ-B 结构前提亲证(jijiang/hujia 均 `type:'zhu'`);game:over 残留面亲核(胜利面板 z-200>判定层 z-55);⑰ 推债顺手清空(`1b68a40..86870bd` 上 origin)。OQ-A/B/C 按 §六 预登记立场终裁接受。
