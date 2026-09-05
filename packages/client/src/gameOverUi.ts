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

export function formatWinnerLabel(winner?: string): string {
  if (!winner) return '未知';
  return WINNER_LABELS[winner] ?? winner;
}
