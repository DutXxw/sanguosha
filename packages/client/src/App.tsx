import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GameBoard } from './components/GameBoard';
import { useGameStore, PlayerState } from './gameStore';
import { SocketClient, GameState, GamePrompt, Card as CardType } from './socketClient';

function App() {
  const [socketClient, setSocketClient] = useState<SocketClient | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [name, setName] = useState<string>(`玩家${Math.floor(Math.random() * 1000)}`);
  const [roomId, setRoomId] = useState<string>('');
  const [connected, setConnected] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const playerIdRef = useRef<string>('');

  const setPlayers = useGameStore((state) => state.setPlayers);
  const setPhase = useGameStore((state) => state.setPhase);
  const setCurrentPlayerId = useGameStore((state) => state.setCurrentPlayerId);
  const setPendingPrompt = useGameStore((state) => state.setPendingPrompt);
  const setError = useGameStore((state) => state.setError);

  useEffect(() => {
    if (!socketClient) return;

    const socket = socketClient.getSocket();
    if (!socket) return;

    const handleGameState = (state: GameState) => {
      const players: PlayerState[] = state.players.map((p) => ({
        id: p.id || p.playerId,
        name: p.name,
        heroId: p.heroId,
        faction: p.faction,
        hp: p.hp,
        maxHp: p.maxHp,
        hand: p.hand as CardType[],
        equip: p.equip as CardType[] | undefined,
        judgeCards: p.judgeCards as CardType[],
        isCurrentPlayer: (p.id || p.playerId) === state.currentPlayerId,
      }));
      setPlayers(players);
      if (state.phase) setPhase(state.phase);
      if (state.currentPlayerId) setCurrentPlayerId(state.currentPlayerId);
    };

    const handlePhaseStart = (data: { phase: string }) => {
      if (data.phase) setPhase(data.phase);
    };

    const handlePrompt = (prompt: GamePrompt) => {
      setPendingPrompt(prompt);
    };

    const handleError = (error: { error: string; message: string }) => {
      setError(error.message);
    };

    const handleGameOver = () => {
      setPendingPrompt(null);
    };

    socket.on('game:state', handleGameState);
    socket.on('game:phaseStart', handlePhaseStart);
    socket.on('game:prompt', handlePrompt);
    socket.on('game:error', handleError);
    socket.on('game:over', handleGameOver);

    return () => {
      socket.removeAllListeners();
    };
  }, [socketClient, setPlayers, setPhase, setCurrentPlayerId, setPendingPrompt, setError]);

  const handleConnect = useCallback(() => {
    if (!roomId || !name) return;
    const client = new SocketClient(roomId, name, 'http://localhost:3001', (assignedId) => {
      playerIdRef.current = assignedId;
      setPlayerId(assignedId);
    });
    setSocketClient(client);
    setConnected(true);
  }, [roomId, name]);

  const handleCardClick = useCallback((cardId: string) => {
    setSelectedCardId(cardId);
  }, []);

  const handlePlayCard = useCallback(() => {
    if (!socketClient || !selectedCardId) return;
    socketClient.emit({
      type: 'playCard',
      cardId: selectedCardId,
      targetIds: [],
    });
    setSelectedCardId(null);
  }, [socketClient, selectedCardId]);

  const handlePass = useCallback(() => {
    if (!socketClient) return;
    socketClient.emit({ type: 'pass' });
    setPendingPrompt(null);
  }, [socketClient, setPendingPrompt]);

  const handleReady = useCallback(() => {
    socketClient?.setReady(true);
  }, [socketClient]);

  const handleDiscard = useCallback(() => {
    if (!socketClient || !selectedCardId) return;
    socketClient.emit({
      type: 'discard',
      cardIds: [selectedCardId],
    });
    setSelectedCardId(null);
  }, [socketClient, selectedCardId]);

  if (!connected) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem', fontFamily: 'sans-serif' }}>
        <h1>三国杀 Online</h1>
        <p>规则引擎优先 · 数据驱动 · 自定义武将</p>
        <div style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
          <div>
            <label style={{ marginRight: '8px' }}>昵称:</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ padding: '4px 8px' }}
            />
          </div>
          <div>
            <label style={{ marginRight: '8px' }}>房间号:</label>
            <input
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="输入房间号"
              style={{ padding: '4px 8px' }}
            />
          </div>
          <button
            onClick={handleConnect}
            disabled={!roomId || !name}
            style={{
              padding: '8px 24px',
              fontSize: '16px',
              cursor: roomId && name ? 'pointer' : 'not-allowed',
            }}
          >
            进入房间
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', gap: '8px', padding: '8px', background: '#fff', borderBottom: '1px solid #ddd' }}>
        <button onClick={handleReady}>准备</button>
        <button onClick={handlePlayCard} disabled={!selectedCardId}>
          出牌
        </button>
        <button onClick={handleDiscard} disabled={!selectedCardId}>
          弃牌
        </button>
        <button onClick={handlePass}>跳过</button>
        <span style={{ marginLeft: 'auto', fontSize: '14px', color: '#666' }}>
          房间: {roomId} | 玩家: {playerId || '...'}
        </span>
      </div>
      <GameBoard
        currentPlayerId={playerId}
        onCardClick={handleCardClick}
        selectedCardId={selectedCardId}
      />
    </div>
  );
}

export default App;
