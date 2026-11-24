---
feature_ids: [F045]
topics: [countdown, prompt-window, ui, protocol-extension]
doc_kind: spec
created: 2026-11-24
---

# F045: 限时操作倒计时进度条

> **Status**: **spec v1 送审**(2026-11-24 立项,窗口空档预授权——任务 `0001791381726429` 登记文「待『继续』或窗口空档立项 spec」,队列空档条件已满足)

## 一、背景与动机

co-creator 2026-10-07 点名需求:「所有有时间限制的操作，都加一个倒计时的进度条」。

问题面:全部询问窗的超时**由 server 权威执法**(`SocketResponseProvider` setTimeout 到点自动弃权),但玩家侧**零时间可见性**——不知道自己还剩多少秒,超时打断呈「莫名窗消失」形态(2026-09-04 1v1 实测 bug 修复已让窗关闭显式化:promptClosed 事件 + 「⌛ 应答超时」日志,但**剩余时长**至今不可见)。本 feature 补呈现面:每个限时窗带倒计时进度条,玩家对「还剩多久」有确定性预期。

## 二、现状基线(2026-11-24 立项实勘,锚点全亲读)

1. **timeout 值已在协议上**(shared/protocol/index.ts:77):`GamePrompt.timeout?: number`(秒)。engine 全窗型已赋值——ResponseManager 全部询问窗 `timeout: 30`(L279-679 系列共 20+ 站点)/出牌阶段窗 `timeout: 60`(CardEffectResolver:64)/选牌窗族 `timeout: 15`(CardEffectResolver:1349/1371/1425/1443)
2. **执法单点且在线/离线对称**(server/SocketResponseProvider.ts:30):`(prompt.timeout ?? 30) * 1000` 挂 setTimeout——**缺省兜底 30s**(prompt 无 timeout 字段照 30 执法);到点 resolve `{type:'none'}` + `onPromptClosed(playerId,'timeout')`;应答到达 clearTimeout。OfflineGameMode 人类座位复用同一 SocketResponseProvider(:42/:135/:179),AI 座位走 Auto/OfflineAI 进程内即时应答**不进超时链**
3. **client 零消费**:全 client 代码 `timeout` 仅存在于 socketClient.ts:52 类型镜像(协议字段照抄),UI 无任何读取——数据在线路上,呈现面缺口实锤
4. **窗渲染面五处**(挂点现成):GameBoard 默认 prompt 条 `sg-prompt`(showDefaultPrompt 覆盖 playCard/respondCard/discard/chooseTarget/optionalConfirm/chooseSuit 六型,:74-76 仅排除三专用窗型)+ 四专用面板全持有 `prompt: GamePrompt` prop——RespondPanel(respondCard)/SuitSelectPanel(chooseSuit)/GuanxingPanel(viewTopRearrange)/ChooseCardPanel(chooseFromRevealed/chooseFromZone)
5. **窗生命周期双通道同构**:在线 socket `game:prompt`(App.tsx:298→enqueuePrompt)与离线 poll diff(App.tsx:472 同一 enqueue)共用 gameStore.promptQueue(append/dequeue slice(1)/clearPrompts);`game:promptClosed`(reason='timeout')两通道均清窗+记日志——**bar 生存期=窗生存期,清窗时机现成**
6. **重连不重发窗**(GameRoom.reconnectPlayer :156-179):仅 broadcastGameState 全量投影,pending prompt 不重发——断线期间窗在 client 侧消失、server 计时继续到点自动弃权(既有已知行为)。含义:bar 无需考虑重连 resync 语义,生存期与窗严格同生共死
7. **promptQueue 无窗 ID**:GamePrompt 无唯一标识字段,排队仅计数徽标(GameBoard :87 队列 length),唯队首窗活跃——bar 只挂队首,与既有呈现语义一致

## 三、修单形状(三层分工,engine 零 diff)

### 3.1 server 单点增广(协议扩展,additive)

`SocketResponseProvider.askForResponse` **wire 副本**注入 deadline:

```ts
const timeoutMs = (prompt.timeout ?? 30) * 1000;
this.emitPrompt(player.id, { ...prompt, deadline: Date.now() + timeoutMs });
```

- **只增广 wire 副本**:`pending.prompt` 保持原对象(进程内 AI 应答路径与引擎校验零触碰)
- 单点覆盖在线+离线(两模式人类座位同走本类),engine 纯净面不引 Date.now
- **向后兼容**:additive 字段,老 client 未知字段自然忽略;协议注释 `deadline?: number`(epoch ms,server 计时起点+timeout*1000)

### 3.2 client 纯函数层(红先绿后主体)

- `usePromptCountdown(prompt)` hook:剩余秒 = `max(0, ceil((deadline - now)/1000))`;prompt 有 deadline 走 wall-clock(对网络延迟/后台标签页 interval 节流自校正——每 tick 重算非累减);无 deadline 防御回落「收到时刻 + (prompt.timeout ?? 30) 本地时长模式」(与 server 缺省兜底镜像,同款 `?? 30`);key=prompt 对象引用(新窗=新对象,计时自动重置;窗关闭=引用离场,cleanup)
- `<CountdownBar left total />` 纯呈现组件:细进度条(width=fraction)+ 数字秒;剩余 ≤5s 紧迫态样式;renderToString 零 jsdom 契约测试(F009 先例)
- **纯展示零动作**:bar 走到 0 不触发任何 client 行为——执法权独占在 server,窗关闭由既有 promptClosed 通道承接(「⌛ 应答超时」日志已在),bar 仅让玩家看见同一条时间轴

### 3.3 挂点五处(共享组件,不新造轮子)

sg-prompt 默认条(GameBoard)+ RespondPanel + SuitSelectPanel + GuanxingPanel + ChooseCardPanel 各挂一处,同一 hook+组件单源。队首窗才有 bar(promptQueue[0]),与既有呈现面一致。

## 四、红绿测试计划

| 层 | 红相钉 |
|---|---|
| server | deadline 增广:emitPrompt spy 捕获 wire 副本含 deadline≈now+timeoutMs;显式 timeout(15/60)按值;缺省 30s 兜底;prompt 其余字段原样透传 |
| client hook | fake timers:tick 递减/wall-clock 模式对时钟偏移自校正/新 prompt 引用重置/卸载 cleanup/无 deadline 回落时长模式/剩余 0 不为负 |
| client 组件 | renderToString 契约:fraction width/秒数文本/紧迫态 class ≤5s/prompt null 渲染零足迹 |
| 挂点 | 五面板 renderToString:prompt 在场时 bar 元素在场(每处一钉) |

全绿后:client 全量 + server 全量 + 四包 typecheck;突变刀 ≥2(①砍 deadline 注入→server 钉红;②hook 回落分支删 `?? 30` 镜像→回落钉红)。

## 五、非目标

1. **执法语义零改动**:server 独占权威,不引入 client 侧到点动作;断线期间计时继续(窗重发缺失是 F024 era 独立已知行为,不混本批)
2. **timeout 数值调参**:30/60/15 清单维持现状,各窗型时长是否合理另行立项
3. **观战者**:F023 蒙版投影不投 prompt,观战侧天然无 bar(无需处理)
4. **多窗并行 bar**:仅队首,排队窗维持计数徽标现状

## 六、Open Questions(reviewers 裁)

- **OQ-1 数据源语义**:server deadline(epoch ms,本 spec 立场)vs 纯 client 时长计时(零协议改动)。立场=deadline:网络延迟使时长模式恒高估 Δt、后台标签页节流使累减计时漂移,而 bar 的价值恰在临零时的可信度;成本一个 additive 字段
- **OQ-2 挂点策略**:五窗各挂共享组件(本 spec 立场,bar 语义属窗)vs 全局单一浮条(F029 壳先例,churn 最小但与窗视觉解耦)
- **OQ-3 视觉参数**:紧迫阈值 5s/数字秒显示/条色——呈现细节,operator 目验面,v1 常量实现预留单点调

## 七、验收标准

- AC-1 全部六类默认窗型 + 三专用窗型,人类座位可见倒计时 bar(在线+离线)
- AC-2 server 独占执法不变:client 断网/后台节流/时钟偏移下,窗关闭时机与现状逐位一致
- AC-3 协议 additive:engine 零 diff,旧字段语义零变化
- AC-4 红先绿后全链 + 突变刀咬合
- AC-5 operator 实机目验:任意对局中 bar 随窗出现/倒数/紧迫态/随超时或应答消失
