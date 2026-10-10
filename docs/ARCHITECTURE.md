---
feature_ids: [F001]
topics: [architecture, design]
doc_kind: decision
created: 2026-06-21
---

# 三国杀 Online — 架构设计文档

## 1. 项目愿景

从零构建一套**规则引擎优先、数据驱动**的三国杀 Online，最大程度还原三国杀 Online 的游戏规则，
支持多人在线对战和单机 AI 对战，并具备自定义武将/技能能力。

**优先级**: 规则引擎还原 >> UI/交互还原 >> 全武将还原

## 2. 技术栈

| 层 | 选型 | 理由 |
|----|------|------|
| 前端框架 | React 19 + TypeScript 5 | 生态成熟，类型安全，组件化适合复杂 UI |
| 构建工具 | Vite 6 | 快速 HMR，原生 ESM |
| 后端运行时 | Node.js 22 + TypeScript | 前后端同语言，规则引擎可共享 |
| 实时通信 | Socket.io | 房间管理、断线重连、命名空间开箱即用 |
| 数据库 | SQLite (初版) → PostgreSQL (生产) | 初版零依赖，后续迁移 |
| 认证 | JWT | 无状态，易扩展 |
| 包管理 | pnpm workspace (monorepo) | 前后端 + 共享规则引擎 |
| 测试 | Vitest | 与 Vite 生态一致，速度快 |
| 代码规范 | ESLint + Prettier | 统一风格 |

## 3. Monorepo 结构

```
sanguosha/
├── packages/
│   ├── engine/              # 规则引擎（核心，前后端共享）
│   │   ├── src/
│   │   │   ├── core/        # 核心抽象：Game, Player, Card, Phase
│   │   │   ├── cards/       # 卡牌定义（数据驱动）
│   │   │   ├── heroes/      # 武将定义（数据驱动）
│   │   │   ├── skills/      # 技能系统 + DSL
│   │   │   ├── modes/       # 游戏模式（身份局、1v1）
│   │   │   ├── ai/          # AI 逻辑
│   │   │   ├── events/      # 事件总线
│   │   │   └── dsl/         # 技能 DSL 解析器
│   │   └── package.json
│   │
│   ├── server/              # 后端服务
│   │   ├── src/
│   │   │   ├── rooms/       # 房间管理
│   │   │   ├── auth/        # 认证（JWT）
│   │   │   ├── match/       # 匹配系统
│   │   │   ├── game/        # 游戏会话（持有 engine 实例）
│   │   │   ├── replay/      # 录像回放
│   │   │   └── db/          # 数据访问层
│   │   └── package.json
│   │
│   ├── client/              # 前端应用
│   │   ├── src/
│   │   │   ├── components/  # UI 组件
│   │   │   ├── pages/       # 页面（大厅、房间、游戏）
│   │   │   ├── hooks/       # 自定义 hooks
│   │   │   ├── stores/      # 状态管理 (Zustand)
│   │   │   ├── network/     # Socket.io 客户端
│   │   │   └── editor/      # 武将/技能编辑器
│   │   └── package.json
│   │
│   └── shared/              # 前后端共享类型
│       ├── src/
│       │   ├── types/       # TS 类型定义
│       │   └── protocol/    # 通信协议定义
│       └── package.json
│
├── docs/                    # 文档
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```

## 4. 规则引擎架构（核心）

### 4.1 核心抽象

```
Game
 ├── GameState          # 不可变快照（可回溯/重放）
 │    ├── players[]     # 玩家列表
 │    ├── cardPile      # 牌堆
 │    ├── discardPile   # 弃牌堆
 │    ├── currentPhase  # 当前阶段
 │    └── extraState    # 扩展状态（铁索连环、翻面等）
 │
 ├── EventBus           # 事件总线
 │    └── emit/on/once  # 发布/订阅
 │
 ├── PhaseMachine       # 阶段状态机
 │    └── 准备→判定→摸牌→出牌→弃牌→结束
 │
 └── SkillResolver      # 技能解析器
      └── DSL → 可执行逻辑
```

### 4.2 事件驱动模型

三国杀的规则本质是**时机触发**（timing-based），每个行动在特定时机插入技能响应：

```
游戏流程:
  回合开始 → [时机:回合开始时] →
  准备阶段 → [时机:准备阶段开始时] →
  判定阶段 → [时机:判定阶段开始时] → 判定 → [时机:判定生效时] →
  摸牌阶段 → [时机:摸牌阶段开始时] → 摸牌 → [时机:摸牌后] →
  出牌阶段 → [时机:出牌阶段开始时] → 使用牌 → [时机:使用牌时/成为目标时] →
  弃牌阶段 → [时机:弃牌阶段开始时] → 弃牌 → [时机:弃牌后] →
  回合结束 → [时机:回合结束时]
```

**关键时机**（参考三国杀 Online 官方时机表）:
- `gameStart` / `gameOver`
- `roundStart` / `roundEnd`
- `phaseStart` / `phaseEnd`（各阶段）
- `cardUsed` / `cardTargeted` / `cardEffect` / `cardResolved`
- `damageBefore` / `damageTaken` / `damageAfter`
- `healBefore` / `healAfter`
- `dieBefore` / `dieAfter`
- `drawBefore` / `drawAfter`
- `discardBefore` / `discardAfter`
- `equipBefore` / `equipAfter`
- `judgeBefore` / `judgeAfter`
- `skillTriggered` / `skillResolved`

### 4.3 技能 DSL 设计

目标：用声明式 JSON 描述 80% 的标准技能，复杂技能回退到 TypeScript 函数。

```typescript
interface SkillDefinition {
  name: string;
  description: string;
  type: 'active' | 'passive' | 'locked' | 'limited' | 'awakening' | 'zhuanhuan';
  trigger?: TimingEvent;           // 触发时机
  filter?: SkillFilter;            // 触发条件
  cost?: SkillCost[];              // 发动代价
  effect?: SkillEffect[];          // 执行效果
  handler?: string;                // 复杂逻辑回退到函数名
  modify?: SkillModifier;          // 规则修改器（如马超的铁骑）
}

// 示例：刘备 - 仁德
const rende: SkillDefinition = {
  name: '仁德',
  description: '出牌阶段，你可以将任意数量的手牌交给其他角色，每回合以此法给出两张牌后，你回复1点体力',
  type: 'active',
  trigger: 'phaseStart:play',
  cost: [{ type: 'giveCards', min: 1, max: Infinity }],
  effect: [
    { type: 'conditional', condition: 'givenCardsThisRound >= 2', effect: { type: 'heal', value: 1 } }
  ]
};

// 示例：张角 - 雷击
const leiji: SkillDefinition = {
  name: '雷击',
  description: '当你使用或打出闪时，你可以令一名其他角色进行判定，若结果为黑桃，你对该角色造成2点雷电伤害',
  type: 'passive',
  trigger: 'cardResolved',
  filter: { cardType: 'shan' },
  cost: [{ type: 'chooseTarget', count: 1 }],
  effect: [
    { type: 'judge', then: { suit: 'spade', effect: { type: 'damage', value: 2, element: 'thunder' } } }
  ]
};
```

### 4.4 技能类型预埋

| 类型 | 说明 | 示例 |
|------|------|------|
| active | 主动技，出牌阶段主动发动 | 仁德、制衡 |
| passive | 被动技，满足条件时触发 | 雷击、反馈 |
| locked | 锁定技，始终生效 | 马术、英姿 |
| limited | 限定技，每局一次 | 涅槃、乱舞 |
| awakening | 觉醒技，条件满足时觉醒 | 经术、制霸 |
| zhuanhuan | 转换技，两种状态切换 | 龙魂、蛊惑 |
| zhu | 主公技，仅主公可用 | 激将、护驾 |

### 4.4b 交互技两轴语义（F046 批3 落档，review 建议随批兑现）

势力代出交互技（`interaction: { type: 'factionPlay' }`，激将/护驾族）的资格判定分**两轴**，后续技族新增时不得合并：

- **响应面资格 = token 轴**：被问杀/闪时是否激活，只看 `Game.findActivatableFactionPlay(holder, neededToken)` 的代出牌名映射（`FACTION_PLAY_TOKEN`：杀→slash/闪→dodge），**与 manual 无关**——纯响应技（护驾）不开 manual 也全时刻可激活。
- **manual 轴 = useSkill 通道资格轴**：`manual: true` 仅声明「可从 useSkill 动作主动发动」（F044 门 + `activateFactionPlayManual` 双检）。主动面是否有官方锚点由技能语义决定：激将有（无杀主动声明），护驾无（官方时机轴纯响应，勘误④）。
- 编排形状：窗链走 Game 级（`tryFactionPlayForResponse` / `activateFactionPlayManual` / `runFactionPlayFanout`），不进 SkillResolver effect；代出牌真牌单源（`takeResponseCard`），虚拟消费禁二次入堆。

### 4.5 卡牌系统

```typescript
interface CardDefinition {
  id: string;
  name: string;
  suit: 'spade' | 'heart' | 'club' | 'diamond';
  number: 1-13;
  type: 'basic' | 'trick' | 'equip';
  subType?: string;          // equip: weapon/armor/horse+/horse- / trick: immediate/delay
  range?: number;            // 武器攻击范围
  effects?: CardEffect[];    // 卡牌效果
}

// 标准版牌堆：108张
// 基本牌：杀(30) 闪(15) 桃(8)
// 锦囊牌：无中生有(4) 过河拆桥(6) 顺手牵羊(5) 决斗(3) 借刀杀人(2) 南蛮入侵(3) 万箭齐发(1) 桃园结义(1) 无懈可击(4) 五谷丰登(2) 闪电(2) 乐不思蜀(3)
// 装备牌：诸葛连弩(2) 青釭剑(1) 雌雄双股剑(1) 青龙偃月刀(1) 丈八蛇矛(1) 贯石斧(1) 方天画戟(1) 麒麟弓(1) 八卦阵(2) +1马(3) -1马(3)
```

## 5. 网络架构

```
Client A ←→ Socket.io ←→ Server (Game Instance) ←→ Socket.io ←→ Client B
                                  ↕
                              Engine (权威)
                                  ↕
                              GameState (服务端为真)
```

**设计原则**:
- **服务端权威**: 所有规则判定在服务端执行，客户端只负责 UI 展示和用户输入
- **乐观更新**: 客户端可预渲染动画，但最终状态以服务端广播为准
- **私密信息**: 手牌、身份（未公开时）只发送给对应玩家

### 5.1 通信协议

```typescript
// 客户端 → 服务端
interface ClientToServerEvents {
  'room:create': (config: RoomConfig) => void;
  'room:join': (roomId: string) => void;
  'room:leave': () => void;
  'game:ready': () => void;
  'game:action': (action: GameAction) => void;
  'game:respond': (response: GameResponse) => void;
}

// 服务端 → 客户端
interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'game:state': (state: GameStateView) => void;    // 过滤后的状态（按玩家可见性）
  'game:prompt': (prompt: GamePrompt) => void;       // 请求玩家操作
  'game:event': (event: GameEvent) => void;          // 游戏事件（用于动画）
  'game:over': (result: GameResult) => void;
}
```

## 6. 游戏模式

### 6.1 身份局（初版）

| 模式 | 人数 | 身份分配 |
|------|------|----------|
| 标准5人局 | 5 | 主公×1 忠臣×1 反贼×2 内奸×1 |
| 标准8人局 | 8 | 主公×1 忠臣×2 反贼×4 内奸×1 |

**扩展性**: 房间配置支持自定义人数和身份分配方案。

### 6.2 1v1

简化版单挑模式，3武将轮换制。

## 7. AI 系统

初版采用**规则 AI**（基于优先级的决策树）：

```
1. 濒死求桃 → 必须响应
2. 被杀出闪 → 必须响应
3. 出牌阶段：装备 → 锦囊 → 杀
4. 弃牌阶段：弃价值最低的牌
```

后续升级路径：蒙特卡洛树搜索 (MCTS) / 强化学习。

## 8. 账号系统

### 初版
- 用户名 + 密码注册/登录
- JWT Token 认证
- SQLite 存储

### 扩展预留
- 好友系统（friendships 表）
- 段位系统（rank 表 + ELO 算法）
- 战绩系统（game_records 表）
- 排行榜

## 9. 开发路线

| Phase | 内容 | 预估 |
|-------|------|------|
| 1 | 规则引擎 MVP + 5人局标准流程 + 5个武将 + 基础牌 | 3 周 |
| 2 | 多人对战（Socket.io + 房间 + 状态同步） | 2 周 |
| 3 | 自定义武将（技能 DSL + 编辑器） | 3-4 周 |
| 4 | AI 对战 + 更多武将/卡牌 + 1v1 | 持续 |
| 5 | 账号/匹配/8人局/好友/段位 | 持续 |

## 10. 关键设计决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 不 fork 无名杀 | 自研 | 避免 GPL 约束，TypeScript 类型安全 |
| 规则引擎前后端共享 | monorepo engine 包 | 服务端权威 + 客户端可本地跑 AI |
| 技能 DSL + handler 回退 | 声明式优先 | 80% 技能声明式覆盖，复杂技能不妥协 |
| 服务端权威 | 所有判定在服务端 | 防作弊，状态一致性 |
| SQLite 初版 | 零依赖启动 | 后续迁移 PostgreSQL |
