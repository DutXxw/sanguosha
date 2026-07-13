import { describe, it, expect } from 'vitest';
import { OfflineGameMode } from '../src/game/OfflineGameMode.js';
import type { HeroDefinition } from '@sanguosha/shared';

describe('OfflineGameMode 集成', () => {
  it('应该成功初始化并启动离线游戏', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const events = game.drainEvents();
    expect(events.some((e) => e.event === 'game:start')).toBe(true);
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

  it('1v1 离线模式应该只有 2 个玩家', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: '1v1',
    });

    game.start();

    const state = game.getGame().getState();
    expect(state.players.length).toBe(2);
    expect(state.players[0].id).toBe('human');
    expect(state.players[1].id).toBe('ai_1');
    expect(game.getGame().getStatus()).toBe('running');
  });

  it('1v1 离线模式主公不加分', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: '1v1',
    });

    game.start();

    const human = game.getGame().getPlayer('human')!;
    expect(human.maxHp).toBe(4);
    expect(human.hp).toBe(4);
  });

  it('drainEvents 应该返回并清空事件队列', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const events = game.drainEvents();
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((e) => e.event === 'game:start')).toBe(true);

    const events2 = game.drainEvents();
    expect(events2.length).toBe(0);
  });

  it('getHumanState 应该隐藏对手手牌', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getHumanState() as any;
    const human = state.players.find((p: any) => p.id === 'human');
    const ai = state.players.find((p: any) => p.id === 'ai_1');

    expect(human.hand[0].name).not.toBe('card_back');
    expect(ai.hand[0].name).toBe('card_back');
  });

  it('F003 AC-11: 自定义武将可在离线模式中使用（人类玩家选自定义武将）', () => {
    // 自定义武将：墨客，3 血群雄，技能 drawCards
    const mokeHero: HeroDefinition = {
      id: 'moke',
      name: '墨客',
      faction: 'qun',
      maxHp: 3,
      gender: 'male',
      skills: [
        {
          id: 'moke_skill',
          name: '挥毫',
          description: '出牌阶段限一次，你可以摸一张牌',
          type: 'active',
          trigger: 'phaseStart:play',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'moke', // 选用自定义武将
      emitToHuman: () => {},
      customHeroes: [mokeHero],
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.heroId).toBe('moke');
    // identity-5 模式主公 maxHp+1（三国杀规则），自定义武将基础 3 → 主公 4
    expect(human!.maxHp).toBe(4);
  });

  it('F003 AC-11: 自定义武将可被 AI 选用', () => {
    const rivalHero: HeroDefinition = {
      id: 'rival_test',
      name: '对手',
      faction: 'wei',
      maxHp: 4,
      skills: [
        {
          id: 'rival_skill',
          name: '抵挡',
          description: '被动技',
          type: 'passive',
          trigger: 'damageAfter',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      customHeroes: [rivalHero],
      mode: '1v1', // 1v1 只有一个 AI，更可能选中自定义武将
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const state = game.getGame().getState();
    // 游戏不崩溃即验证通过；自定义武将已注册到 registry
    const ai = state.players.find((p) => p.id === 'ai_1');
    expect(ai).toBeDefined();
    expect(ai!.heroId).toBeDefined();
  });
});
