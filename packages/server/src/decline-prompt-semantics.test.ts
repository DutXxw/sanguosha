import { describe, it, expect } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { AutoResponseProvider } from '@sanguosha/engine';
import { GameRoom } from './GameRoom.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { SocketResponseProvider } from './SocketResponseProvider.js';

/**
 * F039 攒批(pacing 修单终审注记#2,任务 000464 收口遗留):窗弃权与回合「过」
 * 分语义。修前 client/测试自动弃权器对询问窗弃权发的都是 `pass`——窗在位时被
 * SocketResponseProvider.handleResponse 拦截为放弃应答,窗已关(超时自动弃权/双
 * 应答器竞态下另一应答器先到)时迟到漏发的 `pass` 落穿 switch:若当前恰为该玩家
 * 出牌阶段,直接 endPlayPhase 误终整回合。
 * 修法:新增 `declinePrompt` 专用窗弃权 action——
 * ①shared/socketClient 类型面;②provider 窗内归一化 declinePrompt→pass(四条窗型
 *   分支既有语义零改,老 client 的 pass 弃权向后兼容);③GameRoom/OfflineGameMode
 *   switch 显式 case 'declinePrompt': return false(无窗在位零副作用,永不触达
 *   endPlayPhase);④client 三处窗弃权(g观星 skip/放弃响应/技能目标放弃)+测试
 *   自动弃权器改发 declinePrompt,`pass` 从此只承载回合「过」单一语义。
 */

describe('SocketResponseProvider:declinePrompt 窗内归一化(与 pass 同路)', () => {
  function makeProvider() {
    const prompts: string[] = [];
    const provider = new SocketResponseProvider((_playerId, prompt) =>
      prompts.push(`${_playerId}:${prompt.type}`),
    );
    const player = { id: 'p1', hand: [] } as any;
    const game = { getPlayer: () => player } as unknown as Game;
    return { provider, player, game };
  }

  it('观星窗 declinePrompt → cancelled 不发动(RED:修前走空划分 else 分支,非 cancelled)', async () => {
    const { provider, player, game } = makeProvider();
    const p = provider.askForResponse(
      { type: 'viewTopRearrange', message: '观星', cards: [], timeout: 30 } as any,
      player,
      game,
    );
    expect(provider.handleResponse('p1', { type: 'declinePrompt' } as never)).toBe(true);
    await expect(p).resolves.toMatchObject({ playerId: 'p1', type: 'none', cancelled: true });
  });

  it('optionalConfirm 窗 declinePrompt → none(契约钉:双雄/颂威族放弃窗零副作用)', async () => {
    const { provider, player, game } = makeProvider();
    const p = provider.askForResponse(
      { type: 'optionalConfirm', message: '是否发动?', skillOptions: [], timeout: 30 } as any,
      player,
      game,
    );
    expect(provider.handleResponse('p1', { type: 'declinePrompt' } as never)).toBe(true);
    await expect(p).resolves.toMatchObject({ playerId: 'p1', type: 'none' });
  });

  it('窗内 pass 语义保持(向后兼容:未升级 client 仍可 pass 弃权)', async () => {
    const { provider, player, game } = makeProvider();
    const p = provider.askForResponse(
      { type: 'viewTopRearrange', message: '观星', cards: [], timeout: 30 } as any,
      player,
      game,
    );
    expect(provider.handleResponse('p1', { type: 'pass' } as never)).toBe(true);
    await expect(p).resolves.toMatchObject({ playerId: 'p1', type: 'none', cancelled: true });
  });
});

describe('GameRoom:无窗 declinePrompt 零副作用(不误终出牌阶段)', () => {
  function setupRoom() {
    const room = new GameRoom(
      'room_decline_t1',
      { mode: 'kof' },
      () => {},
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    return room;
  }

  function getGame(room: GameRoom): Game {
    return (room as unknown as { game: Game }).game;
  }

  it('出牌阶段当前行动者发 declinePrompt → 拒绝,相位/回合零扰动', async () => {
    const room = setupRoom();
    await new Promise((r) => setTimeout(r, 60)); // 开局装配
    const game = getGame(room);
    game.setResponseProvider(new AutoResponseProvider());

    expect(game.getCurrentPlayer().id).toBe('player_0'); // 座位 0 先手
    const accepted = room.handleAction('s1', { type: 'declinePrompt' } as never);
    expect(accepted).toBe(false); // 无窗在位=迟到/漏发弃权,零副作用
    expect(game.getCurrentPlayer().id).toBe('player_0'); // 回合未移交
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play'); // 出牌阶段未误终
  });

  it('对照:同现场 pass=true 且终出牌阶段(语义分离的另一半,pass 专责回合「过」)', async () => {
    const room = setupRoom();
    await new Promise((r) => setTimeout(r, 60));
    const game = getGame(room);
    game.setResponseProvider(new AutoResponseProvider());

    expect(game.getCurrentPlayer().id).toBe('player_0');
    const accepted = room.handleAction('s1', { type: 'pass' } as never);
    expect(accepted).toBe(true);
    expect(game.getPhaseMachine().getCurrentPhase()).not.toBe('play'); // pass=出牌阶段结束
  });
});

describe('OfflineGameMode:同构防线(离线轴同款 declinePrompt 零副作用)', () => {
  it('人类出牌阶段 declinePrompt → 拒绝,相位/回合零扰动', async () => {
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'],
      emitToHuman: () => {},
      mode: 'kof',
    });
    mode.start();
    await new Promise((r) => setTimeout(r, 100)); // 开局装配
    const game = mode.getGame();
    expect(game.getCurrentPlayer().id).toBe('human_1'); // 人类先手(座位 0)

    const accepted = mode.handleHumanAction({ type: 'declinePrompt' } as never);
    expect(accepted).toBe(false); // RED 断言:switch 无此 case 时靠 fallthrough,显式 case 后仍 false
    expect(game.getCurrentPlayer().id).toBe('human_1');
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
  });
});
