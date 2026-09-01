import React, { useMemo, useState } from 'react';
import type { GamePrompt } from '../socketClient';

/**
 * F001 #9 观星(viewTopRearrange)交互面板。
 * 交互口径(v1):prompt.cards 最顶在前;点击牌在 顶部/底部 两组间切换归属,
 * 组内顺序=点击进入该组的先后序(可表达"任意顺序放回"官方语义,拖拽重排留待后续)。
 * 划分合法性权威校验在引擎(非法响应零副作用回落),UI 层不做重复校验。
 * 批③:内联样式迁往 styles/game.css(sg-panel/sg-pick-card,与选牌窗共用小卡类)。
 */

interface GuanxingPanelProps {
  prompt: GamePrompt;
  onSubmit: (topIds: string[], bottomIds: string[]) => void;
  onSkip: () => void;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

const isRedSuit = (suit: string) => suit === 'heart' || suit === 'diamond';

export const GuanxingPanel: React.FC<GuanxingPanelProps> = ({ prompt, onSubmit, onSkip }) => {
  const cards = useMemo(() => prompt.cards ?? [], [prompt]);
  // 每张牌归属:'top' | 'bottom'(默认全落底=最小操作语义);组内顺序用点击序数组维护
  const [assign, setAssign] = useState<Record<string, 'top' | 'bottom'>>(() =>
    Object.fromEntries(cards.map((c) => [c.id, 'bottom' as const])),
  );
  const [topOrder, setTopOrder] = useState<string[]>([]);

  if (cards.length === 0) return null;

  const toggle = (id: string) => {
    const isTop = assign[id] === 'top';
    setAssign((prev) => ({ ...prev, [id]: isTop ? 'bottom' : 'top' }));
    setTopOrder((order) => (isTop ? order.filter((x) => x !== id) : [...order, id]));
  };

  const topIds = topOrder;
  const bottomIds = cards.filter((c) => assign[c.id] !== 'top').map((c) => c.id);

  const renderCard = (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return null;
    const isTop = assign[cardId] === 'top';
    const posLabel = isTop ? `顶${topOrder.indexOf(cardId) + 1}` : `底${bottomIds.indexOf(cardId) + 1}`;
    return (
      <div
        key={cardId}
        className={`sg-pick-card${isTop ? ' sg-pick-card--top' : ''}`}
        onClick={() => toggle(cardId)}
        title={isTop ? '点击移到牌堆底' : '点击移到牌堆顶'}
      >
        <div className="sg-pick-card__pos">{posLabel}</div>
        <div className={`sg-pick-card__suit${isRedSuit(card.suit) ? ' sg-pick-card__suit--red' : ''}`}>
          {SUIT_SYMBOLS[card.suit] ?? '?'}{card.number}
        </div>
        <div className="sg-pick-card__name">{card.name}</div>
      </div>
    );
  };

  return (
    <div className="sg-panel sg-panel--guanxing">
      <div className="sg-panel__title">
        🌟 观星(观看牌堆顶 {prompt.count ?? cards.length} 张,最顶在最左)
      </div>
      <div className="sg-panel__hint">
        点击牌在 顶部/底部 间切换;顶组按点击先后排序(先被判定/摸到),底组保持牌面原序。绿框=放回牌堆顶。
      </div>
      <div className="sg-panel__row sg-panel__row--gap-md">
        {cards.map((c) => renderCard(c.id))}
      </div>
      <div className="sg-panel__summary">
        顶组({topIds.length}): {topIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
        <span className="sg-panel__summary-sep">|</span>
        底组({bottomIds.length}): {bottomIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
      </div>
      <div className="sg-panel__actions">
        <button
          className="sg-panel-btn sg-panel-btn--confirm"
          onClick={() => onSubmit(topIds, bottomIds)}
        >
          确认观星
        </button>
        <button className="sg-panel-btn" onClick={onSkip}>
          不发动
        </button>
      </div>
    </div>
  );
};
