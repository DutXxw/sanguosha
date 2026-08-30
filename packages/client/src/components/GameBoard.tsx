import React from 'react';
import { PlayerSeat } from './PlayerSeat';
import { useGameStore, PlayerState, maskOpponentHand } from '../gameStore';
import { GamePrompt } from '../socketClient';

interface GameBoardProps {
  onCardClick?: (cardId: string) => void;
  onPlayerSelect?: (playerId: string) => void;
  /** operator 6连:装备牌点选(制衡官方含装备区),App 层按座位过滤仅自己生效 */
  onEquipClick?: (playerId: string, cardId: string) => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  onCardClick,
  onPlayerSelect,
  onEquipClick,
}) => {
  const players = useGameStore((state) => state.players);
  const phase = useGameStore((state) => state.phase);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const myPlayerId = useGameStore((state) => state.myPlayerId);
  const promptQueue = useGameStore((state) => state.promptQueue);
  const selectedCardId = useGameStore((state) => state.selectedCardId);
  const selectedPlayerIds = useGameStore((state) => state.selectedPlayerIds);
  const materialCardIds = useGameStore((state) => state.materialCardIds);
  // operator bug④: 技能 cost 弃牌多选(透传手牌高亮)
  const skillCostCardIds = useGameStore((state) => state.skillCostCardIds);

  const maskedPlayers = maskOpponentHand(players, myPlayerId);
  const playersWithCurrent = maskedPlayers.map((p) => ({
    ...p,
    isCurrentPlayer: p.id === currentPlayerId,
  }));

  const currentPrompt: GamePrompt | null = promptQueue[0] || null;
  const needsTarget = currentPrompt?.type === 'chooseTarget' ||
    (currentPrompt?.minTargets && currentPrompt.minTargets > 0);
  // F001 #9:观星窗由 GuanxingPanel 专用渲染(App 层挂载),此处隐藏默认 prompt 条避免重复
  // operator 6连:选牌窗同款由 ChooseCardPanel 专用渲染
  const showDefaultPrompt = !!currentPrompt &&
    currentPrompt.type !== 'viewTopRearrange' &&
    currentPrompt.type !== 'chooseFromRevealed' &&
    currentPrompt.type !== 'chooseFromZone';

  return (
    <div style={{ padding: '16px', background: '#f5f5f5', minHeight: '100vh' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px',
          padding: '8px',
          background: '#fff',
          borderRadius: '8px',
        }}
      >
        <h2 style={{ margin: 0 }}>三国杀 Online</h2>
        <div style={{ fontSize: '14px', color: '#666' }}>当前阶段: {phase}</div>
      </div>

      {showDefaultPrompt && (
        <div
          style={{
            background: '#fff3cd',
            border: '1px solid #ffc107',
            borderRadius: '8px',
            padding: '12px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>
            {currentPrompt.message}
            {promptQueue.length > 1 && (
              <span style={{ fontSize: '12px', color: '#856404', marginLeft: '8px' }}>
                (队列: {promptQueue.length})
              </span>
            )}
          </div>
          <div style={{ fontSize: '12px', color: '#856404' }}>
            类型: {currentPrompt.type}
            {currentPrompt.cardFilter && (
              <span> | 筛选: {JSON.stringify(currentPrompt.cardFilter)}</span>
            )}
            {needsTarget && (
              <span> | 需要选择 {currentPrompt.minTargets}-{currentPrompt.maxTargets} 个目标</span>
            )}
          </div>
          {(needsTarget || selectedPlayerIds.length > 0) && (
            <div style={{ fontSize: '12px', color: '#155724', marginTop: '4px' }}>
              {selectedPlayerIds.length > 0 ? `已选目标: ${selectedPlayerIds.join(', ')}` : '点击玩家头像选择目标'}
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '16px',
        }}
      >
        {playersWithCurrent.map((player) => (
          <PlayerSeat
            key={player.id}
            player={player as PlayerState}
            isSelf={player.id === myPlayerId}
            onCardClick={onCardClick}
            selectedCardId={selectedCardId}
            targeted={selectedPlayerIds.includes(player.id)}
            materialCardIds={materialCardIds}
            skillCostCardIds={skillCostCardIds}
            onEquipClick={onEquipClick ? (cardId) => onEquipClick(player.id, cardId) : undefined}
            currentPrompt={currentPrompt}
            disconnected={(player as any).disconnected}
            onClick={() => onPlayerSelect?.(player.id)}
          />
        ))}
      </div>
    </div>
  );
};
