# F032 批3: 出牌阶段交互式转化技（主动通道授权统一化）

> feature_ids: [F032] | doc_kind: spec | created: 2026-09-12
> 前序: F032 批2（响应窗转化通道 `f2f69d6` 复审放行）、批2a（声明式通道 fail-close 热修）
> 送审: @宪宪_review

## Why

批2a fail-close 关闭了声明式 playAs 通道（operator 000092「任意牌当杀+无目标」伪使用），
龙胆/武圣/奇袭的**「使用」轴**（官方文本「…当X使用或打出」的前半）随之失去唯一入口——
赵云回合内点不出「闪当杀」。响应窗「打出」轴批2 已通（`authorizeTransform` 五轴授权），
但主动出牌的 asName 通道仍停在 F001 蛇矛硬编码（asName 白名单 '杀' + 蛇矛装备门）。
批3 = 主动出牌授权从「蛇矛专属硬编码」升级为「技能授权 ∪ 装备授权」双源并联，
官方恢复三技的使用面，同时把 F032 spec 的批3 留档项「急救红装当桃 equip 素材」一并收口。

## 现状证据链（本 session 亲核,非摘要推理）

| 面 | 现状 | 锚点 |
|---|---|---|
| 协议 | playCard 动作已有 `asCardName`+`materialCardIds`（F001 #5 蛇矛先例）——**零协议扩展** | shared/protocol/index.ts:14-15 |
| 引擎主动通道 | `prepareAsPlay` 蛇矛硬编码（白名单'杀'+装备门+恰两牌+素材在手） | CardEffectResolver.ts:310-319 |
| 引擎授权单点 | `authorizeTransform` 批2 五轴：playAs 轴全集/逆名轴/颜色轴/zones(限 hand)/outOfTurn | Game.ts:709-734 |
| 消耗路径 | `takeResponseCard` 轴2 未过 → authorizeTransform → discardCards(素材)——**素材仅手牌** | Game.ts:666-697 |
| 客户端流 | `asCardMode`+`materialCardIds` 蛇矛两牌流先例（选主牌→选素材→提交） | App.tsx:853-854,1080 |
| 面板 | 批2a 隐藏 playAs-only 技按钮（isPanelSkillVisible） | skillTargeting.ts |
| HeroInfo additive 先例 | 批2a `playAsOnly` 标记（server projection L113 + client types L18） | server/index.ts:113 |
| DSL | 龙胆双向 asNames / 武圣单轴 asNames（批2 补正 a 已统一）；**奇袭缺 asNames**（仍旧形态 `effect:[{type:'playAs',cardName:'过河拆桥'}]`，authorizeTransform L716 回退兼容） | standardHeroes.ts:198/238/443 |
| AI | 出牌阶段 AI playCard 不传 asCardName（保守现状）；声明通道已被批2a fail-close | — |

## What

### Claim ledger（官方口径）

- **C1 龙胆**：「你可以将杀当闪，或闪当杀使用或打出」——使用轴=闪当杀（出牌阶段主动）；
  打出轴批2 已通。双向 asNames DSL 批2 已扩（standardHeroes.ts:244-246）。
- **C2 武圣**：「你可以将一张红色牌当杀使用或打出」——同族单轴。
- **C3 奇袭**：「你可以将一张黑色牌当过河拆桥使用」——纯使用轴（无打出轴）。
- **C4 丈八蛇矛**：「你可以将两张手牌当杀使用」——**双素材**模型，authorizeTransform 单素材
  模型不覆盖，装备授权分支保留 prepareAsPlay 现状（零迁移）。
- **C5 官方「牌」含装备区**（武圣/急救 FAQ 口径，批2 spec Tradeoff① 在案）——zones 轴扩展
  见 OQ1。

### 设计：prepareAsPlay 升级为双授权源并联

```
useCard(playerId, cardId, targets, { asName, extraMaterialIds })
  └─ prepareAsPlay(source, rawCard, opts)
       ① 装备授权（现状保持,零迁移）: asName='杀' ∧ 持蛇矛 ∧ 恰两牌(extras 1张+主牌)
          ∧ 素材在手 → virtual(蛇矛语义: 类型不限, subType 置空)
       ② 技能授权（新增）: extras 必须为空 → authorizeTransform(source, rawCard, asName)
          （五轴同批2: playAs 轴全集/逆名轴/颜色轴/zones/outOfTurn——单点复用,不复制判式）
       两分支皆不成立 → null → useCard 拒绝零副作用(V2-A, 与现状同语义)
```

关键性质（逐条亲核过现场）：
- **相位/回合轴零新增**：主动出牌天然在自家出牌阶段（驱动层幽灵防线+引擎回合校验既有）；
  authorizeTransform 的 outOfTurn 判式（`outOfTurn===true ∧ 自家回合 → continue`）在主动
  语境下恰好正确拦截急救类回合外技（自家回合内调用必被拦）——同一判式双语境成立,零修改。
- **目标轴/次数轴现成**：asName → virtual → effective 名义牌覆盖（canUseCard L322-327 既有），
  射程/自指门/slashUsedThisTurn per-player 计数全部按 effective 杀跑，转化杀与真杀同单点。
- **虚拟牌 C5 语义同批2**：subType 置空（元素不随素材转移）、suit/number 继承素材。
- **可出性轴**：转化杀的「每回合限一次」已由 effective 杀的单点计数天然约束——转化出杀后
  真杀本回合不可再出（官方口径,与蛇矛现状一致）。

### 客户端交互（选牌后「当X」affordance,与响应窗同构）

- **技能面板维持批2a 状态**：playAs-only 技按钮继续隐藏（交互入口在牌上,不在面板上——
  批2a 隐藏的正是「死按钮」;本批复活的是牌面 affordance,两者不矛盾）。
- **交互流**（asCardMode 同构）：出牌阶段选中一张牌 → 客户端按 HeroInfo 判定该牌可否转化
  （见下发面）→ 可转化则出牌确认区显示「当X使用」按钮（响应窗「当杀」同款视觉语）→
  点击进入 asCardMode（v1 单素材：materialCardIds 空,cardId 即素材）→ 选目标 → 提交
  playCard{cardId, asCardName} → 引擎权威授权,伪造=拒绝零副作用。
- **下发面（OQ2 立场）**：HeroInfo projection additive 扩 `asNames` 摘要（playAsOnly 同族
  形态,server/index.ts:113 先例）——客户端数据驱动推导,拒绝硬编码技能映射；引擎授权面
  保持唯一权威（客户端推导仅 affordance,伪造提交引擎拒绝）。

### zones 装备素材轴（批3 留档项收口,子块B）

- authorizeTransform zones 轴放宽：`zones 含 equipment` 时素材可来自装备区（武圣红装当杀/
  急救红装当桃——官方「红色牌」口径）。
- 消耗路径扩展：takeResponseCard 素材离手路径当前 `discardCards`(手牌)——装备素材需
  卸槽入弃牌堆路径（equipment slot 置空 + cardPile 落账）。**新路径,红测单列**（子块B）。
- 下发面同步：素材 affordance 覆盖装备区（客户端高亮装备区可转化牌）。

### AI（零改动声明）

出牌阶段 AI 不转化（有真杀出真杀,闪当杀亏防御）——现状即 v1 目标态,零代码。响应窗保守
策略 AC-7（批2）不变。智能评估仍留档（F032 spec R3）。

## Scope

- **in**：prepareAsPlay 双授权源并联 / HeroInfo asNames 下发 / 客户端选牌「当X」affordance
  （手牌素材）/ 奇袭 DSL asNames 形态统一（cleanup）/ zones 装备素材轴+消耗路径（子块B,
  见 OQ1）
- **out（继续留档）**：奇策（引擎尚无此技,新武将批另勘）/ 界限武将转化族（界赵云/界关羽,
  官方文本另勘）/ AI 出牌阶段转化智能评估 / 响应窗 UI 打磨（F032 OQ3）

## Acceptance Criteria

- **AC-1**（红先绿后）龙胆使用轴：出牌阶段赵云 `useCard(cardId=闪, asName='杀', targets=[敌])`
  → 结算为杀（目标掉血）+ 素材闪离手 + slashUsedThisTurn 记账。红：当前 prepareAsPlay
  蛇矛门拒（无蛇矛 return null）。
- **AC-2** 武圣红牌当杀/奇袭黑牌当过拆主动出（同构红测,奇袭验证 effective 过拆目标效果）。
- **AC-3** 逆名轴主动语境：龙胆「当杀」素材限真闪（桃/无懈提交 → 授权不成立拒绝零副作用）。
- **AC-4** 蛇矛回归：持蛇矛两牌当杀照旧（双源并联零迁移）+ 无蛇矛时同请求被拒。
- **AC-5** 目标/次数轴：转化杀受射程+自指门+每回合限一次约束（转化出杀后真杀本回合被限）。
- **AC-6** 伪造拒绝：无授权技 asName 请求 → useCard false 零副作用（V2-A 回归钉）。
- **AC-7** outOfTurn 主动拦截：急救（outOfTurn）在自家回合 asName='桃' 主动提交 → 拒。
- **AC-8**（子块B）装备素材：红装当杀/红装当桃授权成立+卸槽入堆+手牌素材同请求仍拒
  （zones 精确轴）。
- **AC-9** 客户端：HeroInfo.asNames 下发+「当X」按钮按授权显示（jsdom 单测推导面;
  视觉走 CDP 目验,管家工具链留驻）。
- **AC-10** 全仓回归+四包 typecheck 零错（基线 1147 绿）。

## Dependencies

- 批2 authorizeTransform/deriveTransformOptions（已放行）——本批单点复用不复制。
- 批2a fail-close 门（已放行）——本批不触碰声明通道,门继续生效（交互走 useCard 主动通道）。

## Risk

- **R1 zones 装备消耗新路径**（子块B）：equipment 卸槽+弃牌堆落账与 discardCards 手牌路径
  分叉,记账双写风险——红测钉「素材恰离区一次,不双耗」（AC-8）。
- **R2 客户端 asCardMode 复用面**：现流绑定蛇矛语义（materialCardIds 恰1）——v1 单素材
  传空数组走新分支,交互态机分叉需小步（先手牌素材后装备素材）。
- **R3 双授权源歧义**：持蛇矛+龙胆的赵云「两牌当杀」与「闪当杀」并存——语义不同源不冲突
  （主牌+extras vs 单素材）,但客户端提示文案需区分（留 UI 打磨,不阻 AC）。

## Open Questions

- **OQ1**（已裁,请复核）：zones 装备素材轴**并入批3**（子块B 独立 commit,先手牌素材
  主体后装备素材）——机制同源（authorizeTransform 内聚）,拆批=同一授权面两次送审;
  若复核认为膨胀则降级为批4 首项,主体（手牌素材）不受影响。
- **OQ2**（已裁,请复核）：客户端可转化判定走 HeroInfo.asNames additive（数据驱动正路）
  而非客户端硬编码映射——协议扩展面为 additive（缺省字段旧客户端兼容）。
- **OQ3** 「每回合限一次」转化学理：转化杀消耗杀次数已由 effective 单点天然成立（AC-5）,
  但「转化杀」是否应另计次数（官方:不另计,视为使用杀）——claim 为不另计,与蛇矛现状
  一致,如有异议请驳。
