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
  /** F012 批B: 弃牌阶段多选已选卡 ID 列表(OQ2:复用 selected 同款高亮) */
  discardCardIds?: string[];
  disabled?: boolean;
  currentPrompt?: GamePrompt | null;
}

export const HandArea: React.FC<HandAreaProps> = ({
  cards,
  onCardClick,
  selectedCardId,
  materialCardIds,
  skillCostCardIds,
  discardCardIds,
  disabled,
  currentPrompt,
}) => {
  const filterCard = currentPrompt?.cardFilter;

  return (
    <div className="sg-hand">
      {cards.map((card) => (
        <Card
          key={card.id}
          card={card}
          selected={selectedCardId === card.id || (discardCardIds?.includes(card.id) ?? false)}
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
