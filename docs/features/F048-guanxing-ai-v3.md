---
feature_ids: [F048]
topics: [ai, guanxing, strategy, faction-awareness]
doc_kind: spec
created: 2026-11-24
---

# F048: 观星 AI v3 — 阵营感知留顶(反资敌 + 判定喂牌)

> **Status**: **红绿落盘·待终审**(2026-11-24:spec v1 立项→红相 `b195586`(策略真红7+接线真红2+relation 模块红+绿钉3)→绿相 `79a0edb`(relation 单源+next 轴分区策略+接线)+判别力修正 `53fcac6`(红h/W2 命中卡≠池最低值,刀②判别面);门禁 engine 895+server 274+client 379(零 diff)+四包 typecheck+根 build;突变两刀全接住:①砍 enemy 升序→恰 5 红(红f/g/h/i/l)②砍 enemy 命中约束→恰红h 1 红+server W2 1 红(dist 重建路径);过程教训留痕=突变 checkout 还原打回未提交绿相→先 commit 后突变已兑现;终审球待投)

## 一、背景与动机

F004 观星 AI v2 的已知边界留痕(`GuanxingStrategy.ts:16-17`):「顶组溢出牌会被下家吃到,v2 不做阵营判断(identity 模式下『给下家留好牌』可能资敌);进攻性重排留 v3」。

本批实勘把价值面升级:溢出资敌**不止 identity 局**。观星 X = min(存活数, 5, 牌堆余量);观星后本回合消费序 = 判定区逐张 → 摸牌 2 张,X=5 且无判定时**溢出 3 张全按价值降序喂下家**——1v1/kof 零和局下家=对手,v2 等于每回合把第三好的牌白送敌方,旗舰模式自伤。identity 局同理(lord 的下家=rebel 时喂好牌=资敌)。v3 补阵营轴 + 判定喂牌(进攻性重排留痕兑现)。

## 二、现状基线(2026-11-24 立项实勘,锚点全亲读)

1. **v2 策略三层**(`GuanxingStrategy.ts`):①判定保命(`judgeSafety`:乐不→红桃=1/闪电→红桃3>非♠2>♠2-9外点数1)②顶组剩余价值降序(桃5>无懈4>装备3>锦囊2.5>杀闪2)③延时锦囊沉底
2. **v2 两缺口实锤**:①own 兵粮寸断走 `judgeSafety` L77 未知名分支返回 0——**自己的兵粮判定不喂 ♣**(F010 兵粮落地晚于 v2,轴漏);②溢出无阵营轴(本批主缺口)
3. **消费序模型**:顶组队列依次被[本回合判定区逐张(结算序)]→[本回合摸牌]→(回合内额外摸牌扰动)→[下家判定区逐张]→[下家摸牌]→…消耗;V2-L 官方序保障观星先于判定/摸牌
4. **接线单点**(`OfflineGameMode.aiGuanxingResponse` L19-25):`(prompt, aiPlayer) → 划分|null`;闭包内 `this.game`/`this.mode` 可得(L143 调用点);在线 AI 三 provider 观星回落原序,**不涉本批**
5. **关系单源既有**:`AIDecisionEngine.filterEnemies`(L684-705,private)——lord/loyalist→敌=rebel+spy;rebel→敌=lord+loyalist;spy→动态(主公+反/忠存活时敌=rebel+loyalist「帮主公清场」,否则敌=lord)
6. **identity 字段**:`Player.identity: 'lord'|'loyalist'|'rebel'|'spy'`(shared types :3);1v1/kof 双人零和局下家恒对手(mode 字段在 OfflineGameMode,L47)
7. **引擎权威护栏不涉本批**:provider 输出划分经引擎权威校验(恰为被查看集/无重复/无外来 ID,非法零副作用回落原序)——策略输出再激进也只是合法划分,安全底座在场
8. **定位精度边界(诚实声明)**:回合内额外摸牌(无中生有/制衡/遗计等)会扰动消费边界,喂牌定位是**启发式非保证**;质量底线=恒不劣于 v2 + 纯函数确定性可测

## 三、修单形状(三层分工,协议/client 零改动)

### 3.1 engine 关系单源提取(`ai/relation.ts` 新文件)

- `isEnemyOf(self: Player, other: Player, aliveOthers: Player[]): boolean` 纯函数,分支与 `filterEnemies` 逐语义同构(lord/loyalist→rebel/spy;rebel→lord/loyalist;spy→清场期 rebel+loyalist/终局期 lord;其余=非敌)
- `AIDecisionEngine.filterEnemies` **委托重构**:`others.filter(o => isEnemyOf(player, o, others))`——敌我判定单源一处,现有 AI 行为测试守卫零漂移;不自造第二份关系语义(OQ-1)

### 3.2 策略 v3(`GuanxingStrategy.ts` 扩展,向后兼容)

Input 增 optional 轴:**`next?: { judgeCards: {name}[]; relation: 'enemy'|'ally' }`**——缺省 undefined = v2 行为逐位不变(AC-1 零回归锚)。

消费模型(策略内部计算,不加输入):`selfConsume = ownJudges + 2`;特例 own 判定含兵粮寸断且池中无 ♣ → 摸牌 2→0(own skipDraw 精确建模)。溢出存在(X > selfConsume)才启用 next 轴。

分区消费序:`[own 判定 | self 摸牌 | next 判定 | next 摸牌 | 未知第三方区]`

| 层 | 规则 | 来源 |
|---|---|---|
| L1 own 判定保命 | v2 兼容 + **兵粮补轴**(♣=safe) | v2+缺口修复 |
| L2 self 摸牌槽 | 价值降序取 selfConsume-ownJudges 张 | v2 |
| L3 next 判定喂牌 | **enemy**:乐不→喂非红桃(命中=跳出牌)/闪电→喂♠2-9(3雷伤)/兵粮→喂非♣(命中=跳摸牌),满足约束中 cardValue 最低(浪费最小),无满足→回落普通槽序;**ally**:三牌形→judgeSafety 同构保命牌(兵粮=♣) | NEW |
| L4 next 摸牌槽 | enemy→价值升序(最差先喂=拒绝面);ally→价值降序(v2 泛化) | NEW |
| L5 残余 | enemy→**全部沉底**(不喂未知第三方,价值降序入底保确定性);ally/无next→价值降序留顶(v2) | NEW+OQ-2 |

延时锦囊沉底规则维持(喂敌延时锦囊=资敌其进攻;牺牲延时锦囊解判定轴 L1 已有)。

### 3.3 接线(`OfflineGameMode.aiGuanxingResponse`)

- 签名扩 `(prompt, aiPlayer, game, mode)`,L143 调用点闭包传 `this.game`/`this.mode`
- next = 座序下一存活玩家(players 数组序 wrap)
- relation:1v1/kof → 恒 `'enemy'`(零和,不读 identity);identity-5/8 → `isEnemyOf(self, next, aliveOthers)`
- 在线 AI 三 provider 零改动(观星回落原序维持,独立工作块入非目标)

## 四、红绿测试计划

| 层 | 红相钉 |
|---|---|
| relation(`ai/relation.test.ts`) | 五轴:lord→reble 敌/lord→loyalist 非敌/rebel→rebel 非敌/spy→rebel 敌(清场期)/spy→lord 非敌(清场期)敌(终局期)/loyalist→spy 敌 |
| 策略零回归(`ai.test.ts` v3 describe) | 任意输入无 next 字段 → 与 v2 输出逐位一致;既有 v2 全组绿不触碰 |
| enemy 判定喂 | 下家乐不→next 判定位=非红桃且池中满足约束最低值;闪电→♠2-9;兵粮→非♣;池无满足→回落槽序 |
| ally 判定喂 | 下家乐不→红桃垫其判定位;闪电→红桃安全牌 |
| enemy 摸牌槽 | 溢出位价值升序(最差先喂) |
| enemy 残余 | topIds 不超 selfConsume+next 消费,残余全在 bottomIds |
| self skipDraw | own 兵粮+池无♣ → self 槽 2→0(next 判定位前移) |
| 接线(`offline.test.ts` 扩) | 1v1 AI 观星→enemy 轴生效(高价值溢出不送对手);identity 轴注入形状钉 |
| 突变刀 ≥2 | ①砍 enemy 升序/沉底分支→资敌形态回归钉(摸牌槽降序钉)翻红;②砍 enemy 判定喂牌→乐不喂牌钉翻红 |

## 五、非目标

1. **在线 AI 观星策略**:三 provider 回落原序维持(独立工作块,协议/prompt 路由面另批)
2. **第三方玩家关系建模**:残区保守沉底(enemy)/v2 留顶(ally),不做三人关系推理
3. **回合内扰动精确预测**:喂牌定位启发式,边界留痕 §二.8
4. **人类观星交互**:人类玩家观星窗零改动
5. **下家摸牌数特例**:下家兵粮被喂中后其摸牌 2→0 的二阶建模不做(差 2 张扰动,留痕)

## 六、OQ 预登记立场

- **OQ-1 spy 对 lord 关系**:复用 filterEnemies 语义单源(清场期非敌/终局期敌),不自造第二份关系逻辑
- **OQ-2 enemy 残余处理**:沉底(喂未知第三方=不可控增益)vs 留顶升序——立场沉底,确定性+保守
- **OQ-3 own skipDraw 建模**:精确(own 兵粮+池无 ♣ 才降 2→0),确定性可测,不做下家侧二阶对称建模

## 七、验收标准

- AC-1 v2 零回归:无 next 输入输出逐位一致,既有 v2 钉全绿
- AC-2 1v1/kof:AI 观星不再把高价值溢出喂对手(enemy 摸牌槽升序+残余沉底)
- AC-3 identity:关系单源 isEnemyOf,filterEnemies 委托重构零行为漂移
- AC-4 enemy 判定喂牌三牌形(乐不/闪电/兵粮)+ ally 保命喂牌
- AC-5 own 兵粮 ♣ 保命轴补齐(v2 缺口)
- AC-6 红先绿后全链 + 突变刀咬合
- AC-7 全量门禁:engine/server 全绿零回归 + 四包 typecheck + 根 build
