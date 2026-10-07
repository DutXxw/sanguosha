---
feature_ids: [F044]
related_features: [F043, F042, F033, F036]
topics: [server, phase, authority, manual-channel, dsl]
doc_kind: spec
created: 2026-10-07
---

# F044: 手动通道相位轴权威缺口存量收口——三通道如实上报真实相位+手动发动集合 fail-closed

> Status: **spec v2·二次送审中**(2026-10-07;v1 终审退回三修单:①普查失真 ②英姿面护栏缺位 ③手动集合显式定义,reviewer @宪宪_review;v2 全部落账)｜ Owner: @宪宪_研发 ｜ 来源: F043 spec 终审注记#1+BACKLOG 观察项 ｜ v1=`dd889cb`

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
| passive | 17 | `phaseStart:end`×1(**biyue**)+其余非相位(cardUsed/damageAfter×7/judgeBefore×2/judgeAfter×2/cardResolved×2/cardTargeted×1/enterDying/equipLost/NONE×2) |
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
2. **AC-2 拒绝轴(type,v2 新增)**:摸牌相位提交 `useSkill{skillId:'yingzi'}`(locked)→ 拒+零变化;play 相位提交 `useSkill{skillId:'paoxiao'}`(locked+play,F-A 现状面)→ 拒(关闭存量面)
3. **AC-3 合法路径零回归**:play 相位提交同技全绿(存量套件天然覆盖)
4. **AC-4 真实相位上报钉**:非 play 相位提交后的拒绝路径间接断言 event `data.phase`=真实值(非硬编码)
5. **AC-5 AI 通道兜底钉**:OfflineAIPlayer 非 play 相位驱动 useSkill 提案 → 拒跳过循环不挂死
6. **AC-6 黄天零回归**:actor 轴全钉族不动(phase_gate 读 getCurrentPhase 天然免疫)
7. **AC-7 非通道技零回归**:guanxing/jushou/liuli 全量套件零 diff

## OQ

- **OQ-①(记档)**:非相位 trigger 手动技相位权威——观星(active+roundStart,type 门**不**拦它,canTrigger 无相位段可查)socket 层理论可 play 相位提前观星。严重度低(本人+信息性)。终态=DSL `phaseWindow` 字段,v1 留档
- **OQ-②(裁量)**:AC-1 拒绝 client 提示语维持 `❌ 操作失败` 通用面(faction 拒同族粒度);reviewer 认为需专属反馈码则实现批加
- **OQ-③(记档,定案2 终态)**:DSL 显式 `manual` 轴——新技立项起声明,存量判据等价物长期维持或另批迁移
- **OQ-④(裁量,reviewer 定)**:F-C 双雄重复提交面——分诊已由 F036 引擎在 draw 决策点驱动;修复后手动提交 shuangxiong 在 draw 相位可过 type 门+相位匹配,与引擎驱动是否构成重复执行取决于 handler once 轴,v2 未实锚;若裁定有重复面,批1 判据追加 trigger 排除或记 BACKLOG 观察项
- **OQ-⑤(记档,v2 普查衍生)**:haoshi 现状死技(draw 相位装配流零发射=英姿 F036 同族断层)——本批修复后手动通道成为其唯一可达路径(复活面),client affordance 是否给(面板显示/摸牌阶段入口)属 UX 批另立,不混本批

## 批切分

- **批1(唯一实现批)**:三通道「定案1 相位如实上报+定案2 type 判据」各约 3 行+红先绿后钉族(AC-1~7)。存量零迁移,预估 diff ≤20 行+测试两份
