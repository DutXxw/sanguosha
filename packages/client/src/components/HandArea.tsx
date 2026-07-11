import React from 'react';
import { Card } from './Card';
import { Card as CardType, GamePrompt } from '../socketClient';

interface HandAreaProps {
  cards: CardType[];
  onCardClick?: (cardId: string) => void;
  selectedCardId?: string | null;
  disabled?: boolean;
  currentPrompt?: GamePrompt | null;
}

export const HandArea: React.FC<HandAreaProps> = ({
  cards,
  onCardClick,
  selectedCardId,
  disabled,
  currentPrompt,
}) => {
  const filterCard = currentPrompt?.cardFilter;

  return (
    <div
      style={{
        display: 'flex',
        gap: '8px',
        padding: '8px',
        background: 'rgba(255, 255, 255, 0.9)',
        borderRadius: '8px',
        flexWrap: 'wrap',
        maxWidth: '500px',
      }}
    >
      {cards.map((card) => (
        <Card
          key={card.id}
          card={card}
          selected={selectedCardId === card.id}
          disabled={disabled}
          onClick={() => onCardClick?.(card.id)}
          filterCard={filterCard}
          currentPromptType={currentPrompt?.type}
        />
      ))}
    </div>
  );
};
