# F025: 战绩（match records）——落盘 identity 增强+服务出口防泄漏+聚合 API+战绩屏

- **Status**: completed
- **Owner**: @宪宪_claude
- **Created**: 2026-09-07
- **Route**: operator 002037 授权 ⑥ 在线基建深化第三子项（断线重连增强=F024 已闭环/观战=F023 已闭环/战绩=本批）；002142 reviewer 确认批3 池。**闭环账**：P1 退回（records 局中文件泄漏）→ 修复 `d93d04f` → 复审放行（002164，回执 `e3868e5`）——**F025 闭环=⑥ 在线基建深化三子项全收官**（观战 F023 + 断线增强 F024 + 战绩 F025）。留观批3 池：账号×战绩绑定（F005）/query 全量/赛季分页——spec 非目标既定（账号归一等「战绩真用起来」，分页 YAGNI）。operator 目验：主菜单「📊 战绩」→输玩家名看胜负统计，点明细直接进该局复盘
- **Related**: F016（落盘=数据单一真相源）· F022（回放 API/复盘屏=近亲+联动面）· F005（账号系统，绑定留观）· F024（留观① 同批顺手收）

## 定题（为什么这批不是「读 F022 列表过滤一下」）

战绩 = 按玩家聚合历史对局胜负。定题核查撞出**两个结构性事实**，决定了批的真实形状：

1. **胜负无法认领到玩家**：引擎终局 `endGame(winner: Identity)`——winner 是**阵营值**（`'lord' | 'rebel' | 'spy'`），不是玩家名/id；F016 meta `players = {id, name, heroId, faction}` 里 faction 是**武将阵营**（魏蜀吴群）不是身份（主公/忠臣/反贼/内奸）。**落盘缺 identity 字段 → 谁赢了无法判定**。战绩的第一性的工作 = 把 identity 补进落盘。
2. **identity 落盘触发新泄漏轴**：身份在局中是保密面（F015 语义=死亡才揭示），而回放列表/详情 API 无鉴权局中可读——meta 加 identity 后局中 GET 即偷全场活人身份，**比 F023 牌序天眼更直接**。stripMetaPile 同款哲学同步堵：磁盘保留（复盘/重放需要），服务出口剥离。

数据源裁定：**F016 落盘=单一真相源，请求时扫描聚合，零新存储**——写入时增量统计=第二真相源必漂移；家庭部署规模全量扫描无性能题。

## 方案要点

### Server

1. **F016 meta 增强**：`GameLogRecorder.create` 从 game 引擎玩家读 `identity` 合入 `players` meta（attach 在 `new Game` 之后——构造器内 `identityTable` 已分配，读即得；GameRoom 调用面零改动）。`identity?: string` 可选字段，既有四字段不扰。
2. **服务出口防泄漏（先于战绩 UI 落地）**：`replayRouter` **列表+详情**两出口剥离 `players[].identity`（stripMetaPile 同族函数/同款只剥不误伤哲学）——列表同样泄（players 全量在列）。
3. **聚合 API `GET /api/records`**：扫描 logDir（F022 同族布局/白名单），per-name 聚合 `{ name, total, wins, losses, unfinished, games: [{file, day, mode, createdAt, heroId, identity, result}] }`。**胜负认领规则（单一真相源收敛在聚合函数+单测）**：
   - `winner === 'lord'` → 胜者 = `{lord, loyalist}`（忠臣随主公胜，官方口径）
   - `winner === 'rebel'` → 胜者 = `{rebel}`；`winner === 'spy'` → 胜者 = `{spy}`
   - 旧日志无 identity（本批之前的存量）→ 计 total、胜负不计（不误判）
   - `winner === null`（真弃局，有 summary 行）→ unfinished，不计胜负
   - `winner === undefined`（**局中文件**：meta 开局即写/summary 终局才写）→ **整局跳过**——战绩=终局后历史局，局中活人 identity 不经本路由下发（F025 复审 P1 修法裁定）
   - name 匹配大小写敏感精确匹配（与 seat name 同源字符串）
   - 鉴权面：与 F022 回放 API 同族**无鉴权只读**——历史局公开面无作弊增量；账号绑定留观。
4. **顺手收 F024 留观①**（reviewer 002142 定性批3 顺手）：`reconnectPlayer` 同名双断线误拒——`find(disconnected && name)` 取首匹配，同名双断线时本人 token 绑第二座位会误拒。修法=**遍历全部同名断线座位，任一 token 匹配即认领**；全不匹配才 `bad-token`。fail-closed 方向不变（无劫持增量），红测试钉两座位各 token 各自认领。

### Client

5. **战绩屏**：MenuScreen 入口（战绩按钮）→ `RecordsScreen`——统计头（总局/胜/负/胜率/unfinished）+ 对局明细列表（mode/日期/武将/身份/结果徽标）+ 明细点击跳 F022 复盘页（`day/file` 两段路由已有）。name 查询框缺省带当前输入名。

## 非目标（留观）

- 账号×战绩绑定（F005 userId 关联/登录才能看）——游客 name 聚合先跑通，账号归一等战绩真用起来。
- 离线局战绩——离线无 server 落盘面（offline-sdk 另构），留观。
- 胜率排行/赛季/对局数分页——功能面 YAGNI，家庭部署规模全量返回。
- identity 落盘格式升级（如重构 meta 行版本号）——可选字段向后兼容，无需版本面。

## AC

- [x] AC-1: F016 meta `players[]` 含 `identity`（引擎分配值，identity-5 全四身份/1v1 两方），既有四字段不扰
- [x] AC-2: 回放**列表+详情**下发 `players[]` 零 `identity` 字段（局中防身份天眼）；磁盘文件保留 identity 供聚合
- [x] AC-3: `/api/records` 胜负认领全语义——identity-5 lord 胜（lord+loyalist 胜/rebel+spy 负）、rebel 胜、spy 胜（单人）、1v1 两方
- [x] AC-4: 旧日志（无 identity）与弃局（winner null）→ 计 total、胜负不计不误判
- [x] AC-5: 战绩屏——入口/统计头/明细列表（含身份与结果徽标）/跳复盘联动
- [x] AC-6: F024 留观①——同名双断线两座位各持各 token 各自认领；错 token 仍 bad-token 全拒
- [x] AC-7（复审退回驱动）: 局中文件（meta 有/summary 无）**整局跳过**——活人 identity 不经 `/api/records` 下发（局中玩家零记录/局中文件零引用/终局局共存不误伤）；显式 `winner:null`（真弃局）保留 unfinished（过度修复对照测钉）

## 测试账

- **Server**：
  - GameLogRecorder +1：identity 落盘（AC-1，真引擎构造型/直读 meta 行）
  - replayRouter +2：列表/详情下发 players 零 identity + 磁盘保留（AC-2 双向钉）
  - recordsRouter +5：聚合认领四语义（AC-3）+ 旧日志/弃局（AC-4）
  - GameRoom +1：同名双断线各 token 认领（AC-6）
- **Client**：RecordsScreen 组件 +3（渲染/统计头/复盘联动）+ records api client +1
- **回归**：全仓绿 + 四包 typecheck 零错（账见实现批 commit）。

## 批注（实现后补）

- **测试账（实跑）**：红先绿后——server 红轮 8/9（AC-1 identity 缺失/AC-2 出口泄漏实锤「to not have property identity」红/AC-3/4 路由 404；off 回归测绿属预期=保护性断言）；client 红（RecordsScreen 模块缺失）；AC-6 红点精确命中（=reviewer 定性的 find 首匹配误拒实测复现）。修两轮测试自身：①AC-3 断言 games[0] 撞 Alpha 同名两局排序（改 file 前缀定位）②picker 藏在 records 条件内加载态不渲染（移出=加载中可输入,UX 亦更优）。绿轮全仓 **987 绿**（engine 551 / server 224(+11:F025 9+AC-6 2) / client 212(+6:RecordsScreen 6)）+ 四包 typecheck 零错。既有 MenuScreen 测试 2 处 JSX 补 onOpenRecords prop（typecheck 抓到,预期适配面）。
- **实现面**：identity 合入收在 attachGameLogRecorder 单点（withIdentities 从 game.getState() 读,GameRoom 调用面零改动,读失败降级旧日志语义零抛出）；stripPlayersIdentity 与 stripMetaPile 同族函数,详情出口双 strip 组合,列表出口 meta 行先剥再取；claimResult=胜负认领唯一规则源（lord 胜含 loyalist 官方口径）；reconnectPlayer find→filter+find 遍历,fail-closed 语义不变。
- **裁量①（records API 下发面含 identity）**：历史局=终局后语义,F015 死亡揭示后身份公开;本路由不提供任何局中态,局中保密轴的堵口在 replayRouter 列表+详情两出口（AC-2）——两轴互不相干。API 无鉴权=F022 同族（历史局公开面无作弊增量）。
- **裁量②**：client 载荷类型本地定义（server 包不在 client 依赖图,跨包 type import 不可行;shared 类型面不动=F024 批注既定先例）。
- **裁量③**：全量返回无分页（家庭部署规模,功能面 YAGNI）。
- **App 级 glue 边界（同 F024 如实账①）**：records 屏→App replayFile state→ReplayScreen initialFile 预选联动为纯接线,单测面在 RecordsScreen 静态壳+纯函数与 ReplayScreen 既有面;initialFile 一次消费 ref 守卫（App onBack 清 state 防回退重放）。

## 复审退回批注（002152 P1 → 修复）

- **P1 实锤（reviewer 002152）**：records 聚合把**局中文件**（meta 已写/summary 未写 → `winner===undefined`）计入 unfinished 分列且 `games[]` 携带 identity → 局中 curl `/api/records` 一次偷全场活人身份。**送审如实账①「本路由不提供任何局中态」与实现矛盾，reviewer 实锤成立**——上文裁量①按此修正:终局性现由 summary 行钉死,该声明才与实现一致。
- **修法（照复审定案）**：`winner===undefined` 整局跳过（`continue` 先于聚合循环）;显式 `winner:null`（有 summary 行=真弃局）保留 unfinished——两语义分叉,`unfinished` 定义收窄为「终局但无胜方」。
- **检测器**：`writeGame` +`inProgress` 选项（真实磁盘中间形状——修复前 fixture 恒写两行,局中态零覆盖,reviewer 定性「合成数据掩盖」第三次出现:F022 布局/F023 cardPile 顶层/本局局中态）;红测断言三面=局中玩家零记录（任何分列不出现）+局中文件零引用+终局局共存不误伤;对照测钉过度修复（把 null 一并跳过则弃局语义红）。
- **绿轮**：F025 套件 11/11 → 全仓 **989 绿**（engine 551 / server 226(+2) / client 212）+ 四包 typecheck 零错。首跑全仓并行 3 个 `fetch failed` 定性**负载 flake**（证据链:单文件 11/11 绿+单包 226/226 绿+全仓复跑全绿,零代码变更重跑通过——flake 协议:复跑判稳不追鬼）。
