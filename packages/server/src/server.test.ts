import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameRoom } from './GameRoom.js';
import { SocketResponseProvider } from './SocketResponseProvider.js';
import type { GameAction } from '@sanguosha/shared';
import type { HeroDefinition } from '@sanguosha/shared';
import { STANDARD_HEROES } from '@sanguosha/engine';

function addPlayerWithHero(room: GameRoom, socketId: string, name: string, heroId: string): void {
  room.addPlayer(socketId, name);
  const player = (room as any).players.find((p: any) => p.socketId === socketId);
  if (player) {
    player.heroChoices = STANDARD_HEROES.map((h) => h.id);
  }
  room.selectHero(socketId, heroId);
}

describe('GameRoom', () => {
  let emitToPlayer: ReturnType<typeof vi.fn>;
  let emitToRoom: ReturnType<typeof vi.fn>;
  let room: GameRoom;

  beforeEach(() => {
    emitToPlayer = vi.fn();
    emitToRoom = vi.fn();
    room = new GameRoom(
      'room1',
      { mode: 'identity-5' },
      (socketId, event, data) => emitToPlayer(socketId, event, data),
      (event, data) => emitToRoom(event, data),
    );
  });

  it('should create a room with correct config', () => {
    expect(room.id).toBe('room1');
    expect(room.getPlayerCount()).toBe(0);
  });

  it('should add player and emit room:playerJoined', () => {
    room.addPlayer('socket1', 'Player1');

    expect(room.getPlayerCount()).toBe(1);
    expect(emitToRoom).toHaveBeenCalledWith('room:playerJoined', {
      playerId: 'player_0',
      name: 'Player1',
      heroId: '',
      playerCount: 1,
      maxPlayers: 5,
    });
  });

  it('should not add player when room is full', () => {
    for (let i = 0; i < 5; i++) {
      room.addPlayer(`socket${i}`, `Player${i}`);
    }

    const result = room.addPlayer('socket5', 'Player6');
    expect(result).toBe(false);
    expect(room.getPlayerCount()).toBe(5);
  });

  it('should remove player and emit room:playerLeft', () => {
    room.addPlayer('socket1', 'Player1');
    room.removePlayer('socket1');

    expect(room.getPlayerCount()).toBe(0);
    expect(emitToRoom).toHaveBeenCalledWith('room:playerLeft', {
      playerId: 'player_0',
      playerCount: 0,
    });
  });

  it('should emit room:playerReady when player sets ready', () => {
    addPlayerWithHero(room, 'socket1', 'Player1', 'liubei');
    room.setReady('socket1', true);

    expect(emitToRoom).toHaveBeenCalledWith('room:playerReady', {
      playerId: 'player_0',
      ready: true,
    });
  });

  it('should not ready when no hero selected', () => {
    room.addPlayer('socket1', 'Player1');
    room.setReady('socket1', true);

    const calls = emitToRoom.mock.calls.filter((c) => c[0] === 'room:playerReady');
    expect(calls.length).toBe(0);
  });

  it('should select hero and emit room:heroSelected', () => {
    addPlayerWithHero(room, 'socket1', 'Player1', 'zhaoyun');

    expect(emitToRoom).toHaveBeenCalledWith('room:heroSelected', {
      playerId: 'player_0',
      heroId: 'zhaoyun',
    });
  });

  it('should not select hero not in choices', () => {
    room.addPlayer('socket1', 'Player1');
    // Inject a known set of choices
    const player = (room as any).players[0];
    player.heroChoices = ['liubei', 'caocao', 'sunquan'];
    // zhaoyun is not in choices
    room.selectHero('socket1', 'zhaoyun');

    const calls = emitToRoom.mock.calls.filter((c) => c[0] === 'room:heroSelected');
    expect(calls.length).toBe(0);
  });

  it('should not select hero when game started', async () => {
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, 'liubei');
      room.setReady(`socket${i}`, true);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    room.selectHero('socket0', 'zhaoyun');

    const calls = emitToRoom.mock.calls.filter((c) => c[0] === 'room:heroSelected' && (c[1] as any).heroId === 'zhaoyun');
    expect(calls.length).toBe(0);
  });

  it('should return false for unknown actions', () => {
    room.addPlayer('socket1', 'Player1');

    const action: GameAction = {
      type: 'unknownAction' as any,
      cardId: 'card_1',
    };
    const result = room.handleAction('socket1', action);

    expect(result).toBe(false);
  });

  it('should return false when player not found', () => {
    const action: GameAction = {
      type: 'playCard',
      cardId: 'card_1',
    };
    const result = room.handleAction('nonexistent_socket', action);

    expect(result).toBe(false);
  });

  it('should return false when game is null', () => {
    room.addPlayer('socket1', 'Player1');

    const action: GameAction = {
      type: 'playCard',
      cardId: 'card_1',
    };
    const result = room.handleAction('socket1', action);

    expect(result).toBe(false);
  });

  it('should get socket ID by player ID', () => {
    room.addPlayer('socket1', 'Player1');

    expect(room.getSocketId('player_0')).toBe('socket1');
    expect(room.getSocketId('nonexistent')).toBeUndefined();
  });

  it('should start game when 5 players ready', async () => {
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(emitToRoom).toHaveBeenCalledWith('game:start', expect.any(Object));
  });

  it('should mark player disconnected when game is running', async () => {
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    room.removePlayer('socket0');

    expect(emitToRoom).toHaveBeenCalledWith('room:playerDisconnected', expect.any(Object));
    expect(room.getPlayerCount()).toBe(4);
    expect(room.getPlayers().length).toBe(5); // still in array, marked disconnected
  });

  it('should allow reconnection by name', async () => {
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    // F024:重连凭据化——断线前捕获座位 token(断线后 socketId 已清,accessor 不可达)
    const token0 = room.getReconnectToken('socket0');
    room.removePlayer('socket0');
    expect(room.getPlayerCount()).toBe(4);

    const reconnected = room.reconnectPlayer('new_socket', 'Player0', token0);
    expect(reconnected).toBe('reconnected');
    expect(room.getPlayerCount()).toBe(5);
    expect(room.getSocketId('player_0')).toBe('new_socket');

    expect(emitToRoom).toHaveBeenCalledWith('room:playerReconnected', expect.any(Object));
  });

  it('should not reconnect with wrong name', async () => {
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    room.removePlayer('socket0');

    // F024:未知名 → no-seat(无此断线座位;回落新入座路径)
    const reconnected = room.reconnectPlayer('new_socket', 'WrongName');
    expect(reconnected).toBe('no-seat');
  });

  // ===== F002 断线重连端到端验证 =====

  function setupRunningGame(): void {
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `Player${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }
  }

  it('F002 E2E: 重连玩家收到专属视角 game:state（自己明牌、对手暗牌）', async () => {
    setupRunningGame();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // F024:凭据认领(断线前捕获座位 token——已随 room:joined 下发本人)
    const token0 = room.getReconnectToken('socket0');
    room.removePlayer('socket0');
    emitToPlayer.mockClear();

    const reconnected = room.reconnectPlayer('new_socket', 'Player0', token0);
    expect(reconnected).toBe('reconnected');

    // 重连玩家收到专属广播
    const stateCall = emitToPlayer.mock.calls.find(
      (c) => c[0] === 'new_socket' && c[1] === 'game:state',
    );
    expect(stateCall).toBeDefined();

    const state = stateCall![2] as any;
    const mine = state.players.find((p: any) => p.id === 'player_0');
    const other = state.players.find((p: any) => p.id !== 'player_0');

    // 自己手牌非空且为明牌；对手手牌全部模糊化为牌背（隐私保护）
    expect(mine.hand.length).toBeGreaterThan(0);
    expect(mine.hand.every((c: any) => c.name !== 'card_back')).toBe(true);
    expect(other.hand.every((c: any) => c.name === 'card_back')).toBe(true);
    expect(other.hand.length).toBeGreaterThan(0);
  }, 8000);

  it('F002 E2E: 当前玩家出牌阶段中途断线，游戏自动推进不死锁', async () => {
    setupRunningGame();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const game = (room as any).game;
    expect(game).not.toBeNull();
    const currentId: string = game.getCurrentPlayer().id;

    // 出牌阶段中途断线（phaseStart 已过、超时跳过逻辑未挂上）
    room.removePlayer(room.getSocketId(currentId)!);

    // 断线方出牌阶段自动结束(1s) + 弃牌阶段自动处理(1s)后应轮到下家
    await new Promise((resolve) => setTimeout(resolve, 2600));

    const stillAlive = (room as any).game;
    expect(stillAlive).not.toBeNull();
    const nextId: string = stillAlive.getCurrentPlayer().id;
    expect(nextId).not.toBe(currentId);
  }, 10000);

  it('F002 E2E: 所有玩家断线后房间销毁、游戏清空', async () => {
    setupRunningGame();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((room as any).game).not.toBeNull();

    for (let i = 0; i < 5; i++) {
      room.removePlayer(`socket${i}`);
    }

    expect((room as any).game).toBeNull();
    expect(emitToRoom).toHaveBeenCalledWith('room:playerDisconnected', expect.any(Object));
  }, 8000);

  it('F003 AC-12: 自定义武将可加入在线房间选将池', () => {
    const customHero: HeroDefinition = {
      id: 'custom_yj',
      name: '英杰',
      faction: 'shu',
      maxHp: 4,
      gender: 'male',
      skills: [
        {
          id: 'yj_skill',
          name: '英姿',
          description: '出牌阶段限一次，摸一张牌',
          type: 'active',
          trigger: 'phaseStart:play',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const customRoom = new GameRoom(
      'room_custom',
      { mode: 'identity-5' },
      (socketId, event, data) => emitToPlayer(socketId, event, data),
      (event, data) => emitToRoom(event, data),
      [customHero],
    );

    customRoom.addPlayer('socket1', 'Player1');
    expect(emitToPlayer).toHaveBeenCalledWith(
      'socket1',
      'room:heroChoices',
      expect.objectContaining({ heroChoices: expect.any(Array) }),
    );

    // 玩家选自定义武将
    const player = (customRoom as any).players[0];
    player.heroChoices = ['custom_yj'];
    customRoom.selectHero('socket1', 'custom_yj');

    expect(player.heroId).toBe('custom_yj');
    expect(player.faction).toBe('shu'); // faction 从自定义武将定义取，不是 fallback 'qun'
  });

  it('F003 AC-12: 自定义武将在在线房间游戏开始时不崩溃', async () => {
    const customHero: HeroDefinition = {
      id: 'custom_test_hero',
      name: '测试将',
      faction: 'wei',
      maxHp: 4,
      skills: [
        {
          id: 'cth_skill',
          name: '抵挡',
          description: '被动技',
          type: 'passive',
          trigger: 'damageAfter',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const customRoom = new GameRoom(
      'room_game',
      { mode: '1v1' },
      (socketId, event, data) => {},
      (event, data) => {},
      [customHero],
    );

    // 1v1 模式 2 玩家
    addPlayerWithHero(customRoom, 'socket1', 'P1', 'liubei');
    // P2 选自定义武将：先 addPlayer，再覆盖 heroChoices 让其可选自定义武将
    customRoom.addPlayer('socket2', 'P2');
    const p2 = (customRoom as any).players[1];
    p2.heroChoices = ['custom_test_hero'];
    customRoom.selectHero('socket2', 'custom_test_hero');
    customRoom.setReady('socket1', true);
    customRoom.setReady('socket2', true);

    await new Promise((resolve) => setTimeout(resolve, 10));

    const game = (customRoom as any).game;
    expect(game).not.toBeNull();
    // 游戏不崩溃即验证通过
  });
});

describe('SocketResponseProvider', () => {
  let emitSpy: ReturnType<typeof vi.fn>;
  let provider: SocketResponseProvider;

  beforeEach(() => {
    emitSpy = vi.fn();
    provider = new SocketResponseProvider(emitSpy);
  });

  it('should emit prompt on askForResponse', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
        timeout: 30,
      },
      mockPlayer,
      mockGame,
    );

    // F045:wire 副本增广 remainingMs(additive)——旧「emit 原对象」契约钉随扩展退役换新钉
    expect(emitSpy).toHaveBeenCalledWith('player_0', {
      type: 'respondCard',
      message: 'Test prompt',
      cardFilter: { types: ['dodge'] },
      timeout: 30,
      remainingMs: 30000,
    });

    provider.handleResponse('player_0', { type: 'pass' });
    await promise;
  });

  it('should return false when no pending response for player', () => {
    const result = provider.handleResponse('player_0', { type: 'playCard', cardId: 'card_1' });
    expect(result).toBe(false);
  });

  it('should handle response with pass', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
      },
      mockPlayer,
      mockGame,
    );

    const result = provider.handleResponse('player_0', { type: 'pass' });
    expect(result).toBe(true);

    const response = await promise;
    expect(response.type).toBe('none');
  });

  it('should handle response with card ID from hand', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [{ id: 'card_1', name: '闪', suit: 'diamond' as const, number: 12, type: 'basic' as const }],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
      },
      mockPlayer,
      mockGame,
    );

    const result = provider.handleResponse('player_0', { type: 'playCard', cardId: 'card_1' });
    expect(result).toBe(true);

    const response = await promise;
    expect(response.type).toBe('dodge');
    expect(response.card?.id).toBe('card_1');
    expect(response.card?.name).toBe('闪');
  });

  // F001 V2-A: 响应找卡域收窄回手牌——装备区牌不可冒充响应(原"特性测试"实为漏洞固化,断言反转)
  it('should NOT accept card ID from equipment zone (V2-A fix)', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: { id: 'eq_1', name: '青龙偃月刀', suit: 'diamond' as const, number: 12, type: 'equip' as const }, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
      },
      mockPlayer,
      mockGame,
    );

    provider.handleResponse('player_0', { type: 'playCard', cardId: 'eq_1' });

    const response = await promise;
    expect(response.type).toBe('none');
    expect(response.card).toBeUndefined();
  });

  // V2-A 同理:判定区牌亦不得冒充响应
  it('should NOT accept card ID from judge cards (V2-A fix)', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [{ id: 'card_1', name: '闪电', suit: 'spade' as const, number: 2, type: 'trick' as const }],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['nullify'] },
      },
      mockPlayer,
      mockGame,
    );

    provider.handleResponse('player_0', { type: 'playCard', cardId: 'card_1' });

    const response = await promise;
    expect(response.type).toBe('none');
    expect(response.card).toBeUndefined();
  });

  it('should return none when card not found', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
      },
      mockPlayer,
      mockGame,
    );

    const result = provider.handleResponse('player_0', { type: 'playCard', cardId: 'card_999' });
    expect(result).toBe(true);

    // V2-A 收窄语义:找不到有效手牌卡(含伪造 ID)= 无效响应,统一按放弃(none)处理
    const response = await promise;
    expect(response.type).toBe('none');
    expect(response.card).toBeUndefined();
  });

  it('should cancel all pending responses', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['dodge'] },
      },
      mockPlayer,
      mockGame,
    );

    expect(provider.hasPending('player_0')).toBe(true);

    provider.cancelAll();

    expect(provider.hasPending('player_0')).toBe(false);
  });

  it('should return correct response type based on cardFilter', async () => {
    const mockPlayer = {
      id: 'player_0',
      name: 'Player',
      heroId: 'liubei',
      faction: 'shu' as const,
      hp: 3,
      maxHp: 3,
      hand: [{ id: 'card_1', name: '闪', suit: 'diamond' as const, number: 12, type: 'basic' as const }],
      equipment: { weapon: undefined, armor: undefined, horsePlus: undefined, horseMinus: undefined },
      judgeCards: [],
      isDead: false,
      identity: 'loyalist' as const,
      isChained: false,
      isTurnedOver: false,
    };
    const mockGame = {
      getPlayer: vi.fn().mockReturnValue(mockPlayer),
    } as any;

    const promise = provider.askForResponse(
      {
        type: 'respondCard',
        message: 'Test prompt',
        cardFilter: { types: ['slash', 'peach'] },
      },
      mockPlayer,
      mockGame,
    );

    provider.handleResponse('player_0', { type: 'playCard', cardId: 'card_1' });

    const response = await promise;
    expect(response.type).toBe('slash');
  });
});
