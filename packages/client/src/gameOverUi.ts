/**
 * 批②终局交互(operator 实测 2026-09-05 02:03,BACKLOG:「胜利后的交互似乎还没做,
 * 现在胜利后仍停留在游戏中,而且还能继续出牌」):胜利面板可测内核(纯逻辑)。
 * 客户端测试文化:交互逻辑收纯函数,组件纯展示(renderToString 断言,零 jsdom)。
 * 引擎权威面(useCard/驱动层终局动作守卫)见 engine + server 同名测试——
 * 面板遮挡是体验面,引擎守卫才是权威面(面板可绕,引擎不可)。
 */

/** 引擎 Identity 胜方值 → 中文(WINNER_LABELS 覆盖 checkVictory 全部终值,未知回退原文) */
export const WINNER_LABELS: Record<string, string> = {
  lord: '主公方',
  rebel: '反贼方',
  spy: '内奸',
};

/**
 * F015:身份牌值 → 身份词(与 WINNER_LABELS 互指防漂移)。
 * 语义区分:WINNER_LABELS 是阵营终局话术(主公方/反贼方——loyalist 缺席因胜利
 * 归属合并进主公方);IDENTITY_LABELS 是身份牌面词(四身份全量,忠臣独立)。
 * 消费面:formatDeathLog 死亡日志身份词 + PlayerSeat 阵亡亮身份徽标。
 */
export const IDENTITY_LABELS: Record<string, string> = {
  lord: '主公',
  loyalist: '忠臣',
  rebel: '反贼',
  spy: '内奸',
};

/** F015:身份牌值 → 身份词(未知/缺失回退 undefined,调用方决定是否渲染) */
export function formatIdentityLabel(identity?: string): string | undefined {
  if (!identity) return undefined;
  return IDENTITY_LABELS[identity];
}

export function formatWinnerLabel(winner?: string): string {
  if (!winner) return '未知';
  return WINNER_LABELS[winner] ?? winner;
}
