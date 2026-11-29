---
feature_ids: [F048]
topics: [ai, guanxing, strategy, faction-awareness]
doc_kind: spec
created: 2026-11-24
---

# F048: 观星 AI v3 — 阵营感知留顶(反资敌 + 判定喂牌)

> **Status**: **completed·全链闭环+在线轴收尾+观察全清**(2026-11-24 主批当日全链:红绿全链→管家终审退回修单 P1+P2→修单复审**放行零阻断**→收官;2026-11-29 在线轴收尾批:断线 AI 兜底观星接入 v3 划分[§五.1 留痕工作块兑现,`e362f86`,§十];2026-11-30 观察尾巴批:②`isSpyClearingPhase` 未使用 self 参数移除收口[`4ae10f5`,§八],非阻断观察 2 条全清:①「逐位持平」措辞已收紧(§八) ②已收口)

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

1. **在线 AI 观星策略**:~~三 provider 回落原序维持(独立工作块,协议/prompt 路由面另批)~~ → **已兑现**(2026-11-29 收尾批 §十:GameRoom 断线兜底接入 aiGuanxingResponse;在线人类观星窗=SocketResponseProvider 透传完整交互面,本无需策略)
2. **第三方玩家关系建模**:残区保守沉底(enemy)/v2 留顶(ally),不做三人关系推理
3. **回合内扰动精确预测**:喂牌定位启发式,边界留痕 §二.8
4. **人类观星交互**:人类玩家观星窗零改动
5. **下家摸牌数特例**:下家兵粮被喂中后其摸牌 2→0 的二阶建模不做(差 2 张扰动,留痕)

## 六、OQ 预登记立场

- **OQ-1 spy 对 lord 关系**:复用 filterEnemies 语义单源(清场期非敌/终局期敌),不自造第二份关系逻辑
- **OQ-2 enemy 残余处理**:沉底(喂未知第三方=不可控增益)vs 留顶升序——立场沉底,确定性+保守
- **OQ-3 own skipDraw 建模**:精确(own 兵粮+池无 ♣ 才降 2→0),确定性可测,不做下家侧二阶对称建模

## 七、验收标准

- ✅ AC-1 v2 零回归:无 next 输入输出逐位一致,既有 v2 钉全绿
- ✅ AC-2 1v1/kof:AI 观星不再把高价值溢出喂对手(enemy 摸牌槽升序+残余沉底)
- ✅ AC-3 identity:关系单源 isEnemyOf,filterEnemies 委托重构零行为漂移(修单 P2 后真零漂移:spy 清场期数组序恢复反贼优先+顺序钉)
- ✅ AC-4 enemy 判定喂牌三牌形(乐不/闪电/兵粮)+ ally 保命喂牌
- ✅ AC-5 own 兵粮 ♣ 保命轴补齐(v2 缺口)
- ✅ AC-6 红先绿后全链 + 突变刀咬合(修单后四刀,复审独立复现逐位命中)
- ✅ AC-7 全量门禁:engine/server 全绿零回归 + 四包 typecheck + 根 build
- ✅ AC-8(修单新增) own 判定未命中槽位对齐:牺牲占位后 self 摸牌不劣于 v2+enemy 槽低值区(红m/n/o 三钉)

## 八、终审修单段(2026-11-24,管家终审退回 P1+P2+观察 1)

### P1(阻断)——L1 未命中的 own 判定槽未在 top 序占位

- **根因**:L1 仅 `safety>0` 才压牌;未命中的判定槽在引擎结算时仍会吃顶牌(Game 判定→摸牌序),但 top 序列未为它占位 → L2 splice 从未减位的池取牌,L2/L3/L4 槽位整体前移。`draws>0` 且判定未命中即触发;多判定部分命中同理(前位未命中会吃掉后位保命牌)。
- **复现**(管家探针输入,修前实跑错位形态与之一致):`viewed=[桃♠6(5),桃♠7(5),无懈♣3(4),八卦阵♠2(3),杀♠8(2)]`,own 乐不(池无红桃未命中)+next enemy → 修前 `top=[v1,v2,v5,v4]/bottom=[v3]`:判定吃 v1、self 摸 v2+v5(净损 2.0,违反「恒不劣于 v2」)。
- **修法**:L1 未命中槽显式占位牺牲牌,消费序恢复对齐。
- **牺牲牌价值口径(二选一留痕,取「最高值」)**:
  - **取**:池最高值(严格>保查看序稳定)=v2 盲降序「判定吃首张」同语义——未命中场景分区**不劣于 v2**(终审观察 1 精化措辞:`pickHighestValue` 取整个 pool 含延时锦囊 2.5,池最高值为延时锦囊且 normal≤2 时占位取延时——输出形与 v2 有差[判定吃延时+self 摸满 normal vs v2 判定吃首 normal+延时沉底]但方向更优;严格「逐位持平」仅当池最高值=normal 最高值时成立);enemy 槽仍为低值区钉自然成立(复现输入敌槽=杀2+八卦3);零新语义,L2-L5 全部不动,回归面最小。
  - **不取**:池最低值——self 两摸严格更优,但牺牲牌离开敌方喂牌池后 `slotsLeft` 记账使 next 摸牌槽必吃余下高值牌(复现输入敌槽=八卦3+无懈4,敌轴劣于 v2),需引入「enemy 槽停喂/under-fill」新语义重算暴露面,net 效果 input-dependent(部分输入 self +1 被敌轴 +2 抵消),不符合 v3「启发式有底线」纪律。留痕不取,未来如做需配暴露面重算+新钉。

### P2(同批清)——spy 清场期 filterEnemies 返回顺序漂移

- 旧实现 `[...rebelsAlive, ...loyalistsAlive]` 反贼在前;委托 `others.filter(isEnemyOf)` 返回座次序。集合等价但顺序/tie-break 敏感消费点(借刀 `armedEnemies` 迭代、铁索 `slice(0,2)`、`findWeakest/Richest/MostDangerous` 同分首项)行为漂移,违反 AC-3「零行为漂移」字面。
- **修法**:二选一取 ①恢复——`isSpyClearingPhase` 窗口判定提取单源(谓词分支与顺序恢复共用,防两处条件镜像漂移),filterEnemies spy 清场期恢复反贼优先+铁索 `slice(0,2)` 顺序钉(红相:[p1,p2]座次序漂移形态→修后[p2,p3])。不取 ②(收紧 AC-3 措辞=重定义验收标准迁就实现,反 P4 单一真相源)。

### 观察(知悉级,注释收紧)——`viewedHasClub` 多延时技边角

own 判定区闪电在兵粮前、无红桃、恰一张 ♣ 时:♣ 被闪电槽 L1 取走(非♠=安全),兵粮实际必中(摸牌 0)但 `viewedHasClub=true`→`draws=2` 高估自摸 2 张,顶组多排 2 张给 next 轴。概率低,代码注释已收紧为精确边界陈述,跨判定技建模留下批。

### 修单红相五钉(修前真红,错位形态与管家探针逐位一致)

| 钉 | 面 | 修前错位形态 |
|---|---|---|
| 红l(更新) | own 兵粮无♣ skipDraw+占位 | `top=[v2,v3]`——判定吃敌槽首牌 v2(原注释「敌摸牌槽」标注系同源记账偏差,已校正) |
| 红m | 管家复现输入 enemy | `top=[v1,v2,v5,v4]/bottom=[v3]` 无懈被沉底 |
| 红n | 双判定部分命中 enemy | `top=[v4,v1,v2,v5]`——♣ 被乐不判定吃、兵粮翻转 self 首牌必中→摸牌跳过→enemy 吃桃=资敌 |
| 红o | 同红n ally 轴 | `top=[v4,v1,v2,v3,v5]` |
| P2 顺序钉 | spy 清场期铁索 slice(0,2) | `[p1,p2]`(忠臣被横置,反贼漏挂) |

### 修单门禁与突变四刀(全部实跑)

engine **899**(895+4 新钉)+ server **274** + client **379**(零 diff)+ 四包 typecheck + 根 build 全绿;突变:①enemy 升序→恰 6 红(红f/g/h/i/l/m;红n/o 单余卡槽 asc=desc 不受扰,预测吻合)②命中约束→engine 恰红h 1 红+server 恰 W2 1 红(dist 重建路径)③砍 P1 牺牲占位→恰 4 红(红l/m/n/o,P1 承重面)④砍 P2 顺序恢复→恰 1 红(P2 顺序钉)。还原净复绿。

## 九、终审放行段(2026-11-24,管家终审**放行**·零阻断)

- **独立验证矩阵**(管家全实跑,不采信申报):engine **899/899** + server **274/274**(脚本内 dist 重建)+ client **379/379**(`274907e..411701f` 零 diff)+ 四包 typecheck + 根 build;origin `HEAD=411701f=origin/main` 树净。
- **突变四刀独立复现逐位命中**(mutate→跑→checkout 还原→重建 dist→终态复绿,全程提交态):①enemy 升序→恰 6 红(红f/g/h/i/l/m)②命中约束→engine 恰红h+server 恰 W2(dist)③砍 P1 牺牲占位→恰 4 红(红l/m/n/o)④砍 P2 顺序恢复→恰 1 红(铁索顺序钉)。
- **P1/P2 复核**:P1 修法对位(`pickHighestValue` 严格>保查看序稳定+未命中槽每判定恰耗一张 `slotsLeft` 记账恢复对齐,L2–L5 零改动),红m 消费序亲算:判定吃 v1、self 摸 v2+v3(9)与 v2 盲降序同输入**逐位持平**,enemy 槽落 v5+v4 低值区;P2 逐分支等价(spy 清场期 `filter` 恒等映射顺序完整恢复;其余分支 lord/loyalist、rebel、spy 终局、spy 主公已死、未知逐分支对照旧实现等价)。
- **临时探针 3 枚**(未覆盖组合,跑完即删、树净):A=L1 未命中×L3 next 喂牌——槽位逐位对齐(own 乐不吃 v1→self 摸 v2+v3→next 乐不吃 v5→next 摸 v6+v4);B=双 own 判定全未命中——逐判定占位、兵粮命中跳摸牌模型一致;C=延时锦囊占位边界——引出观察 1 措辞精化。
- **非阻断观察 2 条**(知悉级):①「未命中场景与 v2 逐位持平」表述过强——§八已随收官收紧措辞(池最高值为延时锦囊且 normal≤2 时输出形有差但方向不劣于 v2);②`isSpyClearingPhase` 的 `self` 参数当前未使用(tsconfig 未开 noUnusedParameters),接口对称性可接受,留下批。**观察②已收口**(2026-11-30 尾巴批 `4ae10f5`):签名移除 self(窗口判定与观察者无关,调用方自带身份分支),3 处调用点同步,doc 注释补「为何无观察者参数」;零行为改动(engine typecheck 零错+899/899 全绿 AI 行为守卫零漂移,全仓 src 零外部引用)。
- **AC-1~AC-8 全部兑现**(§七已勾选);收官落账=Status→completed+本段+AC 勾选+BACKLOG 行推进。

## 十、在线轴收尾批(2026-11-29,§五.1 留痕工作块兑现)

### 背景与改动面

- **缺口实勘**:在线局断线玩家兜底链(GameRoom.startGame provider 回调)观星窗走 `AutoResponseProvider` 观星 case=`type:'none'`(ResponseManager 显式钉死「AI 不发动观星…留待 v2」)→ GameRoom 映射 pass → 观星不发动原序——在线断线 AI 代打观星技能价值白瞎。
- **改动**(server 单包,engine/shared/client 零改动):
  1. GameRoom 兜底闭包先走 `aiGuanxingResponse(prompt, player, game, gameMode)`(与 OfflineGameMode AI 分支逐字同构),有划分回灌 `handleResponse({type:'playCard', topIds, bottomIds})`;无划分(null=非观星窗/无上下文)回落 autoProvider 既有通道零扰动
  2. `gameMode` mode 映射前置到 provider 创建前(兜底闭包引用,消除 TDZ 依赖)
  3. import `aiGuanxingResponse`(server 内部跨文件,无新依赖)

### 红先绿后

- **红相主钉**(`f048-guanxing-online-fallback.test.ts`):5 人房 zhugeliang=player_4 断线(removePlayer 标记 disconnected+socketId=''→兜底分支可达,不 cancelAll 已有 pending)→ 构造观星窗直接 `provider.askForResponse` → 修前红=`{cancelled:true}`(兜底白瞎实证);修后绿=v3 划分回灌,topIds∪bottomIds 恰为被查看集(形状自证,划分语义由 W1-W3 纯函数钉保证)
- **零扰动钉**:在线人类观星窗照旧 emit socket(`game:prompt` 路由形状),人类交互面不动

### 门禁与突变刀(全部实跑)

- server **276**(274+2 新钉)+ engine **899**(零改动)+ client **379**(零改动)+ 四包 typecheck + 根 build 全绿
- **突变刀**:砍 GameRoom 兜底分流(rearrange 恒 null)→ **恰主钉 1 红**(零扰动钉不受扰),还原净复绿

### 边界与留痕

- 在线人类观星窗(SocketResponseProvider 透传 topIds/bottomIds)本就是完整交互面,不属本批
- AutoResponseProvider 观星 case 的 `type:'none'` 显式钉**保留不动**——两处兜底(OfflineGameMode/GameRoom)均在 provider 上游分流后该 case 成为不可达守卫+语义文档,防未来新调用点误用
- 划分合法性由引擎权威校验兜底(恰为被查看集/无重复/无外来 ID,非法零副作用回落原序)——策略输出再激进也只是合法划分
