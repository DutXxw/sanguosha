# F022: 对局回放查看器 (体验优化后基建方向③)

> **Feature**: F016 落盘日志的复盘呈现——server 只读 API + client 复盘页
> **版本**: 0.1.1
> **状态**: review P1 修复落地(002060),与 F021 修复同批待复审
> **operator 拍板**: 002037「然后开发3456, 无需我来推进」(③ 对局回放 UI)

## review 修复记录(2026-09-06,reviewer 宪宪_review 002060 实锤 P1,429 中断前已代码级核实)

- **P1 布局不匹配**(合成平铺测试掩盖真实布局——F017「生产缺省路径集成面」教训的布局版):F016 writer 真实落盘在**日期子目录** `<logDir>/YYYY-MM-DD/<HHmmss>-<mode>-<key>.jsonl`,旧 router 只列根目录→真实日志永远不可见,列表恒空。修复=列表扫描日期子目录(目录名白名单 `^\d{4}-\d{2}-\d{2}$`)、详情路由改两段 `GET /api/replays/:day/:file`(段各自白名单+resolve 前缀纵深);client openReplay 逐段编码拼两段 URL。**集成面补齐**:新增真实 `GameLogRecorder` 写盘→API 可见的全链用例(防布局再漂移的活体测试)。
- **formatter 载荷修正**(对着想象载荷写):`damageAfter` 不存在→引擎真实事件 `damageTaken`(载荷 source/target/amount,无来源时省来源轴);`phaseStart` 真实载荷仅 `{phase}` 无 player;`judgeAfter` 的牌在 `judgeCard` 对象内(+success 生效/未生效);补 `debugAction` 行(F017 调试干预复盘证据链)。未核实载荷的类型(roundStart/heroReplaced/gameOver)一律 fallback 不猜。
- **符号链接注释过度声明**(review 观察):resolve 为词法解析不解析符号链接,注释改为如实表述。

## 方案(v1 = 结构化查看器,非动画重放)

- **server 只读 API**(F017 debug REST 同族:独立通道,零玩家协议污染):
  - `GET /api/replays` → 列表(扫描日期子目录,逐文件解析 meta 行:mode/players/createdAt;file=`日期/文件` 两段 id,复合字典序倒序=新局在前)
  - `GET /api/replays/:day/:file` → 单局全行(meta+事件+summary;**meta.pile 下发时剥离**——牌序防泄漏,AC-6/批注)
  - `resolveGameLogDir` 单一真相源复用(F016 同一 env);off/null → 空列表
  - **路径安全**:日期段 `^\d{4}-\d{2}-\d{2}$` + 文件名 `^[\w.-]+\.jsonl$` 双段白名单 + resolve 后前缀校验纵深(词法解析,不解析符号链接)
- **client 复盘页**:菜单"复盘"入口 → 列表(mode/时间/玩家)→ 详情(meta 头+时间轴事件流);已知类型中文化格式化(以引擎真实 emit 载荷为准:damageTaken/phaseStart/cardUsed/judgeAfter/drawAfter/healAfter/dieAfter/debugAction/summary),未知类型 type 徽章+精简 data fallback;玩家 id→名字映射从 meta 解析
- **v1 非目标**:动画式重放(逐事件驱动棋盘)=二期;日志清理策略;在线流式

## AC

- [x] AC-1 列表 API:**日期子目录布局**两局解析 meta/off 门空列表/目录不存在空列表/**真实 recorder 写盘→列表可见集成面**(review P1 红转绿钉)
- [x] AC-2 读取 API:两段路径全文返回/真实 recorder 全链/404-first/穿越攻击拒绝(双段白名单+前缀双轴)
- [x] AC-3 client 列表/详情渲染(renderToString)+**formatter 真实载荷断言**(damageTaken/无来源/judgeCard 对象/phaseStart 无 player)
- [x] AC-4 菜单入口+App 路由态('replays')
- [x] AC-5 全仓回归绿+四包 typecheck 零错(review 亲验)
- [x] AC-6 详情 API 牌序防泄漏(F023 复审定案 002107):下发剥离 `meta.data.pile`,磁盘保留;真实 recorder 非空 initialPile 三断言(磁盘含 pile/API 无 pile/meta 其余字段+事件行不受扰,旧实现必红)

## F023 复审定案批注(2026-09-07,牌序防泄漏——F023 复审 002107 亲验定性的组合通道)

- **通道**:F016 recorder 开局把 `initialPile`(摸牌堆全量明序)写进 meta 头行(重放驱动预留)× 本 spec 详情 API 全量 lines 下发零门控 → 局中 GET 详情即得牌序=无鉴权 API 上的报点作弊面(比 F023 投影通道更直接,连 console 都不用开)。
- **修法(002107 裁定)**:详情 API 下发时剥离 `meta.data.pile`(`stripMetaPile` 只剥 meta 行——其余行类型将来若合法携带 pile(如观星公开面)不误伤);**磁盘文件保留**(重放驱动/重模拟数据源),复盘 UI 事件时间轴零消费 pile 零 UI 成本。落选:终局延迟可读(改文件生命周期复杂)/调试门控(误锁正常复盘)。
- **检测器**:真实 recorder 写**非空** initialPile → 三断言:①磁盘 meta 仍含 pile(剥离只在服务出口)②API 详情 meta 无 pile 字段(旧实现透传必红)③meta 其余字段(mode/players)照常服务+事件/summary 行不受扰。红先绿后:红轮断言①过②红(实现缺失)→ 绿轮全绿。server 205→**206**(+1),全仓 **955 绿**(engine 551/server 206/client 198)+四包 typecheck 零错。
