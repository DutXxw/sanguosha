import React from 'react';
import { Card } from './Card';
import { Card as CardType, GamePrompt } from '../socketClient';

interface HandAreaProps {
  cards: CardType[];
  onCardClick?: (cardId: string) => void;
  selectedCardId?: string | null;
  /** F001 #6: 蛇矛当杀模式素材卡 ID 列表(紫色虚线高亮) */
  materialCardIds?: string[];
  /** operator bug④: 技能 cost 弃牌多选已选卡 ID 列表(蓝色虚线高亮,如制衡) */
  skillCostCardIds?: string[];
  disabled?: boolean;
  currentPrompt?: GamePrompt | null;
}

export const HandArea: React.FC<HandAreaProps> = ({
  cards,
  onCardClick,
  selectedCardId,
  materialCardIds,
  skillCostCardIds,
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
          material={materialCardIds?.includes(card.id) ?? false}
          skillCost={skillCostCardIds?.includes(card.id) ?? false}
          disabled={disabled}
          onClick={() => onCardClick?.(card.id)}
          filterCard={filterCard}
          currentPromptType={currentPrompt?.type}
        />
      ))}
    </div>
  );
};
