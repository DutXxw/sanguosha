---
feature_ids: [F002]
related_features: [F001]
topics: [server, multiplayer, socket.io, protocol]
doc_kind: spec
created: 2026-07-12
---

# F002: 多人对战 (Socket.io 在线模式)

> Status: completed (2026-09-04 收官审计——待完成两项均已被后续工作覆盖,详见「当前状态」) | Owner: @宪宪

## Why

让玩家通过浏览器连接服务器进行实时对战。在线模式是三国杀 Online 的核心体验，与单人 AI 模式互补。

## 架构概览

```
Client (React + Socket.io-client)
    ↕ Socket.io (WebSocket)
Server (Node.js + Express + Socket.io)
    ↕ GameRoom
    ├── SocketResponseProvider (异步响应桥)
    └── Game (规则引擎实例)
```

## 运行时 (packages/server/src/index.ts)

- **端口**: 3001
- **HTTP 端点**:
  - `GET /health` — 健康检查
  - `GET /api/heroes` — 返回全部 18 个武将信息 (名称/技能/势力/体力)
  - `POST /api/offline/start` — 启动单人离线 AI 对局
  - `POST /api/offline/action` — 提交离线模式下的玩家操作
  - `GET /api/offline/state/:playerId` — 拉取离线模式状态 + 事件队列
- **WebSocket** (Socket.io): 房间管理和游戏内实时通信

## 房间管理 (GameRoom)

### 生命周期

1. **创建房间** — 玩家连接时自动通过 `room:join` 创建或加入房间
2. **等待玩家** — 满员(5人身份局)且全部 ready 后自动开始
3. **游戏中** — SocketResponseProvider 桥接引擎和网络
4. **销毁** — 所有玩家离开后自动清理

### 数据结构

```typescript
interface RoomPlayer {
  socketId: string;   // Socket.io 会话 ID
  playerId: string;   // 引擎内玩家 ID (player_0 ~ player_4)
  name: string;       // 玩家昵称
  heroId: string;     // 选择的武将
  faction: string;    // 所属势力
  ready: boolean;     // 准备状态
}
```

### 支持的游戏模式
- `identity-5` — 5人身份局 (主公+忠臣+反贼×2+内奸)
- `identity-8` — 8人身份局 (F006 groupSize 参数化,E2E 放行)
- `1v1` — 单挑模式 (F006 P1 队列 + client 快速匹配+瞬断兜底)

## 通信协议 (Socket.io)

### Client → Server

| Event | Payload | 说明 |
|-------|---------|------|
| `room:join` | `{ roomId, name }` | 加入房间 |
| `room:ready` | — | 准备 |
| `room:selectHero` | `{ heroId }` | 选择武将 |
| `game:action` | `GameAction` | 执行游戏动作 |

### Server → Client

| Event | Payload | 说明 |
|-------|---------|------|
| `room:joined` | `{ roomId, playerId }` | 加入成功 |
| `room:joinFailed` | `{ reason }` | 加入失败 |
| `room:playerJoined` | `{ playerId, name, heroId, playerCount, maxPlayers }` | 其他玩家加入 |
| `room:playerLeft` | `{ playerId, playerCount }` | 玩家离开 |
| `room:playerReady` | `{ playerId, ready }` | 玩家准备状态 |
| `room:heroSelected` | `{ playerId, heroId }` | 玩家选将 |
| `game:start` | `{ players, mode }` | 游戏开始 |
| `game:state` | `GameState` | 游戏状态(含手牌隐私保护) |
| `game:prompt` | `GamePrompt` | 等待玩家操作 |
| `game:actionResult` | `{ action, success, result }` | 操作结果 |
| `game:error` | `{ action, error, message }` | 操作错误 |
| `game:roundStart` | `{ round }` | 回合开始 |
| `game:phaseStart` | `{ player, phase }` | 阶段开始(含自动弃牌处理) |
| `game:cardUsed` | `{ player, card, targets }` | 出牌 |
| `game:damage` | `{ target, source, amount }` | 伤害事件 |
| `game:playerDied` | `{ player }` | 武将阵亡 |
| `game:over` | `{ winner }` | 游戏结束 |

### GameAction (客户端提交的动作)

```typescript
interface GameAction {
  type: 'playCard' | 'useSkill' | 'respond' | 'discard' | 'pass';
  cardId?: string;
  skillId?: string;
  targetIds?: string[];
  cardIds?: string[];
}
```

### 手牌隐私保护

`game:state` 广播时对非玩家自己的手牌做模糊化处理(花色/点数/名称全部隐藏为牌背)，只暴露手牌数量。同一份 state 对每个玩家单独生成。`offline-sdk.ts` 在离线模式下也做同样处理。

## 响应桥 (SocketResponseProvider)

连接引擎异步等待机制与网络层面：

1. 引擎调用 `askForResponse(prompt, player, game)` → 通过 socket 向玩家推送 `game:prompt`
2. 玩家回复 `game:action` → `handleResponse` 将 action 转为 `CardResponse` 返回引擎
3. 超时 (默认 30s) → 自动传回 `{ type: 'none' }`
4. 支持 `cancelAll()` (游戏结束时清理挂起的响应)

支持的响应类型: `dodge` / `slash` / `peach` / `nullify` / `none`

## 手柄动作分发 (GameRoom.handleAction)

GameRoom 根据 action.type 分四路：

- **playCard**: 调用 `game.useCard()`，异步返回结果
- **discard**: 调用 `game.discardCards()`，同步
- **useSkill**: 通过 SkillResolver 检查 `canTrigger` → `resolve`，支持主动技能(仁德/制衡/青囊)
- **pass**: 结束当前阶段(出牌阶段或弃牌阶段)，自动触发 AI 回合

## 离线单挑模式 (OfflineGameMode)

单人 vs AI 的对战模式，通过 HTTP 轮询 API 驱动：

### 工作流

1. `POST /api/offline/start` — 创建对局，指定玩家武将
2. `GET /api/offline/state/:playerId` — 轮询状态 + 事件队列 (`drainEvents`)
3. `POST /api/offline/action` — 提交玩家操作
4. AI 回合自动执行 (500ms 延迟模拟思考)

### AI 玩家 (OfflineAIPlayer)

- 自动执行摸牌、出牌、技能、弃牌全流程
- 出牌 AI: 智能选择杀/桃/装备/锦囊，基于优先级评分
- 技能 AI: 评估 `shouldUseSkill()`，智能使用主动技能
- 响应 AI: 自动决定是否出闪/桃/无懈

## 测试覆盖

### Engine 测试 (132 tests)
- 规则引擎核心逻辑: Game, PhaseMachine, CardEffectResolver
- 技能系统: SkillResolver, 18 武将技能
- 装备效果: 青龙偃月刀/贯石斧/麒麟弓/青釭剑/八卦阵/雌雄双股剑
- 锦囊牌: 借刀杀人/桃园结义/五谷丰登/无中生有/过河拆桥/顺手牵羊/决斗/南蛮入侵/万箭齐发/桃园结义/五谷丰登
- 基础牌: 杀/闪/桃/酒
- 响应链: 无懈可击
- AI: 基础决策、出牌选择、技能选择
- 判定拦截: 鬼才(司马懿)/鬼道(张角)

### Server 测试 (66 tests)
- server.test.ts: 房间管理、协议、GameRoom 动作分发、断线重连 E2E（专属视角/中途断线不死锁/全员断线销毁）
- offline.test.ts: 离线模式集成、AI 自动回合
- auth.test.ts: F005 账号系统

**总计: 529 tests ✅** (engine 389 + client 25 + server 115, 2026-09-04 时点——覆盖明细以各包测试文件为准,上列分类为历史快照)

### Client 测试 (25 tests)
- 组件层: Card 组件 / PlayerSeat tooltip / skillTargeting / targeting 自指门控镜像(引擎 SELF_TARGET_FORBIDDEN 跨包单源)

## 当前状态

### 已完成
- [x] Server 基础框架 (Express + Socket.io)
- [x] 房间管理 (创建/加入/离开/准备)
- [x] 5人身份局模式
- [x] 手牌隐私保护广播
- [x] GameRoom 动作分发 (出牌/弃牌/技能/跳过)
- [x] SocketResponseProvider (异步响应桥 + 超时)
- [x] 事件广播 (回合/阶段/出牌/伤害/死亡/结束)
- [x] 离线模式 (HTTP 轮询 API + AI 对战)
- [x] OfflineAIPlayer (出牌/技能/响应全自动)
- [x] useSkill 在线处理 (主动技能)
- [x] 判定事件: 鬼才/鬼道拦截
- [x] 断线重连 (`GameRoom.reconnectPlayer` 按名匹配 + server `room:join` 路由优先走重连)
- [x] 断线自动代打 (出牌/弃牌阶段超时跳过, 覆盖开局即断与中途断线两种场景)
- [x] 断线重连 E2E 验证 (专属视角 state 隐私 / 中途断线不死锁 / 全员断线房间销毁)

### 待完成

（2026-09-04 收官审计:原两项均已被后续工作覆盖,无剩余项——）

- [x] ~~房间列表/匹配系统 (依赖 F006)~~ — **F006 已终审放行**(1v1 队列/房间列表 server+client 大厅/identity-8 八人局,304 tests),client 侧 MenuScreen 大厅+快速匹配在案
- [x] ~~client 组件层测试~~ — client 现有 4 测试文件 25 用例(组件/门控镜像层),--passWithNoTests 兜底成为历史

**收官已知非目标**(记录在案,operator 需要时再开):服务端无状态化(rooms/offlineGames 内存 Map,重启丢局)/持久化(Open Questions 遗留)/多人并发竞态的深度压测(现有 E2E 覆盖断线死锁与重连,未做并发压力审计)

## 依赖关系

- **F001 规则引擎 MVP** — 所有 Game 实例、技能解析、效果判断均来自 engine 包
- `@sanguosha/shared` — 共享类型定义 (`GameAction`, `GamePrompt`, `RoomConfig`)
- Socket.io — 实时通信基础

## 风险

- 异步 pending 响应+超时逻辑在重连场景下的状态一致性（断线回合死锁已修: `GameRoom.scheduleDisconnectedTurnSkip` 统一处理开局即断与中途断线; pending 响应在玩家离线时走 AutoResponseProvider 兜底）
- 同一房间多人并发操作时的竞态
- 服务端无状态化(当前 rooms/offlineGames 为内存 Map)

## Open Questions

- ~~是否需要独立的房间 ID 生成策略？当前直接复用 socket 传入的 roomId~~ — F006 匹配系统已落地房间管理链,现状满足 MVP
- ~~是否需要匹配系统？还是先手工建房间~~ — **已答**:F006 匹配系统(队列+房间列表+快速匹配)终审放行
- 是否需要持久化(MySQL/SQLite)？目前全部在内存 — **保持开放,记录为 MVP 非目标**:产品化部署前需 operator 拍板(重启丢局面)
