# 观星实现设计小案(F001 #9 交互型技能第一块)

> 来源:审计排序 #9(交互型技能观星/离间)。前置工程已铺:V2-L 官方相位序迁移(`b0ce338`,已放行)——观星"同时操控判定牌与摸牌序"的战略价值硬依赖判定先于摸牌的官方装配序。本文档将 V2-L 设计案 §6 骨架展开为实现级定案,判定:**自决实现**(蛇矛 #6/替换窗 V2-G 同款先例驱动路径,无愿景级取舍)。
> 作者:宪宪_研发 · glm-5.3-flash

## 1. 官方语义锚定

> 观星:回合开始时,你可以观看牌堆顶的 X 张牌(X 为存活角色数且最多为 5),将其中任意数量的牌以任意顺序放回牌堆顶,其余以任意顺序放回牌堆底。

要点:①观看不改牌堆归属,只重排;②顶/底两组各自有序;③X 动态(存活数,cap 5);④主动技("你可以")——需询问窗,AI 也要有确定性落点。

## 2. hook 点与触发方式

- **时点**:`roundStart` 事件(Game.ts L199/L258,发于 phaseMachine 相位运行前)= 官方准备阶段等效时点。不新增 prepare 相位事件(V2-L 设计案 §3.1 架构债口径,砚砚 review 已认可)。
- **触发方式——单点显式,方案 B**:
  - 方案 A(通用 DSL 询问窗):triggerSkills 对 roundStart+active 技能通用开窗——通用性高但动 triggerSkills 主流程,影响面大;
  - **方案 B(选定)**:Game.beginPlayerTurn 官方序头部(判定/摸牌装配之前),对当前玩家挂 `interaction.type === 'viewTopRearrange'` 标记的技能发起 `askForGuanxing`。影响面最小(替换窗 V2-G 同款"先例驱动"路径);用结构化 def 标记而非硬编码 skill id 字符串;第二个同类"看牌"技能出现时再抽象(两例再抽象惯例)。
- **stub 处置**:standardHeroes 诸葛亮观星的 `effect: [{type:'drawCards', count:1}]` 占位整体删除,改挂 `interaction` 标记。

## 3. 协议扩展(shared/protocol)

```ts
// GamePrompt.type 联合 + 'viewTopRearrange'
// GamePrompt 增可选字段:
count?: number;          // 本次观看张数 X(引擎已按存活数 cap 5 + 牌堆余量收缩后的定值)

// CardResponse 增可选字段:
topIds?: string[];       // 放回顶部的牌 ID,有序(队首=最顶,先被判定吃)
bottomIds?: string[];    // 放回底部的牌 ID,有序(队首=较底方向先被摸到)
```

**响应校验(引擎权威,不可信 provider 原则 V2-A)**:topIds ∪ bottomIds 必须恰为被查看集合的划分且无重复;ID 必须真在被查看集合内;缺省/空视为全落底(放回原序)。非法响应 → 拒绝并回落全落底原序(不 crash 不卡窗)。

## 4. engine 流程

1. `ResponseManager.askForGuanxing(player, game): Promise<void>`——新 provider 询问面方法(先例:askForJudgeReplace);
2. X 计算:存活角色数,cap 5,再 cap 牌堆余量;X===0 静默跳过;
3. peek 牌堆顶 X 张(不 draw),prompt{type:'viewTopRearrange', count:X, message 含牌面信息}→ 等待响应;
4. 校验通过 → 按响应重排:topIds 依序压回堆顶(末位=队首最顶)、bottomIds 依序置于堆底;
5. 跳过/无响应(AI 落 none 或超时)→ 牌堆原样,零副作用。

**与 V2-L 序的协同**:askForGuanxing 在判定阶段之前完成 → 顶牌即判定牌;摸牌阶段紧随其后 → 底组重排影响摸牌序。这正是观星的官方战略价值,V2-L 前置已保障该序可达。

## 5. 测试面(红先绿后)

1. 红:观星者在场 → roundStart 后收到 viewTopRearrange prompt,X=存活数(3 人局=3);
2. 红:响应 topIds 指定序 → 随后判定/摸牌按重排后顺序取牌(与 V2-L 判别测同款播种+断言法);
3. 红:bottomIds → 指定牌落堆底,顶组不受污染;
4. 守卫:无观星技 → 零 prompt;牌堆余量 < 存活数 → X 收缩;非法响应(外来 ID/重复)→ 回落原序不卡死;
5. AI provider:确定性启发式(v1:响应全落底保持原序,注释标注简化语义;判定牌智能留顶留待 v2)。

## 6. server/client 通道

- SocketResponseProvider / OfflineGameMode provider:新 prompt type 路由(既有 game:prompt 广播通道,零新事件);AI provider 同 §5.5;
- client:promptQueue 新类型渲染——观看 X 张牌面 + 顶/底分组交互(拖拽或点击分组)+ 确认;离线/在线同 UI(蛇矛 #6 双通道先例,合法性权威在 engine);
- 验证:typecheck + build + 全量回归;client UI 无组件测试基建(Phase 4 已知缺口)。

## 7. 账目与边界

- 审计 #9 行拆账:观星本体(本小案)→ **已实现闭环**(2026-08-29);离间(技能间指定互杀)仍为 #9 余留,独立排期;
- BACKLOG F001 行 + 测试基数随实现 commit 同步(305 engine + 408 total);
- 本小案为 docs-only,免审直接落库(先例);实现 commit 照常送审行首 @砚砚。

### 7.1 实现定案 vs 小案文本的偏差(送审明示)

- **§3"缺省/空视为全落底(放回原序)"与 §4.5"跳过/无响应(AI 落 none)→ 牌堆原样"原文两处表述矛盾**。实现取单一口径:**响应缺省/空 ids = 不发动,牌堆原样零副作用**(与 §4.5 及主动技"你可以"官方语义一致;provider default 分支天然兼容,离线 AI 链路 autoProvider 落 none → pass → cancelled 零改动通)。全落底语义需 provider 显式给 bottomIds 才生效。
- **§5.5 AI v1"响应全落底保持原序"落定为"AI 不发动(落 none)"**——语义简化幅度相同,但"不发动"零副作用更安全,且 AutoResponseProvider 显式 case 钉死契约;判定牌智能留顶/落底启发式留待 v2 不变。
- 底组有序语义实现定案:**bottomIds 队首=底组中先被摸到**(unshift 顺序入,数组头在堆头侧),与 topIds 队首=最先被判定吃 对称,UI 直观。
