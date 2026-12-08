import React from 'react';
import { Card, transformOptionOf, type TransformPromptView } from './Card';
import { Card as CardType } from '../socketClient';

interface EquipAreaProps {
  equip?: CardType[];
  /** operator 6连:技能 cost 选牌模式(制衡官方含装备区)下装备牌可点选 */
  onCardClick?: (cardId: string) => void;
  /** operator bug④:技能 cost 弃牌多选已选卡(蓝色虚线高亮) */
  skillCostCardIds?: string[];
  /** F032 批4:响应窗转化素材 affordance(急救红装当桃)——transformOptions zones 轴
   *  消费,zones 含 equip 的选项才给装备牌挂「当X」批注(防误导:引擎拒的面不挂) */
  respondPrompt?: TransformPromptView | null;
  /** F055:出牌阶段转化批注(cardId→asName,App playPhaseTransformHints zone='equip'
   *  聚合下行)——与 respondPrompt 响应窗通道正交并存(出牌阶段无 prompt 时生效) */
  transformHints?: Record<string, string>;
  /** F032 批4:选中态(与手牌选区同态,装备素材选中高亮) */
  selectedCardId?: string | null;
}

export const EquipArea: React.FC<EquipAreaProps> = ({
  equip,
  onCardClick,
  skillCostCardIds,
  respondPrompt,
  transformHints,
  selectedCardId,
}) => {
  return (
    <div className="sg-zone">
      {!equip || equip.length === 0 ? (
        <div className="sg-zone--empty-label">装备区（空）</div>
      ) : (
        equip.map((card) => {
          // F032 批4:zones 轴素材判定(zone='equip')——缺省 hand-only 技(武圣/龙胆)
          // 装备牌零批注;无 respondPrompt(skillCost 模式/出牌阶段)恒 undefined 零污染
          const opt = respondPrompt ? transformOptionOf(card, respondPrompt, 'equip') : undefined;
          return (
            <Card
              key={card.id}
              card={card}
              selected={selectedCardId === card.id}
              disabled={!onCardClick}
              skillCost={skillCostCardIds?.includes(card.id) ?? false}
              onClick={onCardClick ? () => onCardClick(card.id) : undefined}
              transformHint={
                opt
                  ? `当${opt.asName}`
                  : transformHints?.[card.id]
                    ? `当${transformHints[card.id]}`
                    : undefined
              }
            />
          );
        })
      )}
    </div>
  );
};
