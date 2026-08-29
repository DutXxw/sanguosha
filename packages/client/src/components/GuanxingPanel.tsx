import React, { useMemo, useState } from 'react';
import type { GamePrompt } from '../socketClient';

/**
 * F001 #9 观星(viewTopRearrange)交互面板。
 * 交互口径(v1):prompt.cards 最顶在前;点击牌在 顶部/底部 两组间切换归属,
 * 组内顺序=点击进入该组的先后序(可表达"任意顺序放回"官方语义,拖拽重排留待后续)。
 * 划分合法性权威校验在引擎(非法响应零副作用回落),UI 层不做重复校验。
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
const SUIT_COLORS: Record<string, string> = {
  spade: '#222',
  club: '#222',
  heart: '#c0392b',
  diamond: '#c0392b',
};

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
        onClick={() => toggle(cardId)}
        style={{
          minWidth: '64px',
          padding: '8px 6px',
          borderRadius: '6px',
          border: `2px solid ${isTop ? '#27ae60' : '#999'}`,
          background: isTop ? '#eafaf1' : '#fff',
          textAlign: 'center',
          cursor: 'pointer',
          userSelect: 'none',
        }}
        title={isTop ? '点击移到牌堆底' : '点击移到牌堆顶'}
      >
        <div style={{ fontSize: '11px', color: '#888' }}>{posLabel}</div>
        <div style={{ fontSize: '18px', color: SUIT_COLORS[card.suit] ?? '#222' }}>
          {SUIT_SYMBOLS[card.suit] ?? '?'}{card.number}
        </div>
        <div style={{ fontSize: '13px', fontWeight: 'bold' }}>{card.name}</div>
      </div>
    );
  };

  return (
    <div
      style={{
        background: '#eef4ff',
        border: '1px solid #4a90d9',
        borderRadius: '8px',
        padding: '12px',
        marginBottom: '16px',
      }}
    >
      <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
        🌟 观星(观看牌堆顶 {prompt.count ?? cards.length} 张,最顶在最左)
      </div>
      <div style={{ fontSize: '12px', color: '#456', marginBottom: '8px' }}>
        点击牌在 顶部/底部 间切换;顶组按点击先后排序(先被判定/摸到),底组保持牌面原序。绿框=放回牌堆顶。
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
        {cards.map((c) => renderCard(c.id))}
      </div>
      <div style={{ fontSize: '12px', color: '#456', marginBottom: '10px' }}>
        顶组({topIds.length}): {topIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
        <span style={{ margin: '0 8px' }}>|</span>
        底组({bottomIds.length}): {bottomIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={() => onSubmit(topIds, bottomIds)}
          style={{
            padding: '6px 16px',
            borderRadius: '6px',
            border: '1px solid #27ae60',
            background: '#27ae60',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          确认观星
        </button>
        <button
          onClick={onSkip}
          style={{
            padding: '6px 16px',
            borderRadius: '6px',
            border: '1px solid #999',
            background: '#fff',
            cursor: 'pointer',
          }}
        >
          不发动
        </button>
      </div>
    </div>
  );
};
