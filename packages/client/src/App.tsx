import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GameBoard } from './components/GameBoard';
import { GuanxingPanel } from './components/GuanxingPanel';
import { ChooseCardPanel } from './components/ChooseCardPanel';
import { HeroEditor } from './components/HeroEditor';
import { GameLog } from './components/GameLog';
import { useGameStore, PlayerState } from './gameStore';
import { SocketClient, GameState, GamePrompt, Card as CardType } from './socketClient';
import { MatchClient } from './matchClient';
import { API_BASE } from './apiBase';
import { canTargetSelf } from './targeting';
import { getSkillTargetSpec, applySkillTargetPick, resolveSkillCostCount } from './skillTargeting';

type GameMode = 'menu' | 'online' | 'offline' | 'editor';

interface RoomSummary {
  roomId: string;
  mode: string;
  playerCount: number;
  maxPlayers: number;
  gameStarted: boolean;
}

const MODE_LABELS: Record<string, string> = {
  '1v1': '单挑',
  'identity-5': '5人身份',
  'identity-8': '8人身份',
};

type MatchStatus = 'idle' | 'queued' | 'rejected';

interface HeroInfo {
  id: string;
  name: string;
  faction: string;
  maxHp: number;
  skills: { id: string; name: string; description: string; type: string }[];
}

const FACTION_NAMES: Record<string, string> = {
  wei: '魏',
  shu: '蜀',
  wu: '吴',
  qun: '群',
  god: '神',
};

function App() {
  const [appMode, setAppMode] = useState<GameMode>('menu');
  const [socketClient, setSocketClient] = useState<SocketClient | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [name, setName] = useState<string>(`玩家${Math.floor(Math.random() * 1000)}`);
  const [roomId, setRoomId] = useState<string>('');
  const [offlineMode, setOfflineMode] = useState<'identity-5' | 'identity-8' | '1v1'>('identity-5');
  const [connected, setConnected] = useState(false);
  const [heroes, setHeroes] = useState<HeroInfo[]>([]);
  const [selectedHero, setSelectedHero] = useState<string>('liubei');
  const [heroChoices, setHeroChoices] = useState<string[]>([]);
  const [heroConfirmed, setHeroConfirmed] = useState(false);
  const [gameLog, setGameLog] = useState<string[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<string>('');
  const playerIdRef = useRef<string>('');
  // F006 P2/P4: 房间大厅 + 快速匹配
  const [roomSummaries, setRoomSummaries] = useState<RoomSummary[]>([]);
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('idle');
  const [matchMessage, setMatchMessage] = useState<string>('');
  const matchClientRef = useRef<MatchClient | null>(null);

  const setMyPlayerId = useGameStore((state) => state.setMyPlayerId);
  const setPlayers = useGameStore((state) => state.setPlayers);
  const setPhase = useGameStore((state) => state.setPhase);
  const setCurrentPlayerId = useGameStore((state) => state.setCurrentPlayerId);
  const enqueuePrompt = useGameStore((state) => state.enqueuePrompt);
  const clearPrompts = useGameStore((state) => state.clearPrompts);
  const resetGame = useGameStore((state) => state.resetGame);
  const error = useGameStore((state) => state.error);
  const setError = useGameStore((state) => state.setError);
  const selectCard = useGameStore((state) => state.selectCard);
  const togglePlayerSelection = useGameStore((state) => state.togglePlayerSelection);
  const setSelectedPlayers = useGameStore((state) => state.setSelectedPlayers);
  const toggleAsCardMode = useGameStore((state) => state.toggleAsCardMode);
  const selectMaterialCard = useGameStore((state) => state.selectMaterialCard);
  // operator bug④:技能 cost 弃牌多选(制衡)
  const skillCostCardIds = useGameStore((state) => state.skillCostCardIds);
  const toggleSkillCostCard = useGameStore((state) => state.toggleSkillCostCard);
  const clearSkillCostCards = useGameStore((state) => state.clearSkillCostCards);
  const clearTargetSelection = useGameStore((state) => state.clearTargetSelection);
  const playCard = useGameStore((state) => state.playCard);
  const pass = useGameStore((state) => state.pass);
  const selectedCardId = useGameStore((state) => state.selectedCardId);
  const selectedPlayerIds = useGameStore((state) => state.selectedPlayerIds);
  const asCardMode = useGameStore((state) => state.asCardMode);
  const materialCardIds = useGameStore((state) => state.materialCardIds);
  const players = useGameStore((state) => state.players);
  const phase = useGameStore((state) => state.phase);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const myPlayerId = useGameStore((state) => state.myPlayerId);
  const promptQueue = useGameStore((state) => state.promptQueue);
  const dequeuePrompt = useGameStore((state) => state.dequeuePrompt);

  const addLogEntry = useCallback((entry: string) => {
    setGameLog((prev) => [...prev.slice(-50), entry]);
  }, []);

  // 砚砚 UX 修单①:挂载时探测本地服务(/health 经 vite 代理),不可达立即挂横幅——
  // 把「点开始游戏才在日志里炸 Failed to fetch」提前到进页面就明示。
  // 仅探测一次:服务后起的场景由开局/操作时的可行动错误文案兜底。
  const [serverUnreachable, setServerUnreachable] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/health`)
      .then((res) => {
        if (alive) setServerUnreachable(!res.ok);
      })
      .catch(() => {
        if (alive) setServerUnreachable(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // 武将是静态数据(STANDARD_HEROES,与模式无关):mount 时加载一次。
  // 曾被 appMode==='offline' 门槛锁死,导致在线选将面板(L777)只剩裸 heroId 可渲染
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/api/heroes`)
      .then((res) => res.json())
      .then((data) => {
        if (alive && Array.isArray(data)) setHeroes(data);
      })
      .catch(() => {
        // server 未启动时回落 "刘备" fallback(L706)——但留诊断痕迹,别让用户无感知到开局才炸
        console.warn('[App] /api/heroes 加载失败(后端未启动?),武将列表回落默认项');
      });
    return () => {
      alive = false;
    };
  }, []);

  // F006 P2: 大厅轮询开放房间(4s)。过滤 playerCount===0 的房——
  // 手动建房只在首个玩家连入时产生(必有座),0 人房只会是匹配幽灵房(GC 待回收)
  useEffect(() => {
    if (appMode !== 'menu') return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rooms`);
        if (!res.ok) return;
        const data = await res.json();
        // 过滤 playerCount===0:手动建房必有座,0 人房只会是 GC 待回收的匹配幽灵房
        if (alive && Array.isArray(data.rooms)) {
          setRoomSummaries(data.rooms.filter((r: RoomSummary) => r.playerCount > 0));
        }
      } catch {
        // server 未启动等情况静默
      }
    };
    load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [appMode]);

  useEffect(() => {
    if (appMode !== 'offline' || !playerIdRef.current) return;

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/offline/state/${playerIdRef.current}`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.state) {
          const state = data.state as any;
          const players: PlayerState[] = state.players.map((p: any) => ({
            id: p.id,
            name: p.name,
            heroId: p.heroId,
            faction: p.faction,
            hp: p.hp,
            maxHp: p.maxHp,
            hand: p.hand as CardType[],
            handCount: p.hand.length,
            // operator bug①:server 已补发 client 形状的 equip 数组(离线 REST 轮询通道)
            equip: (p.equip ?? []) as CardType[],
            judgeCards: p.judgeCards as CardType[],
            isCurrentPlayer: p.id === state.currentPlayerId,
          }));
          setPlayers(players);
          if (state.currentPhase) setPhase(state.currentPhase);
          if (state.currentPlayerId) setCurrentPlayerId(state.currentPlayerId);
        }

        if (data.events && Array.isArray(data.events)) {
          for (const ev of data.events) {
            if (ev.event === 'game:prompt') {
              enqueuePrompt(ev.data as GamePrompt);
            } else if (ev.event === 'game:phaseStart') {
              const d = ev.data as { phase?: string; player?: string };
              if (d.phase) addLogEntry(`📖 ${d.player || ''} 进入 ${d.phase} 阶段`);
            } else if (ev.event === 'game:cardUsed') {
              const d = ev.data as { source?: string; cardName?: string };
              addLogEntry(`🃏 ${d.source || ''} 使用 ${d.cardName || ''}`);
            } else if (ev.event === 'game:damage') {
              const d = ev.data as { source?: string; target?: string; amount?: number };
              addLogEntry(`⚔️ ${d.source || ''} → ${d.target || ''} 造成 ${d.amount || 0} 点伤害`);
            } else if (ev.event === 'game:heal') {
              const d = ev.data as { target?: string; amount?: number };
              addLogEntry(`💚 ${d.target || ''} 回复 ${d.amount || 0} 点体力`);
            } else if (ev.event === 'game:draw') {
              const d = ev.data as { player?: string; count?: number };
              addLogEntry(`🃏 ${d.player || ''} 摸了 ${d.count ?? 1} 张牌`);
            } else if (ev.event === 'game:playerDied') {
              const d = ev.data as { player?: string };
              addLogEntry(`💀 ${d.player || ''} 阵亡`);
            } else if (ev.event === 'game:over') {
              const d = ev.data as { winner?: string };
              clearPrompts();
              addLogEntry(`🏆 游戏结束！胜方: ${d.winner || '?'}`);
            } else if (ev.event === 'game:actionResult') {
              const d = ev.data as { success?: boolean };
              if (!d.success) addLogEntry('❌ 操作失败');
            }
          }
        }
      } catch {
        // ignore poll errors
      }
    }, 1000);

    return () => clearInterval(poll);
  }, [appMode, setPlayers, setPhase, setCurrentPlayerId, enqueuePrompt, clearPrompts, addLogEntry]);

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
        handCount: p.hand.length,
        equip: p.equip as CardType[] | undefined,
        judgeCards: p.judgeCards as CardType[],
        isCurrentPlayer: (p.id || p.playerId) === state.currentPlayerId,
      }));
      setPlayers(players);
      if (state.phase) setPhase(state.phase);
      if (state.currentPlayerId) setCurrentPlayerId(state.currentPlayerId);
    };

    const handlePhaseStart = (data: { phase: string; player?: string }) => {
      if (data.phase) setPhase(data.phase);
      if (data.player) addLogEntry(`📖 ${data.player} 进入 ${data.phase} 阶段`);
    };

    const handlePrompt = (prompt: GamePrompt) => {
      enqueuePrompt(prompt);
    };

    const handleError = (error: { error: string; message: string }) => {
      setError(error.message);
      addLogEntry(`❌ ${error.message}`);
    };

    const handleCardUsed = (data: { source: string; cardName: string; targetIds?: string[] }) => {
      addLogEntry(`🃏 ${data.source} 使用 ${data.cardName}${data.targetIds?.length ? ` → ${data.targetIds.join(', ')}` : ''}`);
    };

    const handleDamage = (data: { source: string; target: string; amount: number }) => {
      addLogEntry(`⚔️ ${data.source} → ${data.target} 造成 ${data.amount} 点伤害`);
    };

    const handleHeal = (data: { source: string; target: string; amount: number }) => {
      addLogEntry(`💚 ${data.target} 回复 ${data.amount} 点体力`);
    };

    const handleDraw = (data: { player: string; count?: number }) => {
      addLogEntry(`🃏 ${data.player} 摸了 ${data.count ?? 1} 张牌`);
    };

    const handlePlayerDied = (data: { player: string }) => {
      addLogEntry(`💀 ${data.player} 阵亡`);
    };

    const handleGameOver = (data: { winner?: string }) => {
      clearPrompts();
      if (data?.winner) {
        // 胜方通知走日志(🏆)——error 通道是错误语义,正常终局走红横幅会误导(砚砚 F1 修单)
        addLogEntry(`🏆 游戏结束！胜方: ${data.winner}`);
      }
    };

    socket.on('game:state', handleGameState);
    socket.on('game:phaseStart', handlePhaseStart);
    socket.on('game:prompt', handlePrompt);
    socket.on('game:error', handleError);
    socket.on('game:cardUsed', handleCardUsed);
    socket.on('game:damage', handleDamage);
    socket.on('game:heal', handleHeal);
    socket.on('game:draw', handleDraw);
    socket.on('game:playerDied', handlePlayerDied);
    socket.on('game:over', handleGameOver);

    // 游戏开始：初始化棋盘状态
    socket.on('game:start', (data: { players: any[]; mode: string }) => {
      addLogEntry(`🎮 游戏开始！模式: ${data.mode}`);
      resetGame();
      if (data.players) {
        const players: PlayerState[] = data.players.map((p) => ({
          id: p.id || p.playerId,
          name: p.name,
          heroId: p.heroId,
          faction: p.faction,
          hp: p.hp,
          maxHp: p.maxHp,
          hand: [],
          handCount: p.handCount || p.hand?.length || 0,
          equip: p.equip || [],
          judgeCards: p.judgeCards || [],
          isCurrentPlayer: false,
        }));
        setPlayers(players);
      }
    });

    // 回合开始：日志提示
    socket.on('game:roundStart', (data: { round: number }) => {
      addLogEntry(`🔄 第 ${data.round} 回合开始`);
    });

    // 操作结果:只报失败,对齐离线轮询器语义;成功的本地回显由 handlePlayCard/handlePass 自行记录,
    // 这里再记一遍是双重日志噪音
    socket.on('game:actionResult', (data: { action: string; success: boolean; result?: any }) => {
      if (!data.success) {
        addLogEntry(`❌ 操作失败: ${data.action}`);
      }
    });

    // 房间事件：玩家加入/离开/准备
    socket.on('room:playerJoined', (data: { playerId: string; name: string; playerCount: number; maxPlayers: number }) => {
      addLogEntry(`👤 ${data.name} 加入房间 (${data.playerCount}/${data.maxPlayers})`);
    });

    socket.on('room:playerLeft', (data: { playerId: string; playerCount: number }) => {
      addLogEntry(`🚪 玩家离开 (${data.playerCount} 人)`);
    });

    socket.on('room:playerReady', (data: { playerId: string; ready: boolean }) => {
      addLogEntry(`${data.ready ? '✅' : '❌'} 玩家 ${data.playerId} ${data.ready ? '已准备' : '取消准备'}`);
    });

    socket.on('room:heroChoices', (data: { heroChoices: string[] }) => {
      setHeroChoices(data.heroChoices);
      setHeroConfirmed(false);
      setSelectedHero('');
    });

    socket.on('room:heroSelected', (data: { playerId: string; heroId: string }) => {
      if (data.playerId === playerIdRef.current) {
        setHeroConfirmed(true);
      }
      addLogEntry(`📝 ${data.playerId} 选择了武将`);
    });

    socket.on('room:playerDisconnected', (data: { playerId: string }) => {
      addLogEntry(`⚠️ ${data.playerId} 断线`);
    });

    socket.on('room:playerReconnected', (data: { playerId: string; name: string }) => {
      addLogEntry(`✅ ${data.name} 重连`);
    });

    return () => {
      socket.removeAllListeners();
    };
  }, [socketClient, setPlayers, setPhase, setCurrentPlayerId, enqueuePrompt, clearPrompts, resetGame, setError, addLogEntry]);

  const handleConnect = useCallback((roomOverride?: string) => {
    const targetRoom = roomOverride || roomId;
    if (!targetRoom || !name) return;
    const client = new SocketClient(targetRoom, name, (assignedId) => {
      playerIdRef.current = assignedId;
      setPlayerId(assignedId);
      setMyPlayerId(assignedId);
    });
    setSocketClient(client);
    setConnected(true);
    setAppMode('online');
    addLogEntry(`🔗 已连接到房间 ${targetRoom}`);
  }, [roomId, name, setMyPlayerId, addLogEntry]);

  // F006: 匹配成功回调里调 handleConnect,用 ref 规避闭包依赖环
  const handleConnectRef = useRef(handleConnect);
  useEffect(() => {
    handleConnectRef.current = handleConnect;
  }, [handleConnect]);

  const handleStartOffline = useCallback(async () => {
    if (!name || !selectedHero) return;
    const offlinePlayerId = `human_${Date.now()}`;
    playerIdRef.current = offlinePlayerId;
    setPlayerId(offlinePlayerId);
    setMyPlayerId(offlinePlayerId);
    setConnected(true);
    setAppMode('offline');

    addLogEntry(`🎮 开始离线游戏，选择武将: ${selectedHero}`);

    try {
      const res = await fetch(`${API_BASE}/api/offline/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: offlinePlayerId, name, heroId: selectedHero, mode: offlineMode }),
      });
      const data = await res.json();
      if (data.success) {
        addLogEntry('✅ 离线游戏已启动');
      }
    } catch (err) {
      // 网络层失败(后端未启动/不可达)与服务端错误分开提示,给可行动指引
      setError('无法连接游戏服务:请确认后端已启动(pnpm dev:server)后重试');
      addLogEntry(`❌ 离线游戏启动失败: ${err}(后端不可达?请运行 pnpm dev:server)`);
    }
  }, [name, selectedHero, setMyPlayerId, addLogEntry, setError]);

  const handleOfflineAction = useCallback(async (action: { type: string; cardId?: string; skillId?: string; targetIds?: string[]; cardIds?: string[]; topIds?: string[]; bottomIds?: string[] }) => {
    if (appMode !== 'offline') return;
    try {
      await fetch(`${API_BASE}/api/offline/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: playerIdRef.current, action }),
      });
    } catch (err) {
      addLogEntry(`❌ 操作失败: ${err}(后端不可达?请运行 pnpm dev:server)`);
    }
  }, [appMode, addLogEntry]);

  const handleCardClick = useCallback((cardId: string) => {
    // operator bug④:技能待发动时点手牌 = 技能 cost 多选(制衡等),优先于出牌/素材路径
    if (selectedSkill) {
      toggleSkillCostCard(cardId);
      return;
    }
    // F001 #6 丈八蛇矛: 当杀模式下,主卡已选时点其他手牌 = 选素材
    if (asCardMode && selectedCardId && cardId !== selectedCardId) {
      selectMaterialCard(cardId);
      return;
    }
    selectCard(cardId);
  }, [selectedSkill, toggleSkillCostCard, selectCard, asCardMode, selectedCardId, selectMaterialCard]);

  const handlePlayerSelect = useCallback((targetId: string) => {
    // 甲·离间:技能目标轴优先——选中带目标规格的技能时,点座位=按序选技能目标
    // (点击序即协议序:[出杀者,被杀者]);合法性权威校验在引擎,此处仅前置引导
    const skillSpec = getSkillTargetSpec(selectedSkill);
    if (skillSpec) {
      if (currentPlayerId !== myPlayerId || phase !== 'play') return;
      const target = players.find((p) => p.id === targetId);
      if (!target || target.id === myPlayerId) return;
      if (skillSpec.gender && target.gender !== skillSpec.gender) {
        addLogEntry(`⚠️ ${skillSpec.name}:目标须为${skillSpec.gender === 'male' ? '男性' : '女性'}角色`);
        return;
      }
      setSelectedPlayers(applySkillTargetPick(selectedPlayerIds, targetId, skillSpec.count));
      return;
    }
    const currentPrompt = promptQueue[0];
    const isChooseTarget = currentPrompt?.type === 'chooseTarget';
    // F001 #6: 出牌阶段放宽——轮到我出牌且已选主卡时允许点选目标(旧码锁死 chooseTarget,
    // playCard 永远带空 targetIds,在线 UI 根本出不了杀)
    const isMyPlayPhase = phase === 'play' && currentPlayerId === myPlayerId && !!selectedCardId;
    if (!isChooseTarget && !isMyPlayPhase) return;
    // 多选仅对方天画戟多目标杀与借刀杀人双目标开放(UI 层宽松提示,合法性权威校验在
    // server canUseCard):方天=装备方天画戟+杀是最后一张手牌;借刀=官方双目标
    // [持械者,被杀者]。其余情况保持至多 1 个目标(再点其他玩家=替换)。
    const me = players.find((p) => p.id === myPlayerId);
    const selectedCard = me?.hand.find((c) => c.id === selectedCardId);
    // 丙·UI镜像:自指出牌单源门控(引擎 SELF_TARGET_FORBIDDEN 镜像)——出牌轴
    // 误选自己直接拒绝并留日志,不再等引擎 useCard 静默吞。chooseTarget 选区窗
    // 不涉出牌自指轴(技能目标合法性引擎权威校验),不受此限。
    const effectiveCardName = asCardMode ? '杀' : selectedCard?.name;
    if (!isChooseTarget && effectiveCardName && !canTargetSelf(effectiveCardName) && targetId === myPlayerId) {
      addLogEntry(`⚠️ ${effectiveCardName} 不能对自己使用`);
      return;
    }
    const hasFangtian = !!me?.equip?.some((c) => c.name === '方天画戟');
    const fangtianMulti = hasFangtian && me?.hand?.length === 1 && selectedCard?.name === '杀';
    const jiedaoDouble = selectedCard?.name === '借刀杀人';
    if (!isChooseTarget && !fangtianMulti && !jiedaoDouble && selectedPlayerIds.length >= 1 && !selectedPlayerIds.includes(targetId)) {
      togglePlayerSelection(selectedPlayerIds[0]); // 先移除旧的
    }
    togglePlayerSelection(targetId);
  }, [promptQueue, phase, currentPlayerId, myPlayerId, selectedCardId, selectedPlayerIds, players, togglePlayerSelection, asCardMode, addLogEntry, selectedSkill, setSelectedPlayers]);

  const handlePlayCard = useCallback(() => {
    if (!selectedCardId) return;
    const targetIds = selectedPlayerIds;
    // F001 #6 丈八蛇矛: 当杀模式出牌携带显式转化字段(server GameRoom 已透传)
    const opts = asCardMode && materialCardIds.length > 0
      ? { asCardName: '杀', materialCardIds }
      : undefined;

    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'playCard', cardId: selectedCardId, targetIds, ...opts });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'playCard', cardId: selectedCardId, targetIds, ...opts });
    }

    playCard(selectedCardId, targetIds, opts);
    const asLabel = opts ? '(当杀)' : '';
    addLogEntry(`🃏 出牌: ${selectedCardId}${asLabel}${targetIds.length ? ` → ${targetIds.join(', ')}` : ''}`);
  }, [socketClient, selectedCardId, selectedPlayerIds, asCardMode, materialCardIds, playCard, appMode, handleOfflineAction, addLogEntry]);

  const handlePass = useCallback(() => {
    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'pass' });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'pass' });
    }
    pass();
    addLogEntry('⏭️ 跳过');
  }, [socketClient, pass, appMode, handleOfflineAction, addLogEntry]);

  // F001 #9 观星窗提交:两模式同 GameAction 通道(respond+topIds/bottomIds;pass=不发动),
  // 划分合法性权威校验在引擎,UI 层零重复校验(非法响应引擎零副作用回落)
  const handleGuanxingSubmit = useCallback((topIds: string[], bottomIds: string[]) => {
    const action = { type: 'respond' as const, topIds, bottomIds };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry(`🌟 观星:顶 ${topIds.length} 张 / 底 ${bottomIds.length} 张`);
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  const handleGuanxingSkip = useCallback(() => {
    const action = { type: 'pass' as const };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry('🌟 观星:不发动');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // operator 6连:选牌窗应答(五谷 chooseFromRevealed / 过拆顺牵 chooseFromZone)。
  // 通道同观星:provider 按 pending prompt 类型分支,cardId(或 HAND_RANDOM_PICK 哨兵)
  // 由引擎权威校验。面板渲染在下方 JSX 条件挂载处。
  const handleChooseCard = useCallback((cardId: string) => {
    const action = { type: 'respond' as const, cardId };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry(cardId === '__HAND_RANDOM__' ? '🎯 选牌:随机手牌' : '🎯 选牌完成');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // operator 6连:装备牌点选(技能 cost 选牌模式)——仅自己座位、且技能待发动时生效,
  // 与手牌 cost 多选同通道(toggleSkillCostCard),引擎侧按 cost.zones 权威校验。
  const handleEquipClick = useCallback((ownerId: string, cardId: string) => {
    if (ownerId !== myPlayerId) return;
    if (selectedSkill) {
      toggleSkillCostCard(cardId);
    }
  }, [myPlayerId, selectedSkill, toggleSkillCostCard]);

  const handleSelectHero = useCallback((heroId: string) => {
    setSelectedHero(heroId);
    socketClient?.selectHero(heroId);
  }, [socketClient]);

  const handleUseSkill = useCallback(() => {
    if (!selectedSkill) return;
    const targetIds = selectedPlayerIds;
    // operator bug④:cost 弃牌类技能(制衡)带上 client 显式多选的牌,引擎权威校验
    const cardIds = skillCostCardIds;
    // 甲·离间/乙·缔盟:带目标规格技能的前置完整性引导(引擎仍权威校验,此处省一次必败往返)
    const spec = getSkillTargetSpec(selectedSkill);
    if (spec) {
      if (selectedPlayerIds.length !== spec.count) {
        addLogEntry(`⚠️ ${spec.hint}`);
        return;
      }
      // 乙·缔盟:cost 牌数动态=两名目标手牌数之差,须点满目标后求值
      // (handCount 与引擎同式;差为 0 时免弃牌可直接发动)
      const handCounts = selectedPlayerIds.map(
        (id) => players.find((p) => p.id === id)?.handCount ?? 0,
      );
      const needCost = resolveSkillCostCount(spec, handCounts);
      if (skillCostCardIds.length !== needCost) {
        addLogEntry(
          needCost === 0
            ? `⚠️ ${spec.name}:两名目标手牌数相同,无需弃牌,可直接发动`
            : `⚠️ ${spec.name}:需弃置 ${needCost} 张牌(两名角色手牌数之差,手牌或装备均可)`,
        );
        return;
      }
    }

    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'useSkill', skillId: selectedSkill, targetIds, cardIds });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'useSkill', skillId: selectedSkill, targetIds, cardIds });
    }
    addLogEntry(
      `✨ 使用技能: ${selectedSkill}${cardIds.length ? `(弃 ${cardIds.length} 张)` : ''}` +
        (targetIds.length ? ` → ${targetIds.join(' → ')}` : ''),
    );
    setSelectedSkill('');
    clearSkillCostCards();
    clearTargetSelection();
  }, [selectedSkill, selectedPlayerIds, skillCostCardIds, appMode, socketClient, handleOfflineAction, addLogEntry, clearSkillCostCards, clearTargetSelection, players]);

  // F001 #6 出牌通道派生态
  const myState = players.find((p) => p.id === myPlayerId);
  const isMyPlayPhase = phase === 'play' && currentPlayerId === myPlayerId;
  // operator bug③:主动弃牌只在弃牌阶段且轮到自己(引擎 playerDiscard 权威门禁的 UI 侧镜像)
  const isMyDiscardPhase = phase === 'discard' && currentPlayerId === myPlayerId;
  const hasSpear = !!myState?.equip?.some((c) => c.name === '丈八蛇矛');
  // 蛇矛入口:轮到我出牌 + 装备丈八蛇矛 + 手牌至少 2 张(主卡+素材)
  const canEnterAsCardMode = isMyPlayPhase && hasSpear && (myState?.hand?.length ?? 0) >= 2;
  // 当杀模式出牌需集齐主卡+恰一张素材;普通出牌只需主卡
  const canPlaySelected = !!selectedCardId && (!asCardMode || materialCardIds.length === 1);

  const handleReady = useCallback(() => {
    socketClient?.setReady(true);
    addLogEntry('✅ 已准备');
  }, [socketClient, addLogEntry]);

  const handleDiscard = useCallback(() => {
    if (!selectedCardId) return;
    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'discard', cardIds: [selectedCardId] });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'discard', cardIds: [selectedCardId] });
    }
    addLogEntry(`🗑️ 弃牌: ${selectedCardId}`);
  }, [socketClient, selectedCardId, appMode, handleOfflineAction, addLogEntry]);

  const handleBackToMenu = useCallback(() => {
    if (socketClient) {
      socketClient.disconnect();
    }
    setSocketClient(null);
    setConnected(false);
    setAppMode('menu');
    resetGame();
    setGameLog([]);
    // 复位上一局的选将会话态:不清理的话,再进房会闪现旧武将选择(直到 server 下发 room:heroChoices 覆盖)
    setHeroChoices([]);
    setHeroConfirmed(false);
    setSelectedHero('liubei');
  }, [socketClient, resetGame]);

  // ===== F006 P3/P4: 快速匹配 (1v1 / identity-5) =====
  const teardownMatchClient = useCallback((mc: MatchClient) => {
    mc.disconnect();
    if (matchClientRef.current === mc) matchClientRef.current = null;
  }, []);

  const handleQuickMatch = useCallback((mode: '1v1' | 'identity-5' | 'identity-8') => {
    if (!name || matchStatus === 'queued') return;
    setMatchMessage('');
    const mc = new MatchClient({
      onQueued: () => setMatchStatus('queued'),
      onMatched: (rid) => {
        teardownMatchClient(mc);
        setMatchStatus('idle');
        setRoomId(rid);
        handleConnectRef.current(rid);
      },
      onRejected: (reason) => {
        teardownMatchClient(mc);
        setMatchStatus('rejected');
        setMatchMessage(reason);
      },
      onCanceled: () => {
        // 取消由本地状态驱动,ack 到达时已回 idle,忽略
      },
      // F006 P4: 排队中断线兜底——服务端已出队,与其卡死"匹配中"不如明示重来
      onDisconnected: () => {
        teardownMatchClient(mc);
        setMatchStatus('idle');
        setMatchMessage('匹配连接中断，请重新开始快速匹配');
      },
    });
    matchClientRef.current = mc;
    mc.joinQueue(name, mode);
  }, [name, matchStatus, teardownMatchClient]);

  const handleCancelMatch = useCallback(() => {
    const mc = matchClientRef.current;
    if (!mc) return;
    mc.cancel();
    teardownMatchClient(mc);
    setMatchStatus('idle');
  }, [teardownMatchClient]);

  if (appMode === 'menu') {
    return (
      <div style={{ textAlign: 'center', padding: '2rem', fontFamily: 'sans-serif', minHeight: '100vh', background: '#1a1a2e', color: '#eee' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>⚔️ 三国杀 Online</h1>
        <p style={{ color: '#888', marginBottom: '1rem' }}>规则引擎优先 · 数据驱动 · 自定义武将</p>
        {(serverUnreachable || error) && (
          <div
            onClick={() => setError(null)}
            style={{
              margin: '0 auto 1.5rem',
              maxWidth: '760px',
              padding: '10px 16px',
              borderRadius: '8px',
              background: '#3d1f2e',
              border: '1px solid #e94560',
              color: '#ffb4b4',
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            {serverUnreachable && (
              <div style={{ marginBottom: error ? '4px' : 0 }}>
                ⚠️ 本地服务未启动：请运行 <code>pnpm dev:server</code> 后刷新本页（离线对战与匹配也依赖本地服务）
              </div>
            )}
            {error && <div>❌ {error}（点击本条关闭）</div>}
          </div>
        )}
        <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <div style={{
            background: '#16213e',
            borderRadius: '12px',
            padding: '2rem',
            width: '320px',
            border: '1px solid #0f3460',
          }}>
            <h2 style={{ color: '#e94560', marginBottom: '1rem' }}>🌐 多人对战</h2>
            <p style={{ fontSize: '14px', color: '#999', marginBottom: '1.5rem' }}>和其他玩家在线对战</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="昵称"
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #333', background: '#1a1a2e', color: '#eee' }}
              />
              <input
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="房间号"
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #333', background: '#1a1a2e', color: '#eee' }}
              />
              <button
                onClick={() => handleConnect()}
                disabled={!roomId || !name}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  border: 'none',
                  background: roomId && name ? '#e94560' : '#333',
                  color: '#fff',
                  cursor: roomId && name ? 'pointer' : 'not-allowed',
                  fontSize: '16px',
                }}
              >
                进入房间
              </button>
              {matchStatus === 'queued' ? (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'center', padding: '8px' }}>
                  <span style={{ fontSize: '14px', color: '#f0a500' }}>⏳ 匹配中…</span>
                  <button
                    onClick={handleCancelMatch}
                    style={{ padding: '4px 12px', borderRadius: '6px', border: '1px solid #333', background: 'transparent', color: '#999', cursor: 'pointer', fontSize: '13px' }}
                  >
                    取消
                  </button>
                </div>
              ) : (
                /* F006 P3+: 三模式匹配入口（点击即入对应队列；身份局按 groupSize 凑满成局）*/
                /* 纵向两行布局：256px 卡片横排三按钮会折行 */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    onClick={() => handleQuickMatch('1v1')}
                    disabled={!name}
                    style={{
                      padding: '10px',
                      borderRadius: '6px',
                      border: 'none',
                      background: name ? '#0f3460' : '#333',
                      color: '#fff',
                      cursor: name ? 'pointer' : 'not-allowed',
                      fontSize: '15px',
                    }}
                  >
                    ⚡ 快速匹配 (1v1)
                  </button>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleQuickMatch('identity-5')}
                      disabled={!name}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '6px',
                        border: 'none',
                        background: name ? '#533483' : '#333',
                        color: '#fff',
                        cursor: name ? 'pointer' : 'not-allowed',
                        fontSize: '14px',
                      }}
                    >
                      🀄 身份局 (5人)
                    </button>
                    <button
                      onClick={() => handleQuickMatch('identity-8')}
                      disabled={!name}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '6px',
                        border: 'none',
                        background: name ? '#6a3d9a' : '#333',
                        color: '#fff',
                        cursor: name ? 'pointer' : 'not-allowed',
                        fontSize: '14px',
                      }}
                    >
                      🀄 身份局 (8人)
                    </button>
                  </div>
                </div>
              )}
              {/* F006 P4: 匹配相关提示（拒绝原因 / 瞬断提醒），queued 期间不显示避免闪动 */}
              {matchStatus !== 'queued' && matchMessage && (
                <div style={{ fontSize: '13px', color: '#e94560' }}>{matchMessage}</div>
              )}

              {/* F006 P2: 房间大厅 */}
              <div style={{ borderTop: '1px solid #333', paddingTop: '10px', textAlign: 'left' }}>
                <div style={{ fontSize: '13px', color: '#888', marginBottom: '6px' }}>
                  开放房间（点击填入房间号）
                </div>
                {roomSummaries.length === 0 && (
                  <div style={{ fontSize: '13px', color: '#666' }}>暂无房间，输入房间号创建一个吧</div>
                )}
                {roomSummaries.map((r) => (
                  <div
                    key={r.roomId}
                    onClick={() => setRoomId(r.roomId)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      background: roomId === r.roomId ? '#0f3460' : 'transparent',
                      fontSize: '14px',
                    }}
                  >
                    <span>{r.roomId}</span>
                    <span style={{ color: r.gameStarted ? '#e94560' : '#53c9b1' }}>
                      {MODE_LABELS[r.mode] || r.mode} {r.playerCount}/{r.maxPlayers}
                      {r.gameStarted ? ' · 对局中' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{
            background: '#16213e',
            borderRadius: '12px',
            padding: '2rem',
            width: '320px',
            border: '1px solid #0f3460',
          }}>
            <h2 style={{ color: '#53c9b1', marginBottom: '1rem' }}>🤖 单机对战 AI</h2>
            <p style={{ fontSize: '14px', color: '#999', marginBottom: '1.5rem' }}>
              和 AI 对战，无需等待其他玩家（本地服务模式：由本机 pnpm dev:server 托管对局）
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="昵称"
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #333', background: '#1a1a2e', color: '#eee' }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => setOfflineMode('identity-5')}
                  style={{
                    flex: 1, padding: '6px', borderRadius: '6px', border: '1px solid #333',
                    background: offlineMode === 'identity-5' ? '#53c9b1' : '#1a1a2e',
                    color: '#fff', cursor: 'pointer', fontSize: '14px',
                  }}
                >
                  5人局
                </button>
                <button
                  onClick={() => setOfflineMode('identity-8')}
                  style={{
                    flex: 1, padding: '6px', borderRadius: '6px', border: '1px solid #333',
                    background: offlineMode === 'identity-8' ? '#53c9b1' : '#1a1a2e',
                    color: '#fff', cursor: 'pointer', fontSize: '14px',
                  }}
                >
                  8人局
                </button>
                <button
                  onClick={() => setOfflineMode('1v1')}
                  style={{
                    flex: 1, padding: '6px', borderRadius: '6px', border: '1px solid #333',
                    background: offlineMode === '1v1' ? '#53c9b1' : '#1a1a2e',
                    color: '#fff', cursor: 'pointer', fontSize: '14px',
                  }}
                >
                  1v1
                </button>
              </div>
              <select
                value={selectedHero}
                onChange={(e) => setSelectedHero(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #333', background: '#1a1a2e', color: '#eee' }}
              >
                {heroes.length === 0 && <option value="liubei">刘备</option>}
                {heroes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({FACTION_NAMES[h.faction] || h.faction}) - {h.maxHp}HP
                  </option>
                ))}
              </select>
              <button
                onClick={handleStartOffline}
                disabled={!name}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  border: 'none',
                  background: name ? '#53c9b1' : '#333',
                  color: '#fff',
                  cursor: name ? 'pointer' : 'not-allowed',
                  fontSize: '16px',
                }}
              >
                开始游戏
              </button>
            </div>
          </div>

          <div style={{
            background: '#16213e',
            borderRadius: '12px',
            padding: '2rem',
            width: '320px',
            border: '1px solid #0f3460',
          }}>
            <h2 style={{ color: '#f0a500', marginBottom: '1rem' }}>📝 武将编辑器</h2>
            <p style={{ fontSize: '14px', color: '#999', marginBottom: '1.5rem' }}>自定义武将和技能</p>
            <button
              onClick={() => setAppMode('editor')}
              style={{
                padding: '10px',
                borderRadius: '6px',
                border: 'none',
                background: '#f0a500',
                color: '#fff',
                cursor: 'pointer',
                fontSize: '16px',
                width: '100%',
              }}
            >
              打开编辑器
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (appMode === 'editor') {
    return (
      <div style={{ fontFamily: 'sans-serif' }}>
        <div style={{ padding: '8px', background: '#fff', borderBottom: '1px solid #ddd' }}>
          <button onClick={() => setAppMode('menu')} style={{ padding: '8px 16px' }}>
            ← 返回主菜单
          </button>
        </div>
        <HeroEditor />
      </div>
    );
  }

  return (
    <div style={{ fontFamily: 'sans-serif', display: 'flex', height: '100vh' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {appMode === 'online' && heroChoices.length > 0 && !heroConfirmed && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: '300px', bottom: 0,
            background: 'rgba(0,0,0,0.85)', zIndex: 100,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            color: '#eee',
          }}>
            <h2 style={{ marginBottom: '1rem' }}>选择武将</h2>
            <div style={{ display: 'flex', gap: '1rem' }}>
              {heroChoices.map((hid) => {
                const hero = heroes.find((h) => h.id === hid);
                return (
                  <div
                    key={hid}
                    onClick={() => handleSelectHero(hid)}
                    style={{
                      width: '180px', padding: '1rem', borderRadius: '12px',
                      border: selectedHero === hid ? '3px solid #e94560' : '2px solid #333',
                      background: selectedHero === hid ? '#1a1a3e' : '#16213e',
                      cursor: 'pointer', textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{hero?.name ?? hid}</div>
                    <div style={{ fontSize: '0.8rem', color: '#888' }}>{FACTION_NAMES[hero?.faction ?? ''] ?? hero?.faction} · {hero?.maxHp}HP</div>
                    <div style={{ fontSize: '0.75rem', color: '#aaa', marginTop: '0.5rem' }}>
                      {hero?.skills.map((s) => s.name).join(' / ')}
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ marginTop: '1rem', color: '#888' }}>点击武将确认选择</p>
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', padding: '8px', background: '#fff', borderBottom: '1px solid #ddd' }}>
          <button onClick={handleReady} disabled={appMode !== 'online' || (heroChoices.length > 0 && !heroConfirmed)}>
            准备
          </button>
          <button onClick={handlePlayCard} disabled={!canPlaySelected}>
            出牌{asCardMode ? '(当杀)' : ''}
          </button>
          {canEnterAsCardMode && (
            <button
              onClick={toggleAsCardMode}
              style={{
                background: asCardMode ? '#e94560' : '#fff',
                color: asCardMode ? '#fff' : '#333',
                border: '1px solid #ccc',
                borderRadius: '4px',
                padding: '4px 8px',
                cursor: 'pointer',
              }}
              title="丈八蛇矛:两张手牌当杀使用。先选一张主卡,再点此按钮进入当杀模式,然后点另一张手牌作素材"
            >
              {asCardMode ? '退出当杀' : '当杀(蛇矛)'}
            </button>
          )}
          <button
            onClick={handleDiscard}
            disabled={!selectedCardId || !isMyDiscardPhase}
            title="operator bug③:只有弃牌阶段(轮到自己)可以主动弃牌"
          >
            弃牌
          </button>
          <select
            value={selectedSkill}
            onChange={(e) => {
              setSelectedSkill(e.target.value);
              clearSkillCostCards();
              clearTargetSelection();
            }}
            style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc' }}
          >
            <option value="">技能...</option>
            {heroes.find((h) => h.id === selectedHero)?.skills
              .filter((s) => s.type === 'active' || s.type === 'limited')
              .map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
          </select>
          <button
            onClick={handleUseSkill}
            disabled={!selectedSkill}
            title={selectedSkill ? '选牌可多选:点手牌加入/移出(cost 弃牌类技能如制衡)' : undefined}
          >
            使用技能{selectedSkill && skillCostCardIds.length > 0 ? `(已选${skillCostCardIds.length}张)` : ''}
            {selectedSkill && selectedPlayerIds.length > 0 ? `(目标${selectedPlayerIds.length}个)` : ''}
          </button>
          {/* 甲·离间:带目标规格技能的操作提示(点击序即协议序) */}
          {getSkillTargetSpec(selectedSkill) && (
            <span style={{ fontSize: '12px', color: '#e94560', alignSelf: 'center' }}>
              {getSkillTargetSpec(selectedSkill)!.hint}
            </span>
          )}
          <button onClick={handlePass}>跳过</button>
          <button onClick={handleBackToMenu} style={{ marginLeft: 'auto' }}>
            ← 退出
          </button>
          <span style={{ fontSize: '14px', color: '#666', alignSelf: 'center' }}>
            {appMode === 'online' ? `房间: ${roomId}` : '离线模式（本地服务）'} | 玩家: {playerId || '...'}
          </span>
        </div>
        <div style={{ flex: 1, overflow: 'auto' }}>
          {promptQueue[0]?.type === 'viewTopRearrange' && (
            <GuanxingPanel
              prompt={promptQueue[0]}
              onSubmit={handleGuanxingSubmit}
              onSkip={handleGuanxingSkip}
            />
          )}
          {(promptQueue[0]?.type === 'chooseFromRevealed' || promptQueue[0]?.type === 'chooseFromZone') && (
            <ChooseCardPanel
              prompt={promptQueue[0]}
              onChoose={handleChooseCard}
            />
          )}
          <GameBoard
            onCardClick={handleCardClick}
            onPlayerSelect={handlePlayerSelect}
            onEquipClick={handleEquipClick}
          />
        </div>
      </div>
      <div style={{ width: '300px', borderLeft: '1px solid #ddd', background: '#f8f9fa' }}>
        <GameLog entries={gameLog} />
      </div>
    </div>
  );
}

export default App;
