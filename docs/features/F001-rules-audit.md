---
feature_ids: [F001]
related_features: [F002, F006]
topics: [engine, rules, audit, card-effects, skills]
doc_kind: audit
created: 2026-08-27
---

# F001 规则覆盖盘点（v1 审计）

> Status: v1 完成（方向乙 kickoff 盘点，owner 2026-08-27「先推进乙」拍板）| Owner: @宪宪_研发
> 方法：逐文件读源码，结论全部带代码锚点；v1 覆盖五大主干面，存疑项标 ⚠️ 留给 v2 对表。

## 结论概览

**实装度远超 Decision Packet 时的预估**。卡牌数据、效果结算、出牌合法性、延时锦囊判定、胜负判定五大主干均有实质实装(带 Phase 1/Phase 2 分期痕迹)。真正的缺口集中在：

1. **多人局实战验证空白**(不是实装空白)——合法性/特效逻辑存在但从未在 5/8 人真实路径下被 E2E 验证；
2. **交互型技能**(观星/缔盟/离间等)——F001 doc 明示未实现；
3. 若干规则细节未对表(v2 待验清单)。

## 一、已确认实装(代码锚点)

### 牌堆与卡面(`cards/standardDeck.ts`)
- 标准牌堆 **108 张全量**(runtime `getDeckStats()` 实证 `{total:108, basic:55, trick:36, equip:17}`):基本 55(杀31/闪16/桃8)、锦囊 **36**(即时 10 种共 31 张 + 延时 5 张:闪电2/**乐不思蜀3**)、装备 17(9 武器 + 八卦阵×2 + ±1马×3+3)。~~v1 初稿误记 107/锦囊35,预审 runtime 实锤更正~~
- EX 扩展有意排除(寒冰剑/仁王盾),注释在案

### 效果结算(`effects/CardEffectResolver.ts`,1000+ 行)
- **17 种牌名全部有 resolve 分支**(L122-153 switch 全覆盖),无"有牌无效果"的空壳
- 无懈可击反制层:`checkNullify` 挂在所有非无懈锦囊的通用路径(L109)
- 武器特效实装:青釭剑破防具(L302)/贯石斧弃2强制命中(L350,prompt 走 ResponseManager)/雌雄双股剑(L366)/麒麟弓弃马(L384)
- 八卦阵:红色判定视作闪、判黑后仍可手动响应闪(L305/L1006-1032),judgeBefore/judgeAfter 事件齐全

### 出牌合法性(`canUseCard` L202-265)
- 杀每回合限一次;诸葛连弩豁免;张飞咆哮 `unlimitedSlash` modifier 豁免(locked-skill, L205-209)
- 方天画戟最后一张手牌多目标杀(L210-213)+ 多目标独立循环结算(L271-277)
- 空城 `cannotBeTarget` modifier 对杀/决斗生效(L215/L230)
- 攻击范围校验 `isInRange` 杀的所有目标(L220);顺手牵羊距离 1、过河拆桥任意距且需有可拆物(L238-245);借刀杀人要求武器在场(L248)
- 桃限残血(L225);丈八蛇矛两牌当杀判断(L259)

### 判定体系(`core/Game.ts handleDelayedTricks` L535-580)
- 闪电:黑桃2~9 → 3 点雷电伤害 + 死亡结算;**未命中传下家**(`findNextAlivePlayer`)——标准规则正确
- 乐不思蜀:非红桃 → `jumpTo('discard')` 跳过出牌阶段
- judgeBefore/judgeAfter 事件对(张角鬼道可挂钩)

### 胜负判定(`checkVictory` L475-506)
- 身份局三分支完整:主公死→内奸独活则内奸胜否则反贼胜;反贼+内奸全灭→主公方胜
- 1v1 单独分支(lord/rebel 二元)

### 响应体系
- `ResponseManager.askForDodge/prompt` 结构化 GamePrompt(超时30s、cardFilter 类型约束)——client 端 promptQueue 直接消费此结构

## 二、⚠️ 存疑待验(v2 对表清单,本轮未穷尽)

| 项 | 疑点 | 位置 |
|----|------|------|
| 濒死求桃链 | 是否存在 askForPeach 多轮求桃/死亡结算顺序 | ResponseManager/Game |
| 击杀奖励 | 杀死反贼摸三张、主公杀忠臣弃全部——未见代码 | 全仓无 killReward 字样 |
| 弃牌阶段手牌上限 | currentHandLimit=当前体力? | PhaseMachine/discard 流程 |
| 装备唯一性冲突替换 | 出同栏装备是否自动顶掉旧装备进弃牌堆 | resolveEquip L824 |
| 丈八蛇矛 canUseCard 副分支 | L259 允许任意 basic/trick 当替代素材?语义可疑 | CardEffectResolver |
| AI 与玩家合法性同源 | AI decidePlayPhase 是否复用 canUseCard(server 权威单源验证) | AIDecisionEngine |

## 三、缺失面(F001 doc 未勾选扩展 + 本审计确认)

- 交互型技能 handler:观星/缔盟/离间(F001 doc "尚未实现复杂效果"清单仍有效)
- 特殊机制:翻面/连环/兵粮寸断(doc 已列)
- 1v1 三武将轮换制(当前 1v1=普通对局,无轮换)
- 英雄杀(酒)、火攻等 EX 牌堆(有意排除,非遗漏)

## 四、验证空白(比缺失更优先的风险面)

- engine 11 个测试文件(core/effects/skills/e2e/locked-skills/newfeatures/newheroes/phase3-coverage 等)= 208 用例,但**按行为对表的映射未做**——208 绿不等于上述每条规则都有直接断言,v2 抽样核对
- **5/8 人真实路径下,一至四节的全部逻辑从未 E2E 过**——identity{5,8}.e2e.test.ts 止于 game:start 开局不变量。方向 A 的教训:真实路径首跑曾抓出 game:state 泄漏洞,同族风险适用于本节全部实装面

## 五、建议开发排序(方向乙推进序)

1. **v2 对表审计**:把二节六项疑点逐一读码定案 + 抽样核对 208 测试的行为映射——先知道哪些"以为实装了"其实没实装/实现错
2. **多人局行动合法性 E2E**:用 identity-8 链路走出牌/杀限/距离/特效路径断言(现成 E2E 骨架可扩)——把"有实装没验证"变成"有护栏"
3. **交互型技能**(观星/离间为代表):需要 client prompt 往返,是真正的新能力开发,放最后
4. UI 缓排立场维持(owner packet 已声明)

> v1 边界声明:本文档基于逐文件读源码,未跑行为级实验;"已确认"=代码路径存在且逻辑读通,"验证空白"独立成立。
