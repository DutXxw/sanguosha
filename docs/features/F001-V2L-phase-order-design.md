---
feature_ids: [F001]
topics: [phase-order, guanxing, turn-assembly, delayed-tricks]
doc_kind: design
created: 2026-08-28
---

# V2-L 相位序迁移设计案（#9 观星族前置调研产物）

> 来源：审计排序 #9（交互型技能观星/离间）前置调研。交接留言指定本调研为 fresh context 起点：纯读码+设计，产出影响面小案，再定自决实现 vs Decision Packet。**本文档即小案，判定：自决实现**（依据见 §5）。

## 1. 现状：声明序 vs 装配序分裂

- `PhaseMachine.PHASE_ORDER = ['prepare', 'judge', 'draw', 'play', 'discard', 'end']`（PhaseMachine.ts L4）——**机器声明序已是官方序**（判定先于摸牌）。
- 但 `Game.beginPlayerTurn`（Game.ts L272-280）**绕过机器**：`drawCards(2)` 先行 → 无判定区直 `jumpTo('play')` → 有判定区才 `finishTurnSetup`（handleDelayedTricks → jumpTo('play')）。**真实装配 = 摸牌 → 判定**。
- L264-273 doc comment 记录了这是**有意偏离**，理由三点：①乐不思蜀只跳出牌（官方口径）；②弃牌手牌上限计数须含本回合摸牌；③GameRoom 弃牌 prompt 随 `jumpTo('discard')` 同步发出 → "摸牌不能晚于判定结算"。

### 偏离根因判定

③是**现装配结构的产物，不是规则立场**：现结构下乐不思蜀命中在 `handleDelayedTricks` 内直接 `jumpTo('discard')`（L837），若摸牌在其后则跳过摸牌 → 计数缺牌。官方序下此约束天然不存在：**判定 → 摸牌（恒发生）→ 出牌（乐不命中才跳）→ 弃牌**，弃牌计数两序等价（都含摸2）。即：偏离是可解的实现约束，不是方向选择。

## 2. 观星族对相位序的硬依赖

官方观星：准备阶段看牌堆顶 X 张（X=存活角色数≤5），任意顺序放回顶/底。其战略价值 = **同时操控自己的判定（顶牌先喂判定阶段）与摸牌（次序牌喂摸牌阶段）**。

现序（摸牌先）下做观星只有三个都是错的做法：
1. 按官方语义放牌 → 顶牌被摸牌吃掉，"改判定"功能错位；
2. 反转 UI 语义（底=X 判定位）→ 反直觉、非官方、文档谎言；
3. 插在摸牌与判定之间执行 → 摸牌已发生，X 张语义残缺。

**结论：观星族的正确实现硬依赖官方相位序。相位序迁移是 #9 的前置工程。**

## 3. 迁移方案

### 3.1 引擎（Game.ts）

```ts
// 现结构
beginPlayerTurn(): draw 2 → judgeCards空 ? jumpTo('play') : finishTurnSetup
finishTurnSetup(): await handleDelayedTricks → 死亡?nextTurn : (phase==='discard'? return : jumpTo('play'))
handleDelayedTricks 乐不命中分支: jumpTo('discard')  // L837, 耦合点

// 目标结构（官方序）
beginPlayerTurn():
  const skipPlay = await this.handleDelayedTricks();   // 判定阶段（无判定区即同步空转）
  if (status!=='running') return;                       // 闪电致死终局
  if (currentPlayer.isDead) → nextTurn
  this.drawCards(currentPlayer.id, 2);                  // 摸牌阶段（恒发生）
  this.phaseMachine.jumpTo(skipPlay ? 'discard' : 'play');
handleDelayedTricks(): 返回 boolean（乐不思蜀命中标记），乐不分支不再 jumpTo('discard')，只落标记
```

要点：
- 多延时锦囊共存（乐不+闪电）：循环继续走完，闪电死亡路径不变（死亡时 skipPlay 无消费者）；
- **PhaseMachine 本体零改动**：draw 仍为装配内隐式步骤，机器相位序列对外可观察行为不变（prepare → play|discard）——机器'judge'/'draw' 相位被装配绕过是既有架构债，本批不扩（修它要动 GameRoom 全部 prompt 接线，scope 失控）；
- GameRoom 弃牌 prompt（phaseStart:'discard' 触发）时点从"判定结算中"移到"摸牌后"，**计数更正确**（原先也含摸牌，因摸牌先行——迁移后靠跳转时点后移保持等价）；
- 无延时锦囊回合：handleDelayedTricks 空转同步返回 false，装配全同步，调用方时序不变（V2-D 同步前缀纪律延续）。

### 3.2 测试（播种序镜像反转）

抽牌从堆尾 pop。现序播种 = 真判定牌先 push（沉底）、假人后被摸牌吃；官方序 = **假人先 push、真判定牌最后 push（尾=判定位）**。

| 文件 | 用例 | 改动 |
|---|---|---|
| engine effects.test.ts L1715 | V2-D 乐不命中真实流 | push 序反转 + **新增顺序判别红测**（见 3.3） |
| server integration.identity8 L535(⑤) | 乐不命中 E2E | `seedPile(dummyA, dummyB, judgeCard)` + 注释更新；终态断言（phase 无 play / 判定牌入堆 / 假人入手）两序等价，不动 |
| server integration.identity8 L575(⑥) | 乐不未命中守卫 | 同上反转（现播种下官方序判定会吃到 spade 假人 → 假命中，必须反转才守得住"未命中"） |

直接调 `handleDelayedTricks()` 的既有用例（effects L1635/1647/1692/1708/2551 等）与序无关，零改动。

### 3.3 顺序判别红测（防回归锚）

播种序反转对"命中"用例**不构成判别**（真牌 spade / 假人缺省 suit 均非红桃，两序都命中）——需独立判别用例钉死"判定消费先于摸牌消费"：

播种 `[heart杀, spade杀, spade杀]`（尾先 pop 序）+ p2 挂乐不思蜀：
- 官方序：判定吃 heart杀 → 未命中 → **play 相位**；
- 现序：摸牌吃 heart杀+spade杀、判定吃 spade杀 → 命中 → discard 相位。

断言 `phase === 'play'` → 对现码红，迁移后绿。此测同时自证摸牌内容（heart杀 入手）。

## 4. 影响面与不变式

**改动面**：Game.ts 两方法 + 3 个测试文件播种序 + 1 条新红测。**零改动**：PhaseMachine、GameRoom、AI、client、shared 协议。

**不变式**：
- 弃牌计数含本回合摸牌（两序等价，守卫 effects.test.ts 三档 gap 断言不红）；
- 相位序列可观察行为不变（prepare → play|discard；乐不命中无 play）；
- 濒死链/死亡清场/入堆守恒全链不动；
- 无延时锦囊回合零微任务（同步前缀纪律）。

**已知行为变更（有意）**：牌堆顶消费序——判定先于摸牌消费。事件序（drawBefore/After vs judgeBefore/After）相应反转，无测试钉旧序（已核）。

## 5. 路线判定：自决实现，事后通报

决策漏斗过筛：①可逆——单 commit 回滚；②不碰外部用户/数据/契约/生产边界——engine 内部装配序；③不碰硬排除——无新依赖；④方向依据——**官方对表是项目既定愿景方向**（V2 系列全程口径："官方流序"/"官方口径"已有 V2-D/V2-G/V2-H 先例），本迁移是对表的自然延伸，非愿景变更；⑤被反转的偏离注释本身记录的约束已证可解（§1）。→ 中层设计自决，audit 账目 + commit 事后通报。**不给 co-creator Decision Packet**（那该留给真价值取舍题）。

## 6. 观星族本体（迁移后的后续工作块，本文档只立骨架）

1. **hook 点**：官方准备阶段 = 装配序头部（handleDelayedTricks 之前）。现 roundStart 事件发于 phaseMachine.start() 之前（Game.ts L199）——观星挂 roundStart 触发即等效准备阶段时点，暂不新增 prepare 相位事件（同 §3.1 架构债口径）。
2. **DSL 原语缺口**：F003 的 17 效果原语无"查看顶 N 张 + 任意序放回顶/底"交互原语；观星亦非 modify/trigger 现有两轴能表达的形态（主动询问窗 + 多牌重排），需新交互原语 + ResponseProvider 新 prompt 类型（viewTopRearrange）。
3. **server/client**：新 prompt 通道 + 观星 UI（牌序拖拽/确认），client 无组件测试基建（F003 Phase4 已知缺口），验证 = typecheck + build + 既有全量。
4. **离线/在线双通道**：蛇矛先例（#6）——client 触发入口双通道同带，合法性权威在 engine。

> X 计数口径备忘：存活角色数且最多 5（standardHeroes.ts 现有 description 已是官方口径，stub 的 drawCards 1 效果整体替换）。
