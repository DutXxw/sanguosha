import { describe, it, expect } from 'vitest';
import { OfflineGameMode } from '../src/game/OfflineGameMode.js';

describe('OfflineGameMode 集成', () => {
  it('应该成功初始化并启动离线游戏', () => {
    const events: { event: string; data: unknown }[] = [];

    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: (event, data) => events.push({ event, data }),
    });

    game.start();
    expect(game.isStarted()).toBe(true);
    expect(events.some((e) => e.event === 'game:start')).toBe(true);
    expect(events.some((e) => e.event === 'game:state')).toBe(true);
  });

  it('人类玩家选曹操时阵营应为 wei', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'caocao',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.faction).toBe('wei');
  });

  it('人类玩家选孙权时阵营应为 wu', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'sunquan',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.faction).toBe('wu');
  });

  it('人类 pass 出牌阶段后应进入弃牌阶段', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    // human 是 lord（第一个玩家），start 后进入 play phase
    const phaseBefore = game.getGame().getPhaseMachine().getCurrentPhase();
    expect(phaseBefore).toBe('play');

    const result = game.handleHumanAction({ type: 'pass' });
    expect(result).toBe(true);

    // endPlayPhase 后进入 discard phase
    const phaseAfter = game.getGame().getPhaseMachine().getCurrentPhase();
    expect(phaseAfter).toBe('discard');
  });

  it('应该处理 playCard action', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const human = game.getGame().getPlayer('human')!;
    expect(human.hand.length).toBeGreaterThan(0);

    // 尝试出第一张牌（可能失败，但不应该崩溃）
    const firstCard = human.hand[0];
    const result = game.handleHumanAction({
      type: 'playCard',
      cardId: firstCard.id,
    });
    expect(result).toBe(true);
  });

  it('AI 回合应该自动执行不崩溃', async () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    // human pass play phase
    game.handleHumanAction({ type: 'pass' });

    // human pass discard phase (hand should be <= hp for lord with 5 cards)
    const human = game.getGame().getPlayer('human')!;
    const req = game.getGame().getDiscardRequirement('human');
    if (req === 0) {
      game.handleHumanAction({ type: 'pass' });
    }

    // 等 AI 回合执行
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // 游戏应该还在运行（没崩溃）
    expect(game.getGame().getStatus()).toBe('running');
  }, 10000);
});
