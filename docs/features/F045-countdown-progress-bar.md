---
feature_ids: [F045]
topics: [countdown, prompt-window, ui, protocol-extension]
doc_kind: spec
created: 2026-11-24
---

# F045: 限时操作倒计时进度条

> **Status**: **终审放行·全链闭环**(管家终审 2026-11-24 独立放行零修单,终审段见 §八;全链=spec v1 送审退回 B1-B4→v2 修单放行(000067)→红相 `9c079b8`+绿相 `6ceb4ec`(§4 计划+管家红相补钉三钉全落)→落账→终审放行;终审独立复跑门禁 server 271+client 379+engine 881(`7963fe5..HEAD` engine 零 diff)+四包 typecheck+根 build,突变三刀独立复现 3/2、1/26、3/24 红;AC-1~6 证据齐,AC-7 operator 实机目验待回执;v1→v2 修订映射:B1 时钟偏移→deadline 改 remainingMs/B2 双条→所有者单源矩阵/B3 基建→纯函数/hook 退薄/B4 假倒计时→gate=仅 remainingMs 在场;N1-N3 顺手收)
> **v1→v2 修订映射**:B1 时钟偏移→`deadline`(server epoch)改 **`remainingMs`**(emit 时剩余毫秒,client 锚定本地接收时刻,偏移消除);B2 双条→新增**窗型→bar 所有者单源矩阵**(3 挂点,恰一条);B3 基建不匹配→倒数数学抽**纯函数**,hook 退薄壳(仓内零 jsdom/renderHook 先例形状);B4 假倒计时→bar gate=**仅 `remainingMs` 在场才渲染**(不可执法窗零 bar);N1 锚点修正/N2 九窗型口径/N3 双镜像同步+pending 纯净断言

## 一、背景与动机

co-creator 2026-10-07 点名需求:「所有有时间限制的操作，都加一个倒计时的进度条」。

问题面:全部询问窗的超时**由 server 权威执法**(`SocketResponseProvider` setTimeout 到点自动弃权),但玩家侧**零时间可见性**——不知道自己还剩多少秒,超时打断呈「莫名窗消失」形态(2026-09-04 1v1 实测 bug 修复已让窗关闭显式化:promptClosed 事件 + 「⌛ 应答超时」日志,但**剩余时长**至今不可见)。本 feature 补呈现面:每个**可执法**限时窗带倒计时进度条,玩家对「还剩多久」有确定性预期。

## 二、现状基线(2026-11-24 立项实勘,锚点全亲读;v2 按复审复勘修正)

1. **timeout 值已在协议上**(shared/protocol/index.ts:77):`GamePrompt.timeout?: number`(秒)。engine 赋值站点——出牌阶段窗 `timeout: 60`(CardEffectResolver:64)/选牌窗族 `timeout: 15`(CardEffectResolver:1349/:1425/:1443)/ResponseManager 全部询问窗 `timeout: 30`(L279-679 系列 20+ 站点)。**N1 更正:v1 误列 :1371(麒麟弓注释行,非 timeout 站点)**
2. **执法单点且在线/离线对称**(server/SocketResponseProvider.ts:30):`(prompt.timeout ?? 30) * 1000` 挂 setTimeout——**缺省兜底 30s**;到点 resolve `{type:'none'}` + `onPromptClosed(playerId,'timeout')`;应答到达 clearTimeout。计时起点与 emitPrompt 同步同 tick(单点内先排 timer 后 emit,无异步间隙)。OfflineGameMode 人类座位复用同一 provider(:42/:135/:179),AI 座位走 Auto/OfflineAI 进程内即时应答**不进超时链**
3. **client 零消费**:`timeout` 仅存在于 socketClient.ts:52 **独立镜像**(N3:client GamePrompt 非 shared 导入,系手抄副本,新字段需两处同步)与 shared 类型定义,UI 无任何读取
4. **窗渲染面**:GameBoard 默认 prompt 条 `sg-prompt`(showDefaultPrompt 排除 viewTopRearrange/chooseFromRevealed/chooseFromZone 三型)+ 专用面板——GuanxingPanel(viewTopRearrange)/ChooseCardPanel(chooseFromRevealed/chooseFromZone)走 props;**RespondPanel(respondCard+optionalConfirm)/SuitSelectPanel(chooseSuit)/SkillTargetPanel(chooseTarget)与默认条同 DOM 并存**(App.tsx:1535-1580,B2 双条风险现场亲读)
5. **窗生命周期双通道同构**:在线 socket `game:prompt`/离线 poll 同一 `enqueuePrompt`→gameStore.promptQueue(append/dequeue slice(1)/clearPrompts);`game:promptClosed` 两通道均清窗+日志——bar 生存期=窗生存期,清窗时机现成
6. **重连不重发窗**(GameRoom.reconnectPlayer :156-179):仅 broadcastGameState,pending prompt 不重发——bar 无需 resync 语义
7. **B4 现场亲读**(OfflineGameMode.ts:515-528):离线弃牌提示系**裸 emit**(`emitToHuman('game:prompt', {type:'discard', timeout: 30, ...})`,注释自证「不挂 askForResponse…30s 超时假生命周期」)——它带 `timeout: 30` 却**无真实执法**;在线对应窗(GameRoom:727-739)走 provider 是真窗。**裸 emit 窗与 provider 窗的 timeout 值相同,唯一区分轴=provider 注入字段**(B4 gate 的根据)
8. **promptQueue 无窗 ID**:唯队首窗活跃,bar 只挂队首
9. **测试基建现状**(B3 依据):client 无 jsdom/@testing-library/vitest config(默认 node),全仓零 renderHook/act 先例;组件契约先例=props 驱动 `renderToString(React.createElement(...))`(gameOverUi.test.ts 形状);纯函数钉先例=judgeAnimation.test.ts 形状

## 三、修单形状(三层分工,engine 零 diff)

### 3.1 server 单点增广(协议扩展,additive)

`SocketResponseProvider.askForResponse` **wire 副本**注入 `remainingMs`(B1 定案:弃绝对 epoch,带 emit 时剩余毫秒):

```ts
const timeoutMs = (prompt.timeout ?? 30) * 1000;
this.emitPrompt(player.id, { ...prompt, remainingMs: timeoutMs });
```

- **为什么 remainingMs 而非 deadline**:在线模式 server/client 异机,仓内零时间同步字段——绝对 epoch 让 client 拿本地钟比 server 钟,偏移无界(快钟→bar 开窗即 0;慢钟→窗关 bar 残留)。remainingMs 是**与本地钟无关的相对量**,client 锚定本地接收时刻即得偏移消除的本地估计,与「deadline+serverNow 求 offset」数学等价而无需 server 暴露时钟
- **remainingMs 兼作可执法性标记**(B4 gate 的数据根据):计时起点与 emit 同 tick 同步,`remainingMs ≡ (prompt.timeout ?? 30)*1000`——值本身可由 timeout 推导,但**字段在场性**不可推导:provider 驱动窗(可执法)才有注入,裸 emit 窗(离线弃牌提示等假生命周期)永不带它。字段=「server 真的在为此窗计时」的一手声明
- 只增广 wire 副本:`pending.prompt` 保持原对象(进程内 AI 应答与引擎校验零触碰;server 钉断言其无 remainingMs,N3)
- 单点覆盖在线+离线(两模式人类座位同走本类),engine 纯净面不引 Date.now;向后兼容 additive,老 client 未知字段自然忽略
- **client 缺字段不猜测**(B4 定案:砍掉 v1 的「无 remainingMs 回落 timeout ?? 30」时长模式):monorepo 同版发布,回落模式只会给不可执法窗渲染假倒计时——`remainingMs` 缺席=无 bar,与「无执法无进度」语义严格对齐,同时消灭 client 侧 `?? 30` 镜像漂移面

### 3.2 client 纯函数层(B3 定案:数学单源,接线退薄)

新文件 `countdown.ts`,两个纯导出+一个组件,全部可 props 驱动钉死:

- **`countdownBarSite(prompt)`——窗型→bar 所有者单源矩阵**(B2 定案):

| 窗型 | bar 挂点 |
|---|---|
| playCard / respondCard / useSkill / discard / chooseTarget / optionalConfirm / chooseSuit | GameBoard 默认条 sg-prompt |
| viewTopRearrange | GuanxingPanel |
| chooseFromRevealed / chooseFromZone | ChooseCardPanel |

  返回 `'strip' | 'guanxing' | 'choose-card'` 之一或 null;useSkill 未发射(在用 9 窗型,联合 10 型,N2 口径)仍归 strip 位防未来启用漏挂。RespondPanel/SuitSelectPanel/SkillTargetPanel **不挂 bar**(其窗型归默认条)。三挂点各自 `countdownBarSite(prompt) === 本站点` 才渲染——**恰一条 bar 由矩阵单源结构性保证**,双条在形状上不可表达

- **`computeCountdown({remainingMs, receivedAtMs, nowMs})`——倒数数学**(B1/B3 定案):`localDeadline = receivedAtMs + remainingMs`;`leftMs = clamp(localDeadline - nowMs, 0, remainingMs)`;`leftSec = ceil(leftMs/1000)`;`fraction = leftMs/remainingMs`;`urgent = leftSec <= URGENT_THRESHOLD_SEC(5,v1 常量预留单点调,OQ-3)`。**只用本地钟差值,绝不过 server epoch**——时钟偏移在数学上不可表达;clamp 上界兜住接收处理延迟的单侧高估。receivedAtMs 由薄壳在 prompt 引用变更时捕获(Date.now),非 wire 字段

- **`<CountdownBar leftMs totalMs />` 纯呈现组件**:细进度条(width=fraction)+数字秒+urgent 态样式;prompt 无 remainingMs 时挂点侧根本不渲染(零足迹)

- **`usePromptCountdown(prompt)` 薄壳**(不单测):捕获 receivedAt + 500ms interval 推 nowMs + 调 computeCountdown;仓内无 renderHook/act 基建,契约由纯函数钉+组件 renderToString 钉承接(F009/F011 仓内文化)

### 3.3 挂点三处(矩阵单源,不新造轮子)

GameBoard 默认条 + GuanxingPanel + ChooseCardPanel 各挂一处,同一矩阵函数+组件单源。队首窗专属(promptQueue[0])。

## 四、红绿测试计划(B3 形状:纯输入钉,无 fake timer 依赖)

| 层 | 红相钉 |
|---|---|
| server(SocketResponseProvider) | emitPrompt spy 捕获 wire 副本:`remainingMs === (timeout ?? 30)*1000`;显式 timeout(15/60)按值换算;缺省 30000;**pending.prompt 无 remainingMs**(副本纯净,N3);其余字段原样透传 |
| client 矩阵 | `countdownBarSite` 对联合 10 型逐一钉:9 在用窗型各归其位恰一站点,useSkill 归 strip,未知窗型 null(零 bar 防御) |
| client 数学 | `computeCountdown`:**时钟偏移钉——receivedAtMs/nowMs 同加 N 分钟偏移,leftMs 不变**(B1 验收钉);正常倒数递减;clamp 两界(now 超前→0,now 滞后→不超过 remainingMs);ceil 秒;urgent 阈值边界(5s/6s);receivedAt+remainingMs 恰尽→leftMs 0 |
| client B4 gate | 裸 emit 形状 prompt(`timeout:30` **无 remainingMs**)→`countdownBarSite` 恒 null / CountdownBar 不渲染(离线弃牌提示零假 bar) |
| client 组件 | CountdownBar renderToString 契约:fraction width 样式/秒数文本/urgent class/零值态 |
| 挂点 | GuanxingPanel/ChooseCardPanel props 驱动 renderToString:带 remainingMs 的 prompt→bar 在场;无 remainingMs→无 bar(各一钉);GameBoard 默认条侧由矩阵钉+strip 条件承接 |

全绿后:client 全量 + server 全量 + 四包 typecheck;突变刀 ≥2(①砍 server 注入→wire 钉红+gate 全灭;②砍 clamp 上界→偏移/滞后钉红)。

## 五、非目标

1. **执法语义零改动**:server 独占权威,不引入 client 侧到点动作;断线期间计时继续(F024 era 窗重发缺失是独立已知行为,不混本批)
2. **timeout 数值调参**:30/60/15 清单维持现状,各窗型时长是否合理另行立项
3. **观战者**:F023 蒙版投影不投 prompt,观战侧天然无 bar
4. **多窗并行 bar**:仅队首,排队窗维持计数徽标现状
5. **旧 server 兼容回落**:monorepo 同版发布,`remainingMs` 缺席=无 bar(B4 定案),不做时长模式猜测

## 六、OQ 终案(v2 按管家裁定落定)

- **OQ-1 数据源语义**:**终案=server remainingMs + client 本地接收锚定**(deadline 方向保留,偏移消除按 B1 以相对量形态落地;clamps+偏移钉见 §4)
- **OQ-2 挂点策略**:**终案=窗型→所有者单源矩阵 3 挂点**(管家最简形态采纳;双条结构性不可表达见 §3.2)
- **OQ-3 视觉参数**:紧迫阈值 5s/数字秒显示/条色——operator 目验面,v1 常量单点预留(过)

## 七、验收标准

- ✅ AC-1 全部**在用 9 窗型**(联合 10 型,useSkill 未发射注记),可执法窗人类座位可见倒计时 bar(在线+离线),**每窗型恰一条**(B2)——证据:矩阵单源钉(联合 10 型逐一归位)+三挂点 mount 钉;管家核「恰一条」全仓结构性成立(仅 3 组件 import CountdownBar,无第四挂点)
- ✅ AC-2 不可执法窗零 bar:离线弃牌提示等裸 emit 窗无 remainingMs→无 bar(B4)——证据:gate 契约钉(裸 emit 形状→矩阵恒 null/组件零渲染)+strip 直钉反向面
- ✅ AC-3 时钟偏移免疫:client/server 钟差 N 分钟,bar 按真实剩余呈现(B1)——证据:偏移 N 分钟不变钉+clamp 两界钉;管家突变刀②(砍 clamp 上界)独立复现 1 红
- ✅ AC-4 server 独占执法不变:client 断网/后台节流下,窗关闭时机与现状逐位一致——证据:server 侧执法代码零改动(engine 零 diff),仅 additive 注入 wire 副本;旧契约钉换新钉(toHaveBeenCalledWith 全对象等值,系收紧)
- ✅ AC-5 协议 additive:engine 零 diff,pending.prompt 纯净,旧字段语义零变化——证据:注入钉真红 3(缺省/显式换算/纯净双钉)+管家独立核验(`toBe` 原对象+`'remainingMs' in` false+wire `not.toBe`)
- ✅ AC-6 红先绿后全链 + 突变刀咬合——证据:红相 `9c079b8`(server 真红 3+绿钉 2/client 模块级红 15+真红 3+绿钉 4)→绿相 `6ceb4ec`;突变三刀申报 3/1/3 红,**管家独立复现 3/2、1/26、3/24 逐位命中**
- ⏳ AC-7 operator 实机目验:任意对局中 bar 随窗出现/倒数走秒/≤5s 紧迫态/随超时或应答消失(离线 poll 1s 锚定延迟观察项≤1s 留目验)

## 八、终审段(管家独立实证,2026-11-24,零修单放行)

**独立验证矩阵**(管家本程实跑,不采信申报):server **271/271**(39 文件)+ client **379/379**(49 文件,含新增 27 钉)+ engine **881/881** 且 `7963fe5..HEAD` engine **零 diff** + 四包 typecheck + 根 build 全过。

**突变三刀独立复现**(每刀 mutate→跑→`git checkout` 还原,树净):

| 刀 | 申报 | 管家实跑 |
|---|---|---|
| ① 砍 server 注入 | 3 红 | ✅ 3 failed / 2 passed 逐位命中 |
| ② 砍 clamp 上界 | 1 红 | ✅ 1 failed / 26 passed |
| ③ 砍 B4 gate | 3 红 | ✅ 3 failed / 24 passed |

**关键面核验**:副本纯净双钉(`pending.prompt` `toBe` 原对象 + `'remainingMs' in` false;wire 面 `not.toBe` 独立副本);恰一条由全仓结构性保证(仅 GameBoard strip/GuanxingPanel/ChooseCardPanel 三组件 import CountdownBar,无第四挂点);红相补钉三钉全落位(①GameBoard strip 直钉 3 用例 ②gate 契约写死在矩阵函数,裸 emit 行与未知窗型同 null 路径 ③零/负 remainingMs 双面零 NaN);旧 emit 契约钉更新系收紧非削弱(`toHaveBeenCalledWith` 精确 wire 形状含 `remainingMs:30000`);f022 replay flake 终审全量复跑未重现(第 3 次历史观测 port 竞态,记录接受)。

**非阻塞观察两条**(知悉级,无需改动):①AI 兜底通道(GameRoom:655/OfflineGameMode:152 无 socket 分支)拿到的是增广副本(多 remainingMs 字段,AI 零消费)——与「pending.prompt 零触碰」不矛盾,措辞可更精确;②`usePromptCountdown` render 期写 ref——StrictMode(main.tsx 开启)双渲染幂等已核,receivedAt 偏差亚毫秒,stale `nowMs` 被 clamp 上界兜住(首帧满值,500ms 内校正),当前无风险。
