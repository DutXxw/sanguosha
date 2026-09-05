import React from 'react';
import { formatWinnerLabel } from '../gameOverUi';

/**
 * 批②终局交互(operator 实测 2026-09-05 02:03,BACKLOG):胜利终局面板。
 * 红因(旧码):game:over 仅落一条 🏆 日志——无胜利展示、无对局收敛、
 * 输入面不禁用(还能继续出牌,权威面由 engine/驱动层终局守卫承接,本面板
 * 是体验面)。终局即全屏遮罩主区(侧栏日志保留可复盘),展示胜方阵营+
 * 「返回主菜单」出口(走既有 handleBackToMenu,断线+全态复位)。
 * 样式:sg-overlay 基类(HeroSelectOverlay 同族)+ sg-overlay--victory 修饰。
 */

interface VictoryOverlayProps {
  /** 引擎 Identity 胜方值(lord/rebel/spy),未知值由 formatWinnerLabel 回退原文 */
  winner?: string;
  onBackToMenu: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({ winner, onBackToMenu }) => {
  return (
    <div className="sg-overlay sg-overlay--victory">
      <div className="sg-victory__icon" aria-hidden="true">🏆</div>
      <div className="sg-overlay__title sg-victory__title">对局结束</div>
      <div className="sg-victory__winner">{`胜方:${formatWinnerLabel(winner)}`}</div>
      <div className="sg-overlay__hint">胜负已定,牌局收敛——可在右侧日志回看本局</div>
      <button className="sg-victory__btn" onClick={onBackToMenu}>
        返回主菜单
      </button>
    </div>
  );
};
