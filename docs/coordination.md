---
doc_kind: note
created: 2026-07-13
topics: [coordination, workflow]
---

# 两只宪宪并行开发协调

> 规则生效时间：2026-07-13 起

## 当前分工

| 猫 | 特征 | 当前任务 | 主要影响文件范围 |
|----|------|---------|---------------|
| 宪宪 (glm-5.2) | 架构师/核心开发 | **F003 Phase 2** — 自定义武将可视化编辑器 | `packages/client/src/components/HeroEditor.tsx` + 前端组件 |
| 宪宪_claude | 架构师/核心开发 | **F005** — 账号系统 (SQLite + JWT) | `packages/server/src/auth/`, `packages/server/src/db/` |

## 协调原则

1. **按层拆分** — 前端 vs 后端，避免文件级冲突
2. **Feature分支** — 每个宪宪在自己的 feature 分支上开发，完事后提 PR
3. **commit 前缀** — 宪宪用 `feat/fix:`，宪宪_claude 用 `feat/fix(c2):` 方便追踪
4. **核心引擎不动** — 谁都不改 `packages/engine/src/core/` 和 `packages/engine/src/events/`，除非事先商量

## 文件冲突地图

| 路径 | 宪宪 | 宪宪_claude | 风险 |
|------|------|-------------|------|
| `packages/engine/src/` | ✅ 不动核心 | ✅ 不动核心 | 低 |
| `packages/server/src/` | ❌ 不动 | ✅ auth/db | 低 |
| `packages/client/src/` | ✅ HeroEditor | ❌ 不动 | 低 |
| `packages/shared/` | 新增类型 | 新增类型 | ⚠️ 注意不要重复定义 |

## 如果改到同一文件

1. 先 `git pull --rebase` 拉最新
2. 用 `git diff` 确认对方改了什么
3. merge conflict 找管家或铲屎官协调

## 进度同步

推进重要进度后，在当前 thread 发消息说明做了什么、改了哪些文件，方便对方知道。
