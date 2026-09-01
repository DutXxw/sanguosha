import React from 'react';
import { Card } from './Card';
import { Card as CardType } from '../socketClient';

interface EquipAreaProps {
  equip?: CardType[];
  /** operator 6连:技能 cost 选牌模式(制衡官方含装备区)下装备牌可点选 */
  onCardClick?: (cardId: string) => void;
  /** operator bug④:技能 cost 弃牌多选已选卡(蓝色虚线高亮) */
  skillCostCardIds?: string[];
}

export const EquipArea: React.FC<EquipAreaProps> = ({ equip, onCardClick, skillCostCardIds }) => {
  return (
    <div className="sg-zone">
      {!equip || equip.length === 0 ? (
        <div className="sg-zone--empty-label">装备区（空）</div>
      ) : (
        equip.map((card) => (
          <Card
            key={card.id}
            card={card}
            disabled={!onCardClick}
            skillCost={skillCostCardIds?.includes(card.id) ?? false}
            onClick={onCardClick ? () => onCardClick(card.id) : undefined}
          />
        ))
      )}
    </div>
  );
};
