---
feature_ids: [F008]
topics: [mode-split, kof, 1v1, spec]
doc_kind: spec
created: 2026-09-05
---

# F008: 模式拆分——单武将 1v1 恢复 + 三武将轮换独立命名 KOF

> **出处**:operator 2026-09-04 15:55 指示(BACKLOG `b91d877`):①把**原来的 1v1 单个武将对决模式加回来**;②当前 1v1 三武将轮换制改为**单独模式,命名 KOF**。
> **⚠️ 推翻 F007 OQ3「直接升级」裁定**(F007 spec §五落档:旧普通单挑无双轨价值→直接升级)——owner 新指示覆盖旧裁定,双轨并存。
> **锚点**:单武将路径未物理删除——老 client `selectHero` 单选承接 + F007 spec §七兼容面收口声明在案,实际工作量 = **mode 语义重整 + 行为面搬移**,非从零重建。
> **前置**:F007 已 completed(`458f62a` 终审放行,五批链闭环);本 feature 在其账面上推翻 OQ3 并重立双轨。

## 一、现状侦察(2026-09-05 实证)

**核心洞察:轮换机制(lineup/换将/3灭终局)本身是 mode 无关的通用能力,「1v1=轮换制」的行为差异全部落在 mode 分支点**——拆分 = 分支点重排,机制零改动:

| 层 | '1v1' 分支点 | 拆分动作 |
|---|---|---|
| engine `Game.ts` | L51/L72 类型联合;L144-145 身份表 IDENTITY_1V1;L223 主公不加血(`!=='1v1'`);L955 胜负判定(lord/rebel) | 类型加 `'kof'`;三处条件扩为 `'1v1' \|\| 'kof'` 同待遇 |
| server `GameRoom.ts` | L65 编队池(getLineupPool);L78 heroChoices 载荷 mode 字段;L186-190 selectHero 降级合成编队;L204 selectLineup 门禁;L479 lineup 投影;L515 gameMode 映射 | 六处 `==='1v1'` → `==='kof'`(行为整体搬家);'1v1' 房回落身份系同款单选路径 |
| server `index.ts` | L88 offline REST mode 映射;L129 getOrCreateRoom 签名;L176 match factory cast;L181 MATCHABLE_MODES 白名单 | **批1 补行(review 修点,初版侦察漏面)**:L88 原三元对 req.body(any)未校验,未知/'kof' 会静默回落 identity-5——改显式白名单拒绝,绝不静默降级;L129/L176 联合加 'kof';L181 白名单放行 'kof' |
| shared `protocol/RoomConfig` | mode 联合(房间配置单源) | **批1 补行**:联合加 `'kof'` |
| server `MatchQueue` | `'1v1'` 队列 | 双队列 `'1v1'` + `'kof'` |
| client `lineupUi.ts` | L14 `isLineupMode(mode==='1v1')` | 改 `mode==='kof'`;未知值回落单选守卫不变(老 server 兼容面保留) |
| client `types.ts` | OfflineMode 联合 + MODE_LABELS `'1v1': '单挑'` | OfflineMode 加 `'kof'`;LABELS 加 `'kof': 'KOF'`('1v1' 标签「单挑」语义就此归位) |
| client `MenuScreen` | L110 快速匹配 '1v1' 按钮;L189-190 离线 '1v1' 按钮 | 在线匹配拆双钮(单挑/KOF);离线模式拆双钮 |
| offline `OfflineGameMode` | mode 透传 engine;AI 编队/换将轴行为面 | 'kof' 轴承接编队/换将;'1v1' 回单将(无编队无换将) |
| 测试 | f007-1v1-lineup / f007-turn-termination 等 mode:'1v1' | F007 轮换面测试 mode 改 `'kof'`;**legacy 1v1 守卫重新活跃**('1v1'=单选、无合成、无换将) |

## 二、mode 语义重整(单一真相源)

| mode 值 | 语义 | 选将 | 轮换/换将 | 胜负 |
|---|---|---|---|---|
| `'1v1'` | **单武将对决**(恢复 legacy) | 单选 1 将(heroChoices=单选池,`selectHero` 正路) | 无 | 一方主公死即终局 |
| `'kof'` | **三武将轮换**(F007 全量行为面) | 有序选 3(`LineupSelectOverlay` + `room:selectLineup`) | 3 灭终局/补满摸4/heroReplaced | 3 将全灭判负 |
| `'identity-5'` / `'identity-8'` | 身份局(不变) | 单选 | 无 | 身份判定 |

**协议面**(加性,零破坏):
- `room:heroChoices` 载荷 `mode` 字段:值域加 `'kof'`;**'1v1' 房不带 mode 字段**(=老 client/新 client 均回落单选老路径,天然双兼容——批4 兼容面③机制复用);
- `room:selectLineup`:仅 'kof' 房受理(门禁 L204 改 `'kof'`);
- **KOF 房老 client 降级承接保留**:selectHero 合成编队分支(L186-190)随迁 'kof'——老 client 单选 → 服务端补齐 2 异将合成编队(F007 批2 兼容面机制原样平移);
- `game:heroReplaced` / lineup 投影:仅 'kof' 行为。

## 三、实施批

- **批 1(server+engine,后端语义重整)**:engine 类型联合+三处条件;'kof' 端到端 = GameRoom 六处搬移 + MatchQueue 双队列 + selectLineup/selectHero 门禁重排 + '1v1' 回落单选路径;红先绿后——先钉 mode 语义矩阵测试('kof' 全 F007 行为/'1v1' 零轮换行为/身份系不受扰),F007 轮换测试 mode 迁移,legacy 1v1 守卫复活。
- **批 2(client,分流与入口)**:`isLineupMode('kof')` 分流 + MODE_LABELS + OfflineMode 'kof' + MenuScreen 在线双钮(⚡单挑 1v1 / ⚔️ KOF 轮换)+ 离线模式双钮 + offline 'kof' 轴接线(AI 编队/换将日志仅 kof);渲染契约测试红先绿后。
- **批 3(收口审计,与 F002/F007 同款)**:claim ledger 逐条闭环;F007 spec 加「mode 重整注记」(§二/§七 '1v1' 表述指向 F008,'kof' 为其行为承继);BACKLOG F008 行收口;兼容面清单收口。

## 四、非目标

- KOF v2.0 自由挑选/10 将池 draft(F007 §四非目标平移,不因拆分激活);
- 轮换制规则逻辑本身的任何改动(F007 五批已收官,本 feature **零机制改动**——只重排 mode 分支);
- 排位/ELO/房间列表等匹配增强;
- 身份局模式任何行为变更。

## 五、OQ(开放问题)

1. **快速匹配按钮文案**:'1v1' 标签恢复「单挑」后,现按钮文案「⚡ 快速匹配 (1v1)」是否改「⚡ 单挑 (1v1)」+ 新增「⚔️ KOF (三武将轮换)」——批 2 UI 定,倾向显式全称。
2. **离线 AI 对手在 KOF 下的编队**:沿用 F007 批3 价值表 top-3(`pickAILineup` 单源)——无新决策,批 2 接线确认。
3. **matchQueue 队列命名**:内部键 '1v1'/'kof'(与 mode 同名单源)——无对外 API 面,批 1 落定。

## 六、claim ledger(实现批逐条闭环,完成判有证据)

| # | claim | 证据锚点(实现批落) |
|---|---|---|
| 1 | '1v1' 房单选 1 将,无 lineup/换将/编队池 | server mode 矩阵测试 + legacy 守卫复活 |
| 2 | 'kof' 房 = F007 全量行为(有序3选/3灭/补满摸4/先手-1/保密投影) | F007 轮换测试 mode:'kof' 全绿迁移 |
| 3 | '1v1' 房 heroChoices 载荷不带 mode 字段(双兼容回落) | server 载荷断言 |
| 4 | KOF 房 selectHero 降级合成编队保留 | 兼容面测试平移 |
| 5 | MatchQueue 双队列独立凑满 | match 集成测试 |
| 6 | client isLineupMode 仅 'kof' 真,未知值/身份系回落单选 | ✅ 批2:`lineupUi.test.ts`('kof' true/'1v1' false 归位/undefined+未知值守卫)+ `MenuScreen.modes.test.tsx`(在线双钮/离线四钮渲染契约) |
| 7 | 离线双通道同构:'1v1' 单将 / 'kof' 轮换 | ✅ 批2:`server/test/offline.test.ts` F008 批2 块(kof 双人轮换局+双方编队+主公不加血/显式 humanLineup 受理/legacy 1v1 无编队守卫/getHumanState 保密投影)+ REST 放行用例(`f008-mode-split.test.ts` 批2)+ F007 offline 轴迁移(kof 编队/自炸/超时轴,`f007-1v1-lineup`/`f007-turn-termination`/`prompt-timeout-ghost-actions`) |
