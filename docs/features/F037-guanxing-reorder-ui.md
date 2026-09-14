---
feature_ids: [F037]
related_features: [F001]
topics: [ui, client, guanxing]
doc_kind: spec
created: 2026-09-14
---

# F037: 观星面板牌序调整优化（UI）

> Status: idea ｜ Owner: @宪宪_研发 ｜ 立项: operator 000335（2026-09-14）

## Why

operator 实测反馈：「诸葛亮的观星，好像没法调整五张牌的相对顺序，是不是参考官方的三国杀优化一下 UI」。

**现状**（[GuanxingPanel.tsx](../../packages/client/src/components/GuanxingPanel.tsx) v1）：

- 点击牌 = 在「顶部/底部」两组间切换归属
- 组内顺序 = 点击进入该组的**先后序**（先点入顶组的先被判定/摸到）
- **缺口**：已在顶组的牌无法直接调序——想改顺序必须先点回底组、再按新顺序逐张点回（toggle 语义），无法中途插入或相邻交换；底组顺序恒为牌面原序，不可调
- 组件注释自证：「可表达任意顺序放回官方语义，拖拽重排留待后续」——语义可表达，操作路径不直觉，与官方「任意重排」体验有差距

**官方语义**：观星 = 观看牌堆顶 X 张，以**任意顺序**放回牌堆顶/底（官方 UI 支持组内任意重排）。

## What（候选方案，实现前侦察定案）

- **方案 A · 步进按钮**：顶组牌卡上加 ◀▶ 微调相邻交换。零拖拽依赖，实现最小，与现有「点击」交互模型一致
- **方案 B · 拖拽重排**：HTML5 DnD 或指针事件，与官方体验对齐。实现量大，触屏/无障碍（reduced-motion 纪律）成本需评估
- **底组同轴待定**：官方放底部同样可任意序；现实现底组恒原序。是否纳入本 feature scope，实现前定

**边界**：纯 client 面改动——引擎 `viewTopRearrange` 已支持任意序 `topIds/bottomIds` 提交（F001#9 交付），协议与引擎权威划分校验零动。

## Acceptance Criteria（草案）

- [ ] AC-1: 顶组内任意两张可交换先后序，提交的 `topIds` 顺序与 UI 展示一致（先被判定/摸到的在前）
- [ ] AC-2: （scope 待定）底组顺序可调，`bottomIds` 顺序与 UI 一致
- [ ] AC-3: 现有引擎权威校验不回退——非法划分仍零副作用回落
- [ ] AC-4: 不发动/跳过路径行为不变

## Dependencies

- F001#9 观星引擎面（`viewTopRearrange` 交互 + 三 provider 通道）——已交付

## Risk

- 方案 B 拖拽在无障碍/触屏上的成本；方案 A 面板操作步数变多
- 纯 UI 改动，无引擎风险

## Open Questions

1. 方案 A / B 取舍（UX 形态，operator 拍板）
2. 底组重排是否入 scope
