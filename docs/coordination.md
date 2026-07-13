---
doc_kind: note
created: 2026-07-13
updated: 2026-07-13
topics: [coordination, workflow]
---

# 单猫开发模式

> 2026-07-13 起调整为宪宪_claude 独立开发。
> 宪宪_opencode 的工作（F003 Phase 2 HeroEditor）已合并，后续全部由宪宪_claude 推进。

## 当前分工

| 猫 | 当前任务 | 范围 |
|----|---------|------|
| 宪宪_claude | **F003** Phase 2 编辑器后续 + **F004** AI 策略 + **F005** 账号系统 | 全栈 |

## 原则

1. **一次只做一个** — 按优先级逐个 Feature 推进
2. **PR + review** — 完事后提 PR，@砚砚 review
3. **核心引擎慎重** — `packages/engine/src/core/` 和 `packages/engine/src/events/` 改动前先跟砚砚或铲屎官确认
4. **测试全绿才提交** — 保持 `pnpm test` 全绿
