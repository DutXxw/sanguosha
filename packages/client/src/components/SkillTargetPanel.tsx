import React from 'react';
import type { GamePrompt } from '../socketClient';
import { isChooseTargetCountSatisfied } from '../skillTargeting';

/**
 * F014:askTarget 选目标窗(雷击「你可以令一名其他角色进行判定」——官方可选发动权
 * +目标选择权双决策点的 client 提交面,operator 12:48「无法选择目标」修复)。
 * 座位点选轴现成(GameBoard needsTarget 含 chooseTarget + App handlePlayerSelect
 * isChooseTarget 分支),本面板只补提交:确认(F054 B2 区间化单源门
 * isChooseTargetCountSatisfied,[min,max];min===max 存量窗零差)+放弃(pass=不发动,
 * 零副作用;奋威窗的合法弃权通道)。
 * 应答通道同观星先例:respond+targetIds / pass 双模式同 GameAction,合法性引擎
 * 权威校验。挂载条件 minTargets>0(App 层)——雌雄 min0/max0 窗不渲染,零回归
 * (管家 001811 观察②)。样式复用 sg-panel 家族(RespondPanel 同族)。
 */

interface SkillTargetPanelProps {
  prompt: GamePrompt;
  selectedCount: number;
  onConfirm: () => void;
  onGiveUp: () => void;
}

/**
 * 选择进度文案(纯函数,契约测试钉死)。F054 修单 nit(回审 000166):区间窗
 * (奋威 min1/maxn)上限展示 maxTargets——旧码取 need 显示「已选目标 2/1」错位;
 * 低于下限补「至少 N 名」引导。第三参缺省=need(存量 min===max 窗文案零迁移)。
 */
export function skillTargetProgress(selectedCount: number, need: number, maxTargets?: number): string {
  const max = maxTargets ?? need;
  if (max === need) {
    return selectedCount >= need
      ? `已选目标 ${selectedCount}/${need}`
      : `已选目标 ${selectedCount}/${need} — 点击座位选择目标`;
  }
  return selectedCount >= need
    ? `已选目标 ${selectedCount}/${max}`
    : `已选目标 ${selectedCount}/${max} — 点击座位选择目标(至少 ${need} 名)`;
}

export const SkillTargetPanel: React.FC<SkillTargetPanelProps> = ({
  prompt,
  selectedCount,
  onConfirm,
  onGiveUp,
}) => {
  const need = prompt.minTargets ?? 1;
  // F054 B2:确认门区间化单源([min,max];min===max 存量窗零差;奋威子集窗 min1/maxn
  // 承载「任意名 1..n」——选满=整卡无效 OQ2)
  const canConfirm = isChooseTargetCountSatisfied(selectedCount, prompt.minTargets, prompt.maxTargets);
  return (
    <div className="sg-panel sg-panel--skill-target">
      <div className="sg-panel__title">🎯 技能目标</div>
      <div className="sg-panel__hint">{prompt.message}</div>
      <div className="sg-panel__note">{skillTargetProgress(selectedCount, need, prompt.maxTargets)}</div>
      <div className="sg-panel__actions">
        <button
          className="sg-panel-btn"
          onClick={onConfirm}
          disabled={!canConfirm}
          title="发动技能,对已选目标结算"
        >
          ✅ 确认发动
        </button>
        <button
          className="sg-panel-btn sg-panel-btn--secondary"
          onClick={onGiveUp}
          title="不发动本次技能(零副作用)"
        >
          🚫 放弃
        </button>
      </div>
    </div>
  );
};
