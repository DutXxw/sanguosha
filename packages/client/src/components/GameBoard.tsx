import React from 'react';
import { PlayerSeat } from './PlayerSeat';
import { useGameStore, PlayerState } from '../gameStore';
import { Card as CardType } from '../socketClient';

interface GameBoardProps {
  currentPlayerId: string;
  onCardClick?: (cardId: string) => void;
  selectedCardId?: string | null;
  onPlayerSelect?: (playerId: string) => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  currentPlayerId,
  onCardClick,
  selectedCardId,
  onPlayerSelect,
}) => {
  const players = useGameStore((state) => state.players);
  const phase = useGameStore((state) => state.phase);
  const pendingPrompt = useGameStore((state) => state.pendingPrompt);

  const playersWithCurrent = players.map((p) => ({
    ...p,
    isCurrentPlayer: p.id === currentPlayerId,
  }));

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

      {pendingPrompt && (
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
            {pendingPrompt.message}
          </div>
          <div style={{ fontSize: '12px', color: '#856404' }}>
            类型: {pendingPrompt.type}
            {pendingPrompt.cardFilter && (
              <span> | 筛选: {JSON.stringify(pendingPrompt.cardFilter)}</span>
            )}
          </div>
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
            isSelf={player.id === currentPlayerId}
            onCardClick={onCardClick}
            selectedCardId={selectedCardId}
            onClick={() => onPlayerSelect?.(player.id)}
          />
        ))}
      </div>
    </div>
  );
};
