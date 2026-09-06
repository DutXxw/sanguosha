# F021: 武将扩展第一批 (体验优化后内容扩展方向)

> **Feature**: 标准武将池 18→21——黄盖/孙尚香/吕蒙(吴势力三连)
> **版本**: 0.1.0
> **状态**: review 退回 P1×2 修复落地,待复审
> **operator 拍板**: 002037「按你的建议来吧, 1和2并行开工…无需我来推进」(② 武将扩展第一批)

## review 退回修复记录(2026-09-06,reviewer 宪宪_review 002047 裁定 P1×2)

- **P1-1 苦肉语义错**(spec+实现一致地错——立项未做官方口径双源核实):官方标准版=「出牌阶段限一次,你可以失去1点体力,然后摸两张牌」(失血换摸牌)。旧实现「弃一张牌+失去1点体力」零收益废技。修复=cost 删,`effect=[damage 1 targetFrom:'self', drawCards 2]`,description+AC-2 同步改。**效果环顺序诚实账**:damage 走 trackPendingChain、drawCards 同步先入,v1 实际「先摸后伤落定」;濒死致死则不摸的严格顺序属 dying 轴收口,注记二期。
- **P1-2 克己杀计数全局污染**(归属缺失):`slashUsedThisTurn`/`slashPlayedThisTurn` 原 Game 级全局单值,吕蒙回合内决斗对方打出杀(takeResponseCard)/离间强制出杀(resolveSlash)会污染计数误阻断克己。修复=**per-player 前缀化**(`slashUsedThisTurn_${playerId}`/`slashPlayedThisTurn_${playerId}`,`givenCards_${p.id}` 同构):takeResponseCard 按响应者记、resolveSlash 按出杀者记、canUseCard 杀门按使用者读、nextTurn 全员清零;红测试钉归属轴「吕蒙回合内决斗对方打出杀→克己仍跳」。四个既有测试文件的全局键读写同步迁移。
- **放行面(维持)**:limitOncePerTurn 通用轴/getDiscardRequirement 单源收口/结姻官方口径/F007 快照适配。

## 选将原则(operator 拍板方案②的执行定案)

**"既有机制可表达"的池子比预想浅**:18 将已把简单机制用尽,剩余标准将普遍依赖新引擎机制(侦察实证:翻面未接入回合流[PhaseMachine 零 flipped 消费]/无装备失去事件[仅 equipAfter]/cannotBeTarget 无牌名维度/playAs 为单素材窄实现)。本批定案=**零/最小引擎增量的完整技能**优先,新机制攒二期引擎批:

| 武将 | 技能 | 引擎增量 |
|---|---|---|
| **黄盖**(吴,4血,男) | 苦肉:出牌阶段限一次,你可以失去1点体力,然后摸两张牌(review P1-1 修正为官方口径) | **零**——damage `targetFrom:'self'`(F018 轴)+V2-H 无来源伤害建模+drawCards effect(闭月同款) |
| **孙尚香**(吴,3血,女) | 结姻:出牌阶段限一次,你可以弃置两张手牌,选择一名已受伤的男性角色,你与其各回复1点体力 | **零**——discardCards cost + chooseTarget filter `{gender:'male', injured:true}`(离间 gender/青囊 injured 双先例)+heal 双 effect(target+`targetFrom:'self'`) |
| **吕蒙**(吴,4血,男) | 克己:锁定技,若你未在出牌阶段内使用或打出过杀,你的弃牌阶段跳过 | **小**——Game 出牌→弃牌流转点加 locked 检查(本回合 slash 使用/打出历史查询,Game history 先例在案);跳阶段机制同构 delayed tricks `phaseMachine.jumpTo`(V2-D/L 先例) |

**孙尚香 scope 声明**:官方两技(结姻+枭姬)。枭姬(失去装备区牌时摸2)依赖"装备失去"事件面(引擎仅 equipAfter 无 unequip 侧)——**批1 不做,注记二期**;批1 交付结姻为完整可玩技能,非隐性缩水。

## 机制债清单(②二期引擎批,落账 BACKLOG)

1. **转化锦囊 playAs 引擎化**(现单素材窄实现):袁绍乱击/卧龙看破/徐晃断粮/甄姬倾国配洛神
2. **翻面回合流**(PhaseMachine 消费 flipped):曹丕放逐/大乔流离
3. **装备失去事件面**:孙尚香枭姬
4. **cannotBeTarget 牌名维度**:陆逊谦逊/孟获祸首
5. **拼点机制**:荀彧驱虎/颜良文丑双雄
6. **循环判定**:甄姬洛神
7. **伤害转移**:小乔天香
8. **限定技**:庞统涅槃等

## AC

- [x] AC-1 三将 DSL 注册(standardHeroes.ts,gender/faction/maxHp 与官方一致)+ 英文名 id 全局唯一
- [x] AC-2 苦肉红测试(review P1-1 后):失1血+摸2牌官方口径+限一次门+1血濒死链(清手防随机桃自救)
- [x] AC-3 结姻红测试:双 heal(己+受伤男性)+目标校验(女性/满血拒绝)+两牌弃置入账
- [x] AC-4 克己红测试(review P1-2 后):未用杀跳弃牌+用过杀不跳+**归属轴**(吕蒙回合内决斗对方打出杀→克己仍跳)+per-player 键回合清零
- [x] AC-5 阵容护栏:STANDARD_HEROES 21 将注册完整+武将选择/AI 抽将面自动覆盖(数据驱动零接线)
- [x] AC-6 全仓回归绿+四包 typecheck 零错(review 亲验)

## 非目标

- 上述机制债清单全部项(二期)
- 武将立绘/插画(F019 v2 路径)
- 1v1/KOF 特殊版本技能(F007 轮换池是否纳入新将=上线后 operator 实测定)
