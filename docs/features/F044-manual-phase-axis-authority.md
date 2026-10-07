---
feature_ids: [F044]
related_features: [F043, F042, F033, F036]
topics: [server, phase, authority, manual-channel, dsl]
doc_kind: spec
created: 2026-10-07
---

# F044: 手动通道相位轴权威缺口存量收口——三通道如实上报真实相位+手动发动集合 fail-closed

> Status: **completed**(2026-10-07;spec v2 放行 `000709` → 批1 `dcb0da5` 送审 → 砚砚终审放行+收官补钉 `000724`/补投回执 → 收口:在线轴 type 门绿钉+突变验证+spec/BACKLOG 落账)｜ Owner: @宪宪_研发 ｜ 来源: F043 spec 终审注记#1+BACKLOG 观察项 ｜ v1=`dd889cb`

## Why

- **观察项原文**(BACKLOG 2026-09-27,F043 spec 终审注记#1):三手动通道 event 构造 `phase:'play'` 硬编码(GameRoom:358/OfflineGameMode:293/OfflineAIPlayer:128)——「出牌阶段」时机半轴 server 侧零权威校验,自己回合**任何相位**提交手动技均被构造成 `phaseStart:play` 事件过 trigger 匹配,与「服务端权威」原则有缺口
- **可利用面**:摸牌/判定等非出牌相位提交 useSkill(如制衡)→ 通道谎报 `phase:'play'` → canTrigger 匹配通过 → 技能在非出牌阶段生效(制衡摸牌阶段换牌=绕过弃牌代价)
- **F043 只修了新路径**(黄天 actor 轴 `checkActorAxisGate` phase_gate 定案8),存量族共享缺口——本批一次收口不逐技修

## 实勘盘点(v2 全量重普查,object 边界配对脚本验证)

### 缺口单点与权威现状

| 面 | 锚点 | 现状 |
|---|------|------|
| 通道谎报点×3 | GameRoom:358 / OfflineGameMode:293 / OfflineAIPlayer:128 | `eventData={phase:'play',...}` 硬编码;`triggerType=def.trigger.split(':')[0]` 派生(event.type 无谎) |
| **engine 相位权威已在位** | SkillResolver:163-167 | `trigger.split(':')` → `event.data.phase!==phase` 拒——canTrigger 本就是相位轴语义权威,缺口纯通道层谎报 input |
| **type 门零存在(v2 修单②实锚)** | 通道三文件+SkillResolver 全文 | `def.type` 仅 zhu 门(:109/:155);**locked/passive 技经 useSkill 提交零 type 拦截** |
| 拒绝 UX 面 | GameRoom:398 canTrigger false 分支 | canTrigger 拒=actionResult `success:false` 如实上报,非静默 |

### 全量普查(standardHeroes.ts 46 技,逐对象 type+trigger 配对,可复算)

| type | 数 | trigger 分布 |
|---|---|---|
| active | 19 | `phaseStart:play`×14(rende/zhiheng/qingnang/wusheng/longdan/fanjian/dimeng/qixi/lijian/kuru/jieyin/lianhuan/quihu/guose)+`phaseStart:draw`×2(haoshi/shuangxiong)+`roundStart`×1(guanxing)+无 trigger×2(jushou/liuli) |
| locked | 5 | `phaseStart:play`×2(**paoxiao/keji**)+`phaseStart:draw`×1(**yingzi**)+`cardTargeted`×1(wushuang)+无×1(kongcheng) |
| passive | 17 | `phaseStart:end`×1(**biyue**)+其余非相位(cardUsed×1/damageAfter×6/judgeBefore×2/judgeAfter×1/cardResolved×1/cardTargeted×1/enterDying×1/equipLost×1/NONE×2)——**批1 订正(知悉1 落账)**:v2 表原写 ×7/×2/×2 系 v1 文本窗口残留偏差,以 `packages/engine/test/skill-census.test.ts` 脚本输出为准(reviewer 知悉1 预判的 ±3 实锚) |
| zhu | 5 | `phaseStart:play`×1(huangtian,actor 轴)+`cardUsed`×2(jijiang/hujia)+`healAfter`×1(jiuyuan)+无×1(songwei) |

### 三类面定案(v2 修单①②核心)

| 面 | 技 | 现状行为 | 修复后(v1 仅相位轴) | v2(相位轴+type 门) |
|---|---|---------|--------------------|-------------------|
| **F-A 现状已活面**(存量,非本批引入) | paoxiao/keji(locked+play) | 谎报 play **恰好匹配** → 今天即可手动发动(锁定技手动调用=语义外通道) | 不变(仍过) | **type 门拒** ✓顺手关闭 |
| **F-B 修复新开面**(reviewer 修单②抓出) | yingzi(locked+draw)/biyue(passive+end) | `'play'≠'draw'/'end'` 巧合拦 | **放行**=资源性作弊面(英姿每回合免费+1 摸/闭月免费+1 摸) | **type 门拒** ✓ |
| **F-C 修复语义变化面** | haoshi/shuangxiong(active+draw) | 巧合拦(而 haoshi 引擎自动链=死技:draw 相位装配流零发射,英姿 F036 同族断层) | 放行=haoshi 手动通道复活 | **active 过 type 门+真实相位过 trigger 匹配**=好施复活面成立;双雄重复提交面→OQ-④ |
| 非通道技 | guanxing(专用 viewTopRearrange)/jushou/liuli(引擎直调/响应窗) | 不经三通道 | 不变 | 不变 |

**v1 census 误差订正**:v1 表「×28/35 项」系首版脚本 700 字符窗口误配对(混入 hero id 块);v2 46 技全配对为 ground truth。reviewer 抽查数(41/×16-17)与 v2 差异=口径(含 NONE 与否),以 v2 可复算配对表为准。

## 方案

### 定案1(核心):通道如实上报真实相位,权威单源留在 engine

三通道 `phase: 'play'` → `phase: game.getPhaseMachine().getCurrentPhase()`(各通道 game 引用在位)。canTrigger `:166` 既有检查自动成为真权威——server 零新增解析/零新 gate 函数/零 trigger 正则镜像(F043 批3「资格轴单源」同款纪律)。非相位 trigger 无 `:` 段,canTrigger 不查 phase,如实上报零影响。

### 定案2(v2 新增,修单③):useSkill 可手动发动集合显式定义——fail-closed

三通道统一判据(单点,与定案1 同处):

```
const manualInvokable = def.type === 'active' || (def.type === 'zhu' && def.actor === 'others');
if (!manualInvokable) → 拒(与归属门同款 silent false / AI 跳过)
```

- **人口**:active×19+黄天(zhu+actor)×1=20;其余 locked×5/passive×17/zhu 无 actor×4(jijiang/hujia/jiuyuan/songwei)全拒
- **关闭面**:F-A(paoxiao/keji 现状已活)+F-B(yingzi/biyue 修复新开)一类收口,非逐技修
- **终态方向(→OQ-③)**:DSL 显式 `manual` 轴(数据驱动,fail-closed 缺省 false)——v1 判据等价物先行零迁移,新技立项起按 manual 轴声明,存量迁移另批
- 判据落点=通道层(server),不改 canTrigger(canTrigger 保持语义层不设 type 白名单——黄天 actor 轴已证明 zhu 技合法走通道的形态,白名单是通道入口职责)

### 定案3:拒绝 UX 维持既有面,不加专用前置门

相位拒绝=canTrigger false→actionResult `success:false`(faction 拒/once 拒同族);type 拒=归属门同款 silent false(human)/跳过(AI)。不仿 actor-gate 加显式前置拒——前置门需 server 解析 trigger 相位段=定案1 要避免的镜像。

### 定案4:成功路径可观测面零 diff

active×14 play 族合法路径 `data.phase` 值不变('play');黄天 actor 轴 phase_gate 读 `getCurrentPhase()` 不读 eventData,天然免疫。

## AC

1. **AC-1 拒绝轴(相位)**:摸牌相位提交 `useSkill{skillId:'zhiheng'}` → `success:false`+状态零变化;GameRoom+OfflineGameMode 双通道同钉
2. **AC-2 拒绝轴(type,v2 新增)**:摸牌相位提交 `useSkill{skillId:'yingzi'}`(locked)→ 拒+零变化;play 相位提交 `useSkill{skillId:'paoxiao'}`(locked+play,F-A 现状面)→ 拒(关闭存量面)。断言形态按 reviewer 知悉2=零 skillTriggered 事件+手牌零变化(silent false 无 actionResult 可断言)
3. **AC-3 合法路径零回归**:play 相位提交同技全绿(存量套件天然覆盖)
4. **AC-4 真实相位上报钉**:非 play 相位提交后的拒绝路径间接断言 event `data.phase`=真实值(非硬编码)——批1 落地为 haoshi 正向钉(draw 技 draw 相位受理+真执行=如实上报的最强观测面)
5. **AC-5 AI 通道兜底钉**:OfflineAIPlayer 非 play 相位驱动 useSkill 提案 → 拒跳过循环不挂死
6. **AC-6 黄天零回归**:actor 轴全钉族不动(phase_gate 读 getCurrentPhase 天然免疫)
7. **AC-7 非通道技零回归**:guanxing/jushou/liuli 全量套件零 diff
8. **AC-8 双雄空 effect 面(reviewer 裁定增补)**:弃权分诊窗后 draw 相位手动提交 `useSkill{shuangxiong}` → 零判定零摸牌+无 success:true;resolve 层空 effect 防御见 OQ-④ 实勘注记

## OQ

- **OQ-①(记档)**:非相位 trigger 手动技相位权威——观星(active+roundStart,type 门**不**拦它,canTrigger 无相位段可查)socket 层理论可 play 相位提前观星。严重度低(本人+信息性)。终态=DSL `phaseWindow` 字段,v1 留档
- **OQ-②(裁量)**:AC-1 拒绝 client 提示语维持 `❌ 操作失败` 通用面(faction 拒同族粒度);reviewer 认为需专属反馈码则实现批加
- **OQ-③(记档,定案2 终态)**:DSL 显式 `manual` 轴——新技立项起声明,存量判据等价物长期维持或另批迁移
- **OQ-④(已裁定+实勘注记,批1 闭环)**:reviewer 裁定=非重复,是「假成功空执行」(双雄 `effect:[]`+resolve 无条件 `executed:true` 推演),处置=批1 加 resolve 层空 effect 防御。**dev 批1 实勘订正:该防御自 F001(`fa637d6`)即在位**——`resolveFromDefinition` 开头 `if (!def.effect || def.effect.length === 0) return {executed:false}`(SkillResolver:288),裁定的推演前提(空数组进 effects 循环零迭代落到无条件 true)在现码不成立。AC-8 遂落为绿钉回归保护(红先绿后账本:5 真红 AC-1×2/AC-2b/AC-4/AC-5 + 2 绿钉 AC-2a/AC-8),无新增防御代码。**附测法实勘**:双雄持有人开局装配头部即挂 optionalConfirm 窗,`handleHumanAction:215` 窗在位时动作全路由 responseProvider——直接提交会被消费成分诊窗确认应答(判定+1)而非手动通道;AC-8 以 declinePrompt 弃权窗后测纯手动通道
- **OQ-⑤(记档,v2 普查衍生)**:haoshi 现状死技(draw 相位装配流零发射=英姿 F036 同族断层)——本批修复后手动通道成为其唯一可达路径(复活面),client affordance 是否给(面板显示/摸牌阶段入口)属 UX 批另立,不混本批

## 批切分

- **批1(唯一实现批)**:三通道「定案1 相位如实上报+定案2 type 判据」各约 3 行+红先绿后钉族(AC-1~7)。存量零迁移,预估 diff ≤20 行+测试两份
- **批1 落账(2026-10-07)**:三通道各 2 处(GameRoom/OfflineGameMode silent false 门+相位如实上报;OfflineAIPlayer 跳过门+同构)+钉族 `f044-phase-axis.test.ts`(AC-1~5/AC-8,红 5 绿 2)+普查脚本落库 `packages/engine/test/skill-census.test.ts`(知悉1,object 配对+snapshot 落库=分布数字真相源)。AC-6/AC-7 由存量套件背书(F043 黄天全钉族+观星/据守/琉璃全量绿)
- **收口落账(2026-10-07,砚砚终审放行+突变反向发现)**:reviewer 突变抽验(砍 GameRoom type 门→钉族全绿)暴露**在线生产主通道 type 门零钉守护**(AC-2a/2b 双钉均在 OfflineGameMode 通道)——收官补**在线轴同构绿钉**(GameRoom locked 技提交→silent 拒+零 actionResult+零 skillTriggered),dev 复做突变验证钉咬人(砍门→钉红,还原→8/8 绿)。另:reviewer 复跑核验 server 260/engine 838 逐位一致;OQ-④ 订正获采纳(reviewer 认错,零新增防御正确);附 harness 观察:reviewer 侧 post_message/cross_post 报成功不落盘(静默丢消息,已沉淀记忆 tag harness-bug),关键投递走最终回复通道
