import React from 'react';
import { Card as CardType } from '../socketClient';

interface CardProps {
  card: CardType;
  onClick?: () => void;
  selected?: boolean;
  /** F001 #6: 丈八蛇矛当杀模式下的素材卡(紫色虚线高亮) */
  material?: boolean;
  /** operator bug④: 技能 cost 弃牌多选已选卡(蓝色虚线高亮,如制衡) */
  skillCost?: boolean;
  disabled?: boolean;
  isBack?: boolean;
  filterCard?: { types?: string[]; suits?: string[] };
  currentPromptType?: string;
}

const SUIT_SYMBOLS = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

const SUIT_COLORS = {
  spade: '#1a1a1a',
  heart: '#e74c3c',
  club: '#1a1a1a',
  diamond: '#e74c3c',
};

const CARD_NAME_ALIASES: Record<string, string> = {
  slash: '杀',
  dodge: '闪',
  peach: '桃',
  nullify: '无懈可击', // operator 实测:无懈询问窗(types:nullify)原全灰选不中
  Equip: 'equip',
  Trick: 'trick',
  Basic: 'basic',
};

export const isCardAllowed = (
  card: CardType,
  filterCard?: { types?: string[]; suits?: string[] }
): boolean => {
  if (!filterCard) return true;
  // 'all' 通配(贯石斧强制命中/鬼才替换窗):types 维度放行,suits 轴仍独立生效
  if (filterCard.types && filterCard.types.length > 0 && !filterCard.types.includes('all')) {
    const matched = filterCard.types.some(
      (t) => card.type === t || card.name === t || card.name === CARD_NAME_ALIASES[t]
    );
    if (!matched) return false;
  }
  if (filterCard.suits && filterCard.suits.length > 0) {
    if (!filterCard.suits.includes(card.suit)) return false;
  }
  return true;
};

export const Card: React.FC<CardProps> = ({
  card,
  onClick,
  selected,
  material,
  skillCost,
  disabled,
  isBack,
  filterCard,
}) => {
  const allowed = isCardAllowed(card, filterCard);
  const greyed = filterCard && !allowed;

  if (isBack || card.name === 'card_back') {
    return (
      <div
        style={{
          width: '60px',
          height: '90px',
          border: '1px solid #ddd',
          borderRadius: '4px',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: '24px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
        }}
        onClick={disabled ? undefined : onClick}
      >
        ?
      </div>
    );
  }

  const suitSymbol = SUIT_SYMBOLS[card.suit];
  const suitColor = SUIT_COLORS[card.suit];

  return (
    <div
      style={{
        width: '60px',
        height: '90px',
        border: material
          ? '2px dashed #8e44ad'
          : skillCost
            ? '2px dashed #2471a3'
            : selected
              ? '2px solid #f39c12'
              : '1px solid #ddd',
        borderRadius: '4px',
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
        padding: '4px',
        cursor: disabled || greyed ? 'not-allowed' : 'pointer',
        opacity: disabled || greyed ? 0.4 : 1,
        boxSizing: 'border-box',
      }}
      onClick={disabled || greyed ? undefined : onClick}
    >
      <div style={{ fontSize: '12px', color: suitColor, fontWeight: 'bold' }}>
        {suitSymbol} {card.number}
      </div>
      <div style={{ fontSize: '10px', marginTop: 'auto', wordBreak: 'break-all' }}>
        {card.name}
      </div>
      <div style={{ fontSize: '8px', color: '#999', marginTop: '2px' }}>
        {card.type}
      </div>
    </div>
  );
};
