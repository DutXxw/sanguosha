import React from 'react';
import { Card, transformOptionOf } from './Card';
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
  /** F029 批2a: 出牌阶段转化语境批注(cardId→asName,App 层 playPhaseTransformHints
   *  聚合下行)——与响应窗 transformOptions 通道门控互斥,双源并存时响应窗优先 */
  transformableHints?: Record<string, string>;
  /** F032 批6: 出牌阶段不可直出置灰(cardId[],App 层从 myState.playableCardIds
   *  补集派生,引擎权威面单源)——advisory affordance 可点击,与 transform 批注正交并存 */
  unplayableCardIds?: string[];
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
  transformableHints,
  unplayableCardIds,
  disabled,
  currentPrompt,
}) => {
  const filterCard = currentPrompt?.cardFilter;

  return (
    <div className="sg-hand">
      {cards.map((card) => {
        // F032 批2:转化素材 affordance(「当X」批注)——transformOptionOf 单源判定,
        // 真名牌/无选项窗返回 undefined 零污染
        const opt = transformOptionOf(card, currentPrompt ?? undefined);
        return (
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
            transformHint={opt ? `当${opt.asName}` : transformableHints?.[card.id] ? `当${transformableHints[card.id]}` : undefined}
            unplayable={unplayableCardIds?.includes(card.id) ?? false}
          />
        );
      })}
    </div>
  );
};
