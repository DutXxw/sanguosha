---
feature_ids: [F006]
related_features: [F002]
topics: [server, matching, matchmaking, rooms]
doc_kind: spec
created: 2026-08-27
---

# F006: 匹配系统

> Status: in-progress | Owner: @宪宪_claude

## Why

当前在线模式只能靠手动输入 roomId 建房/加入（F002），没有"快速匹配"和"房间列表"。三国杀 Online 的核心体验是点一下就开打。匹配系统也是 F002 完成的最后一项依赖。

## 设计总览

```
Client                    Server                        GameRoom
  │ match:join {name,mode}   │                              │
  ├──────────────────────────┤ MatchQueue                   │
  │                          │  ├─ 无人排队 → queued          │
  │                          │  └─ 有人等待 → 创建 GameRoom ──►│ (空房)
  │ match:matched {roomId}   │       返回双方 socketIds      │
  │◄─────────────────────────┤                              │
  │ room:join {roomId}       │ （复用 F002 现有建房/重连路径） │
  ├──────────────────────────┼──────────────────────────────►
```

**关键设计决策**：匹配成功只负责"创建空房 + 通知双方 roomId"，玩家入座仍走 F002 已有的 `room:join` 路径——不重复造入座逻辑，断线重连、选将、ready 全部免费继承。

## 阶段规划

### Phase 1 — 快速匹配队列 (1v1) 【当前】
- `MatchQueue` 类（纯逻辑、可单测，roomFactory 注入）
- Socket 事件：`match:join {name, mode}` → `match:queued | match:matched {roomId}`；`match:cancel`
- 断线自动出队
- `getOrCreateRoom(roomId, mode)` 支持 mode 参数（原硬编码 identity-5）

### Phase 2 — 房间列表 【✅ 完成】
- ✅ `GET /api/rooms` 列出房间摘要（roomId / mode / playerCount 在线数 / maxPlayers 容量 / gameStarted）
  - `roomList.ts`: `toRoomSummary` 纯映射 + `createRoomsRouter` 工厂（authRouter 同风格,真实 HTTP 集成测试）
  - `GameRoom` 新增公开访问器 `getMode()` / `getMaxPlayers()`（原私有 getMinPlayers 改名统一——开局条件与容量上限同源）/ `hasStarted()`；addPlayer 容量三元已去重复用 getMaxPlayers()
- ✅ client 大厅：多人卡片内轮询 `GET /api/rooms`(4s)，展示模式/在线数/对局中标记，点击行填入房间号；**过滤 playerCount===0 的房间**——手动建房在首个玩家连入时才产生(必有座)，0 人房只会是 GC 待回收的匹配幽灵房

### Phase 3 — 身份局匹配 【进行中】
- **groupSize 语义**（review 澄清项落档）：groupSize 指**该 mode 的满编成局人数**，不是"组队"。
  - identity-5 = 5 个独立玩家在同一队列凑满即开局；MVP 无预组队概念（与 Phase 1 边界一致：不做技能/分数/组队匹配）。1v1 即 groupSize=2 的既有行为。
- `MatchQueue` groupSize 参数化：
  - mode→groupSize 映射表内置（`1v1: 2`、`identity-5: 5`），成局判定从"有人等待即二人成局"泛化为"队列长度达 groupSize 整批出队"
  - **未登记 groupSize 的 mode 直接抛错**，绝不 fallback 默认值（延续 F1 复审反静默降级；服务端白名单之外还有这一道防御）
- server 白名单放开 `identity-5`（identity-8 依旧显式 `match:rejected`，属后续阶段）
- client 快速匹配区新增身份局入口（复用既有排队 UI 与 matched 流程）
- socket 级集成用例：5 客户端凑局 → 全员收到同一 roomId → 各自 room:join 座位号 0..4

### Phase 4 — Client 快速匹配 【按钮+等待页已完成;剩余两项待做】
- ✅ 匹配等待页（可取消）→ matched 自动 `room:join`
  - `matchClient.ts`: 轻量排队客户端，只管 match:join/cancel，matched 后断开由既有 SocketClient 入座；connect 前发起的 join 缓存补发
- ⏳ socket 级集成测试 happy path：`match:join → matched → room:join`（review 观察项 F5，需 index.ts 可测化导出 startServer）
- ⏳ client 匹配超时回退提示（matched 事件瞬断兜底）

## 通信协议新增 (Socket.io)

| Event | 方向 | Payload | 说明 |
|-------|------|---------|------|
| `match:join` | C→S | `{ name, mode }` | 加入匹配队列 |
| `match:queued` | S→C | `{ mode }` | 已进入队列等待 |
| `match:matched` | S→C | `{ roomId, mode }` | 匹配成功，去 join 这个房间 |
| `match:canceled` | S→C | `{ mode \| null }` | 取消排队 ack（null=本就未在排队） |
| `match:rejected` | S→C | `{ reason }` | mode 不在白名单（放行 1v1 / identity-5；identity-8 属后续阶段） |

## HTTP API 新增

| Endpoint | Payload | 说明 |
|----------|---------|------|
| `GET /api/rooms` | — | `{ rooms: RoomSummary[] }`，含 roomId/mode/playerCount/maxPlayers/gameStarted |

## 边界与规则

- 同一 socketId 重复 `match:join` 幂等（不产生两个队列位）
- 排队者离开（disconnect）自动出队，避免"幽灵占位"
- 成局即时性：1v1 第二人加入瞬间开房；不做技能/分数匹配（超出 MVP）
- 队列按 mode 分道，互不可见
- **mode 白名单**：当前仅放行 `1v1`；identity-5 属 Phase 3（需 groupSize 支持 N 人成局），identity-8 更后。非白名单显式 `match:rejected`，绝不静默降级（F006 F1 复审项）
- **空房 GC**：匹配创建的空房若双方从未入座将无人触发删除路径——server 每 60s sweep 一次"0 座位且存活 ≥10min"的房间（F006 F2 复审项）；房间一旦有人入座即由 disconnect 路径接管生命周期

## 测试覆盖 (Phase 1)

- 双人先后 join → 第二人触发成局，返回双方 socketIds 与共享 roomId，roomFactory 以正确 mode 调用一次
- 单人 join → queued，不成局
- cancel(socketId) → 出队，此后新来者仍 queued（`match:cancel` 与 disconnect 共用）
- 同一 socketId 重复 join 幂等
- 不同 mode 分道排队互不匹配

## 依赖关系

- **F002 多人对战** — 复用 GameRoom 全生命周期与协议
- `@sanguosha/shared` — RoomConfig 类型

## Open Questions

- Phase 2 房间列表是否需要密码房？→ 待 co-creator 定
- 未来是否引入天梯分？→ 愿景层问题，不在 MVP
