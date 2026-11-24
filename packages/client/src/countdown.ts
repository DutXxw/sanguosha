import type { GamePrompt } from './socketClient';

/**
 * F045 限时操作倒计时进度条——client 纯函数层(spec §3.2,B3 定案:数学单源,接线退薄)。
 * 契约由 countdown.test.ts 纯输入钉 + CountdownBar renderToString 钉承接;
 * usePromptCountdown(hooks/)只是本模块的薄封装,不单测(F009/F011 仓内文化)。
 */

/** 紧迫阈值(秒)——OQ-3 终案:v1 常量单点预留,operator 目验后可单点调 */
export const URGENT_THRESHOLD_SEC = 5;

/** bar 挂点三站点(B2 定案:窗型→所有者单源矩阵,恰一条 bar 结构性保证) */
export type CountdownBarSite = 'strip' | 'guanxing' | 'choose-card';

/**
 * 窗型→bar 所有者单源矩阵:
 * - strip(GameBoard 默认条):playCard/respondCard/useSkill/discard/chooseTarget/
 *   optionalConfirm/chooseSuit 七型;
 * - guanxing(GuanxingPanel):viewTopRearrange;
 * - choose-card(ChooseCardPanel):chooseFromRevealed/chooseFromZone。
 * useSkill 系未发射窗型(在用 9 窗型,N2 口径),仍归 strip 防未来启用漏挂双条;
 * RespondPanel/SuitSelectPanel/SkillTargetPanel 不挂 bar(其窗型归默认条)。
 */
const SITE_BY_PROMPT_TYPE: Partial<Record<GamePrompt['type'], CountdownBarSite>> = {
  playCard: 'strip',
  respondCard: 'strip',
  useSkill: 'strip',
  discard: 'strip',
  chooseTarget: 'strip',
  optionalConfirm: 'strip',
  chooseSuit: 'strip',
  viewTopRearrange: 'guanxing',
  chooseFromRevealed: 'choose-card',
  chooseFromZone: 'choose-card',
};

/**
 * B4 gate + 管家红相补钉②(契约形状写死在矩阵函数):
 * `remainingMs == null ? null : (MAP[type] ?? null)`——gate 先于归属矩阵,
 * 裸 emit 窗(离线弃牌提示等假生命周期,timeout 有值但无 provider 注入字段)与
 * 「未知窗型」走同一 null 返回路径。client 缺字段不猜测(v1 的 `?? 30` 回落
 * 时长模式已砍):remainingMs 缺席=server 未在为此窗计时=零 bar。
 */
export const countdownBarSite = (
  prompt: Pick<GamePrompt, 'type' | 'remainingMs'>,
): CountdownBarSite | null => {
  if (prompt.remainingMs == null) return null;
  return SITE_BY_PROMPT_TYPE[prompt.type] ?? null;
};

export interface CountdownState {
  /** 剩余毫秒(clamp 后,下界 0/上界 remainingMs) */
  leftMs: number;
  /** ceil 秒(UI 文本) */
  leftSec: number;
  /** 进度比例 leftMs/remainingMs ∈ [0,1] */
  fraction: number;
  /** leftSec ≤ URGENT_THRESHOLD_SEC */
  urgent: boolean;
}

/**
 * 倒数数学单源(B1 定案):`localDeadline = receivedAtMs + remainingMs`;
 * `leftMs = clamp(localDeadline - nowMs, 0, remainingMs)`。
 * 只用本地钟差值,绝不过 server epoch——receivedAt/now 同加 N 分钟偏移输出不变
 * (偏移在数学上不可表达,B1 验收钉);clamp 上界兜住投递/处理延迟的单侧高估。
 * remainingMs ≤ 0(畸形 wire)→ 零值态而非 NaN(管家红相补钉③)。
 */
export const computeCountdown = (input: {
  remainingMs: number;
  receivedAtMs: number;
  nowMs: number;
}): CountdownState => {
  const { remainingMs, receivedAtMs, nowMs } = input;
  if (!(remainingMs > 0)) {
    return { leftMs: 0, leftSec: 0, fraction: 0, urgent: true };
  }
  const localDeadline = receivedAtMs + remainingMs;
  const leftMs = Math.min(Math.max(localDeadline - nowMs, 0), remainingMs);
  const leftSec = Math.ceil(leftMs / 1000);
  return {
    leftMs,
    leftSec,
    fraction: leftMs / remainingMs,
    urgent: leftSec <= URGENT_THRESHOLD_SEC,
  };
};
