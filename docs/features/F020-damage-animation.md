# F020: 掉血受击动画 (体验优化⑪)

> **Feature**: 武将牌受击反馈——掉血时对应座位红闪+脉冲
> **版本**: 0.1.0
> **状态**: 批1 落地待审 → **review 已放行(管家 002022 独立复跑 907 绿)待 operator 目验**(离线局打对方一剑看武将牌红闪脉冲)
> **体验优化编号**: ⑪(BACKLOG 2026-09-05 operator 点名管家记录,唯一剩余未立项体验项)

## 背景

operator 诉求:「角色掉血(HP 减少)时对应武将牌上加受击小动画」。呈现反馈面,与 F009 出牌/F011 判定/F013 摸牌同技术域(动画第四代),但**同族异构**:前三代是移动/揭示呈现(独立 AnimationLayer 浮层),受击反馈的目标就是**座位本身**——不需要飞行轨迹与浮层,最简形态=座位内联受击层(红闪+脉冲),零新增 DOM 层级。

## 事件面(侦察结论,零协议改动)

- 引擎:`Game.damageTaken` 事件载荷 `{ source, target, amount }`(Game.ts L670,amount=实际伤害额含藤甲加成)——**engine 无独立 loseHp 事件**,伤害即掉血,单事件面完整覆盖
- server:GameRoom L597 已 wire `game:damage` → event.data(双通道同构,离线 poll 面已有事件分发)
- client:App 已订阅 `game:damage`(离线 L289 + 在线 L441 handleDamage),现仅落日志——动画入队是纯增量

## 方案

- **纯函数** `damageAnimation.ts`(drawAnimation.ts 同款纪律):单槽覆盖(后到优先)、缺 target 恒等返回(返回同引用=React key 不变不重播)、amount 缺省/非法回落 1(受击反馈不因字段缺失丢失——F015 identity undefined 回退纯文案同哲学)、amount 钳制 1..5(视觉封顶防炸,`--sg-hit-power` 消费)
- **PlayerSeat** 新 prop `hitFx`:avatar 内渲染 `<span key={seq} class="sg-seat__hit">` 受击层——key=seq remount 重播,零 avatar remount 副作用(HeroArt 不重挂);`aria-hidden` 纯装饰(信息权威=HP 数字+日志 formatDamageLog,F009 原则)
- **App 双点接线**(F009/F011/F013 家规):离线 poll `game:damage` 分支 + 在线 handleDamage 各自调同一 `enqueueDamage`;GameBoard 新 prop `damageHit` 按座位比对透传
- **CSS**(game.css,受击层属座位组件面非 screens 动画面):`.sg-seat__hit` absolute 覆盖 avatar,红闪径向渐变+缩放脉冲,时长按 `--sg-hit-power` 反比缩放(打得越狠闪得越快);avatar 补 `position:relative; overflow:hidden`
- **reduced-motion 降级**(AC-5 同族):受击层为**瞬态反馈非信息承载**,降级=不播(`animation:none; opacity:0`)——与 F011/F013「瞬显驻留」不同:驻留一个红印反而误导状态,HP 数字本身就是信息权威,直接不播=信息不丢

## AC

- [x] AC-1 纯函数:单槽覆盖/缺 target 恒等/amount 回落+钳制(红先绿后,damageAnimation.test.ts)
- [x] AC-2 座位渲染:hitFx 有→受击层+power 变量;无→零渲染;seq 变化→key 重挂(PlayerSeat.hit.test.tsx)
- [x] AC-3 双通道:离线 poll + 在线 socket 均入队(双点先例),GameBoard 按 playerId 比对透传
- [x] AC-4 CSS:红闪+脉冲 keyframes + power 时长反比 + reduced-motion 不播
- [x] AC-5 全仓回归绿 + 四包 typecheck 零错(review 亲验项)

## 非目标

- 失衡/濒死特殊动画(濒死求援已有窗呈现)
- 桃回血动画(heal 面,如需另立项)
- 数字弹出伤害额(日志面已有 ⚔️ 全量信息)
