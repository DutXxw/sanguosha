---
feature_ids: [F040]
related_features: [F015, F036]
topics: [ui, client, ux]
doc_kind: spec
created: 2026-09-16
---

# F040: 阵亡武将牌面置灰（UI）

> Status: **终审放行·待 operator 目验**（2026-09-16 reviewer @宪宪_review 对 `60009c6` 放行——四重点亲核+独立复跑 324/324+独立突变确证+KOF 换将护栏自提自查销案，零修单；目验面见 ACCEPTANCE 登记行）｜ Owner: @宪宪_研发 ｜ 立项: operator 000426（2026-09-16）

## Why

operator 优化点点名（2026-09-16）：「武将阵亡的时候，把他的牌面置灰」。

**现状**（2026-09-16 亲核）：

- `PlayerSeat.tsx` 座位状态类仅 `sg-seat--targeted / --current / --eligible / --clickable / --disconnected / --self`（L84-91）——**无阵亡态样式**，阵亡座位与存活座位视觉不可区分
- `game.css` 无任何 dead/阵亡 样式族（grep 亲核）
- `isDead` 数据已在位：`playerStateView.ts:23` 投影（engine Player 全量 spread 下发），前端已消费于两处（F036 翻面徽标死亡防御钉 / F015 身份徽标渲染条件）——**本批仅缺样式消费面，零数据面改动**

阵亡是 1v1 / KOF / identity 系全模式通用事实，视觉弱化 = 对局态势可读性（已离场者不应与在场者混淆）。

## What（候选，实现批定案）

- **候选 A**：座位级灰化（新增 `.sg-seat--dead` 状态类 + 整体降饱和/grayscale）
- **候选 B**：仅武将牌面（头像 `HeroArt` 区）灰化——operator 原话「牌面」字面口径
- 定案项：灰化范围（A/B）/ 灰化程度（`grayscale(1)` 全灰 vs 半透明降饱和）/ 是否叠加「阵亡」文字或蒙层

**约束**：F015 阵亡亮身份徽标是信息权威面（阵亡后亮真身）——灰化必须避让它，不可吞掉其可读性。

## Acceptance Criteria（草案，实现批细化）

- [ ] AC-1: 玩家阵亡后其座位（或牌面，按定案）呈现灰化态；灰化以 `isDead` 为单一数据源（状态回翻自动解除，无独立前端状态）
- [ ] AC-2: 阵亡者身份徽标（F015）与 HP 等权威信息保持可读，不被灰化弱化
- [ ] AC-3: 存活座位零视觉回归；`isDead` 缺失/异常载荷时零渲染变化（与 F036 同款防御口径）
- [ ] AC-4: 不设 mode 门禁——`isDead` 单源驱动，1v1 / KOF / identity 系行为一致

## Dependencies

- F015 身份徽标（灰化须避让）、F036 翻面徽标死亡防御钉——均在位
- 纯 client 面（`game.css` + `PlayerSeat` 状态类）；引擎/协议/服务器零 diff

## Risk

- 灰化与既有高亮态（current/targeted/eligible）叠加视觉冲突——阵亡者不参与目标轴（eligible 推导有 isDead 门），低风险
- 检测器：jsdom 无布局/视觉断言——渲染钉（类名存在性）+ operator 目验（验收清单通用验收面「武将死亡后」同局顺带核对）

## Open Questions

- 灰化范围：整座位（A）vs 仅武将牌面（B）？
- 灰化程度：全灰 vs 半透明降饱和 vs 组合？
- 阵亡者手牌区/装备区/判定区（阵亡后通常已清算）是否同处理？

## 实现记录（2026-09-16，红先绿后）

- **OQ 定案**：灰化范围=A 座位级但**按块锚定**（非根级 filter——CSS 父级 filter 无法豁免子元素，根级会吞 F015 徽标/HP，违反 AC-2）；锚点=`.sg-seat__identity`（牌面头像+名）+ header 外区块（装备/判定/手牌区）；`.sg-seat__status`（HP+身份徽标）结构性豁免=AC-2 结构性满足。程度=`grayscale(1)`+`opacity: 0.55`；不叠「阵亡」文字蒙层（灰化语义已无歧义，徽标免杂讯）
- **红先绿后**：`PlayerSeat.dead.test.tsx` 三钉（阵亡有类 / 存活+缺省无类=AC-3 旧载荷零渲染变化 / 类与 F015 徽标共存=AC-2 同框钉）——实现前 2 红 1 绿（缺类）→ 实现后 3/3 绿
- **突变确证**：类行突变 `player.isDead`→`false` → 恰 2 红落两类存在钉、向后兼容钉保持绿——检测器效力在案，树已还原
- **全绿**：client 324/324（321+3）+ 四包 typecheck 零错；engine/server 零 diff（numstat 申报待 reviewer 亲核）
- **检测器**：渲染钉（类存在性，jsdom 无布局引擎 CSS 本体不可测——F038 同款口径）+ operator 目验（对局中有人阵亡→座位灰化且其身份徽标/HP 仍清晰可读；ACCEPTANCE 通用验收面「武将死亡后」同局顺带核对）

## 复审放行记录（2026-09-16 reviewer @宪宪_review，commit `60009c6`）

- **四重点逐一亲核**：①缺口 claim ✓（本批 diff 与缺口判定吻合）；②AC-2 结构性豁免 ✓——reviewer 亲读完整 JSX 嵌套：`.sg-seat__status`（HP+断线/当前/连环/翻面/F015 身份徽标全家）与 `.sg-seat__identity` 为 header 内**兄弟节点**，选择器①（identity）够不到、选择器②（`> :not(.sg-seat__header)`）把它连同 header 一起豁免——「AC-2 不靠 CSS 玄学靠结构，这个设计我认可」；③AC-4 定性 ✓（三行实现 isDead 单源/无 mode 门禁/缺省不落类，AC-3 由 pin 2 三态断言钉死）；④numstat 亲核 ✓（6 文件全在 client+docs，engine/server 零 diff 属实）
- **独立验证**：复跑 client 324/324 + 四包 typecheck 零错与申报逐位一致；**独立突变确证**（类行砍掉→恰 2 红、向后兼容钉绿）——检测器双重在案
- **KOF 换将护栏建议销案**（reviewer spec 审自提、实现审自查）：亲读 killPlayer 流程——换将同步链内完成（isDead 翻 true→清场→tryReplaceHero 同步复位 false→才出广播），lineup 未耗尽时 isDead=true 根本到不了客户端，「换将瞬间误灰」窗口不存在；f007-rotation.test.ts L68（换将复活 isDead 复位）+ L127（耗尽保持 true）已钉——既有覆盖充分，不构成修单
- **operator 目验面**：任意对局杀掉一个武将→座位牌面（头像+名）灰化、装备/判定区灰化、HP 与身份徽标（身份局阵亡亮真身）保持清晰可读
