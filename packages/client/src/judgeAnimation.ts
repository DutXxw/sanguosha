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

export function emptyJudgeAnimState(): JudgeAnimState {
  return { nextSeq: 1, current: null };
}

/**
 * ⑰(operator 点名)驻留退役判定:回合主语变更=上一回合判定语境过期。
 *
 * F011 OQ1 预留口子(operator 目验后单点调)在此兑现——原驻留常量
 * JUDGE_ANIM_DURATION_MS(1000ms 瞬闪)废除:operator 目验结论=瞬闪不可读
 * (「判定牌看不到具体的点数和花色」),升级为中央驻留至回合推进。
 *
 * 判定牌(官方术语=判定时翻出的牌)中央驻留的解释面是「本回合」——如乐不思蜀
 * 判定未命中→该玩家本回合跳过出牌,驻留牌就是「为什么跳过」的可见解释;同回合
 * 相位迁移(判定→摸牌→出牌)不清。下一次判定覆盖由单槽入队既有承接(后到优先),
 * 本函数只负责回合推进的清槽时机。
 *
 * 防御双面:turnPlayer 缺失(wire 异常)不清不推进;首回合 lastTurnPlayer=null
 * (开局/复位后)无可清语境。调用点=App 双通道 phaseStart 接线(在线
 * handlePhaseStart+离线 poll 分支,F009/F011 双点先例),ref 记录上一回合主语。
 */
export function judgeAnimExpiredOnTurnAdvance(
  lastTurnPlayer: string | null,
  turnPlayer: string | undefined,
): boolean {
  return turnPlayer !== undefined && lastTurnPlayer !== null && turnPlayer !== lastTurnPlayer;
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
