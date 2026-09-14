---
feature_ids: [F037]
related_features: [F001]
topics: [ui, client, guanxing]
doc_kind: spec
created: 2026-09-14
---

# F037: 观星面板牌序调整优化（UI）

> Status: **已放行待目验**（2026-09-14 reviewer @宪宪_review 复审放行，commit `bf1e31a`；operator 目验 = 观星五张 ◀▶ 调组内序生效）｜ Owner: @宪宪_研发 ｜ 立项: operator 000335（2026-09-14）

## Why

operator 实测反馈：「诸葛亮的观星，好像没法调整五张牌的相对顺序，是不是参考官方的三国杀优化一下 UI」。

**现状**（[GuanxingPanel.tsx](../../packages/client/src/components/GuanxingPanel.tsx) v1）：

- 点击牌 = 在「顶部/底部」两组间切换归属
- 组内顺序 = 点击进入该组的**先后序**（先点入顶组的先被判定/摸到）
- **缺口**：已在顶组的牌无法直接调序——想改顺序必须先点回底组、再按新顺序逐张点回（toggle 语义），无法中途插入或相邻交换；底组顺序恒为牌面原序，不可调
- 组件注释自证：「可表达任意顺序放回官方语义，拖拽重排留待后续」——语义可表达，操作路径不直觉，与官方「任意重排」体验有差距

**官方语义**：观星 = 观看牌堆顶 X 张，以**任意顺序**放回牌堆顶/底（官方 UI 支持组内任意重排）。

## What（已落地：方案 A 步进按钮，底组纳入 scope）

- **方案 A · 步进按钮**（采纳）：每张牌挂 ◀▶ 相邻交换钮（边界禁用），顶/底两组对称可调；调序逻辑单源 = `reorderInGroup` 纯函数（相邻交换+边界无操作+零突变，8 用例含红先绿后），组件仅 setState 薄封装
- **底组纳入 scope**（实现批定案）：底组由「派生原序」升级为独立序状态 `bottomOrder`；语义注——回底组的牌落底组**末尾**（v1=原相对位），官方「任意顺序放回」语义下更具表达力，落点由位置标签 底N 明示
- 方案 B 拖拽重排：留待后续（如需官方同款体验另立批）

**边界**：纯 client 面改动——引擎 `viewTopRearrange` 已支持任意序 `topIds/bottomIds` 提交（F001#9 交付），协议与引擎权威划分校验零动（本批零引擎 diff）。

## Acceptance Criteria

- [x] AC-1: 顶组内任意两张可交换先后序（◀▶ 步进，`reorderInGroup` 单源 8 钉）
- [x] AC-2: 底组顺序可调（`bottomOrder` 独立序状态，与顶组对称）
- [x] AC-3: 现有引擎权威校验不回退——零引擎 diff，提交载荷形状不变（topIds/bottomIds）
- [x] AC-4: 不发动/跳过路径行为不变（渲染护栏钉：确认观星+不发动双钮在位）

## Dependencies

- F001#9 观星引擎面（`viewTopRearrange` 交互 + 三 provider 通道）——已交付

## Risk

- 方案 B 拖拽在无障碍/触屏上的成本；方案 A 面板操作步数变多
- 纯 UI 改动，无引擎风险

## Open Questions

（已闭合：方案 A 采纳+底组入 scope 均实现批定案；拖拽式方案 B 如有需要另立批）
