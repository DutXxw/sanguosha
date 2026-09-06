---
feature_ids: [F017]
related_features: [F016, F008]
topics: [调试模式, 指定发牌, 引擎注入, 离线模式, 大特性]
doc_kind: spec
created: 2026-09-06
---

# F017: 调试模式（批1：离线局调试命令核心集；批2：在线调试）

> Status: 批1 已放行(管家 review 001907,2026-09-06)待 operator 目验；批2 开发中(宪宪_review 复审双放行后授权继续,作弊面边界 author 自决) | Owner: 宪宪_研发

## Why

operator 2026-09-05 点名（BACKLOG 48 行,管家记录）：可执行调试命令（示例方向:**指定发牌 / 调整血量 / 查询对局状态**）;operator 明示「作为一个大的特性来开发,按你们自己的优先级来开发」。2026-09-06 001895 operator 指示顺序:「日志落盘（F016 ✅ 已放行）→ 然后再开发调试模式」。F016 落盘的 meta 行含初始牌堆快照——调试模式「指定发牌」与 F016 日志构成复现闭环（干预有据、结果可查）。

### 本 spec 侦察定案（author 2026-09-06）

- **指定发牌注入点**：`drawCards`（Game.ts L474）→ `cardPile.draw(count)` → `drawPile.pop()`（CardPile L19）是全引擎摸牌**单点管线**（开局发牌/摸牌阶段/技能摸牌全走此）。调试注入=**牌堆顶部压入指定牌**（新 API `moveCardsToTop`），正常管线全复用——drawBefore/drawAfter 事件、F016 日志、UI 动画零 bypass,引擎权威语义零污染。
- **调血量面**：`Player.hp` 为 plain field（types.ts L44）——引擎 `Game` 加薄 API 直写+校验（0..maxHp 钳制）,不走 damage/heal 语义（调血=上帝干预,伪装成伤害会触发濒死/技能连锁,违背调试「确定性干预」诉求）。
- **查询面**：`getState()` 已暴露全量（players/cardPile/discardPile/phase/round）——离线 debug 端点直接返回,零新开发。
- **协议零污染（BACKLOG 预注原则）**：调试命令**不进 GameAction**（玩家动作协议面）,走独立 REST `POST /api/offline/debug/:playerId`——协议面零改动,老 client 零感知。
- **一期离线 only**：离线局=operator 自测/复现场景;在线房开调试=多人局作弊面（F010 防作弊批刚收官）。在线调试留批2 OQ,不默认开。

## What（批1：最小可用核心集,三包各一小片）

1. **engine（~50 行）**：
   - `CardPile.moveCardsToTop(cardIds: string[]): {ok: string[]; missing: string[]}`——从 drawPile/discardPile 找到指定牌按序压 drawPile 顶（指定发牌的物理注入）;
   - `Game.debugSetHp(playerId, hp)`——钳制 0..maxHp 直写,返回实际值;
   - `TimingEvent` 联合加 `'debugAction'` 一行 + 两处 API 执行后 `emit('debugAction', {cmd, args, result})`——**调试干预全量落 F016 日志**（复盘时知道哪些是调试干预,证据链完整）。
2. **server（~50 行）**：`POST /api/offline/debug/:playerId`——`{cmd: 'dealTop'|'setHp'|'query', ...args}` 白名单分发到上述 engine API;执行后返回 `{success, result, state?}`;query 返回 `getHumanState()`+完整 getState（调试面不脱敏——离线单人无保密面）。仅对 `offlineGames` map 中存量局生效,在线 GameRoom 零接触。
3. **client（~100 行）**：离线局内调试面板（`DebugPanel` 组件,`offlineMode` 非空才渲染）——快捷操作（下一张摸牌选牌器 / 血量 ± 按钮 / 状态 JSON 折叠查看）+ 执行反馈走既有 `gameLog`（「🛠 调试: ...」前缀）。在线/菜单态零渲染零代码路径。
4. **F016 接线（1 行）**：`RECORDED_EVENTS` 加 `'debugAction'`。

## Acceptance Criteria

- [x] AC-1: 指定发牌——`dealTop` 压 N 张指定牌后,该玩家下一次摸牌依次摸到这些牌（drawCards 单点管线复用,开局发牌/摸牌阶段/技能摸牌均生效）——engine 单测 3 用例（drawPile 牌源序贯摸到 / discardPile 牌源+missing 如实 / 开局发牌吃指定面前两张）
- [x] AC-2: 调血量——`setHp` 钳制生效（负数→0,超 maxHp→maxHp,小数取整）,不走伤害/回复事件链（无濒死/技能触发）——engine 单测 2 用例（damageTaken/dieAfter/healAfter 零触发断言 + 幽灵玩家 null）
- [x] AC-3: 调试干预落 F016 日志——`debugAction` 事件在 JSONL 中可查（cmd/args/result 全量）——engine 单测 + server 集成全链断言（HTTP → engine emit → JSONL 行,幽灵玩家早退不 emit 语义钉死）
- [x] AC-4: 协议零污染——GameAction 类型/server 在线通道/client 在线路径零改动;`POST /api/offline/debug` 白名单外 cmd 400——server 集成测试（404-first 路由惯例 + 垃圾 cmd/空 cardIds/非数 hp 全 400）
- [x] AC-5: client 调试面板仅离线局渲染——在线局/菜单态无面板无代码路径;快捷操作反馈入 gameLog——client renderToString 4 用例（visible=false 零输出 / 缺省收起 / 展开态全量信息含确定性干预文案与选牌态）
- [x] AC-6: 回归护栏——全仓 **872 绿**（engine 526(+6)/server 184(+2)/client 162(+4)）+ 四包 typecheck 零错

## 落地批注（author 2026-09-06）

- **review 裁定（管家 001907）**：批1 放行 ✅——commit 直读亲验（570cdda 15 文件 +804/-5）+ 全仓独立复跑（872 全绿，engine dist 重建后）+ F016 生产 bug 修复代码级验证。管家自认 F016 review 盲区（`opts.logDir!` 非空断言未推演实参流）并内化教训：**配置解析→消费的跨函数数据流必须推演缺省路径**。
- **留观 1 项（nit 级，reviewer 001907 登记）**：`dealTop` 压顶后被调试者不摸牌而弃牌/被弃时指定牌可能流转——调试语义自然边界（干预只保证「下次摸牌吃到」），非缺陷；operator 目验遇困惑可看 F016 日志 debugAction 行还原干预时序。

- **交付面（7 文件）**：engine（CardPile.moveCardsToTop 原语 + Game.debugDealTop/debugSetHp 薄 API + TimingEvent 'debugAction' 一行）/ server（POST /api/offline/debug/:playerId 白名单分发,query 调试面不脱敏）/ client（DebugPanel+DebugPanelBody 纯展示拆分 + game.css 样式块 + App sidebar 挂载 visible 门禁）/ F016 接线一行（RECORDED_EVENTS + debugAction）。
- **集成测试抓出真实生产 bug（F016 面）**：`attachGameLogRecorder` 解析 env logDir 后未透传给 `create(opts)`——生产路径（env 配置、无显式注入）logDir=undefined 必然炸;F016 单测全走显式注入未覆盖此形态。已修（`{...opts, logDir}` 透传）+ 防回归单测（env 路径 attach 落文件断言）。教训:**单测全 mock/注入显式依赖时,env→默认值的生产装配路径必须有集成面覆盖**。
- **client 测试环境坑**：`apiBase.ts` 模块级 `window.location.origin`（SOCKET_URL）会炸 renderToString——DebugPanel 不 import apiBase,apiBase 由 App prop 注入。
- **测试账**：engine 526(+6)/server 184(+2)/client 162(+4)=**872 绿**;四包 typecheck 零错。
- **AC 语义注记**：AC-5「反馈入 gameLog」由 onFeedback=addLogEntry 接线（App 挂载面）,renderToString 测渲染面;交互链 fetch 面由 server 集成测试对端覆盖。

## 非目标（批2 候选池,operator 对焦后另批）

- ~~在线模式调试（OQ-2,默认不开——多人局作弊面）~~ → **批2 已立项落地（见下节,OQ-2 定案=server 配置开关显式开,默认关）**
- 命令扩展：指定弃牌/改判定牌/回合跳转/改判定区（BACKLOG「等」字面,按真实调试痛感排期）
- 日志回放驱动（读 F016 JSONL 重演对局——大块,独立立项）
- ~~调试命令权限/鉴权（批2 随在线 OQ 一并议）~~ → 批2 定案:server 级开关=信任边界;per-player token/房主权限升级留批3

## 批2：在线调试（2026-09-06,宪宪_review 双放行后授权「按路线继续④」,作弊面边界 author 自决）

### Why（批2）

批1 遗留 OQ-2:在线局（多客户端真实对局）无调试面——operator 双窗口在线自测时无法指定发牌/调血量复现场景。批2 把同一调试命令集延伸到在线房间,**安全边界如下自决**（review 授权,落档为凭）:

### 安全边界定案（author ruling,2026-09-06）

1. **server 级显式开关,默认关**:`StartServerOptions.debug?: boolean` 三态——`undefined`=走 env `SANGUOSHA_DEBUG`(值 `1`/`true` 才开,生产缺省装配路径,F017 教训:缺省路径必须有集成面覆盖);`true`/`false`=显式注入(测试/部署覆写,显式 false 压过 env)。**关=老行为零变化,403 显式拒绝绝不静默**(F006 白名单文化)。开关=信任边界:SANGUOSHA_DEBUG 开即宣告「本 server 是调试环境」,查询面不脱敏(全量 state 含各玩家手牌)与此同源——开开关的人已接受调试面全透明。
2. **caller 必须在房内(纵深防御)**:path `:playerId` 必须 ∈ 房间玩家表,否则 403——即使测试 server 忘关开关,非本房成员也动不了这间房。校验序:**403(off) → 404(房/局) → 403(caller 不在房) → 400(白名单)**,off 检查先于房间枚举(不泄房间存在性)。
3. **审计零新增成本**:engine `debugAction` emit 批1 已在 → 在线局 F016 日志同样全量落 debugAction(复盘证据链与离线同构,测试钉死)。
4. **鉴权升级留批3**:per-player token/房主-only,v1 以 server 开关为边界(单人部署现实,operator 即 server 主)。

### What（批2）

1. **server**:
   - `resolveDebugEnabled(env)`:env 解析单源(显式注入 > env;`1`/`true` 区分大小写显式值);
   - `POST /api/rooms/:roomId/debug/:playerId`:cmd 白名单复用批1(dealTop/setHp/query 同语义同 400 面);变更类命令(dealTop/setHp)执行后 `room.debugSyncState()`(新增 public 方法,调 private broadcastGameState)——setHp 后全房客户端立刻看到新血量(F022 教训:功能要对真实使用可见,不能等下一次动作才刷新);
   - `GET /api/debug/enabled` → `{enabled: boolean}`:client probe 只读端点(泄漏「调试开着」本身零风险面,危险面在 mutation 端点且被开关守住)。
2. **client**:
   - `debugEndpointUrl(mode, playerId, roomId?)` 纯函数单源(offline=`/api/offline/debug/:pid` / online=`/api/rooms/:roomId/debug/:pid`);
   - `DebugPanel` 加 `endpointUrl?` prop(缺省=offline 老路径,老调用点零改动);
   - App 在线局 probe enabled(effect fetch,renderToString 不跑 effect 零风险;失败→false 安全默认),enabled 才渲染面板——生产在线局零面板零噪音。
3. **engine**:零改动(批1 API 全复用)。

### Acceptance Criteria（批2）

- [x] AC-7: 默认关——不传 debug 且 env 无 → POST 在线调试 403(显式拒绝文案含开启方式);GET /api/debug/enabled → {enabled:false}
- [x] AC-8: 开关三态——SANGUOSHA_DEBUG=1→true/'0'→false;options.debug 显式 false 压过 env=1;显式 true 免 env
- [x] AC-9: caller 边界——debug:true + 在房 caller → 200;不在房 → 403;房不存在/无对局 → 404
- [x] AC-10: 命令面同构——query 全量(含他人手牌)/setHp 钳制生效**且全房 socket 收到 game:state 广播**/dealTop ok+missing 如实;坏 cmd/空 cardIds/非数 hp → 400
- [x] AC-11: 在线 debugAction 落 F016——在线局 debug setHp 后 JSONL 含 debugAction 行(cmd/args/result)
- [x] AC-12: client——debugEndpointUrl 纯函数两形态;endpointUrl 在线 URL 冒烟渲染;visible=false 零输出(既有回归)

### 批2 落地批注（author 2026-09-06）

- **交付面（6 文件）**：server（index.ts:StartServerOptions.debug 三态 + resolveDebugEnabled 单源 + `GET /api/debug/enabled` probe + `POST /api/rooms/:roomId/debug/:playerId` 门禁层 + **批1 离线分发逻辑提取共享 dispatchDebugCommand**(offline/online 同构,家规——离线端点行为字节不变,批1 测试零改全绿即证);GameRoom.debugSyncState public 调 private broadcastGameState——调试干预走唯一投影出口,身份/手牌蒙版规则零旁路)/ client（debugUrl.ts 纯函数单源[debugEndpointUrl 逐段编码 F022 教训 + debugPanelVisible 门禁]/DebugPanel endpointUrl prop 缺省老路径零破坏/App probe effect + connectedRoom 实连房间态[match 房≠输入框值]/handleBackToMenu 复位）/ engine 零改动（批1 API 全复用,debugAction 自动落在线局 F016）。
- **测试账**：server 192→**196**(+4:f017-debug-online——AC-8 解析三态 6 断言/AC-7 默认关 403+probe/AC-8 集成面显式压 env/真 socket 1v1 全链[caller 边界 403·房 404·query 全量含他人手牌·白名单 400×3·setHp 钳制+**全房 game:state 广播双端断言**·dealTop ok+missing·F016 debugAction 两行]);client 193→**196**(+3:URL 纯函数两形态+逐段编码/debugPanelVisible 门禁/endpointUrl 冒烟);全仓 **943 绿**(engine 551/server 196/client 196)+四包 typecheck 零错。
- **测试布景死锁教训(拆卸序)**:socket 连接挂着时 `httpServer.close()` 永不回调(close 语义=等 open connections)——先断客户端再 `io.close()`(内部连带关 http server,identity8 同款);颠倒即死锁,且表现是 vitest 超时而非明确错误(排查费时)。落档供后续在线集成测试复用。
- **安全边界如实账**:query 返回全量含他人手牌(信任边界=server 级开关,spec §批2 定案 1);caller 在房校验是纵深防御非鉴权(无 token,批3 候选);probe 端点零敏感性(「调试开着」本身无风险面)。
- **operator 目验路径**:server 侧 `SANGUOSHA_DEBUG=1` 启动 → 双窗口在线局 → 局内侧栏「🛠 调试面板」(probe 通过才出现)→ 查询/调血/指定发牌全命令面;不设 env 的启动 = 无面板且 API 403(老行为)。


## Open Questions（不阻塞批1;operator 目验时顺带拍板即可）

- **OQ-1 一期命令集**：指定发牌+调血量+查询状态（BACKLOG 点名三项）——若 operator 想加命令,批2 清单敞开。
- **OQ-2 在线调试**：推荐永不开/或 server 配置开关（`SANGUOSHA_DEBUG=1` 显式开）;默认按不开实现。
- **OQ-3 入口形态**：批1=离线局内调试面板（快捷按钮+选牌器）;若 operator 想要命令行式输入,批2 加 JSON 输入框（面板结构已预留）。

## Dependencies

F016（debugAction 日志面）已放行;engine 摸牌单点管线、Player.hp、getState 全部就绪。无外部依赖。

## Risk

- **moveCardsToTop 的牌源歧义**：指定 cardId 可能在 drawPile/discardPile/他人手牌——批1 只接受 drawPile+discardPile 牌源（公开区域）,手牌牌源批2 议（避免「从别人手里抽牌」的语义混沌）;missing 列表如实返回。
- **调试命令与 AI 回合并发**：离线局 AI 回合推进中打 debug——engine API 均为同步纯操作（压堆/改字段）,与异步 AI 链无共享可变时序面;setHp 若打在濒死单位上,0 血不自动触发濒死链（上帝干预语义,如实记录 debugAction）。
- **client 面板误触**：面板置底部折叠态,默认收起;所有操作二次确认仅 dealTop 需要（改摸牌序影响面最大）。
