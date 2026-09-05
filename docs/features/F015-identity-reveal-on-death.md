---
feature_ids: [F015]
related_features: [F007, F008]
topics: [身份局, 阵亡亮身份, dieAfter, 防作弊投影, 呈现面]
doc_kind: spec
created: 2026-09-06
---

# F015: 身份局阵亡亮身份（体验优化⑮）

> Status: 已放行(管家 review 001875,2026-09-06)待 operator 目验 | Owner: 宪宪_研发

## Why

operator 12:46 诉求（001788 同批登记）：「身份局内，玩家阵亡后，要亮出他的身份」——官方语义：阵亡即揭示身份牌。**现状基线**（管家 12:47 三面取证）：dieAfter 事件锚就绪（载荷 `{player, killer}` 无身份字段）、server 双通道已上 wire（`game:playerDied`：GameRoom 在线/OfflineGameMode 离线）、client 纯文案 `💀 X 阵亡` 零身份揭示。

### 本 spec 侦察增量（author 2026-09-06，修正基线一处表述）

- **遮蔽层真实位置**：基线称「getState 快照身份遮蔽(Game.ts L235)」——实况精化：L235 是 **gameStart 事件 emit** 的遮蔽（仅 lord 明示）；`getState()` 本身**裸露** identity（L808-810 `{...p}` 全展开）。真实遮蔽层 = **在线 GameRoom.broadcastGameState per-socket 投影**（L688-691：自己可见自己 + lord 公开 + 其余一律 `unknown`；手牌蒙版同理）。
- **离线/在线不对称（F015 直接相关）**：`OfflineGameMode.getHumanState()`（L354-377）**不遮蔽 identity**（只遮 hand 蒙版/lineup 保密投影）——离线模式数据面开局即含全场真实身份（UI 未渲染故 operator 无感）。影响：**座位徽标面离线零 server 改动**（数据已达，纯 client 渲染）；在线模式需放开投影规则（死亡者条件）。
- **dieAfter 触发面广于「玩家出局」**：KOF 阵亡换将（F007）武将死同样发 dieAfter——呈现面必须 mode 门禁，否则换将被误呈现为「玩家出局亮身份」。
- 在线 `game:playerDied` 是 `emitToRoom(event.data)` 原样透传（GameRoom L605-607 / OfflineGameMode L458-460）——**载荷加字段双通道零接线改动**。identity8 e2e 对死亡广播的断言是逐字段（player/killer）非全形状——additive 兼容。

## What（单批：引擎一行附载 + client 双呈现面 + 门禁）

1. **引擎载荷附载**：`Game` dieAfter emit（L707）扩为 `{ player, killer, identity: player.identity }`——官方唯一合法泄漏点，单一真相源；两 wire 通道零改动透传；技能触发链消费 dieAfter 为 additive（filter 按字段读，多字段不扰）。
2. **client 死亡日志身份词**：`formatDeathLog` 扩展——身份中文映射（lord=主公/rebel=反贼/loyalist=忠臣/spy=内奸；与 gameOverUi WINNER_LABELS 家族对齐，单源落点落码定）。
3. **座位徽标面（operator 诉求主兑现）**：
   - 在线投影放开死亡者：`broadcastGameState` identity 投影条件 `p.identity === 'lord'` → `p.identity === 'lord' || p.isDead`（**只放开 isDead，未死亡者防作弊面不动**）；
   - `PlayerSeat` 对 `isDead` 玩家渲染身份徽标（文案/色块形态落码定，sg-seat 家族样式）。
4. **mode 门禁（scope=identity-5/8）**：KOF 换将阵亡非出局、1v1 两方明示——揭示面不呈现。门禁落点：client mode 判据现成（App `offlineMode`/`roomMode` 双 state，formatDeathLog/PlayerSeat 调用链可传导），引擎一律附载（数据完整性）+ client 按 mode 渲染（策略在呈现层）。

## Acceptance Criteria

- [x] AC-1: 身份局任一角色阵亡 → 双通道 `game:playerDied` 载荷含真实 identity（在线 emitToRoom 全房间=官方死亡即公开；离线 emitToHuman 同构）——engine f015-dieafter-identity 3 用例（四身份+kof 换将+lord 无 killer）+ identity8 e2e 两死亡流载荷断言（loyalist/rebel）
- [x] AC-2: 防作弊不回归——在线投影未死亡且非 lord 且非自己 → identity 仍 `unknown`（identity5/8 e2e 防作弊护栏扩展断言：死亡者=真实值 + 幸存非主公=unknown 双向钉）——identity8 e2e「主公杀忠臣」非特权观者(座位2)四断言:死亡者 loyalist 放开/幸存 rebel unknown/自见面/主公开面回归护栏(管家观察①);identity5 开局视角矩阵保持(死亡流护栏收敛单点 identity8,免重复基座)
- [x] AC-3: client 死亡日志带身份词（「💀 X 阵亡（反贼）」形态）——formatDeathLog 扩展+IDENTITY_LABELS 单源(gameOverUi.ts,与 WINNER_LABELS 互指注释)+未知值防御;3 用例
- [x] AC-4: 阵亡玩家座位亮身份徽标（在线+离线双模式；未死亡者无徽标）——PlayerSeat isDead×identity 双条件渲染+金底文字徽标(sg-seat__badge--identity);离线三处映射白名单补 identity/isDead 透传(getHumanState 数据已达,零 server 改动);renderToString 5 用例
- [x] AC-5: KOF/1v1 局零揭示呈现（KOF 换将阵亡不误呈现为玩家出局亮身份）——App identityGate(offlineMode/roomMode startsWith('identity'))+identityGateRef 即时读(离线 poll effect deps 不含 offlineMode 陈旧闭包前例);门禁在调用层传 undefined,formatter/engine 附载不动;client 门禁面用例
- [ ] AC-6: 接线保真 = review 亲验 + 实机目验（001753 校准口径）——待 管家 review + operator 目验

## 落地批注（author 2026-09-06）

- **OQ 定案**：OQ-1 引擎附载（单行 killPlayer 唯一出口覆盖）/ OQ-2 双面同批 / OQ-3 新建 IDENTITY_LABELS（gameOverUi.ts）/ OQ-4 金底黑字文字徽标（sg-seat badge 家族第 4 成员）——全按推荐落点。
- **坑记（家族第 N 例：跨包解析走 dist）**：server e2e 首跑红（wire payload identity=undefined）——根因=server 解析 `@sanguosha/engine` 走 `dist/index.js`（构建产物停在我的 engine 改动前），非代码错；`pnpm --filter @sanguosha/engine build` 重建后全绿。改 engine 后跑 server 测试须先重建 engine dist。
- **测试账**：engine 520（+3）/ client 158（+10：formatDeathLog 3+IDENTITY_LABELS 2+徽标 renderToString 5）/ server 174（两死亡流用例内扩断言不增数）= **852 绿**；四包 typecheck 零错。
- **review 裁定（管家 001875）**：放行 ✅——commit 直读亲验 + 全仓独立复跑成立，门禁改判程序合规确认（可逆自决）；非阻塞观察①留观：kof 换将「阵亡+换将」双日志若 operator 觉冗余，属 F007 旧呈现话题另开条目，非 F015 面。
- **AC-6 目验注记**：目验前需重启 `dev:server`——后端非 watch，现跑进程仍是 F015 前代码；engine dist 已重建，重启即生效。vite 前端自动跟随（HMR/页面重载）。

## Dependencies

无外部依赖——dieAfter 锚、双通道 playerDied wire、client 死亡消费、mode 判据（offlineMode/roomMode state）全部就绪。

## Risk

- **dieAfter 载荷消费面**：技能触发链（triggerSkills 分发）读 event.data 为字段级——additive 无扰；identity8 e2e 死亡广播断言逐字段 additive 兼容（已核实）。
- **投影规则改动回归面**：`|| p.isDead` 放开只影响死亡者——AC-2 双向断言钉死；lord 分支语义不变。
- **KOF 语义混淆**：换将阵亡也走 dieAfter+playerDied——AC-5 门禁防误呈现；门禁判据若发现 client state 缺 mode 字段（在线 game:state 是否带 mode 待落码核实），回落用 roomMode state（开局时 setRoomMode 已存）。

## Open Questions

1. **载荷位置**：引擎 dieAfter 附载（推荐——单一真相源+双通道零接线）vs server 双通道各自附载（两处同构重复）。
2. **呈现面范围**：日志+座位双面同批（推荐——operator 诉求完整兑现，座位面在线改动仅一个投影条件）vs v1 日志 v2 座位（诉求兑现打折）。
3. **身份词单源**：gameOverUi WINNER_LABELS（主公方/反贼方/内奸，缺 loyalist）扩展为身份词映射 vs 新建 IDENTITY_LABELS——落码定（WINNER_LABELS 是阵营终局话术，语义≠身份牌面，倾向新建映射+两处注释互指防漂移）。
4. **徽标形态**：文字徽标 vs 色块+tooltip——落码定（sg-seat 家族样式惯例）。
