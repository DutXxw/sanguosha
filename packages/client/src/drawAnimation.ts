/**
 * F013 批B:摸牌动画指令纯函数(spec AC-3/AC-4/OQ1)。
 * 单槽覆盖语义(F011 judgeAnimation 同族——摸牌事件粒度=每次 drawCards 调用
 * 一个事件,F013 批A wire 实证:开局发牌 drawCards(id,4)=1 个 count=4 事件,
 * 摸牌阶段 drawPhaseCount() 同理;短窗重叠罕见,后到优先=最新摸牌最相关;
 * 与 F009 出牌队列/F011 判定单槽互相独立)。日志面信息保真不依赖动画层
 * (formatDrawLog 全量落日志,F009 原则)。
 */

/** game:draw wire 载荷(F013 批A 脱敏后形状 {player, count},双通道一致) */
export interface DrawAnimPayload {
  player?: string;
  count?: number;
}

export interface DrawAnimInstruction {
  /** 单调递增,React remount key(动画重播) */
  seq: number;
  /** 摸牌者(飞行动画终点座位,data-player-id 查询锚) */
  playerId: string;
  /** 摸牌张数(错峰逐张牌背呈现,OQ4) */
  count: number;
}

export interface DrawAnimState {
  nextSeq: number;
  current: DrawAnimInstruction | null;
}

/** 驻留时长:500ms 飞行 + 常规最大错峰(开局 4 张=450ms 起飞差)+ 缓冲 */
export const DRAW_ANIM_DURATION_MS = 1200;

/** OQ4 错峰起飞间隔(CSS animation-delay 实现,零 JS 计时器) */
export const DRAW_ANIM_STAGGER_MS = 150;

export function emptyDrawAnimState(): DrawAnimState {
  return { nextSeq: 1, current: null };
}

/**
 * 入队:单槽覆盖(后到优先)。缺 player(不可定位终点)/count 非法(无可呈现
 * 张数,防御纪律 F011 judgeCard 缺失同款)恒等返回——返回同一引用(seq 不变)
 * =React key 不变不重播。
 */
export function enqueueDraw(state: DrawAnimState, payload: DrawAnimPayload): DrawAnimState {
  if (!payload.player) return state;
  const count = payload.count;
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 1) return state;
  return {
    nextSeq: state.nextSeq + 1,
    current: { seq: state.nextSeq, playerId: payload.player, count },
  };
}
