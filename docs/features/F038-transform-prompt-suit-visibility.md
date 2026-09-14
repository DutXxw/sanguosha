---
feature_ids: [F038]
related_features: [F032, F036]
topics: [ui, client, transform, ux]
doc_kind: spec
created: 2026-09-14
---

# F038: 「当X」转化批注遮挡手牌花色（甘宁·奇袭示例）

> Status: **已放行待目验**（2026-09-14 reviewer @宪宪_review 复审放行，commit `bf1e31a`；operator 目验 = 甘宁奇袭手牌花色不被「当X」badge 遮挡）｜ Owner: @宪宪_研发 ｜ 立项: operator 000349（2026-09-14）

## Why

operator 实测反馈：「比如说甘宁，手牌可以作为过河拆桥的那个提示框，挡住手牌的花色了」。

**机制实锤**（实现批侦察，纠正 idea 期「面板列」猜测）——「提示框」= F032 批2 的**卡面转化批注 badge**（`.sg-card__transform`）：

- 卡宽 `--sg-card-w: 60px`；badge 绝对定位 `top: 4px; right: 4px`
- 「当过河拆桥」= 5 字 × 10px + padding 10px ≈ **60px = 整卡宽**，恰好完全覆盖顶行花色标识（`.sg-card__suit`，12px bold，底边 ≈19px）
- 「当决斗」（双雄）3 字 ≈ 40px 同样压到花色；「当杀」（武圣）2 字勉强擦边
- 而「当X」转化合法性依赖花色/颜色（奇袭黑色/武圣红色/双雄异色）——遮挡 = 操作链物理卡断，甘宁奇袭是最坏用例，与 operator 描述逐字吻合

## What（已落地）

badge `top: 4px → 20px`（花色行下方，落装饰性牌面图区）——花色/牌名/类型三行全保，视觉语义不变（仍为右上区「当X」紫底徽标）。纯 CSS 一行级改动，引擎/协议/组件逻辑零动。

**检测器申报**：jsdom 无布局引擎，几何不可测；检测器 = operator 目验（ACCEPTANCE.md 甘宁/周瑜行：发动奇袭看花色选黑牌不被遮挡）。既有 f032-b2 渲染钉只 pin 类名行为不 pin 几何，零破坏。

## Acceptance Criteria

- [x] AC-1: 奇袭/武圣/双雄语境下，手牌花色标识全程可见（badge 下移出花色行，目验）
- [x] AC-2: 批注信息完整可用（「当X」全文保留，无省略号截断）
- [x] AC-3: 非转化语境零回归（仅 badge top 属性位移；--eligible/--unplayable/--disabled 各态类独立未触）

## Dependencies

- F032 转化轴体系（静态投影/批注/动态轴）——已交付

## Risk

- 极小视口下 badge(20~34px) 与牌面图视觉重叠——装饰区，可接受

## Open Questions

（已闭合：机制实锤+最小修法落地；拖拽式整卡换面等官方同款体验如有需要另立批）
