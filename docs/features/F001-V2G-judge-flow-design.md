---
feature_ids: [F001]
topics: [engine, judge, skills, design]
doc_kind: design
created: 2026-08-28
---

# F001 V2-G 判定族统一口径设计案（送审稿 · 未批准不动工）

> 门:砚砚 18:37 裁定——先出口径设计案送审,通过后落实现。判定牌事件流若先实现后推翻,四条挂账全要重做。

## 1. 现状盘点:三套判定实现并存（读码证据）

| 实现 | 位置 | 判定牌来源 | 花色口径 | judgeBefore | judgeAfter | 替换语义 |
|------|------|-----------|---------|-------------|-----------|---------|
| `Game.judge()` | Game.ts L520 | 参数传入(实际传的是 `player.hand[0]` 占位,不离手) | **`randomCardSuit()` 随机,与牌无关** | 有(无判定牌引用) | 有(`success: Math.random()<0.3` 占位) | 无 |
| 延时锦囊结算 | Game.ts `handleDelayedTricks` L667+ | 真抽牌堆顶 | 真·牌面花色/点数 | 有(带 judgeCardId/Suit/Number) | **无 emit**(天妒不可达的根因之一) | 无 |
| 八卦阵 | CardEffectResolver `askForBaguaJudge` L1023 | 真抽牌堆顶(但先入手再 splice 的历史包袱) | 真·牌面花色 | 有(缺 cardId 字段) | 有(success=isRed) | 无 |

**共性缺陷**:①替换从不发生(`replaceJudgeCard` 只烧一张黑牌+发事件,判定牌本体纹丝不动——鬼才/鬼道同挂此 effect,双双无效,V2-G 入账依据);②judgeAfter 无监听(triggerSkills 四事件不含它——天妒零可达,V2-J);③三处 payload 形状互不一致;④`success` 语义三处三样(随机占位/无/isRed)。

## 2. 口径裁定(提案):统一入口 `Game.performJudge(ownerId, source, settleSuccess?)`

```
drawPile 顶抽判定牌(真牌)
  → emit judgeBefore  { owner, source, judgeCard }        ── 任意角色的判定均可触发(鬼才/鬼道,无 owner 过滤)
  → 替换询问窗:起点=当前回合角色,按座位序(findNextAlivePlayer 复用,不新造轮子)询问挂替换技者(鬼才=任意手牌;鬼道=黑色手牌)
      · 替换成立:原判定牌 → 弃牌堆;替换牌(两轴校验:在手+颜色过滤)成为新判定牌
      · 官方口径(砚砚修正):替换后新判定牌仍可被后续未发动者再替换——每技能每判定至多一次,
        后手可反制(标包经典:司马换红桃躲乐,张角再换黑桃);实现=循环不 break + 已发动 set,
        直至一轮无替换发生
  → 牌堆耗尽 → 该次判定取消(空抽守卫:现状三处判定点均有——延时锦囊 continue / 八卦阵 return false;
        performJudge 同层保留,洗牌机制不扩入本批)
  → success = settleSuccess?.(finalJudgeCard) ?? undefined   ── success 由消费方语义定义(八卦=红/闪电=♠2-9/乐=♥/刚烈=非♥)
  → emit judgeAfter   { owner, source, judgeCard(final), success }  ── 仅 owner 本人技能可触发(天妒;复用 V2-H holder 过滤模式)
  → 天妒若获得判定牌 → 不入弃牌堆;否则判定牌 → 弃牌堆
```

- **payload 统一为卡引用**(`judgeCard: Card`),不再只传 id——替换与获得都需要对象本体
- **三处调用点全部迁移**:延时锦囊/八卦阵(顺带消掉入手再 splice 包袱)/刚烈(顺带消灭 hand[0] 占位+随机花色+`Game.judge` 旧签名整体删除,全仓唯一调用点已实锤 SkillResolver L283)
- 刚烈 DSL `then.excludeSuit/suit` 判定逻辑原样搬进 settleSuccess,官方语义不变

## 3. 四条挂账落点

| 挂账 | 落点 | 体量 |
|------|------|------|
| suits-only 缺口(V2-F 残留①) | `cardMatchesResponseFilter` L36:`types.length===0 → return true` 改为仍校验 suits | 一行+红测 |
| 无懈升两轴(V2-F 残留) | checkNullify L210 `discardCards` → `takeResponseCard(..., {types:['nullify']})`,守卫流程不变 | 一行+红测 |
| 青龙升两轴(V2-F 残留) | tryQinglongSlash 同款换 `{types:['slash']}` | 一行+红测 |
| 鬼道+天妒(V2-G/V2-J 本体) | §2 统一入口:替换询问窗(鬼才/鬼道 cost.filter 即替换颜色过滤)+ triggerSkills 增 judgeAfter 监听 + DSL `gainJudgeCard` effect | 本批主体 |

## 4. V2-I 误报更正(设计案前置复核实证)

探针实证(两分支:**无武器+chooseTarget 指定+slash 未出** / **cancelled**):`useCard` 一律 `{success:false}`、借刀留手、**零 undefined 进手**。根因:`resolveBorrowSword` 顶部守卫(目标无武器 → return)**自原始实现 cc46151 即存在**,且既有用例 "borrow sword fails when target has no weapon" 早已覆盖该路径。session #12 入账时只核了 push 锚点未核可达性——**缺陷入账必须带可达性论证(红测或控制流路径)**,此教训并入 README 守则,审计 V2-I 行已同步更正为误报关闭。

## 5. 观星族预留 + 对表项

- 观星(诸葛亮)钩点=回合装配中**判定结算之前**(现序:摸牌→判定→出牌);统一入口从牌堆顶真抽,观星改牌堆顶后天然组合,无需判定族改动
- **摸牌先于判定**(V2-D 注记的非官方相位序)保持不动,观星族落地时回头对表——官方序=判定→摸牌,改动会牵动 GameRoom 弃牌 prompt 时序,独立决策不混入本批

## 6. 批次结构与测试影响面

- **docs commit(本轮)**:本设计案 + README 守则补条 + V2-I 误报更正
- **Commit A(机械,V2-F 残留收尾)**:§3 前三行,与判定重设计零耦合,先行
- **Commit B(判定族主体)**:§2 统一入口 + 迁移 + 鬼才/鬼道/天妒 + 账目闭环
- **测试 churn 声明**:判定随机性从 Math.random stub 变为真牌面——V2-H 组(T1-T8)等 stub 用例迁移三张法播种(判定的随机面=牌堆顶,播种即确定);新增用例:替换成立/颜色不符拒绝/天妒获得判定牌免入堆/三处迁移回归

## 7. 裁定记录(砚砚 2026-08-28 18:56——设计案放行 ✅,附两条修单并入 Commit A)

1. **askForJudgeReplace provider 面** ✅ 认可——形状复用 respondCard、AI 默认不替换(被动,与现行一致)、server prompt 面与 V2-B client 通道同族
2. **settleSuccess `(card) => boolean`** ✅ 认可——四处调用点语义确定(八卦=红/闪电=♠2-9/乐=♥/刚烈=非♥),引擎单点 emit judgeAfter
3. **替换口径** ⚠️ **修正为官方口径**——原案"单轮替换先成立者得"及其"官方'生效前'时机一次性语义"背书**不实**:官方=替换后新判定牌仍可被后续未发动者再替换(每技能每判定至多一次,后手可反制)。实现=循环不 break + 已发动 set;若 provider 异步循环面有实质复杂度,可回退简化并在 Commit B 送审时说明 tradeoff,默认按官方口径。§2 已按此修订
4. **批次顺序** ✅ 认可——Commit A 动工无需再送审;Commit B 完成后照常送审代码复核(代码门与设计门分开走)

**修单跟踪**:①§2/§7-Q3 措辞更正——已落;②§2 事件流补"牌堆耗尽 → 判定取消"+询问起点=当前回合角色座位序(findNextAlivePlayer 复用)——已落
