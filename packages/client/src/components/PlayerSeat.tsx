import React from 'react';
import { HandArea } from './HandArea';
import { JudgeArea } from './JudgeArea';
import { EquipArea } from './EquipArea';
import { PlayerState } from '../gameStore';
import { GamePrompt } from '../socketClient';

interface PlayerSeatProps {
  player: PlayerState;
  isSelf: boolean;
  onCardClick?: (cardId: string) => void;
  selectedCardId?: string | null;
  /** F001 #6: 该座位被选为出牌目标(绿色高亮) */
  targeted?: boolean;
  /** F001 #6: 蛇矛当杀模式素材卡 ID(透传 HandArea 高亮) */
  materialCardIds?: string[];
  /** operator bug④: 技能 cost 弃牌多选已选卡 ID(透传 HandArea 高亮) */
  skillCostCardIds?: string[];
  /** operator 6连:装备牌点选(制衡官方含装备区,仅自己座位生效) */
  onEquipClick?: (cardId: string) => void;
  disabled?: boolean;
  onClick?: () => void;
  currentPrompt?: GamePrompt | null;
  disconnected?: boolean;
}

const FACTION_COLORS: Record<string, string> = {
  wei: '#3498db',
  shu: '#e74c3c',
  wu: '#2ecc71',
  qun: '#95a5a6',
  god: '#f1c40f',
};

const HERO_NAMES: Record<string, string> = {
  liubei: '刘备', caocao: '曹操', sunquan: '孙权', zhangjiao: '张角', huatuo: '华佗',
  guanyu: '关羽', zhangfei: '张飞', zhaoyun: '赵云', zhugeliang: '诸葛亮', huangzhong: '黄忠',
  simayi: '司马懿', xiahoudun: '夏侯惇', guojia: '郭嘉', zhouyu: '周瑜', lusu: '鲁肃',
  ganning: '甘宁', lvbu: '吕布', diaochan: '貂蝉',
};

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  isSelf,
  onCardClick,
  selectedCardId,
  targeted,
  materialCardIds,
  skillCostCardIds,
  onEquipClick,
  disabled,
  onClick,
  currentPrompt,
  disconnected,
}) => {
  const factionColor = FACTION_COLORS[player.faction] || '#999';

  // 批①样式层迁移:状态走语义类(is-*),表现收敛到 styles/game.css;
  // 势力色是动态值,avatar 背景保留内联
  const seatClasses = [
    'sg-seat',
    targeted ? 'sg-seat--targeted' : player.isCurrentPlayer ? 'sg-seat--current' : '',
    onClick ? 'sg-seat--clickable' : '',
    disconnected ? 'sg-seat--disconnected' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={seatClasses} onClick={onClick}>
      <div className="sg-seat__header">
        <div className="sg-seat__identity">
          <div className="sg-seat__avatar" style={{ background: factionColor }}>
            {player.faction.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="sg-seat__name">{player.name}</div>
            <div className="sg-seat__hero">{HERO_NAMES[player.heroId] ?? player.heroId}</div>
          </div>
        </div>
        <div className="sg-seat__status">
          <div className="sg-seat__hp">
            HP: {player.hp}/{player.maxHp}
          </div>
          {disconnected && (
            <div className="sg-seat__badge sg-seat__badge--disconnected">断线</div>
          )}
          {player.isCurrentPlayer && !disconnected && (
            <div className="sg-seat__badge sg-seat__badge--current">当前回合</div>
          )}
        </div>
      </div>

      <div className="sg-seat__zones">
        <div className="sg-seat__zone-col">
          <div className="sg-seat__zone-label">装备</div>
          <EquipArea
            equip={player.equip}
            onCardClick={isSelf && onEquipClick ? onEquipClick : undefined}
            skillCostCardIds={skillCostCardIds}
          />
        </div>
        <div className="sg-seat__zone-col">
          <div className="sg-seat__zone-label">判定</div>
          <JudgeArea cards={player.judgeCards} />
        </div>
      </div>

      <div>
        <div className="sg-seat__zone-label">
          手牌 ({player.handCount ?? player.hand.length})
        </div>
        {isSelf ? (
          <HandArea
            cards={player.hand}
            onCardClick={onCardClick}
            selectedCardId={selectedCardId}
            materialCardIds={materialCardIds}
            skillCostCardIds={skillCostCardIds}
            disabled={disabled}
            currentPrompt={currentPrompt}
          />
        ) : (
          <div className="sg-zone">
            {Array.from({ length: player.handCount ?? 0 }).map((_, i) => (
              <div key={i} className="sg-card sg-card-back">
                ?
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};