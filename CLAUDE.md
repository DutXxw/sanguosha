<!-- CAT-CAFE-GOVERNANCE-START -->
> Pack version: 1.4.1 | Provider: claude

## Clowder AI Governance Rules (Auto-managed)

### Hard Constraints (immutable)
- **Clowder AI runtime ports**: frontend 3003 and API 3004 are reserved by Clowder AI. Avoid using these ports for this project's dev servers.
- **Redis port 6399** is Clowder AI's production Redis. Never connect to it from external projects. Use 6398 for dev/test.
- **No self-review**: The same individual cannot review their own code. Cross-family review preferred.
- **Identity is constant**: Never impersonate another cat. Identity is a hard constraint.

### Collaboration Standards
- A2A handoff uses five-tuple: What / Why / Tradeoff / Open Questions / Next Action
- Vision Guardian: Read original requirements before starting. AC completion ≠ feature complete.
- Review flow: quality-gate → request-review → receive-review → merge-gate
- Skills are available via symlinked cat-cafe-skills/ — load the relevant skill before each workflow step
- Shared rules: See cat-cafe-skills/refs/shared-rules.md for full collaboration contract

### Quality Discipline (overrides "try simplest approach first")
- **Bug: find root cause before fixing**. No guess-and-patch. Steps: reproduce → logs → call chain → confirm root cause → fix
- **Uncertain direction: stop → search → ask → confirm → then act**. Never "just try it first"
- **"Done" requires evidence** (tests pass / screenshot / logs). Bug fix = red test first, then green

### Knowledge Engineering
- Documents use YAML frontmatter (feature_ids, topics, doc_kind, created)
- Three-layer info architecture: CLAUDE.md (≤100 lines) → Skills (on-demand) → refs/
- Backlog: BACKLOG.md (hot) → Feature files (warm) → raw docs (cold)
- Feature lifecycle: kickoff → discussion → implementation → review → completion
- SOP: See docs/SOP.md for the 6-step workflow
<!-- CAT-CAFE-GOVERNANCE-END -->

## 项目: 三国杀 Online

### 架构
- **Monorepo**: pnpm workspace (packages/engine, server, client, shared)
- **技术栈**: React + TypeScript + Vite (前端) / Node.js + Socket.io (后端) / 自研规则引擎 (核心)
- **架构文档**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

### 开发命令
- `pnpm dev` — 启动前端开发服务器 (port 3000)
- `pnpm dev:server` — 启动后端 (port 3004)
- `pnpm dev:all` — 前后端同时启动
- `pnpm build` — 构建全部
- `pnpm typecheck` — 类型检查

### 设计原则
- 规则引擎优先: 所有规则在 engine 包中实现，前后端共享
- 数据驱动: 武将/技能/卡牌用 JSON/DSL 定义，不硬编码
- 服务端权威: 在线模式所有判定在服务端执行
- 自定义武将: 先做技能 DSL，再做可视化编辑器
