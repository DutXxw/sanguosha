import { describe, it, expect, vi } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * operator 实测(2026-09-05 02:03,BACKLOG):「胜利后仍停留在游戏中,而且还能继续出牌」。
 * 驱动层终局守卫(与幽灵动作防线同构,家规):status='finished' 后一切主动动作
 * (pass/useSkill——引擎未单点收口的通道)一律拒绝零副作用。
 * 场景要点:终局常发生在胜者自己回合(我出杀死对方)——此时 getCurrentPlayer()=
 * 胜者本人,既有幽灵防线(非本方回合才拒)拦不住,必须终局前置检查。
 * 引擎侧 useCard 守卫见 engine/test/game-over-guard.test.ts(引擎单点权威面)。
 * harness 注:kof 房编队耗尽才真亡(复活机制)——kill 同一目标 3 次耗尽 3 将。
 */

function exhaustPlayer(game: Game, playerId: string): void {
  for (let i = 0; i < 3; i++) game.killPlayer(playerId);
}

describe('离线轴:终局后主动动作全拒', () => {
  function makeMode() {
    return new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'],
      emitToHuman: () => {},
      mode: 'kof',
    });
  }

  it('终局后 pass/useSkill 拒绝(RED:当前胜者本人回合落穿幽灵防线)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = (mode as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('human_1'); // human 先手

    const aiId = game.getPlayersByIdentity('rebel')[0].id;
    exhaustPlayer(game, aiId);
    expect(game.getStatus()).toBe('finished');

    // 关键场景约束:胜者本人仍是 current(幽灵防线不拦,终局防线必须拦)
    expect(game.getCurrentPlayer().id).toBe('human_1');
    expect(mode.handleHumanAction({ type: 'pass' } as never)).toBe(false);
    expect(mode.handleHumanAction({ type: 'useSkill', skillId: 'rende' } as never)).toBe(false);
  });
});

describe('GameRoom 在线轴同构(双通道家规)', () => {
  function setupRoom() {
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_game_over_guard',
      { mode: 'kof' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    return { room, toPlayer };
  }

  function getGame(room: GameRoom): Game {
    return (room as unknown as { game: Game }).game;
  }

  it('终局后主动动作全拒(RED:当前受理)', async () => {
    vi.useFakeTimers();
    const { room } = setupRoom();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = getGame(room);
    expect(game.getCurrentPlayer().id).toBe('player_0'); // s1 先手

    const loserId = game.getPlayersByIdentity('rebel')[0].id;
    exhaustPlayer(game, loserId);
    expect(game.getStatus()).toBe('finished');
    expect(game.getCurrentPlayer().id).toBe('player_0'); // 胜者本人回合,幽灵防线不拦

    expect(room.handleAction('s1', { type: 'pass' } as never)).toBe(false);
    expect(room.handleAction('s1', { type: 'useSkill', skillId: 'rende' } as never)).toBe(false);
  });
});
