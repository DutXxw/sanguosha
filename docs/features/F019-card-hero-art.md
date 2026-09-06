# F019: 卡牌/武将程序化 SVG 图 — 纹章器物剪影风

> **Status**: 批1（机制+3样本）落地待审 → operator 样本目验 → 批2 全量铺开
> **来源**: 2026-09-06 03:17 operator「给每张牌加一个图吧, 武将/手牌」；同日 04:18 拍板管家推荐组合（①程序化 SVG 打底 + 3 样本先行目验，AI 插画留 v2）
> **BACKLOG**: 体验优化⑯（管家登记 `73066cb`，侦查基线在案）

## 背景

现状全 UI 零图片资源：牌面为纯 CSS 文字（花色符号+点数+牌名+类型），武将显示为势力色块+首字母（PlayerSeat）或纯文字卡（选将/编队）。本 feature 为牌面与武将加程序化 SVG 图，不引入任何外部图片依赖。

## 方案定性（已定，operator 拍板）

- **程序化 SVG 组件**（React 内联 svg，`fill=currentColor`），纹章/器物剪影风格
- **数据驱动注册表**：`CARD_ART: Record<牌名, Icon>` / `HERO_ART: Record<heroId, Icon>`，照 `cardText.ts` 先例（注册表紧邻渲染组件 + 完整性护栏测试 + 未命中静默降级）
- **渲染单点**：牌面图挂 `Card.tsx`（全 UI 共用：手牌/响应窗/判定区/观星一处改全局生效）；武将图挂 `HeroArt` 组件，三点位消费（PlayerSeat avatar / HeroSelectOverlay / LineupSelectOverlay）
- **降级纪律**：注册表未命中 → 返回 null/fallback，布局不破、零崩溃——F003 自定义武将天然走 fallback

## 批1：机制 + 3 代表样本（本批）

样本（operator 目验对象）：**杀**（最高频基本牌）、**诸葛连弩**（装备 icon 化辨识度最高）、**刘备**（主公+蜀势力色最典型）。

### AC

- **AC-1** CardArt 机制：`Card.tsx` 花色行与牌名行之间渲染注册表命中的 SVG 图；未命中牌名不渲染（无空壳 DOM）——renderToString 断言
- **AC-2** HeroArt 机制：注册表命中渲染 SVG；未命中渲染 fallback（调用方传入的 ReactNode，如势力首字母），三点位消费面接线（PlayerSeat / HeroSelectOverlay / LineupSelectOverlay）
- **AC-3** 样本质量：杀=剑刃剪影、诸葛连弩=弩机剪影、刘备=雌雄双股剑纹章（蜀势力色系），`viewBox` 统一、`currentColor` 主题化
- **AC-4** 卫生护栏：注册表键必须是牌堆唯一牌名 / STANDARD_HEROES id 的子集（注册表出现垃圾键即红——照 cardText.test.ts 反向先例）
- **AC-5** 全仓测试绿 + 四包 typecheck 零错

### 非目标（批2/后续）

- 批2 全量铺开：35 牌名 + 全武将图 + **全量完整性护栏**（牌堆唯一牌名 ⊆ CARD_ART、STANDARD_HEROES ⊆ HERO_ART——漏配即红；本批只做反向卫生护栏，避免中间态长红）
- AI 插画管线（v2 升级路径，operator 有意再立项）
- HeroEditor（F003）自定义武将的头像生成——fallback 覆盖

## OQ

1. **风格方向**：剪影风是否合 operator 口味 → 批1 三样本目验定；不合则批2 前调整（样本即风格锚）
2. **牌面图与文字关系**：图作为牌面中部的装饰层，花色/点数/牌名/类型文字全保留（对齐实体三国杀版式）
3. **藤甲归类**：CARD_DESCRIPTIONS 现归即时锦囊段但实为防具牌——只影响文案注释不影响本 feature（按牌名注册，类型无关）

## 测试策略

- 红先绿后：AC-1/2/4 测试先行（注册表为空时红 → 实现后绿）
- client 包 renderToString 范式（GameLog.test 先例，插值间 `<!-- -->` 伪影断言前剥离）
- 样本目验：operator 离线开局即可见（刘备选将/座位 avatar + 杀/诸葛连弩手牌）
