import React from 'react';
import { Card as CardType } from '../socketClient';

interface CardProps {
  card: CardType;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  isBack?: boolean;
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

export const Card: React.FC<CardProps> = ({ card, onClick, selected, disabled, isBack }) => {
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
        border: selected ? '2px solid #f39c12' : '1px solid #ddd',
        borderRadius: '4px',
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
        padding: '4px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        boxSizing: 'border-box',
      }}
      onClick={disabled ? undefined : onClick}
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
