/**
 * F009 批1:出牌动画指令队列纯函数(spec AC-3/AC-4)。
 * 事件流(cardUsed)→ 指令队列:入队/串行/过期丢弃/节播时长全部可测纯规则,
 * React 侧只做「到期推进」计时。日志面信息保真不依赖动画层(spec Risk 表:
 * 过期丢弃不丢信息——丢弃只发生在呈现层)。
 *
 * 节播语义(OQ2 定案:600ms+200ms 紧缩为合理起点,管家 2026-09-05):
 * AC-3 串行不叠影是硬约束,「紧缩」实现为有积压时缩短单张驻留(gapMs),
 * 空闲时完整驻留(cardDurationMs)——AI 连发不拖节奏,单张出牌不闪没。
 */

/** game:cardUsed wire 载荷(双通道一致含 targetIds——F009 spec 通道事实修正案;
 *  批1 只消费 source/cardName,targetIds 留给批2 箭头)
 *  F028 前哨:subType 上 wire(engine emit 原样透传),日志面消费火杀/雷杀。 */
export interface CardUsedPayload {
  source?: string;
  cardName?: string;
  subType?: string;
  targetIds?: string[];
}

export interface CardAnimInstruction {
  /** 单调递增,React remount key(动画重播) */
  seq: number;
  cardName: string;
  sourcePlayerId: string;
  /** F009 批2:C3 箭头目标(wire 双通道一致含该字段;SkillResolver 濒死桃
   *  路径无此字段 → [],单数 target 非出牌主路径不产箭头——spec L28 例外注) */
  targetIds: string[];
}

export interface CardAnimState {
  nextSeq: number;
  current: CardAnimInstruction | null;
  queue: CardAnimInstruction[];
}

export interface CardAnimConfig {
  /** 空闲单张驻留 ms(OQ2 ~600ms) */
  cardDurationMs: number;
  /** 有积压时紧缩节播 ms(OQ2 200ms 起播不集齐) */
  gapMs: number;
  /** pending 上限,超出丢最旧(过期丢弃②) */
  maxQueue: number;
}

export const CARD_ANIM_CONFIG: CardAnimConfig = {
  cardDurationMs: 600,
  gapMs: 200,
  maxQueue: 2,
};

export function emptyCardAnimState(): CardAnimState {
  return { nextSeq: 1, current: null, queue: [] };
}

/**
 * 入队:空闲即刻起播(current),播放中串行入 pending。
 * 过期丢弃:①同(源+牌名)待播去重(视觉重复无增益,恒等返回);
 * ②积压超 maxQueue 丢最旧。无牌名事件不可呈现,恒等返回。
 */
export function enqueueCardUsed(
  state: CardAnimState,
  payload: CardUsedPayload,
  config: CardAnimConfig = CARD_ANIM_CONFIG,
): CardAnimState {
  if (!payload.cardName) return state;
  const sourcePlayerId = payload.source ?? '';
  if (state.queue.some((q) => q.sourcePlayerId === sourcePlayerId && q.cardName === payload.cardName)) {
    return state;
  }
  const inst: CardAnimInstruction = {
    seq: state.nextSeq,
    cardName: payload.cardName,
    sourcePlayerId,
    targetIds: payload.targetIds ?? [],
  };
  if (!state.current) {
    return { ...state, nextSeq: state.nextSeq + 1, current: inst };
  }
  let queue = [...state.queue, inst];
  if (queue.length > config.maxQueue) {
    queue = queue.slice(queue.length - config.maxQueue);
  }
  return { ...state, nextSeq: state.nextSeq + 1, queue };
}

/** 当前指令到期出队,拉下一张;队列空则清(串行推进闭环) */
export function finishCurrentCardAnim(state: CardAnimState): CardAnimState {
  const [next, ...rest] = state.queue;
  return { ...state, current: next ?? null, queue: rest };
}

/** 当前指令驻留时长:有积压走紧缩,空闲走完整驻留(OQ2) */
export function cardAnimDuration(state: CardAnimState, config: CardAnimConfig = CARD_ANIM_CONFIG): number {
  return state.queue.length > 0 ? config.gapMs : config.cardDurationMs;
}

/**
 * C1 锚点(OQ1 定案 getBoundingClientRect):出牌者座位视口中心 →
 * 动画锚点(视口水平中央扣侧栏半宽 + 42% 视口高)的偏移 px。
 * 150 = 侧栏 300px 半宽,与 screens.css .sg-overlay right:300px 同源常量
 * (侧栏定宽在案);SSR/无 DOM 环境守卫返回 null(渲染契约零 jsdom 前提)。
 */
export const STAGE_CENTER_INSET_X = 150;

export function measureSeatCenterOffset(playerId: string): { dx: number; dy: number } | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const el = document.querySelector(`[data-player-id="${playerId}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    dx: Math.round(r.left + r.width / 2 - (window.innerWidth / 2 - STAGE_CENTER_INSET_X)),
    dy: Math.round(r.top + r.height / 2 - window.innerHeight * 0.42),
  };
}

/** F009 批2:C3 箭头终点几何(与 measureSeatCenterOffset 同坐标系——容器锚点
 *  相对偏移,供 CardAnimationLayer SVG 线段端点直用)。座位未解析(SSR/ghost)
 *  逐个剔除(降级少一支箭头,不整组放弃);全空=无箭头,中央展示照常。 */
export interface CardAnimArrowTarget {
  targetId: string;
  dx: number;
  dy: number;
}

export function measureArrowTargets(targetIds: ReadonlyArray<string>): CardAnimArrowTarget[] {
  const out: CardAnimArrowTarget[] = [];
  for (const id of targetIds) {
    const off = measureSeatCenterOffset(id);
    if (off) out.push({ targetId: id, dx: off.dx, dy: off.dy });
  }
  return out;
}
