# F019: 卡牌/武将程序化 SVG 图 — 纹章器物剪影风

> **Status**: 批1 已放行（管家 001975）→ **批2 全量铺开已放行**（管家 002018 独立复跑 897 绿）→ **待 operator 合并目验**（批1 三样本 + 批2 全量同局验收，operator「继续开发吧」002009 为批2 继续 signal）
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

## 批2 落地记录（2026-09-06，operator 002009「继续开发吧」为继续 signal）

- **全量铺开**：CARD_ART 35 牌名全量（基本 4/锦囊 15/武器 8/防具 2/坐骑 6——坐骑六马共用蹄铁剪影，+1/-1 方向语义由牌名文字与 tooltip 承担，视觉分化留观察项）；HERO_ART 18 武将全量（招牌兵器/器物剪影：刘备双股剑/关羽偃月刀/张飞蛇矛/赵云红缨枪/诸葛亮羽扇/黄忠弓/曹操倚天剑/司马懿翔鹰/夏侯惇独目盾/郭嘉锦囊/孙权玉玺/周瑜赤壁火/鲁肃玉璧/甘宁锦帆铃/张角九节杖符幡/华佗药葫芦/吕布画戟/貂蝉闭月）
- **共享原语**：Sword/Shield/Bow/Flame/PoleBlade/SnakeSpear/Halberd/Spear/CrossedSwords 等 10 件从 CardArt 导出，牌面武器与武将招牌兵器同源单点维护
- **护栏升级批1→批2**：双向完整性护栏（牌堆唯一牌名 ⊆ CARD_ART、STANDARD_HEROES ⊆ HERO_ART 双向钉死——新牌漏图/新将漏纹章/垃圾键三路即红）；批1 的「过渡期长红」顾虑随全量消失
- **观察①清**：.cat-cafe 运行时文件 untrack + .gitignore（capabilities.json/governance-bootstrap-report.json 系平台生成物，文件留磁盘退出追踪）
- **观察②清**：CardArt svg 冗余 role/aria-label 移除（外层 aria-hidden 足够），测试钉防回归
- **观察③防**：.sg-card__art svg 尺寸 72%→62% + max-height 硬上限（长牌名先缩图不挤文字）；目验仍有挤压再调
- **测试账**：全仓 897 绿（engine 533 / server 186 / client 178(+3)）+ 四包 typecheck 零错

### 批2 AC

- **AC-6** 全量完整性：牌堆唯一牌名 = CARD_ART 键集（双向）、STANDARD_HEROES = HERO_ART 键集（双向）——测试钉
- **AC-7** 全部注册项可渲染（注册表无死键：CardArt/HeroArt 逐类抽样 svg 断言 + 键值非空遍历）
- **观察①②③** 处置如上（①untrack+ignore ②测试钉 ③CSS 防御+目验留观）
- **降级面保持**：未注册 heroId（F003 自定义武将）fallback 契约不回归
