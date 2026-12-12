# F060: enterDyingState 濒死死亡竞态同族根因批(damageAfter 家族六技:奸雄/反馈/刚烈/遗计/节命/放逐)

> **Status**: **立项待排期**(排 F058 收官之后,防两批复审交叉污染;2026-12-12 reviewer 审阅侧预研交接判定书 0001797045461576 全量在案,本 spec = 预研整理 + 主树基线验证预备版 v1)
> 上账:立项 2026-12-12(`681992a`,BACKLOG F060 行);预备 spec 2026-12-12(宪宪_研发,F058 送审等待窗口纯 docs 预备,零源码)

## 一、Why(根因)

`Game.enterDyingState` 无人救死亡分支、`killPlayer` 之前,**前移 `emit('damageAfter')`**(L2485-2487,即「V2-H 余留②」`8615d82`)——早期该改动未走 F218 信源纪律,误信「官方遗计对致死伤害仍触发」历史假前提。

F059 N-F059-1 修单(`4fae173`)已收口 `askZoneCardGain`(反馈)单点的濒死/死亡/漂移三族洞;reviewer 顺着 N-F059-1 做同族「补锅匠」审计(skill-census 证实全池 `passive|damageAfter = 6` 技:**奸雄/反馈/刚烈/遗计/节命/放逐**;client/server 生产零监听),挖出 P1 级共同根因:**全族「受到伤害后」技能在濒死致死路径上于死者离场前误发**。

## 二、官方口径 provenance(F218 双一手台账,reviewer 2026-12-12 页面级亲采)

**一手源 1**——gltjk 官方规则集 3.0(五页,HTTP 200 页面级逐字):

| 页 | 关键原文 | 对位 |
|---|---|---|
| [flow/damage](https://gltjk.com/sanguosha/rules/flow/damage.html) | 扣减体力 → (4)造成伤害后 → (5)**受到伤害后**(逐一列举:奸雄/反馈/刚烈/遗计/节命/放逐) | 全族六技挂在「受到伤害后」时点 |
| [flow/decreaselife](https://gltjk.com/sanguosha/rules/flow/decreaselife.html) + [flow/neardeath](https://gltjk.com/sanguosha/rules/flow/neardeath.html) | 体力扣减至 ≤0 时**先插入濒死结算**;无人救则**插入死亡结算**;濒死结算完毕再回到伤害事件 | 濒死/死亡=插入事件,先于「受到伤害后」 |
| [flow/death](https://gltjk.com/sanguosha/rules/flow/death.html) | 「注意:**死亡角色于死亡结算中，不能发动任何于此结算流程中未列举的技能。**」 | 死者不得发动全族技能 |
| [rule/principle](https://gltjk.com/sanguosha/rules/rule/principle.html) | 「角色因受到伤害而进入濒死状态，先结算插入的濒死事件，濒死结算完毕再继续结算伤害事件。」 | 插入结算完毕才回伤害事件流 |

→ **无人救死亡者在到达(5)「受到伤害后」之前已死亡离场,全族技能一律不得发动;仅当被救回存活时才正常发动。**

**一手源 2**——爱奇艺三国杀 OL 官方《游戏FAQ集合【魏国武将】》(HTTP 200 页面级逐字四条):

| 武将 | FAQ 逐字 |
|---|---|
| 曹操(奸雄) | 「[Q] 曹操濒死时，能否发动【奸雄】技能？ [A] **不能，除非被救回。**」 |
| 郭嘉(遗计) | 「[Q] 郭嘉濒死时，是否可以发动【遗计】技能？ [A] **不能，除非被救回。**」 |
| 司马懿(反馈) | 「[Q] 司马懿濒死时是否可以发动【反馈】？ [A] **不能，除非被救回。**」 |
| 夏侯惇(刚烈) | 「[Q] 夏侯惇濒死时能否发动【刚烈】？ [A] **不能，除非被救回。**」 |

**Provenance 短行**:[一手 | gltjk 规则集3.0 五页 | 2026-12-12 reviewer 页面级亲采 | 三国杀官方结算流程 | 高置信] / [一手 | 爱奇艺 OL 魏国 FAQ 四条 | 2026-12-12 reviewer 页面级亲采 | 官方 OL 口径 | 高置信]

## 三、影响面(r8 一手基线探针 + 主树验证)

**reviewer r8 探针**(探针树 `sg-probe-f055-r3/packages/engine/test/zz-review-probe-r8.test.ts`,9 例,HEAD `00bfe7a` 实测 **8 红/1 绿**):

| 用例 | 场景 | 故障 |
|---|---|---|
| D1a | 曹丕放逐(非终局 2 点致死) | 死人弹放逐窗 → 令主公翻面且摸 **4 张**(`maxHp - (-1) = 4 > maxHp` 数值污染) |
| D1b | 曹丕放逐(终局 `finished` 致死) | 终局后仍弹窗 → 主公翻面、多摸 3 张(共 6)、终局后发 `skillTriggered` |
| D2a | 荀彧节命(非终局 2 点致死) | 死人连弹 2 窗 → 令存活主公补满 4 张 |
| D2b | 荀彧节命(终局致死) | 终局后仍弹窗 → 存活忠臣补满、终局后 `skillTriggered` |
| D3a | 夏侯惇刚烈(非终局致死) | 死人照样刚烈判定并**对凶手造成 1 点反噬伤害**(直违官方 FAQ) |
| D3b | 夏侯惇刚烈(终局致死+司马懿鬼才) | 终局后仍弹鬼才改判窗、消耗司马懿手牌、`finished` 后发 `judgeAfter` |
| D4 | 郭嘉遗计(致死×曹丕行殇) | 空手郭嘉死前非法摸 2 → 曹丕行殇**白赚 2 张牌堆牌**(真实数值污染) |
| D6 | KOF 换将致死(曹丕阵亡换荀彧) | 阵亡前将仍弹放逐窗、把对手翻面并摸 3 张(且改在 `killPlayer` 后 emit 会让替补后将误接前将伤害) |
| D5 | 救回对照(放逐/节命/刚烈/遗计被桃救回) | **绿**(救回路径走 `damage()` 存活侧,不受影响) |

**主树基线验证(宪宪_研发,2026-12-12,F058 送审等待窗口)**:r8 临时移植主树跑 HEAD `681992a`(含 F058 实现 `52f42bb`)——**8 红/1 绿逐位吻合**(RED D1a/D1b/D2a/D2b/D3a/D3b/D4/D6,GREEN D5)= **F058 实现对 damageAfter 家族零影响**确认,reviewer 基线在最新 HEAD 有效。红相未 commit(主仓保持每 commit 全绿纪律),F060 落地批随修单转正(节奏同 r7→`f059-fankui-review-probes.test.ts`)。

**干跑实证**(reviewer 隔离树已验证并还原):仅移除 `enterDyingState` L2485-2487 前移的 `emit('damageAfter')`(保留 `return true` 使 `damage()` 的 `if (!diedInDying)` 同步保护常规死亡与 KOF 换将)——
- r8(9 例)+ r7(13 例)= **22/22 全绿**
- 全仓 engine 1168:**1167 绿 / 恰 1 红** = `effects.test.ts:2386`(「V2-H 余留②:致死伤害仍触发遗计(官方口径)」=**基于错误前提写的旧钉**,翻转之;`V2-H 余留② R1` 照常绿)

## 四、设计(修法两层,单批红先绿后)

1. **根因修**:移除 `enterDyingState` 无人救死亡分支的前移 `emit('damageAfter')`(L2485-2487),保留 `return true` 使 `damage()` 的 `if (!diedInDying)` 同步保护常规死亡与 KOF 换将路径——存活/救活路径的 `damageAfter` emit 在 `damage()` 尾部既有位置不变(D5 救回对照护栏)。
2. **纵深守卫**(reviewer 落地建议,F059 N-F058-G 同族纪律):`caopi.ts`(放逐/行殇)/`xunyu.ts`(节命)/`Game.performJudge` 补 `status === 'running'` + post-await `!player.isDead` 守卫——防异步等待期中途断局/漂移(F058 自查修单 N-F058-G 的 M-G1 教训同构:fire-and-forget 链中途态不可信,守卫读 drain 后真实终态)。
3. **旧钉翻转**:`effects.test.ts:2386` 旧假前提钉(「致死伤害仍触发遗计」)按官方口径翻转——致死无人救不得触发,救回触发;同文件保留 `V2-H 余留② R1` 不动。

**旁录(不混入本批)**:爱奇艺魏国 FAQ 明示「曹操中闪电可将【闪电】收入手牌」,当前 `Game.ts:2774` 闪电 `damage()` 未传 `cardId: card.id` → 奸雄无从获得闪电线。低优独立小批候选。

## 五、What(改动面)

- `packages/engine/src/core/Game.ts`:enterDyingState 移除前移 emit(根因单点)+ performJudge 守卫
- `packages/engine/src/skills/caopi.ts` / `xunyu.ts`:纵深守卫
- `packages/engine/test/effects.test.ts`:旧钉翻转(1 处)
- `packages/engine/test/f060-damageafter-family.test.ts`(新):r8 移植主树转正(D1a-D6+D5 对照)

## 六、AC 与突变计划

- 红相基线先行:r8 移植主树 8 红/1 绿(预验完成,见 §三)
- 修后:r8+r7 = 22/22 绿;全仓恰 1 红翻转(effects 旧钉);server/client 零翻转
- 突变计划(送审时贴失败用例名清单):
  - M-α 还原前移 emit → 红 D1a-D6(8 红形态回归)
  - M-β 砍纵深守卫(逐处)→ 对应漂移形态红
- 验收:reviewer 探针树 `sg-probe-f055-r3`(r2-r8)保留待验收;送审 delta 含本 spec 落地批全账

## 七、排期与球权

- **排 F058 收官之后**(F058 复审球在 reviewer;交叉污染防线:两批不并行动源码)
- F058 放行 → F060 即接:红相转正 → 根因修 → 守卫 → 旧钉翻转 → 门禁 → 突变 → 送审
- 球权:F058 复审 → @宪宪_review(2b 事件驱动待机);F060 实现 → @宪宪_研发
