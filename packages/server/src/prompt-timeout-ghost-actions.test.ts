import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';
import { SocketResponseProvider } from './SocketResponseProvider.js';

/**
 * operator 实测 bug(2026-09-04):1v1 对方出杀、闪询问时人类"莫名摸两张",
 * 后续回合乱套。根因链(代码实证):
 * ①引擎响应窗 timeout=30s,SocketResponseProvider 超时自动弃权 pending.delete
 *   +resolve none——对客户端零通知;
 * ②客户端 promptQueue 仅 game:over 清空,陈旧询问窗永远滞留;
 * ③超时后回合照常推进(杀命中→AI 收尾→人类回合摸2)——操作者在陈旧窗可见下
 *   看到手牌 +2,误读为"询问时摸牌";
 * ④陈旧窗迟到点击 hasPending=false 落穿 switch:「过」在自己出牌阶段直接
 *   endPlayPhase 跳过整回合;「闪」useCard 被引擎拒(零副作用但报错)——"乱套"。
 * 本批三层修:provider 超时/取消回调 onPromptClosed → 双通道下发 game:promptClosed;
 * 驱动层幽灵动作防线(非本方回合 switch 路径动作全拒,含越序出牌漏洞面);
 * 客户端监听事件清窗。
 */

function makeCard(
  id: string,
  name: string,
  type: 'basic' | 'trick' | 'equip',
  suit: 'spade' | 'heart' | 'club' | 'diamond' = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type } as any;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('SocketResponseProvider:超时/取消的 promptClosed 回调机制', () => {
  it('询问超时自动弃权 → onPromptClosed(playerId, timeout) + resolve none', async () => {
    vi.useFakeTimers();
    const closed: { playerId: string; reason: string }[] = [];
    const prompts: string[] = [];
    const provider = new SocketResponseProvider(
      (playerId, prompt) => prompts.push(`${playerId}:${prompt.type}`),
      (playerId, reason) => closed.push({ playerId, reason }),
    );
    const player = { id: 'p1', hand: [] } as any;
    const game = { getPlayer: () => player } as unknown as Game;

    const p = provider.askForResponse(
      { type: 'response', message: '出闪?', cardFilter: { types: ['dodge'] }, timeout: 0.03 } as any,
      player,
      game,
    );
    expect(prompts).toEqual(['p1:response']);
    await vi.advanceTimersByTimeAsync(50);
    await expect(p).resolves.toEqual({ playerId: 'p1', type: 'none' }); // RED:超时静默
    expect(closed).toEqual([{ playerId: 'p1', reason: 'timeout' }]); // RED:零通知
  });

  it('正常应答不触发 promptClosed(防过度通知)', async () => {
    vi.useFakeTimers();
    const closed: { playerId: string; reason: string }[] = [];
    const provider = new SocketResponseProvider(
      () => {},
      (playerId, reason) => closed.push({ playerId, reason }),
    );
    const dodge = makeCard('d1', '闪', 'basic');
    const player = { id: 'p1', hand: [dodge] } as any;
    const game = { getPlayer: () => player } as unknown as Game;

    const p = provider.askForResponse(
      { type: 'response', message: '出闪?', cardFilter: { types: ['dodge'] }, timeout: 30 } as any,
      player,
      game,
    );
    provider.handleResponse('p1', { type: 'playCard', cardId: 'd1' } as any);
    await expect(p).resolves.toMatchObject({ playerId: 'p1', type: 'dodge' });
    expect(closed).toEqual([]); // 客户端自己发的应答自己关窗,无需通知
  });
});

describe('Offline 轴:闪询问 30s 超时(客户端不可见性根因)', () => {
  function makeMode() {
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'], // 显式钉编队:AI=剩余池价值 top-3,首将=lvbu(无双)
      emitToHuman: () => {},
      mode: 'kof', // F008 批2:编队/轮换行为面归 'kof'(原 1v1 轮换制)
    });
    // 注意:不替换 provider——本批测的就是真实 SocketResponseProvider 的 30s 超时面。
    // 事件经 mode.drainEvents() 读取(config.emitToHuman 被构造函数覆写为内部 eventQueue,
    // 传入回调不生效——事件唯一出口是 eventQueue)。
    return { mode };
  }

  /** 开局→人类压牌免弃→过→AI 回合装配(摸2)完成后→AI 手牌钉唯一杀 */
  async function driveToSlashPrompt(mode: OfflineGameMode) {
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = mode.getGame();
    expect(game.getCurrentPlayer().id).toBe('human_1'); // 人类先手(座位0)
    const human = game.getPlayer('human_1')!;
    human.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')]; // 2<hp4 免弃牌
    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await vi.advanceTimersByTimeAsync(0); // 弃牌req=0自动移交→AI回合装配(AI摸2)落定
    const ai = game.getPlayer('ai_1')!;
    ai.hand = [makeCard('s1', '杀', 'basic')]; // 摸牌后钉手牌,确定性出杀
    await vi.advanceTimersByTimeAsync(700); // runAITurn 500ms + AI 出杀落prompt
    return { game, human, ai };
  }

  it('超时自动弃权 → game:promptClosed 事件下发(RED:当前零通知),回合照常推进', async () => {
    vi.useFakeTimers();
    const { mode } = makeMode();
    const { game, human } = await driveToSlashPrompt(mode);
    const events = mode.drainEvents();

    // 人类收到闪询问窗(陈旧窗的前身)
    expect(events.some((e) => e.event === 'game:prompt')).toBe(true);

    await vi.advanceTimersByTimeAsync(31_000); // 30s 超时 + 杀结算落定

    // 核心断言(RED):服务端必须显式告知"询问已失效"
    const closed = [...events, ...mode.drainEvents()].find((e) => e.event === 'game:promptClosed');
    expect(closed).toBeDefined();
    expect((closed!.data as { playerId: string; reason: string }).reason).toBe('timeout');

    await vi.advanceTimersByTimeAsync(3_000); // AI 收尾 + 移交
    // 回合照常推进的真相面:AI 收尾→人类回合开始摸 2——operator 看到的"莫名摸 2"
    expect(game.getCurrentPlayer().id).toBe('human_1');
    expect(game.getState().currentPhase).toBe('play');
    expect(human.hand.length).toBe(4); // 2 闪 + 摸 2(人类自己回合的合法摸牌阶段)
  });

  it('超时后 AI 回合收尾窗口内,陈旧窗迟到出牌被拒(幽灵动作防线,RED:当前受理)', async () => {
    vi.useFakeTimers();
    const { mode } = makeMode();
    const { game, human } = await driveToSlashPrompt(mode);

    await vi.advanceTimersByTimeAsync(30_000); // 恰好超时:杀结算落定,AI 停在 pacing(600ms) 未尽
    expect(game.getCurrentPlayer().id).toBe('ai_1'); // 仍在 AI 回合

    const handBefore = human.hand.length;
    const accepted = mode.handleHumanAction({
      type: 'playCard',
      cardId: 'd1', // 陈旧闪窗的迟到点击
      targetIds: [],
    });
    expect(accepted).toBe(false); // RED:无防线时 true(useCard 越序受理——引擎不校验回合归属)
    expect(human.hand.length).toBe(handBefore); // 零副作用

    await vi.advanceTimersByTimeAsync(2_000); // AI 收尾照常,回合移交
    expect(game.getCurrentPlayer().id).toBe('human_1');
  });

  it('人类"过"后 AI 回合恰好单驱动(takeTurn 恰一次)——RED:当前 pass 分支直调+autoEnd 双臂双驱动', async () => {
    vi.useFakeTimers();
    const { mode } = makeMode();
    await driveToSlashPrompt(mode);
    // driveToSlashPrompt 内部已推进完整流程;此处换一个更直接的计数面:
    const mod = await import('./game/OfflineAIPlayer.js');
    let takeCount = 0;
    const origTake = mod.OfflineAIPlayer.prototype.takeTurn;
    mod.OfflineAIPlayer.prototype.takeTurn = async function (...a: unknown[]) {
      takeCount++;
      return origTake.apply(this, a as never);
    };
    try {
      const mode2 = makeMode().mode;
      mode2.start();
      await vi.advanceTimersByTimeAsync(100);
      const g = mode2.getGame();
      const human2 = g.getPlayer('human_1')!;
      human2.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
      expect(mode2.handleHumanAction({ type: 'pass' })).toBe(true);
      await vi.advanceTimersByTimeAsync(0); // 弃牌 req=0 自动移交
      const ai2 = g.getPlayer('ai_1')!;
      ai2.hand = []; // 空手牌:takeTurn 立即 endPhase,双驱动必然双调用
      await vi.advanceTimersByTimeAsync(2_500); // 500ms 启动 + pacing(600+800) 收尾
      expect(takeCount).toBe(1); // RED:双臂时 =2(并发第二驱动乱套根源)
    } finally {
      mod.OfflineAIPlayer.prototype.takeTurn = origTake;
    }
  });

  it('正常应答路径零回归:无双两面闪答满,杀被闪,不误发 promptClosed', async () => {
    vi.useFakeTimers();
    const { mode } = makeMode();
    const { game, human } = await driveToSlashPrompt(mode);
    // AI 首将=lvbu(编队价值降序):无双生效,需连续两张闪才能完全抵消——
    // 第一张答后第二张询问窗开启,须答满
    expect(game.getPlayer('ai_1')!.heroId).toBe('lvbu');

    expect(mode.handleHumanAction({ type: 'playCard', cardId: 'd1', targetIds: [] })).toBe(true);
    await vi.advanceTimersByTimeAsync(0); // 第二张闪询问窗开启
    expect(mode.handleHumanAction({ type: 'playCard', cardId: 'd2', targetIds: [] })).toBe(true);
    await vi.advanceTimersByTimeAsync(2_000); // 杀结算完 + AI 收尾移交

    expect(human.hp).toBe(4); // 两面闪答满,零伤害
    expect(human.hand.length).toBe(2); // 两闪尽出 + 人类回合摸 2
    expect(game.getCurrentPlayer().id).toBe('human_1');
    expect(mode.drainEvents().some((e) => e.event === 'game:promptClosed')).toBe(false); // 应答不发通知
  });
});

describe('GameRoom 在线轴同构(双通道家规)', () => {
  function setupRoom() {
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_prompt_timeout',
      { mode: 'kof' }, // F008:编队/轮换行为面归 'kof'(原 1v1 轮换制)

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

  it('对方回合中迟到出牌被拒(在线幽灵动作防线,RED:当前受理越序 useCard)', async () => {
    vi.useFakeTimers();
    const { room } = setupRoom();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = getGame(room);
    expect(game.getCurrentPlayer().id).toBe('player_0'); // s1 先手

    const s1hand = game.getPlayer('player_0')!;
    s1hand.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')]; // 免弃牌
    expect(room.handleAction('s1', { type: 'pass' } as never)).toBe(true);
    await vi.advanceTimersByTimeAsync(0); // 弃牌 req=0 自动移交 → s2 回合装配
    expect(game.getCurrentPlayer().id).toBe('player_1');

    const handBefore = s1hand.hand.length;
    const accepted = room.handleAction('s1', {
      type: 'playCard',
      cardId: 'd1',
      targetIds: ['player_1'],
    } as never);
    expect(accepted).toBe(false); // RED:无防线时 true——越序 useCard 受理
    expect(s1hand.hand.length).toBe(handBefore);
  });

  it('杀询问 30s 超时自动弃权 → s1 socket 收 game:promptClosed(RED:当前零通知)', async () => {
    vi.useFakeTimers();
    const { room, toPlayer } = setupRoom();
    await vi.advanceTimersByTimeAsync(100);
    const game = getGame(room);
    const p0 = game.getPlayer('player_0')!;
    const p1 = game.getPlayer('player_1')!;

    p0.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
    expect(room.handleAction('s1', { type: 'pass' } as never)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(game.getCurrentPlayer().id).toBe('player_1');

    p1.hand = [makeCard('s1c', '杀', 'basic')]; // s2 回合摸牌后钉唯一杀
    expect(
      room.handleAction('s2', { type: 'playCard', cardId: 's1c', targetIds: ['player_0'] } as never),
    ).toBe(true);
    await vi.advanceTimersByTimeAsync(100); // useCard 链落定,询问窗挂到 s1
    expect(toPlayer.some((m) => m.socketId === 's1' && m.event === 'game:prompt')).toBe(true);

    await vi.advanceTimersByTimeAsync(31_000); // 30s 超时

    const closed = toPlayer.find((m) => m.socketId === 's1' && m.event === 'game:promptClosed');
    expect(closed).toBeDefined(); // RED:当前零通知,陈旧窗滞留
    expect((closed!.data as { playerId: string; reason: string }).reason).toBe('timeout');
  });
});
