/**
 * F011 批1:判定动画指令纯函数(spec AC-2/AC-6)。
 * 单槽覆盖语义——判定低频(回合装配段延时锦囊/技能判定),后到优先=最新判定
 * 最相关;与 F009 出牌动画队列(cardAnimation.ts)互相独立,避免高频出牌与
 * 技能判定同瞬互挤丢最旧(spec 方案决策,管家 001739 放行面①)。
 * 日志面信息保真不依赖动画层——恒等返回/覆盖丢弃只发生在呈现层(formatJudgeLog
 * 全量落日志,F009 原则)。
 */

/** game:judgeAfter wire 载荷(与 logPresentation JudgeLogPayload 同源形状;
 *  judgeCard 缺失/null=牌堆耗尽判定取消——不可呈现,恒等返回) */
export interface JudgeAnimPayload {
  owner?: string;
  source?: string;
  success?: boolean;
  judgeCard?: { name?: string; suit?: string; number?: number } | null;
}

export interface JudgeAnimInstruction {
  /** 单调递增,React remount key(动画重播;取消入队 seq 不变=不重播,O-2 契约) */
  seq: number;
  /** 判定牌名(鬼才/鬼道替换后最终生效牌面——engine performJudge 语义) */
  cardName: string;
  suit: string;
  number?: number;
  success: boolean;
  /** 判定所有者(主语) */
  ownerId: string;
  /** 判定源(延时锦囊名/技能名,副标题展示) */
  source: string;
}

export interface JudgeAnimState {
  nextSeq: number;
  current: JudgeAnimInstruction | null;
}

/** OQ1 定案 ~1000ms(翻牌 400 + 结果阅读 600——判定含命中/未中+主语语义,
 *  较出牌 600ms 长);operator 目验后 CSS/此常量单点调 */
export const JUDGE_ANIM_DURATION_MS = 1000;

export function emptyJudgeAnimState(): JudgeAnimState {
  return { nextSeq: 1, current: null };
}

/**
 * 入队:单槽覆盖(后到优先)。判定取消(judgeCard 缺失/null/无牌名)恒等返回——
 * 返回同一引用(seq 不变)=React key 不变不重播;无可呈现内容时日志面
 * 「(判定取消)」话术已兜底(spec AC-2,管家 001739 放行面②)。
 */
export function enqueueJudge(state: JudgeAnimState, payload: JudgeAnimPayload): JudgeAnimState {
  const face = payload.judgeCard;
  if (!face?.name) return state;
  return {
    nextSeq: state.nextSeq + 1,
    current: {
      seq: state.nextSeq,
      cardName: face.name,
      suit: face.suit ?? '',
      number: face.number,
      success: payload.success ?? false,
      ownerId: payload.owner ?? '',
      source: payload.source ?? '',
    },
  };
}
