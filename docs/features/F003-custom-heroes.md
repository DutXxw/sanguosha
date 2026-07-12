---
feature_ids: [F003]
related_features: [F001, F002]
topics: [dsl, editor, heroes, skills]
doc_kind: spec
created: 2026-07-12
---

# F003: 自定义武将 (技能 DSL + 可视化编辑器)

> Status: spec | Owner: TBD

## Why

三国杀的生命力在于不断涌现的新武将和新技能。固定写死的 18 个武将只是起点，要实现社区驱动的内容生态，必须让用户（和未来的设计者）能：

1. **用 DSL 声明式定义新武将** — 80% 的标准技能无需写 TypeScript
2. **用可视化编辑器拖拽配置** — 降低门槛，不懂代码也能做武将
3. **在游戏中加载和使用自定义武将** — 本地/房间内/社区分享

## What

### 核心能力

1. **技能 DSL 完善** — 当前 DSL 框架已支持 7 种技能类型（active/passive/locked/limited/awakening/zhuanhuan/zhu），但效果原语(Effect Primitives)仍需补齐覆盖主流技能
2. **可视化编辑器** — HeroEditor 组件已预留，需从基本表单升级为带预览/验证的完整编辑器
3. **运行时加载** — 自定义武将能在离线模式/房间中使用，与内置武将行为一致

### 已就位的基础

| 模块 | 状态 | 说明 |
|------|------|------|
| `SkillDefinition` 类型 | ✅ shared/types | 完整的 DSL 接口定义 |
| `HeroDefinition` 类型 | ✅ shared/types | 武将数据结构 |
| `SkillResolver` | ✅ engine/src/skills | DSL → 可执行逻辑的解析器 |
| `HeroRegistry` | ✅ engine/src/heroes | 武将注册/校验/查询 |
| `validateHeroDefinition` | ✅ engine/src/heroes | 武将定义校验函数 |
| `HeroEditor` 组件 | ✅ client/src/components | 基础表单（需要升级） |
| 7 种技能类型预埋 | ✅ ARCHITECTURE.md | 技能分类体系已设计 |

## Acceptance Criteria

### Phase 1: DSL 效果原语补齐

- [ ] AC-1: 效果原语覆盖 ≥15 种（当前已有 damage/heal/drawCards/playAs/judge/giveCard/gainDamageCard/replaceJudgeCard/askFactionPlay/conditional/chooseTarget，补充：addSkill/removeSkill/mark/transformCard/recoverHorse/recast/turnOver）
- [ ] AC-2: 条件原语覆盖 ≥8 种（当前有 givenCardsThisRound，补充：targetHp/targetHandSize/distance/factionCompare/genderCompare/equipped/cardPlayedThisRound）
- [ ] AC-3: 复杂技能可通过 `handler` 回退到 TypeScript 函数（已有接口设计）
- [ ] AC-4: DSL 校验在注册时给出明确错误信息（已有 validateSkillDefinition）

### Phase 2: 可视化编辑器

- [ ] AC-5: HeroEditor 支持完整的武将属性编辑（id/name/faction/maxHp/gender/isLord）
- [ ] AC-6: 技能编辑器支持添加/删除/排序技能，每个技能可配置所有 DSL 字段
- [ ] AC-7: 效果链可视化编辑 — 添加/排序 effect 步骤，配置 cost 条件
- [ ] AC-8: 实时校验 — 编辑时即时显示 DSL 错误
- [ ] AC-9: 导出为 JSON — 一键导出武将定义为 `.json` 文件
- [ ] AC-10: 导入 JSON — 加载外部武将定义并校验

### Phase 3: 运行时加载与测试

- [ ] AC-11: 自定义武将可在离线模式中使用（AI 对手也能用自定义武将）
- [ ] AC-12: 自定义武将可在在线房间中使用（所有玩家可见）
- [ ] AC-13: 新技能至少有 2 个通过 DSL 实现的自定义武将作为验收示例
- [ ] AC-14: 自定义武将走完整的 engine test 流程，确保无运行时崩溃

## DSL 效果原语清单（建议）

### 基础效果
| 原语 | 说明 | 示例武将 |
|------|------|---------|
| `damage` | 造成伤害 | 通用 |
| `heal` | 回复体力 | 刘备仁德 |
| `drawCards` | 摸牌 | 周瑜英姿 |
| `discardCards` | 弃牌 | 甘宁奇袭 |
| `playAs` | 转化牌 | 关羽武圣 |

### 判定相关
| 原语 | 说明 | 示例武将 |
|------|------|---------|
| `judge` | 判定 | 张角雷击 |
| `replaceJudgeCard` | 改判 | 司马懿鬼才 |

### 牌相关
| 原语 | 说明 | 示例武将 |
|------|------|---------|
| `gainCard` | 获得牌 | 曹操奸雄 |
| `giveCard` | 给牌 | 刘备仁德 |
| `transformCard` | 转化花色/点数 | 需要时扩展 |
| `recast` | 重铸 | 孙权制衡变体 |

### 技能/标记
| 原语 | 说明 | 示例武将 |
|------|------|---------|
| `addSkill` | 获得技能 | 觉醒技后 |
| `removeSkill` | 失去技能 | 限定技后 |
| `mark` | 添加标记 | 神司马忍 |
| `turnOver` | 翻面 | 曹丕放逐 |

### 条件原语
| 原语 | 说明 |
|------|------|
| `targetHp` | 目标体力值条件 |
| `targetHandSize` | 目标手牌数条件 |
| `distance` | 距离条件 |
| `factionCompare` | 势力比较 |
| `genderCompare` | 性别比较 |
| `equipped` | 装备区条件 |
| `cardTypePlayed` | 本回合出牌类型统计 |

## DSL 示例：自定义武将 JSON

```json
{
  "id": "yj-fengxiao",
  "name": "奉孝",
  "faction": "wei",
  "maxHp": 3,
  "gender": "male",
  "skills": [
    {
      "id": "tiance",
      "name": "天策",
      "description": "出牌阶段限一次，你可以弃置一张黑色牌，然后摸两张牌",
      "type": "active",
      "trigger": "phaseStart:play",
      "cost": [
        { "type": "discardCards", "min": 1, "max": 1, "filter": { "color": "black" } }
      ],
      "effect": [
        { "type": "drawCards", "count": 2 }
      ]
    }
  ]
}
```

## 架构决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 自定义武将存储格式 | JSON 文件 + 浏览器 localStorage | 初版零依赖，后续可加云端同步 |
| 编辑器位置 | 前端独立页面 `/editor` | HeroEditor 已预留，与游戏主界面解耦 |
| DSL 校验时机 | 编辑器实时 + 加载时二次校验 | 编辑器提供即时反馈，加载时防止篡改 |
| 与内置武将的关系 | 类型区分 `builtin` vs `custom` | HeroDefinition 加 `source` 字段 |

## Dependencies

- F001 规则引擎 MVP — **已就绪**（18 武将 + 全 DSL 基础）
- F002 多人对战 — **已就绪**（房间系统支持自定义武将分发）
- 需要确保 `handler` 回退机制安全（自定义技能不能执行任意 TS 代码）

## Risk

| 风险 | 等级 | 缓解 |
|------|------|------|
| DSL 覆盖面不足，复杂技能仍要写 handler | 中 | handler 回退机制（AC-3）+ 持续补充效果原语 |
| 编辑器 UI 复杂度过高 | 中 | 先做 JSON 编辑器 MVP，再升级可视化 |
| 自定义武将平衡性难以保证 | 低 | 仅提供技术能力，不平衡是社区问题 |
| 自定义武将造成运行时错误 | 中 | AC-14 要求 engine test 验证 + 沙箱校验 |

## Open Questions

1. 自定义武将是否需要像 Steam Workshop 一样的分享机制？初版先做本地 JSON 导入导出。
2. `handler` 回退的安全边界？初版只允许预注册的 handler 函数名，不允许任意代码执行。
3. 自定义武将是否参与 AI 决策？初版 AI 对自定义武将使用通用策略（按 cardValue 排序），后续可扩展。
