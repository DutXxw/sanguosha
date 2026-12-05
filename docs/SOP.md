---
topics: [sop, workflow]
doc_kind: note
created: 2026-06-21
---

# Standard Operating Procedure

## Workflow (6 steps)

| Step | What | Skill |
|------|------|-------|
| 1 | Create worktree | `worktree` |
| 2 | Self-check (spec compliance) | `quality-gate` |
| 3 | Peer review | `request-review` / `receive-review` |
| 4 | Merge gate | `merge-gate` |
| 5 | PR + cloud review | (merge-gate handles) |
| 6 | Merge + cleanup | (SOP steps) |

## Code Quality

- Biome: `pnpm check` / `pnpm check:fix`
- Types: `pnpm lint`
- File limits: 200 lines warn / 350 hard cap

## fix: Batch Close-out (收口三件套)

Any `fix:` commit hits the hotfix classifier (跨猫 review 铁律). At batch close-out, register the batch's **own** commit — not only prior batches — in all three traceable places (thread messages are not 真相源):

1. Spec **Status** line 尾段: the batch's own entry + 家族治理句 (commit hash + 定性 + 2 周升级 review 预登记)
2. Spec **Status** 行家族治理句: must list this batch's own commit hash
3. **BACKLOG** row: hotfix 预登记 mention

Lesson source: F053 卫生小批 `80250c0` — the previous batch closed exactly this gap for `144ba6f` (reviewer 000112 nit-2), then reproduced it for itself in the same batch (reviewer nit-A, 2026-12-05).
