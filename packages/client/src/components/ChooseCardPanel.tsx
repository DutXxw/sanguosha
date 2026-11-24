import React from 'react';
import type { GamePrompt } from '../socketClient';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import { countdownBarSite } from '../countdown';
import { usePromptCountdown } from '../hooks/usePromptCountdown';
import { CountdownBar } from './CountdownBar';

/**
 * operator 6连 选牌窗:
 * - chooseFromRevealed(五谷丰登):从亮出牌中选一张获得。旧 respondCard 通道语义是
 *   "从手牌出牌",候选牌不在手牌 → 无法应答 → 引擎随机兜底(operator 实测"无法选牌"根因)。
 * - chooseFromZone(过河拆桥/顺手牵羊):点名目标角色可见牌(装备区/判定区);手牌不可见,
 *   官方=随机一张 → "随机手牌"选项(HAND_RANDOM_PICK 哨兵)。
 * 选中合法性(∈候选集/哨兵合法)由引擎权威校验,UI 不做重复校验。
 * 批③:内联样式迁往 styles/game.css(sg-panel/sg-pick-card,与观星面板共用小卡类)。
 */

interface ChooseCardPanelProps {
  prompt: GamePrompt;
  onChoose: (cardId: string) => void;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

const isRedSuit = (suit: string) => suit === 'heart' || suit === 'diamond';

export const ChooseCardPanel: React.FC<ChooseCardPanelProps> = ({ prompt, onChoose }) => {
  const cards = prompt.cards ?? [];
  // F045 choose-card 位 bar(规则 of hooks:须在早退前调用;B4 gate 缺 remainingMs 恒 null)
  const countdown = usePromptCountdown(prompt);
  // P1(review 7d49f7e): 空 visible + allowHandPick(目标只有手牌,前期主路径)不可整体早退——
  // 早退会把"随机手牌"按钮一起吞掉 → 用户无 UI 可点 → 恒 30s 超时引擎随机兜底。
  // 仅"空且无哨兵选项"(无任何可应答动作)才不渲染。
  if (cards.length === 0 && !prompt.allowHandPick) return null;

  const isZone = prompt.type === 'chooseFromZone';
  const handPickOnly = isZone && cards.length === 0 && !!prompt.allowHandPick;

  return (
    <div className="sg-panel sg-panel--choose">
      <div className="sg-panel__title">
        {prompt.title ?? (isZone ? '🎯 选择一张牌' : '🌾 五谷丰登:选择一张获得的牌')}
      </div>
      <div className="sg-panel__hint">
        {prompt.message}
      </div>
      {/* F045 choose-card 位 bar(B2 矩阵单源:仅本站点所有者窗型渲染) */}
      {countdownBarSite(prompt) === 'choose-card' && countdown && (
        <CountdownBar leftMs={countdown.leftMs} totalMs={prompt.remainingMs ?? 0} />
      )}
      <div className={`sg-panel__row${isZone && prompt.allowHandPick ? ' sg-panel__row--gap-sm' : ''}`}>
        {cards.map((card) => (
          <div
            key={card.id}
            className="sg-pick-card"
            onClick={() => onChoose(card.id)}
            title={card.zone === 'equipment' ? '装备区' : card.zone === 'judge' ? '判定区' : '点击选择'}
          >
            {isZone && card.zone && (
              <div className="sg-pick-card__zone">
                {card.zone === 'equipment' ? '装备区' : '判定区'}
              </div>
            )}
            <div className={`sg-pick-card__suit${isRedSuit(card.suit) ? ' sg-pick-card__suit--red' : ''}`}>
              {SUIT_SYMBOLS[card.suit] ?? '?'}{card.number}
            </div>
            <div className="sg-pick-card__name">{card.name}</div>
          </div>
        ))}
      </div>
      {handPickOnly && (
        <div className="sg-panel__note">
          目标没有可见牌（装备区/判定区为空），只能随机抽一张手牌
        </div>
      )}
      {isZone && prompt.allowHandPick && (
        <button
          className="sg-panel-btn"
          onClick={() => onChoose(HAND_RANDOM_PICK)}
          title="手牌不可见,官方规则=随机抽一张"
        >
          🎲 随机手牌
        </button>
      )}
    </div>
  );
};
