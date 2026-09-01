import React from 'react';
import { Card } from './Card';
import { Card as CardType } from '../socketClient';

interface JudgeAreaProps {
  cards: CardType[];
}

export const JudgeArea: React.FC<JudgeAreaProps> = ({ cards }) => {
  return (
    <div className="sg-zone">
      {cards.length === 0 ? (
        <div className="sg-zone--empty-label">判定区（空）</div>
      ) : (
        cards.map((card) => (
          <Card key={card.id} card={card} disabled />
        ))
      )}
    </div>
  );
};
