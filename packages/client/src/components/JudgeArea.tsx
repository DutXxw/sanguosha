import React from 'react';
import { Card } from './Card';
import { Card as CardType } from '../socketClient';

interface JudgeAreaProps {
  cards: CardType[];
}

export const JudgeArea: React.FC<JudgeAreaProps> = ({ cards }) => {
  return (
    <div
      style={{
        display: 'flex',
        gap: '4px',
        padding: '4px',
        background: 'rgba(255, 255, 255, 0.7)',
        borderRadius: '4px',
        minHeight: '100px',
        alignItems: 'center',
      }}
    >
      {cards.length === 0 ? (
        <div style={{ color: '#999', fontSize: '12px' }}>判定区（空）</div>
      ) : (
        cards.map((card) => (
          <Card key={card.id} card={card} disabled />
        ))
      )}
    </div>
  );
};
