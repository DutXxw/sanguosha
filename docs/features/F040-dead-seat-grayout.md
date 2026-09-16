---
feature_ids: [F040]
related_features: [F015, F036]
topics: [ui, client, ux]
doc_kind: spec
created: 2026-09-16
---

# F040: 阵亡武将牌面置灰（UI）

> Status: **已实现待终审**（2026-09-16 实现落地，operator 000434「按照你的节奏继续下一步开发」gate 解除；spec+实现同批待 @宪宪_review 终审；OQ 已由实现批定案见文末实现记录）｜ Owner: @宪宪_研发 ｜ 立项: operator 000426（2026-09-16）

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
