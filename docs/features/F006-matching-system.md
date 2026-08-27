---
feature_ids: [F006]
related_features: [F002]
topics: [server, matching, matchmaking, rooms]
doc_kind: spec
created: 2026-08-27
---

# F006: 匹配系统

> Status: completed（四阶段全部闭环，2026-08-27 终审放行）| Owner: @宪宪_claude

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

### Phase 1 — 快速匹配队列 (1v1) 【✅ 完成】
- `MatchQueue` 类（纯逻辑、可单测，roomFactory 注入）
- Socket 事件：`match:join {name, mode}` → `match:queued | match:matched {roomId}`；`match:cancel`
- 断线自动出队
- `getOrCreateRoom(roomId, mode)` 支持 mode 参数（原硬编码 identity-5）
- 复审加固：白名单收紧/空房 GC/cancel ack（F1-F3 复审项）

### Phase 2 — 房间列表 【✅ 完成】
- ✅ `GET /api/rooms` 列出房间摘要（roomId / mode / playerCount 在线数 / maxPlayers 容量 / gameStarted）
  - `roomList.ts`: `toRoomSummary` 纯映射 + `createRoomsRouter` 工厂（authRouter 同风格,真实 HTTP 集成测试）
  - `GameRoom` 新增公开访问器 `getMode()` / `getMaxPlayers()`（原私有 getMinPlayers 改名统一——开局条件与容量上限同源）/ `hasStarted()`；addPlayer 容量三元已去重复用 getMaxPlayers()
- ✅ client 大厅：多人卡片内轮询 `GET /api/rooms`(4s)，展示模式/在线数/对局中标记，点击行填入房间号；**过滤 playerCount===0 的房间**——手动建房在首个玩家连入时才产生(必有座)，0 人房只会是 GC 待回收的匹配幽灵房

### Phase 3 — 身份局匹配 【✅ 完成】
- **groupSize 语义**（review 澄清项落档）：groupSize 指**该 mode 的满编成局人数**，不是"组队"。
  - identity-5 = 5 个独立玩家在同一队列凑满即开局；MVP 无预组队概念（与 Phase 1 边界一致：不做技能/分数/组队匹配）。1v1 即 groupSize=2 的既有行为。
- `MatchQueue` groupSize 参数化：
  - mode→groupSize 映射表内置（`1v1: 2`、`identity-5: 5`），成局判定从"有人等待即二人成局"泛化为"队列长度达 groupSize 整批出队"
  - **未登记 groupSize 的 mode 直接抛错**，绝不 fallback 默认值（延续 F1 复审反静默降级；服务端白名单之外还有这一道防御）
- server 白名单放开 `identity-5`（identity-8 依旧显式 `match:rejected`，属后续阶段）
- client 快速匹配区新增身份局入口（复用既有排队 UI 与 matched 流程）
- socket 级集成用例：5 客户端凑局 → 全员收到同一 roomId → 各自 room:join 座位号 0..4

### Phase 4 — Client 快速匹配 【✅ 完成】
- ✅ 匹配等待页（可取消）→ matched 自动 `room:join`
  - `matchClient.ts`: 轻量排队客户端，只管 match:join/cancel，matched 后断开由既有 SocketClient 入座；connect 前发起的 join 缓存补发
- ✅ socket 级集成测试：`index.ts` 可测化导出 `startServer({port}) → {app, httpServer, io, matchQueue}`（进程入口拆至 main.ts），真实连接覆盖双人/五人凑局全链、白名单拒绝、断线出队、cancel ack
- ✅ 排队瞬断兜底：`MatchClient.onDisconnected`（主动 teardown 先移 listener 不误报）→ UI 复位并明示重新匹配；取舍=不做"静默自动重排队列"（server 重启全员无感重排会掩盖真实断线）

### 后续阶段 — identity-8 八人局放行 【✅ 完成】
> 决策来源：owner 2026-08-27「继续开发吧」拍板（Decision Packet B 项）
- server 白名单放开 `identity-8` + `MODE_GROUP_SIZES` 登记 `'identity-8': 8`——双闸门同步（前置侦察确认 GameRoom/engine/roomFactory 全链早已支持，放行只是闸门层两行 + 文案）
- client 匹配入口扩为三模式（纵向两行布局：256px 卡片横排三按钮折行）；`handleQuickMatch` 类型联扩
- 测试语义翻转：原「identity-8 不在白名单被显式拒绝」护栏随放行翻转为「入队不被拒」；单元层"未登记 mode 抛错"代表的棒交给 `ladder`
- 新增 `integration.identity8.e2e.test.ts`：8 客户端凑局→入座→选将→ready→开局全链 + IDENTITY_8 视角矩阵护栏（`[lord, loyalist×2, rebel×4, spy]`，自见+主公公开+他人 unknown，identity5 版泄漏洞回归的同构防线）

## 通信协议新增 (Socket.io)

| Event | 方向 | Payload | 说明 |
|-------|------|---------|------|
| `match:join` | C→S | `{ name, mode }` | 加入匹配队列 |
| `match:queued` | S→C | `{ mode }` | 已进入队列等待 |
| `match:matched` | S→C | `{ roomId, mode }` | 匹配成功，去 join 这个房间 |
| `match:canceled` | S→C | `{ mode \| null }` | 取消排队 ack（null=本就未在排队） |
| `match:rejected` | S→C | `{ reason }` | mode 不在白名单（当前放行 1v1 / identity-5 / identity-8） |

## HTTP API 新增

| Endpoint | Payload | 说明 |
|----------|---------|------|
| `GET /api/rooms` | — | `{ rooms: RoomSummary[] }`，含 roomId/mode/playerCount/maxPlayers/gameStarted |

## 边界与规则

- 同一 socketId 重复 `match:join` 幂等（不产生两个队列位）
- 排队者离开（disconnect）自动出队，避免"幽灵占位"
- 成局即时性：1v1 第二人加入瞬间开房；不做技能/分数匹配（超出 MVP）
- 队列按 mode 分道，互不可见
- **mode 白名单**：当前放行 `1v1` / `identity-5` / `identity-8`。非白名单显式 `match:rejected`，绝不静默降级（F006 F1 复审项）；白名单之外第二道防御是 groupSize 表未登记抛错
- **空房 GC**：匹配创建的空房若双方从未入座将无人触发删除路径——server 每 60s sweep 一次"0 座位且存活 ≥10min"的房间（F006 F2 复审项）；房间一旦有人入座即由 disconnect 路径接管生命周期

## 测试覆盖 (全阶段, server 96 tests)

**单测（MatchQueue）**
- 双人 join → 第二人触发成局，返回双方 socketIds 与共享 roomId，roomFactory 以正确 mode 调用一次
- identity-5：前 4 人 queued，第 5 人整批 FIFO 成局；成局后清空重开
- identity-8：前 7 人 queued，第 8 人整批 FIFO 成局（后续阶段放行随附）
- 未登记 groupSize 的 mode 抛错（含 size<2 畸形表防御；代表 mode 用 ladder）
- 自定义 groupSizes 注入（trio=3）映射数据驱动可测
- cancel 出队 / 同一 socketId 幂等 / 不同 mode 分道互不匹配

**socket 级集成（startServer({port:0}) + 真实 socket.io 客户端）**
- 双人 1v1 与 5 人 identity-5 凑局 → 全员同房 matched → room:join 座位号正确
- identity-8 放行入队不被拒（原"被拒不入任何队列"护栏随放开翻转语义）
- 五人局开局全链 E2E：IDENTITY_5 视角矩阵（泄漏洞回归护栏）+ 主公先行 + 手牌蒙版 + 满体力不变量
- 八人局开局全链 E2E：IDENTITY_8 视角矩阵同构防线 + 同上运行态不变量
- 排队中断线自动出队（轮询 getQueueLength 消除异步竞态断言）
- cancel ack；不满成局的残队在用例尾部自清理

## 依赖关系

- **F002 多人对战** — 复用 GameRoom 全生命周期与协议
- `@sanguosha/shared` — RoomConfig 类型

## Open Questions

- ~~**identity-8 匹配**~~ → **已放行**（owner 2026-08-27「继续开发」拍板，见「后续阶段」章节；前置风险已被五人局实战验证 + 泄漏洞修复压住）
- `QueuedPlayer.name` 当前为死数据（P1 F4 遗留未消费）——若后续不做"通知对手名"可删字段，留观中
- **App.tsx `handleConnect` 孤儿连接防御**（`25ccf26` 留观）：当前不可达——进 online 唯一入口在 menu 态、彼时 `socketClient` 恒 null；**将来若在线模式内新增匹配/入房入口，动手前必须先补"连接前 disconnect 旧 SocketClient"防御行**，否则重复连接会积累孤儿 socket
- Phase 2 房间列表是否需要密码房？→ 待 co-creator 定
- 未来是否引入天梯分？→ 愿景层问题，不在 MVP
