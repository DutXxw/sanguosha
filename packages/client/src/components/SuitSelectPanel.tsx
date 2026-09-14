import React from 'react';
import type { GamePrompt } from '../socketClient';

/**
 * 反间·花色选择窗(chooseSuit)——红先绿后 2026-09-14。
 * 官方语义:「令一名其他角色选择一种花色」=必须动作(无弃权语义),本窗不提供
 * 放弃按钮(与 RespondPanel 弃权窗的本质差异);玩家点四花色之一即提交,
 * {type:'respond', suit} 经 SocketResponseProvider chooseSuit 分支透传引擎。
 * 展示(获得何牌/是否猜中/伤害)由引擎 skillTriggered 全载荷广播,GameLog 渲染。
 * 样式:sg-panel 同族壳(RespondPanel/ChooseCardPanel 同款)。
 */

export const SUIT_OPTIONS: Array<{ value: string; label: string; symbol: string }> = [
  { value: 'spade', label: '黑桃', symbol: '♠' },
  { value: 'heart', label: '红桃', symbol: '♥' },
  { value: 'club', label: '梅花', symbol: '♣' },
  { value: 'diamond', label: '方块', symbol: '♦' },
];

interface SuitSelectPanelProps {
  prompt: GamePrompt;
  onChoose: (suit: string) => void;
}

export const SuitSelectPanel: React.FC<SuitSelectPanelProps> = ({ prompt, onChoose }) => {
  return (
    <div className="sg-panel sg-panel--respond">
      <div className="sg-panel__title">🎴 反间·选择花色</div>
      <div className="sg-panel__hint">{prompt.message}</div>
      <div className="sg-panel__note">你将获得对方一张手牌并展示；若花色与你选的不同，你受到1点伤害</div>
      <div className="sg-suit-options">
        {SUIT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            className="sg-panel-btn"
            onClick={() => onChoose(opt.value)}
            title={`选择${opt.label}`}
          >
            <span className={opt.value === 'heart' || opt.value === 'diamond' ? 'sg-suit--red' : 'sg-suit--black'}>
              {opt.symbol}
            </span>{' '}
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};
