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

  return (
    <div
      style={{
        border: targeted ? '3px solid #27ae60' : player.isCurrentPlayer ? '2px solid #f39c12' : '1px solid #ddd',
        borderRadius: '8px',
        padding: '12px',
        background: disconnected
          ? 'rgba(200, 200, 200, 0.5)'
          : targeted
            ? 'rgba(39, 174, 96, 0.12)'
            : isSelf
              ? 'rgba(255, 255, 255, 0.95)'
              : 'rgba(255, 255, 255, 0.85)',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.2s',
        opacity: disconnected ? 0.6 : 1,
      }}
      onClick={onClick}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: factionColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontWeight: 'bold',
              fontSize: '12px',
            }}
          >
            {player.faction.charAt(0).toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{player.name}</div>
            <div style={{ fontSize: '12px', color: '#666' }}>{HERO_NAMES[player.heroId] ?? player.heroId}</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '16px', fontWeight: 'bold' }}>
            HP: {player.hp}/{player.maxHp}
          </div>
          {disconnected && (
            <div style={{ fontSize: '12px', color: '#e74c3c', fontWeight: 'bold' }}>断线</div>
          )}
          {player.isCurrentPlayer && !disconnected && (
            <div style={{ fontSize: '12px', color: '#f39c12', fontWeight: 'bold' }}>当前回合</div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
        <div style={{ flex: '1' }}>
          <div style={{ fontSize: '10px', color: '#999', marginBottom: '4px' }}>装备</div>
          <EquipArea
            equip={player.equip}
            onCardClick={isSelf && onEquipClick ? onEquipClick : undefined}
            skillCostCardIds={skillCostCardIds}
          />
        </div>
        <div style={{ flex: '1' }}>
          <div style={{ fontSize: '10px', color: '#999', marginBottom: '4px' }}>判定</div>
          <JudgeArea cards={player.judgeCards} />
        </div>
      </div>

      <div>
        <div style={{ fontSize: '10px', color: '#999', marginBottom: '4px' }}>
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
          <div
            style={{
              display: 'flex',
              gap: '4px',
              padding: '8px',
              background: 'rgba(255, 255, 255, 0.7)',
              borderRadius: '4px',
              minHeight: '100px',
              alignItems: 'center',
            }}
          >
            {Array.from({ length: player.handCount ?? 0 }).map((_, i) => (
              <div
                key={i}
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
                }}
              >
                ?
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};