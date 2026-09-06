/**
 * F020:掉血动画指令纯函数(spec AC-1)。
 * 单槽覆盖语义(F011/F013 同族——同一次结算链内连环/铁索多段伤害短窗重叠,
 * 后到优先=最新受击最相关;与 F009 出牌队列/F011/F013 各自独立)。
 * 受击反馈目标=座位本身(PlayerSeat 内联受击层),无飞行动画层——同族异构
 * (前三代移动/揭示呈现走独立 Layer,本代反馈面在座位原位)。
 * 日志面信息保真不依赖动画层(formatDamageLog 全量落日志,F009 原则)。
 */

/** game:damage wire 载荷(engine damageTaken event.data:source/target/amount,
 *  amount=实际伤害额含藤甲加成;source 与受击反馈无关不消费) */
export interface DamageAnimPayload {
  target?: string;
  amount?: number;
}

export interface DamageAnimInstruction {
  /** 单调递增,React remount key(动画重播) */
  seq: number;
  /** 受击者座位(data-player-id 比对锚,GameBoard 按座位透传) */
  playerId: string;
  /** 钳制后的伤害额 1..5(CSS --sg-hit-power 消费:打得越狠闪得越快) */
  amount: number;
}

export interface DamageAnimState {
  nextSeq: number;
  current: DamageAnimInstruction | null;
}

/** 动画时长留档(CSS keyframes 时长按 power 反比缩放,基准 600ms) */
export const DAMAGE_ANIM_DURATION_MS = 600;

/** amount 钳制上限:视觉封顶(5 点伤害以上脉冲同档,防极端值炸动画) */
export const DAMAGE_ANIM_AMOUNT_CAP = 5;

export function emptyDamageAnimState(): DamageAnimState {
  return { nextSeq: 1, current: null };
}

/**
 * 入队:单槽覆盖(后到优先)。缺 target(不可定位座位)恒等返回——返回同一
 * 引用(seq 不变)=React key 不变不重播(F011 judgeCard 缺失防御纪律同款)。
 * amount 缺省/非法(非有限或 <1)回落 1:受击反馈不因字段缺失丢失
 * (F015 identity undefined 回退纯文案同哲学);上限钳制 5。
 */
export function enqueueDamage(state: DamageAnimState, payload: DamageAnimPayload): DamageAnimState {
  if (!payload.target) return state;
  const raw = payload.amount;
  const clamped =
    typeof raw === 'number' && Number.isFinite(raw) && raw >= 1
      ? Math.min(Math.round(raw), DAMAGE_ANIM_AMOUNT_CAP)
      : 1;
  return {
    nextSeq: state.nextSeq + 1,
    current: { seq: state.nextSeq, playerId: payload.target, amount: clamped },
  };
}
