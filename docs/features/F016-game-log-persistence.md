---
feature_ids: [F016]
related_features: [F017, F015]
topics: [对局日志, 落盘, 调试基座, JSONL, 可观测性]
doc_kind: spec
created: 2026-09-06
---

# F016: 对局日志落盘（体验优化⑯，调试模式 F017 共用基座）

> Status: 已放行(管家 review 001901,2026-09-06)待 operator 目验 | Owner: 宪宪_研发

## Why

operator 2026-09-06 001895 指示：「可以优先开发日志落盘, 方便后续定位, 然后再开发调试模式」。诉求=每局日志持久化可查（复盘 / 查 bug / 喂调试模式 F017）。**现状基线**（管家 2026-09-05 07:10 取证，本 spec 复核确认）：client `gameLog` 纯内存态（App.tsx L85 state / L148 addLogEntry，回菜单清空），全 client 零 localStorage/sessionStorage/indexedDB；server/引擎对局结束即弃（GameRoom / OfflineGameMode 内存态 + eventQueue），全仓零文件写入。

### 本 spec 侦察增量（author 2026-09-06，修正基线一处关键认知）

- **「离线模式无 server 怎么办」的顾虑不成立**：离线模式同样跑在 **server 进程**内——`POST /api/offline/start` → `OfflineGameMode`（server 包 `game/OfflineGameMode.ts`），事件经 `emitToHuman`→eventQueue 由 client 轮询 `GET /api/offline/state/:playerId` 取走。**离线+在线全部对局均经 server 进程** → server 端统一落盘即双模式全覆盖，client 侧方案（localStorage/下载导出）整层不需要。
- **原始事件源 = 引擎 EventBus**：两条通道都在 `game.getEventBus().on(...)` 处转 emit（GameRoom L538-626 / OfflineGameMode L401-478，事件集同构：gameStart/roundStart/phaseStart/cardUsed/damageTaken/healAfter/drawAfter/dieAfter/judgeAfter/heroReplaced/gameOver）。落盘挂 **EventBus 层**（原始未脱敏事件）而非 emit 面——server 本地文件无防作弊泄漏面，且 `drawAfter` 原始载荷含完整牌面（`cards`），对「定位发牌问题」价值直接。
- **牌堆可取**：`Game.getState().cardPile` 暴露当前摸牌堆（Game.ts L811-822）——gameStart 时记一份**初始牌堆快照**入 header，调试模式「指定发牌」复盘可对照（F017 基座价值点）。
- server 测试基建：`vitest` 裸跑无 config 文件 → 需新增 `vitest.config.ts` + setup 设测试环境日志关闭，防测试污染 repo 目录。

## What（单批：recorder 单文件 + 双通道同构接线 + 测试基建）

1. **`packages/server/src/game/GameLogRecorder.ts`**（新文件，单职责）：
   - 每局一个 JSONL 文件：`<logDir>/YYYY-MM-DD/<HHmmss>-<mode>-<gameKey>.jsonl`（`gameKey`=room id 或离线 playerId；同名冲突追加 `-2` 序号）。
   - 每行一条 `{ t: ISO 时间戳, seq: 单调递增, type, data }`；`type='meta'` 头行（mode/players(id/name/heroId/faction)/createdAt/初始牌堆快照 pile）、`type='summary'` 尾行（winner/durationMs/eventCount，gameOver 时写）。
   - `fs.appendFileSync` 逐条落盘——对局事件频率低（每秒数条），同步写换崩溃安全（定位场景宁全勿快），零 flush 时序复杂度。
   - `attachGameLogRecorder(game, opts)` helper：创建 recorder + 挂 EventBus 固定事件集 + gameStart 记牌堆快照 + gameOver 记 summary。**落盘失败不伤对局**——write 包 try/catch 记 console.error，零抛出（日志是观测面，不能成为对局新故障面）。
   - 目录配置：env `SANGUOSHA_GAME_LOG_DIR`，缺省 `<server cwd>/logs/games`；设为 `off`/`none` 时整体关闭（attach 直接 no-op）。
2. **双通道同构接线（各一行）**：`OfflineGameMode` 构造末尾（game 构建后）与 `GameRoom` startGame（game 构建后）各调一次 `attachGameLogRecorder(this.game, {...})`——与既有「离线在线同构（家规）」接线惯例一致。
3. **测试基建**：`packages/server/vitest.config.ts` + `tests/setup.ts`（setup 设 `SANGUOSHA_GAME_LOG_DIR=off`）——**生产默认开、测试默认关**；显式测试落盘行为的用例自行指向 tmpdir。

## Acceptance Criteria

- [x] AC-1: 任一离线局完成 → logDir 下生成 JSONL：meta 头行（mode/players/pile 快照）+ 事件行序与引擎事件序一致 + summary 尾行（winner/durationMs/eventCount）——GameLogRecorder 单测 7 用例 tmpdir 注入断言全行结构（create+record+close 全行结构 / close 后迟到事件零副作用 / 同秒同 key `-2` 序号 / resolveGameLogDir 三态 / attach 真实 Game 挂接事件流含牌堆快照 / off 全链零写 / 不可建目录零抛出）
- [x] AC-2: 在线局同构落盘——attach 双通道同构接线（GameRoom/OfflineGameMode 各一行）；单测以真实 Game 挂接断言事件流落盘与 off 零写；现有在线 e2e 在 `off` 下零感知零回归（181/181）
- [x] AC-3: 落盘故障不伤对局——logDir 指向被文件占位路径 → create 返回 null 零抛出（单测实证，stderr 可见吞错日志）；写入失败同路径 console.error 吞错；现有全仓测试零回归
- [x] AC-4: 测试环境零污染——server vitest.config.ts+tests/setup.ts 注入 `off`，全仓跑毕 `packages/server/logs` 与根 `logs` 双确认不存在；GameLogRecorder 单测 tmpdir 显式开启
- [ ] AC-5: 接线保真 = review 亲验（+operator 后续目验顺带确认 logs/games 产生文件）

## 落地批注（author 2026-09-06）

- **review 裁定（管家 001901）**：放行 ✅——commit 直读亲验（bc935d2，8 files +506/-1）+ 全仓独立复跑（server 181/181）+ AC-1~5 逐条核证据 + 接线处 faction 字段真实性核验（GameRoom L486-492，非虚字段）。AC-5 review 侧亲验完成，operator 目验顺带确认 logs/games 产生文件即可（非阻塞）。
- **留观 1 项（nit 级，reviewer 001901 登记）**：`write()` 失败路径 seq 不递增——append 抛错后磁盘恢复，后续成功行 seq 与丢行前重复（正常路径严格单调；故障降级路径丢行场景完整性本已破坏，与跳号影响同量级；下游按 seq 查缺需知此语义）。非阻塞。

## 原始落地批注（实现时）

- **接线面**：`GameLogRecorder.ts` 新文件（~190 行，单职责）+ GameRoom/OfflineGameMode 各一行 attach + import——离线在线同构（家规）。
- **eventCount 语义定案**：summary 的 eventCount = 对局事件行数（不含 meta/summary 自身）——红绿一轮校准（首版把 meta 也计了，测试钉出，实现改）。
- **gameStart 事件行本身也落盘**（除 meta 头行外）——完整事件流复盘无缺口，meta.createdAt 与 gameStart 行并存不冗余。
- **测试基建**：server 引入首个 `vitest.config.ts`（environment: node + setupFiles）——现有测试显式 import vitest，默认行为零漂移（181/181 实证）。
- **测试账**：engine 520 / client 158 / server 181（+7：GameLogRecorder 单测）= **859 绿**；四包 typecheck 零错；AC-4 零污染双目录实证。
- **F017 衔接**：meta 头行 pile=gameStart 时刻（引擎发牌前 emit）完整初始洗牌序——调试模式「指定发牌」复盘直接对照。

## 非目标（显式收口）

- client 侧 localStorage / 导出按钮（离线也走 server，无需求面）
- 自动清理 / 保留上限策略（按日期分目录，人工清理即可；上限策略待真实痛感另立项）
- 日志回放 UI / 回放引擎（属 F017 调试模式范围，本 feature 只交付可解析的落盘文件）
- 多局日志聚合索引 / 检索工具

## Dependencies

无外部依赖——EventBus 双通道锚、`getState().cardPile`、env 配置面全部就绪。F017 调试模式以本 feature 的 JSONL 为定位输入（共用基座，先行落地）。

## Risk

- **同步 IO 对局内延迟**：事件频率低（对局级非帧级），appendFileSync 每秒数次微秒级写盘不可感；若未来出现高频事件（如逐帧动画事件）再演进 buffer 化（YAGNI，不做预留）。
- **测试污染**：attach 是生产默认开——setup `off` 兜底 + 单测 tmpdir 显式注入，AC-4 断言钉死。
- **文件名冲突**：同秒同 key 重开局——`-2` 序号后缀，单测覆盖。
