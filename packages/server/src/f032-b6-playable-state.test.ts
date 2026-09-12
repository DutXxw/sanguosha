// F032 批6:出牌阶段可出性权威投影随 viewer 状态下行(server 面)。
// spec: docs/features/F032-card-highlight.md 批6 段(批1 留档②兑现)。
// 三条下行通道(getHumanState REST 轮询/Offline broadcast/GameRoom broadcast)同形状
// ——playableCardIds 挂 viewer 自己的 player 对象,门=该 viewer 是当前行动者且处于
// 出牌阶段(引擎单源 derivePlayableCardIds,server 零新增规则只做时机门)。
// 零污染契约:非当前行动者/非出牌阶段字段缺席——旧 client 载荷形状零变化。
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

interface WirePlayerView {
  id?: string;
  playableCardIds?: string[];
}

interface StateView {
  currentPhase?: string;
  currentPlayerId?: string;
  players?: WirePlayerView[];
}

afterEach(() => {
  vi.useRealTimers();
});

function makeOfflineMode(): OfflineGameMode {
  return new OfflineGameMode({
    humanPlayerId: 'human_1',
    humanName: '玩家',
    humanHeroId: 'liubei',
    humanLineup: ['liubei', 'caocao', 'sunquan'],
    emitToHuman: () => {},
    mode: 'kof',
  });
}

/** 弃牌阶段人机交接驱动:pass 后手牌>hp 时游戏等人类弃牌,弃够 req 才轮到 AI */
function discardToRequirement(mode: OfflineGameMode, game: Game): void {
  const req = game.getDiscardRequirement('human_1');
  if (req > 0) {
    const hand = game.getPlayer('human_1')!.hand;
    mode.handleHumanAction({
      type: 'discard',
      cardIds: hand.slice(0, req).map((c) => c.id),
    });
  }
}

describe('F032 批6:playableCardIds 随 viewer 状态下行', () => {
  it('红:offline 人类出牌阶段 game:state → viewer player 含 playableCardIds 且与引擎直调逐位一致', async () => {
    vi.useFakeTimers();
    const mode = makeOfflineMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);

    const states = mode.drainEvents().filter((e) => e.event === 'game:state');
    expect(states.length).toBeGreaterThan(0);
    const last = states[states.length - 1].data as StateView;
    expect(last.currentPhase).toBe('play'); // 前置:人类首回合出牌阶段
    expect(last.currentPlayerId).toBe('human_1');
    const me = last.players!.find((p) => p.id === 'human_1');
    expect(Array.isArray(me!.playableCardIds)).toBe(true); // RED:当前字段缺席
    // 引擎单源一致(server 只做时机门,不另起判面)
    const game = (mode as unknown as { game: Game }).game;
    expect(me!.playableCardIds).toEqual(game.derivePlayableCardIds('human_1'));
  });

  it('钉(零污染):非人类回合(AI 行动中)的 game:state → human player 不含该字段', async () => {
    vi.useFakeTimers();
    const mode = makeOfflineMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const game = (mode as unknown as { game: Game }).game;
    mode.handleHumanAction({ type: 'pass' }); // 出牌阶段"过"→ 弃牌阶段
    await vi.advanceTimersByTimeAsync(100);
    discardToRequirement(mode, game); // 弃够 req → 移交 AI 回合
    await vi.advanceTimersByTimeAsync(3000);

    const states = mode.drainEvents().filter((e) => e.event === 'game:state');
    const aiTurnStates = states.filter(
      (e) => (e.data as StateView).currentPlayerId !== 'human_1',
    );
    expect(aiTurnStates.length).toBeGreaterThan(0);
    for (const s of aiTurnStates) {
      const me = (s.data as StateView).players!.find((p) => p.id === 'human_1');
      expect(me).toBeDefined();
      expect(me!.playableCardIds).toBeUndefined(); // 回合门关死,字段缺席
    }
  });

  it('红:online GameRoom 出牌阶段 → 当前行动者在自己视角挂 playableCardIds,他人视角/席位零污染', async () => {
    vi.useFakeTimers();
    const toPlayer: { socketId: string; event: string; data: unknown }[] = [];
    const room = new GameRoom(
      'room_f032_b6',
      { mode: 'kof' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data }),
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    await vi.advanceTimersByTimeAsync(100);

    // s1 视角(player_0=当前行动者)
    const s1States = toPlayer
      .filter((e) => e.socketId === 's1' && e.event === 'game:state')
      .map((e) => e.data as StateView);
    expect(s1States.length).toBeGreaterThan(0);
    const s1Last = s1States[s1States.length - 1];
    expect(s1Last.currentPhase).toBe('play');
    expect(s1Last.currentPlayerId).toBe('player_0');
    const cur = s1Last.players!.find((p) => p.id === 'player_0');
    expect(Array.isArray(cur!.playableCardIds)).toBe(true); // RED:当前字段缺席
    const other = s1Last.players!.find((p) => p.id === 'player_1');
    expect(other!.playableCardIds).toBeUndefined(); // 席位轴零污染:仅当前行动者挂

    // s2 视角(viewer=player_1 非当前行动者):全员零污染(viewer 门)
    const s2States = toPlayer
      .filter((e) => e.socketId === 's2' && e.event === 'game:state')
      .map((e) => e.data as StateView);
    const s2Last = s2States[s2States.length - 1];
    for (const p of s2Last.players ?? []) {
      expect(p.playableCardIds).toBeUndefined();
    }
  });
});
