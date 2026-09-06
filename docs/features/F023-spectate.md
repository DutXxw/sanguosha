---
feature_ids: [F023]
related_features: [F006, F002, F022]
topics: [观战, 在线基建, 房间, 蒙版投影]
doc_kind: spec
created: 2026-09-06
---

# F023: 观战模式（批1：进房观战+蒙版实况）

> Status: 批1 开发中 | Owner: 宪宪_研发

## Why

operator 002037 全权授权路线（002033 提案「1和2并行开工,然后开发3456,无需我来推进」）第 ⑥ 项=**在线基建深化**（断线重连增强/观战/战绩）。reviewer 复审 F017 批2 后明确「⑤⑥ 排期自决」。⑥ 三子项排期自决裁定：

- **观战先做**：唯一无 operator 意愿依赖（战绩=要不要留档、断线增强=真人局痛感均未发生）的子项；且观战本身降低「拉真人局」门槛（不来打也能看），反哺 ⑥ 自身前提。
- ⑤ AI 插画 v2 暂缓：本 harness 未暴露 image-generation 能力 + 审美拍板系 operator 软门——样本先行批待能力可用再启。
- 断线重连增强/战绩：批2 候选池（等真实痛感/留档决策）。

## 安全边界定案（author 自决）

1. **观战投影=蒙版视图**：观战者收到的是「对所有人保密」的第三视角——全场手牌一律牌背（card_back）、身份仅主公/阵亡可见、lineup/lineupIndex 全剥离。**不开天眼**：观战开天眼=多人局作弊面破口（报点），与 F010 防作弊族同哲学；调试面开天眼走 F017 批2（server 开关门控），两通道互不混线。
2. **观战者天然惰性**：不占座位、不进 players 表——handleAction/selectHero/setReady 按 socketId 找 player 落空即 no-op，无需新增拦截层（结构保证优于补丁拦截，测试钉死）。
3. **观战不造房**：`room:spectate` 只进**已存在**房间（`rooms.get` 落空即拒）——观战请求不得 materialize 幽灵房（大厅轮询过滤 0 人房的既有防线不破）。
4. **单出口投影**：观战态并入既有 `broadcastGameState`（对局态唯一投影出口，F017 批2 debugSyncState 同款）——身份/手牌/装备蒙版规则一处维护，不旁路开新广播面。

## What（批1）

1. **engine**：零改动（观战是呈现面，引擎无观战概念）。
2. **server**：
   - `GameRoom`：`spectators` 表（socketId→name）+ `addSpectator/removeSpectator/getSpectatorCount`；`broadcastGameState` 扩展：players 个性化投影后，向全部观战者发**观战投影**（蒙版规则见安全边界 1）；`addSpectator/removeSpectator` 广播 `room:spectatorJoined/Left`（含计数，供对局日志）；
   - `index.ts`：`room:spectate` 挂载（socket.join(roomId) 复用既有 emitToRoom 广播通道=房间事件免费可达；game 未开局时观战者只收房间事件，开局/动作后收观战投影）；disconnect 路径补 `removeSpectator`；空房删除条件补 `spectatorCount===0`（观战者不再被提前拆房）；
   - `roomList.ts`：`RoomSummary.spectatorCount`（大厅可见热度和）。
3. **client**：
   - `SocketClient` 加 spectate 模式（connect 发 `room:spectate`；防御性跳过 `room:joined` 的 playerId 赋值——观战者不持座）；
   - App `handleSpectate`：进观战会话，`myPlayerId` 置空=全部操作 UI 自然只读（`currentPlayerId===myPlayerId` 恒假，结构保证）；
   - `MenuScreen` 房间行加「👁 观战」按钮 + 观战人数显示。

### 非目标（批2 候选池）

- 观战聊天/房间内观战者列表 UI；观战断线重连（观战态无状态，刷新重进即可）；GC 对「0 座位纯观战房」的豁免（10 分钟 TTL 足够宽）；录像观战（读 F016 落盘=F022 已覆盖）。

## Acceptance Criteria

- [x] AC-1: 挂载——对存在房 `room:spectate` → `room:spectated` 回执+计数广播；对不存在房 → `room:spectateFailed`（不造房）
- [x] AC-2: 观战投影蒙版——开局后观战者收到 game:state：全场手牌=card_back 背面、身份仅主公/阵亡可见、lineup 剥离、currentPlayerId/winner 照发
- [x] AC-3: 实况跟随——对局内变更（调试 setHp 同款通道）后观战者收到更新投影（单出口传播实证）
- [x] AC-4: 惰性——观战者发 game:action/selectHero/room:ready 全部零副作用（找不到 player 即 no-op，对局状态不变）
- [x] AC-5: 生命周期——观战者断线计数回落；空房删除条件含 spectatorCount（观战在场不被拆房）；RoomSummary 带 spectatorCount
- [x] AC-6: client——SocketClient spectate 模式不持座；MenuScreen 观战按钮渲染；观战会话 myPlayerId=''=操作面天然只读
- [x] AC-7: 回归护栏——全仓绿+四包 typecheck 零错（批1 零破坏：既有玩家路径零改动断言）

## 落地批注（author 2026-09-06）

- **交付面（10 文件）**：server（GameRoom spectators Map+addSpectator/removeSpectator/getSpectatorCount+broadcastGameState 观战投影分支[蒙版第三视角]+对局中挂载即时视图；index.ts room:spectate 挂载[幂等守卫+不存在的房显式拒]+disconnect 补 removeSpectator+拆房条件补 spectatorCount===0；roomList RoomSummary.spectatorCount）/ client（socketClient spectate 模式[room:spectate 挂载+room:joined 防御性守卫——观战不持座]+App handleSpectate[myPlayerId 置空=操作面天然只读]+MenuScreen 房间行 👁 观战按钮[stopPropagation 防误填房号]+spectatorCount 显示[0 不显]+screens.css 观战钮样式）/ **engine 零改动**（观战是呈现面）。
- **测试账**：server 196→**202**(+6:f023-spectate——单元 4[计数与广播/蒙版投影双向钉[观战全场背面+玩家自见手牌]/惰性五通道 no-op/RoomSummary 字段]+E2E 2[真 socket 挂载→蒙版态→setHp 实况跟随→断线回落+纯观战房不被拆房])/client 196→**198**(+2:观战按钮+👁N 渲染两用例)。全仓 **951 绿**（engine 551/server 202/client 198）+四包 typecheck 零错。
- **测试适配 1 处**：roomList.test 精确等值断言补 spectatorCount: 0（字段扩容，非护栏弱化）。
- **安全默认**：观战投影不开天眼（全场手牌背面+身份仅主公/阵亡）——报点即作弊，与 F010 防作弊族同哲学；调试开天眼走 F017 批2 开关门控，两通道不混线。
- **留观（非阻断）**：①GC 对「0 座位纯观战房」无豁免（10 分钟 TTL 足够宽,批2 候选）；②观战者可收 room:spectatorJoined 广播含 name（无敏感面）；③观战会话切菜单后 socketClient 全量复位走既有 handleBackToMenu（零新增清理面）。
- **operator 目验路径**：双窗口——A 正常匹配进房打牌，B 大厅房间行点「👁 观战」→ B 看到实况（全员牌背）+ 对局日志跟随 + 终局面板；房间列表显示 👁N。

## Dependencies

F006 房间/广播基建、F002 在线对局全就绪。无外部依赖。

## Risk

- **观战投影与玩家投影的规则漂移**：两套蒙版规则并存于同一方法——靠「同一出口+共享字段构造」收敛，测试双向钉（玩家视角自见手牌 vs 观战视角全背面）。
- **观战者重连语义**：观战无状态，断线=重进即可（refresh 即重挂载）——不做观战重连协议。
- **1v1/kof 无身份场**：identity 本为空——蒙版规则「仅主公/阵亡可见」下全场 unknown，与玩家互见同款，无泄漏面。
