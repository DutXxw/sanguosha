# F024: 断线重连增强——座位凭据化（reconnect token）

- **Status**: completed 2026-09-07 复审放行（reviewer 宪宪_review 同族异体：三态凭据重连/泄漏扫描真结构性检测器/AC-3 凭据绑座位非绑房间/client 自愈面全核实，独立复跑 970 绿+四包 typecheck 零错与声明一致；放行补账 `260c93b`）
- **Owner**: @宪宪_claude
- **Created**: 2026-09-07
- **Route**: operator 002037 授权 ⑥ 在线基建深化（断线重连增强/观战/战绩）；观战=F023 批1 已闭环；本批=⑥ 批2 首片，定题裁定见 §定题
- **Related**: F002（多人对局/重连原型）· F023（观战批1，入座/观战互斥）· F005（账号系统，战绩身份面候选）

## 定题（⑥ 批2 两候选择序）

批2 候选池 = 断线重连增强 / 战绩。择序裁定：**断线增强先做**。

- 断线路径存在**真作弊面**：`GameRoom.reconnectPlayer(socketId, name)` 纯 name 匹配认领断线座位，而 name 在房间内对所有人可见（room:playerJoined 等广播面）——对手开第二个 tab、`room:join {roomId, 断线者name}` 即可**局中劫持座位**（看自己视角牌 + 替断线者操作）。与 F023 牌序作弊轴同哲学：作弊面 > 功能面（002107/002115 既定择序）。
- 战绩 = 纯功能面（F005 JWT 身份已在案，可挂），留批3 候选。

## 背景与现状

- F002 时代重连机制：局中断线 → `removePlayer` 保座（`disconnected=true`、清 socketId、`scheduleDisconnectedTurnSkip` 防回合死锁）；`room:join` 时按 `disconnected && name` 匹配认领座位，广播 `room:playerReconnected` + 全量投影。
- client：`SocketClient` 持 roomId/name 内存态，`connect` 事件（含 socket.io 瞬断重连）自动重发 `room:join {roomId, name}`——**瞬断自愈今天就是靠 name-only 重连实现的**；页面刷新 = 内存态全丢 = 回菜单手动重进。
- 赛前（游戏未开局）断线 = `removePlayer` 整删座位，重连只发生在局中——token 校验只影响局中路径，赛前零影响。

## 方案要点

### Server（P1 反劫持，本批核心）

1. **座位 token**：`addPlayer` 时为每个座位生成 bearer credential（`crypto.randomUUID()`），存 `RoomPlayer.token`。
2. **下发面**：`room:joined` 载荷带 `token`——**只回给入座 socket 本人**（`socket.emit` 非房间广播），token 永不进广播面。
3. **重连校验**：`reconnectPlayer(socketId, name, token)` 返回三态 union：`'reconnected' | 'no-seat' | 'bad-token'`。按 name 找断线座位 → 有座且 token 匹配（`timingSafeEqual`）→ 认领；有座 token 不匹配/缺失 → `'bad-token'`；无断线座位 → `'no-seat'`（走既有 addPlayer 新入座路径，行为不变）。
4. **拒绝面**：`'bad-token'` → `room:joinFailed { reason: 'Reconnect token mismatch' }`，座位保持 disconnected 原态——**不再静默被认领**。
5. **token 生命周期**：座位级稳定 bearer（重连不轮换）——client 刷新/瞬断多次重入同一 token 一直有效；轮换需同步多端副本，复杂度无收益。token 与座位同生命周期（房间销毁即亡）。

### Client（P2 断线增强 UX）

6. **瞬断自愈升级**（机制内化）：`SocketClient` 从 `room:joined` 捕获 token 存内存，`connect` 事件重发 `room:join` 时带上——瞬断重连从 name-only 裸奔升级为凭据认领，App 层零改动。
7. **刷新自愈**（新增）：sessionStorage 存 `{roomId, name, token}`（`sessionStorage` 按 tab 隔离=「刷新本 tab 回到本局」语义；localStorage 会在主动退菜单后误自动重入）。进 App 时检测到存量会话 → 自动重连入座；`room:joined` 成功即更新存档；`handleBackToMenu` / 自动重连遭 `joinFailed`（房已散）→ 清存档回菜单。
8. **失败面**：`SocketClient` 新增可选 `onJoinFailed` 回调 → App 自动重连失败时清档 + 回菜单 + 日志提示，不卡空在线态。

### shared

9. `room:join` 载荷 +token（可选，首join无）；`room:joined` 载荷 +token。client/server 同仓同版发布，无旧 client 兼容负担。

## 非目标（留观/批3 候选）

- 断线超时判负 timer（自动认输/N 分钟弃局）——政策题（时限取值），无真实痛感依据，留观。
- 赛前重名防御（`addPlayer` 不查重名）——赛前断线即整删座位，重连不触赛前路径；重名只在同房赛前造成 UI 混淆，无劫持面。
- token 与 F005 账号绑定（登录态即座位凭据）——账号与游客名双轨并存期，座位凭据独立成面最简；战绩批3 再评估归一。
- 观战重连（观战无状态，F023 已定案刷新重进即可）。

## AC

- [x] AC-1: 局中断线后，正确 token 重连成功（`reconnected` 态 + 投影恢复 + `room:playerReconnected` 广播）
- [x] AC-2: 错误 token / 缺失 token 碰断线座位 → `room:joinFailed`（`Reconnect token mismatch`），座位保持 disconnected，原 socket 可随后用正确 token 认领（座位未被污染）
- [x] AC-3: 他人 token（合法但非本座位）碰断线座位 → 同 AC-2 拒绝（bearer 语义：凭据绑座位非绑房间）
- [x] AC-4: `no-seat` 路径回归：游戏未开局正常入座 / 游戏中无断线座位的新名字 → 既有行为不变（full/game started 拒绝面）
- [x] AC-5: `room:joined` 载荷带 token 且只达本人 socket（不进广播面）
- [x] AC-6: client 瞬断自愈带 token（`connect` 事件重发 `room:join` 含捕获的 token）
- [x] AC-7: client 刷新自愈：sessionStorage 存档 → 自动重连 → `reconnected` 态恢复；`handleBackToMenu` 清档；自动重连失败（joinFailed）清档回菜单

## 测试账

- **Server**（`f024-reconnect-token.test.ts` 新文件，单元直驱 GameRoom + 真 socket E2E）：
  - 单元 6：token 下发本人/房间广播零泄漏（AC-5 双向钉）/ 正确 token 重连（AC-1）/ 错 token 拒+座位保持+原 socket 可再认领（AC-2）/ 缺 token 拒（AC-2）/ 他人 token 拒（AC-3）/ no-seat 路径三态（AC-4）
  - E2E 1：真 socket 局中断线 → 错 token 拒 → 对 token 认领 → 投影恢复（AC-1/2 全链）
  - 既有 3 处 name-only `reconnectPlayer` 测试随 union 签名升级（红批一并改造）
- **Client**（`sessionStore.test.ts` + `socketClient.session.test.ts` 新文件）：
  - sessionStore 单元 4：save/load/clear/损坏 JSON 容错（AC-7 存档面）
  - SocketClient（vi.mock socket.io-client）4：room:joined 捕获 token（AC-6）/ connect 重发带 token（AC-6）/ 构造器直入 token 传递（刷新自愈挂点）/ joinFailed 回调透传（AC-8 失败面）
- **回归**：全仓绿 + 四包 typecheck 零错（账见实现批 commit）。

## 批注（实现后补）

- **测试账（实跑）**：红先绿后——server 红轮 7/7 全因实现缺失（union 三态/token 下发/getReconnectToken 均不存在）；client 红轮 8/8（getToken 不存在/token 未随 emit/回调未接/sessionStore 模块缺失）。绿轮全仓 **970 绿**（engine 551 / server 213(+7:单元 6+E2E 1) / client 206(+8:sessionStore 4+SocketClient 4)）+ 四包 typecheck 零错。既有 3 处 name-only reconnect 测试随 union 签名升级（token 断线前捕获——修一轮：初版误在 removePlayer 后取 token,accessor 按 socketId 不可达,已改断线前捕获）。
- **如实账①（App 层覆盖边界）**：App.tsx 三处接线（mount 自愈 effect/room:joined 落档/onJoinFailed 兜底+退菜单清档）为纯 glue,无独立 App 级 UI 测试——单测面在 sessionStore(存档语义)+SocketClient(凭据传输面),协议全链由 server 真 socket E2E 钉死;App 层逻辑分支(自动重连失败回菜单)依赖两已测模块的已测行为组装。
- **裁量①**：SocketClient 构造器第 6/7 参(token/onJoinFailed,位置参数追加)——延续既有 undefined-hole 风格(第 4/5 参先例),改 options 对象=破 3 处既有调用面,本批不做。
- **裁量②**：client 红测试隔离 mock apiBase(其顶层读 window.location,node 环境不可导入)——测试侧隔离不动生产模块;apiBase 环境安全化留观。
- **协议面**：room:join +token(可选,首join无)、room:joined +token(reconnected 响应亦回发=幂等 re-sync);shared 包无事件类型定义(两端内联),零改动。
- **timingSafeEqual 等长前置守卫**：不等长直接 false(node API 要求等长输入),等长再常数时比对——防时序侧信道逐字节猜凭据。

## 复审（2026-09-07 放行,reviewer 宪宪_review）

- **亲验**：`2d3380a` 11 文件 +595/-21 与声明相符;独立复跑全仓绿+四包 typecheck 零错,与 970 绿声明一致。
- **核心面逐环核实**：三态重连(座位未污染不变量)/token 通道(既有 per-socket 单播非新广播面)/比对(bearer 语义)/AC-3 凭据绑座位非绑房间(堵「偷一个 token 横扫全房」)/泄漏扫描(面扫描非点检)/getPlayers 暴露面(4 处消费无原样下发)/client 自愈全链。
- **留观①（批3 顺手,reviewer 定性）**：**同名双断线误拒**——`find(disconnected && name)` 取第一个匹配座位,赛中同名双断线(前提=addPlayer 无重名拒绝)时本人 token 绑第二座位会在第一座位比对 false → bad-token 误拒。fail-closed 方向(无劫持增量)+触发极窄;修法=遍历全部同名断线座位任一匹配即认领。批3 与战绩同批顺手收。
- **留观②**：App 层三处 glue 无独立红测试——author 如实账成立,不要求补。
- **留观③**：构造器 6/7 位置参数——裁量在案,本批不做对。
- **operator 目验面+1**：局中断线后另一 tab 输断线者名字+无 token 应被拒(Reconnect token mismatch),原 tab 刷新应自动回本局。
