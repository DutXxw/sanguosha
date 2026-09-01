---
topics: [backlog]
doc_kind: note
created: 2026-06-21
---

# Feature Roadmap

> **Rules**: Only active Features (idea/spec/in-progress/review). Move to done after completion.
> Details in `docs/features/Fxxx-*.md`.

| ID | Name | Status | Owner | Link |
|----|------|--------|-------|------|
| F001 | 规则引擎 MVP | in-progress (18 heroes, 3 modes, locked-skill modifier 机制, 方天画戟多目标, 108牌堆, 326 engine tests + 435 total; v2 对表审计+V2-A 濒死白嫖洞修复+蛇矛显式入口重设计+击杀奖励实现+濒死链座位序升级+复审R2话术修复+打出牌入弃牌堆系统修复+R4全仓sweep补漏+V2-D闪电濒死链&延时锦囊真实流接入+V2-D-R1真实流测试三张法修正+V2-F响应单点收口+V2-H damageAfter族收口&无来源伤害建模&刚烈官方口径+V2-E顺手牵羊判定区落空修复+V2-F-R残留收口(suits-only&无懈青龙升两轴)+V2-G判定族统一入口performJudge(真牌面+替换询问窗官方口径+鬼才鬼道天妒落库+三处迁移)+V2-K出牌伤害await闭环&identity-8行动合法性E2E+#6出牌client触发通道(方天画戟多目标UI+丈八蛇矛当杀入口+playPhaseLoop多目标协议V2-B闭环)+V2-G余留①替换窗前置守卫(无合法替换牌挂技者不收无效询问)+V2-H余留②致死伤害damageAfter族前移闭环(遗计/刚烈官方口径)&R1终局后伤害结算守卫(winner防翻转)+V2-L官方相位序迁移(判定→摸牌,装配序对齐声明序,观星族前置,403全绿)+#9观星族本体(viewTopRearrange交互窗+interaction结构化标记+引擎权威划分校验+三provider通道+client观星面板,AI v1不发动留痕,408全绿)+operator实测4连bug修复(①装备栏equip数组双通道下发断层修复+③playerDiscard弃牌阶段引擎门禁+④制衡cardIds显式选牌通道&max缺省任意数量,412→420全绿)+F004观星AI v2智能留顶(decideGuanxingRearrange纯函数策略:判定保命优先-乐不思蜀找红桃/闪电避♠2-9+牺牲延时锦囊解判定+顶组价值降序桃>无懈>装备>锦囊>杀闪+延时沉底,OfflineGameMode AI分支接线,420→426全绿)+operator实测bug⑤单目标牌自指校验(决斗可对自己使用→canUseCard单点收口SELF_TARGET_FORBIDDEN七牌名单:杀/决斗/过拆/顺牵/借刀/闪电/乐不思蜀,两既有测试自指夹具修正,426→431全绿;review P1退回修正:闪电官方语义=置于你的判定区(自挂唯一合法,移出名单+夹具还原自挂),防"挂他人3点雷伤核弹"偏差固化)+review P2补丁(闪电canUseCard case自挂限定 targets[0]===player,挂他人轴真正关闭,两载体测试勘误自挂,431维持全绿;观察项:client选自己UI镜像需名单跨包单源化未做,误选已被引擎拒并如实反馈)+F006b闪电完整官方化(免选目标自动自挂+轮转实证+AI显式门禁,431→435全绿,已review放行)+丁·兵粮寸断军争第三延时锦囊全链(牌堆108→111=♠10+♣4+♣5,双源核实官方语义:距离1内其他角色不可自挂/判定区同名牌不可再置/判定非♣命中跳过摸牌阶段/判定后入弃牌堆不轮转/无懈通用链零改动继承;handleDelayedTricks返回扩{skipPlay,skipDraw}+finishTurnSetup摸牌门禁+keeper白名单加兵粮+乐不思蜀同族同名校验补齐+resolveIndulgence→placeDelayedTrick置入同构共用+AI距离过滤选最危险敌,红先绿后336→346全绿)+丙·UI镜像单源化(SELF_TARGET_FORBIDDEN跨包导出收编兵粮寸断共7牌+借刀/兵粮case内冗余自校验移除单源一处=review风格分叉闭环+client canTargetSelf镜像门控:出牌轴误选自己即拒不再等引擎吞;闪电反轴留case,347全绿)+甲·离间(貂蝉技全链:自定义handler五轴校验(持有权/当前回合/限一次/男性互异目标/空城受害)+resolveForcedSlash强制视为使用原语(虚拟杀不入堆+视为使用计入出杀者杀次数)+SkillHandler升async:resolve返Promise,Game.triggerSkills trackPendingChain跟踪+server双通道.then承接链落定真相+AI侧await+通用oncePerTurnSkills限一次态nextTurn重置(制衡等可复用)+client技能目标轴(有序双选点击序=协议序[出杀者,被杀者]+gender前置引导+规格小映射UX层),红先绿后4红→353全绿) 见 [F001-rules-audit.md](docs/features/F001-rules-audit.md)) | @宪宪_claude | [ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| F002 | 多人对战 (Socket.io) | in-progress (hero selection, 1v1 + identity-5/8 mode, 客户端集成+断线重连完成并过 E2E, 中途断线死锁已修, 274 total tests) | @宪宪_claude | [ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| F003 | 自定义武将 (技能 DSL + 编辑器) | completed (Phase 1/2/3 全部 AC✅, 17效果原语+9条件原语+编辑器+离线/在线接入, 已 review ✅) | @宪宪_claude | [F003-custom-heroes](docs/features/F003-custom-heroes.md) |
| F004 | AI 对战 | in-progress (AI杀智能目标选择+射程过滤, spy strategy, low-HP defense, 已 review 放行; 观星AI v2智能留顶=判定保命+价值留顶, 接线OfflineGameMode, review 放行) | @宪宪_claude | — |
| F006b | 闪电完整官方化 | completed (免选目标自动自挂+未中轮转实证+AI显式门禁, 红先绿后431→435全绿, 已 review 放行; 轮转机制 Game.handleDelayedTricks 本已实装本批补测试) | @宪宪_claude | — |
| F005 | 账号系统 (用户名+密码) | completed (register/login/me/logout, crypto.scrypt + JWT, 63 server tests, 已 review) | @宪宪_claude | [F005-account-system](docs/features/F005-account-system.md) |
| F006 | 匹配系统 | completed (P1 1v1队列 / P2 房间列表server+client大厅 / P3 身份局groupSize参数化5人凑局 / P4 client快速匹配+瞬断兜底+socket级集成测试 / identity-8 八人局放行 全部✅; 终审放行, 304 tests全绿, [spec](docs/features/F006-matching-system.md)) | @宪宪_claude | [F006-matching-system](docs/features/F006-matching-system.md) |

> 观察项(2026-08-31 根因定案,待观察复发):server 偶发 flake 第 4 次观测**抓到现场**——identity5 E2E 1 红(5.1s)+服务端 `[GameRoom] game start failed: TypeError: Cannot read properties of null (reading 'getCurrentPlayer')`。根因两层:①主因=vitest 默认**测试级超时 5s**,integration 全链(connect×N+match+开局)在连跑 engine 后的资源竞争下贴边误判;②次生 crash=测试超时失败→afterAll 全员断连→destroy() 置 `this.game=null`→该房仍在装配中的 start() 异步链继续发 phaseStart→GameRoom L400 `this.game!` 裸奔解引用。对策(已落地待 review):GameRoom phaseStart 处理器+SocketResponseProvider 补 AI 回调加弃房守卫(弃房事件静默跳过);三个 integration 文件 `vi.setConfig({ testTimeout })` 10s/20s 对齐 offline 先例;connect/waitFor 3s→5s。观察复发即再定位。
> 体验优化项(低优先级,operator 2026-08-29 指示"先记着后面再优化";2026-08-31 实测补充):①弃牌阶段无需弃牌且无技能可发时自动跳过阶段,省一次手动点击(08-31 operator 实测再次确认);②右侧游戏日志阶段名中文化(当前英文 phase 原值直出);③麒麟弓命中:发动需询问使用者,发动后由使用者选择弃置目标哪一匹马(涉及选择交互窗);④牌面/武将悬停 tooltip(装备/武将/判定牌/手牌悬停展示牌效果或技能描述,涉及文案数据源整理)。
