---
feature_ids: [F044]
related_features: [F043, F042, F033, F036]
topics: [server, phase, authority, manual-channel, dsl]
doc_kind: spec
created: 2026-10-07
---

# F044: 手动通道相位轴权威缺口存量收口——三通道如实上报真实相位(BACKLOG 观察项兑现)

> Status: **spec 立项·送审中**(2026-10-07,co-creator「继续」000691=进度汇报立场排序#1 开工信号;来源=F043 spec 终审注记#1 reviewer 挖出+BACKLOG 观察项在案)｜ Owner: @宪宪_研发 ｜ 侦察:2026-10-07 实勘闭环(三通道锚点+手动技全量普查+canTrigger 消费面+提交形态三源核实)

## Why

- **观察项原文**(BACKLOG 2026-09-27,F043 spec 终审注记#1):三手动通道 event 构造 `phase:'play'` 硬编码(GameRoom:358/OfflineGameMode:293/OfflineAIPlayer:128)——「出牌阶段」时机半轴 server 侧零权威校验,自己回合**任何相位**提交手动技均被构造成 `phaseStart:play` 事件过 trigger 匹配,与「服务端权威」原则有缺口
- **可利用面**:恶意/误操作客户端在摸牌/判定阶段提交 useSkill(如制衡)→ 通道谎报 `phase:'play'` → canTrigger 匹配通过 → 技能在非出牌阶段生效(制衡在摸牌阶段换牌=绕过弃牌阶段代价,官方语义破坏)
- **F043 只修了新路径**:黄天 actor 轴走 `checkActorAxisGate` phase_gate(定案8,`getCurrentPhase()!=='play'` 拒),存量全手动技族共享缺口原样——本批一次收口,**不逐技修**(补锅匠反模式)

## 实勘盘点(2026-10-07)

### 缺口单点与权威现状

| 面 | 锚点 | 现状 |
|---|------|------|
| 通道谎报点×3 | GameRoom:358 / OfflineGameMode:293 / OfflineAIPlayer:128 | `eventData={phase:'play',...}` 硬编码;`triggerType=def.trigger.split(':')[0]` 派生(event.type 无谎) |
| **engine 权威已在位** | SkillResolver:163-167 | `trigger.includes(':')` → `[timing,phase]=split(':')` → `event.data.phase!==phase` 拒——**canTrigger 本就是相位轴语义权威**,缺口纯属通道层谎报 input |
| 拒绝 UX 面 | GameRoom:398 canTrigger false 分支 | canTrigger 拒=actionResult `success:false` 如实上报(F043 批1 注记「canTrigger 拒走下方 success:false 同款 UX」),非静默 |

### 存量手动技人口普查(useSkill 三通道实际服务面)

全仓 active 技 35 项 trigger 分布:**`phaseStart:play` ×28**(rende/zhiheng/qingnang/wusheng/longdan/fanjian/dimeng/qixi/lijian/kuru/jieyin/lianhuan/quihu/guose/daqi 全族)+ **非 play 相位声明 ×7** 全数**不经三通道**:

| 技 | trigger | 真实通道 | 实勘锚 |
|---|---------|---------|--------|
| 观星 guanxing | `roundStart` | 专用 `viewTopRearrange` action 类型(protocol :59),不走 useSkill | client App.tsx:1521 promptQueue 分支 |
| 好施 haoshi | `phaseStart:draw` | 引擎自动触发链(Game.triggerSkills phaseStart:draw 真实事件) | AI/client 提交面零命中 |
| 双雄分诊 shuangxiong | `phaseStart:draw` | F036 批4b 服务端分诊(finishTurnSetup 摸牌决策点,server 权威驱动) | gameStore shuangxiongJudgeColor 授权流 |
| 双雄「当决斗」 | 同上 | **playCard 通道** `asCardName:'决斗'`(非 useSkill) | App.tsx:1211 transformMode 分支 |
| 据守 jushou | 无 trigger | 引擎直调(Game.ts:325/:625) | 非手动技 |
| 琉璃 liuli | 无 trigger | 响应窗(CardEffectResolver:608) | 非手动技 |
| 黄天 huangtian | `phaseStart:play`+actor 轴 | useSkill 通道但已带 checkActorAxisGate phase_gate | F043 定案8 |

**结论:三通道真实人口=28 项 `phaseStart:play` 手动技+黄天(actor 轴自带门)。如实上报相位对全人口零行为破坏——28 项全部只在 play 相位合法,修复后合法路径零 diff,非法路径(非 play 相位提交)从「假成功」变「真拒绝」。**

## 方案

### 定案1(核心):通道如实上报真实相位,权威单源留在 engine

三通道 `phase: 'play'` → `phase: game.getPhaseMachine().getCurrentPhase()`(各通道 game 引用同名在位)。canTrigger `:166` 既有检查自动成为真权威——**server 零新增解析/零新 gate 函数/零 trigger 正则镜像**(F043 批3「资格轴单源」同款纪律:server 侧自行 split trigger 必然制造镜像漂移面)。非相位 trigger(如 `roundStart`)无 `:` 段,canTrigger 不查 phase,如实上报零影响。

### 定案2:拒绝 UX 维持 canTrigger 既有面,不加专用前置门

相位拒绝走 canTrigger false → actionResult `success:false`(与 faction filter 拒/once 拒同族 UX)。不仿 actor-gate 加显式前置拒——前置门需 server 侧自行解析 trigger 相位段=定案1 明确避免的镜像。AI 通道(OfflineAIPlayer)canTrigger 拒=跳过本动作既有语义,零改动。

### 定案3:修复后 eventData.phase=真实相位,成功路径可观测面零 diff

28 项合法技全部只在 play 相位提交成功 → 修复后成功路径 `data.phase` 值不变('play')。skillTriggered 下游消费者(shuangxiongJudgeColor 授权窗等)零感知。

## AC

1. **AC-1 拒绝轴**:摸牌阶段(phase machine 推至 draw)提交 `useSkill{skillId:'zhiheng'}` → actionResult `success:false` + 引擎状态零变化(制衡未发动/手牌零变化);GameRoom+OfflineGameMode 双通道同钉
2. **AC-2 合法路径零回归**:play 相位提交同技全绿(存量套件天然覆盖,28 项族回归=全仓绿)
3. **AC-3 真实相位上报钉**:构造 event 断言 `data.phase===getCurrentPhase()`(非硬编码 'play')——用非 play 相位提交后的拒绝路径间接钉(拒绝 event 内 phase=真实值)
4. **AC-4 AI 通道兜底钉**:OfflineAIPlayer 在 draw 相位被驱动的 useSkill 提案 → canTrigger 拒跳过(循环继续不挂死)
5. **AC-5 黄天零回归**:actor 轴 phase_gate 语义不变(它读 `getCurrentPhase()` 非 eventData,天然不受影响,回归钉守护)
6. **AC-6 观星/好施/双雄/据守/琉璃零回归**:非通道技全量套件零 diff(普查结论的可执行证明)

## OQ

- **OQ-①(记档,非阻塞)**:非相位 trigger 手动技经 useSkill 通道提交的相位权威——观星(trigger roundStart)是唯一人口,专用 UI 在位但 socket 层理论上可提交 `useSkill{skillId:'guanxing'}`(canTrigger 无相位段可查→match type 即过→play 相位提前观星)。严重度低(须本人+提前信息非破坏性)。终态方向=DSL 显式 `phaseWindow` 字段(数据驱动),v1 不做留档;触发力=未来新增非相位段手动技或 operator 实测关切
- **OQ-②(裁量,reviewer 定)**:AC-1 拒绝的 client 提示语——canTrigger false 走既有 `❌ 操作失败` 通用面,不加「非出牌阶段」专用文案(与 faction 拒同族粒度)。若 reviewer 认为时机类拒绝需要专属反馈,转实现批加错误码

## 批切分

- **批1(本 spec 唯一实现批)**:三通道各一行如实上报+红先绿后钉族(AC-1~6)。预估 diff ≤10 行实现+测试文件两份(server 双通道+AI 兜底),存量零迁移
