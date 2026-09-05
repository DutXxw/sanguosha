import { describe, it, expect } from 'vitest';
import type { Phase } from '@sanguosha/shared';
import { Game } from '../src/core/Game.js';
import { EventBus } from '../src/events/EventBus.js';
import { PhaseMachine } from '../src/core/PhaseMachine.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';

describe('EventBus 事件总线', () => {
  it('应该能注册和触发事件', () => {
    const bus = new EventBus();
    let called = false;

    bus.on('gameStart', () => {
      called = true;
    });

    bus.emit('gameStart', {});
    expect(called).toBe(true);
  });

  it('应该能取消事件', () => {
    const bus = new EventBus();
    let called = false;

    bus.on('damageBefore', () => {
      called = true;
      return false;
    });

    const event = bus.emit('damageBefore', { amount: 1 });
    expect(called).toBe(true);
    expect(event.cancelled).toBe(true);
  });

  it('once 应该只触发一次', () => {
    const bus = new EventBus();
    let count = 0;

    bus.once('roundStart', () => {
      count++;
    });

    bus.emit('roundStart', {});
    bus.emit('roundStart', {});
    expect(count).toBe(1);
  });
});

describe('Game — 5人身份局初始化', () => {
  it('应该成功初始化游戏', () => {
    const game = new Game({
      players: [
        { id: 'p1', name: '玩家1', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '玩家2', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '玩家3', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '玩家4', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '玩家5', heroId: 'huatuo', faction: 'qun' },
      ],
      mode: 'identity-5',
    });

    expect(game.getStatus()).toBe('waiting');
    const state = game.getState();
    expect(state.players.length).toBe(5);
  });

  it('游戏开始后应该触发 gameStart 事件', () => {
    const game = new Game({
      players: [
        { id: 'p1', name: '玩家1', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '玩家2', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '玩家3', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '玩家4', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '玩家5', heroId: 'huatuo', faction: 'qun' },
      ],
      mode: 'identity-5',
    });

    const eventBus = game.getEventBus();
    let gameStarted = false;

    eventBus.on('gameStart', () => {
      gameStarted = true;
    });

    game.start();
    expect(gameStarted).toBe(true);
    expect(game.getStatus()).toBe('running');
  });
});

describe('标准版牌堆', () => {
  it('应该有141张牌(标准108 + 军争兵粮×3 + 酒×5 + 火攻×3 + 铁索×6 + 藤甲×2 + 火杀×5 + 雷杀×9 F010批4)', () => {
    const deck = createStandardDeck();
    expect(deck.length).toBe(141);
  });

  it('应该能获取牌堆统计', () => {
    const stats = getDeckStats();
    expect(stats.total).toBe(141);
    expect(stats.basic).toBe(74);
    expect(stats.trick).toBe(48);
    expect(stats.equip).toBe(19);
  });
});

describe('标准武将', () => {
  it('应该能获取武将定义', () => {
    const liubei = getHeroById('liubei');
    expect(liubei).toBeDefined();
    expect(liubei!.name).toBe('刘备');
    expect(liubei!.faction).toBe('shu');
    expect(liubei!.skills.length).toBe(2);
  });

  it('5个标准武将都应该存在', () => {
    const ids = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (const id of ids) {
      const hero = getHeroById(id);
      expect(hero).toBeDefined();
      expect(hero!.skills.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('PhaseMachine end 阶段', () => {
  it('应该经过 end 阶段后结束', () => {
    const bus = new EventBus();
    const pm = new PhaseMachine(bus);

    const phases: string[] = [];
    bus.on('phaseStart', (e) => phases.push(`start:${e.data.phase}`));
    bus.on('phaseEnd', (e) => phases.push(`end:${e.data.phase}`));

    pm.start();
    let result: Phase | 'end';
    do {
      result = pm.nextPhase();
    } while (result !== 'end');

    expect(phases).toContain('start:prepare');
    expect(phases).toContain('start:play');
    expect(phases).toContain('start:discard');
    expect(phases).toContain('start:end');
    expect(phases).toContain('end:end');
  });

  it('end 阶段应触发 phaseStart:end 事件', () => {
    const bus = new EventBus();
    const pm = new PhaseMachine(bus);

    let endPhaseStarted = false;
    let endPhaseEnded = false;

    bus.on('phaseStart', (e) => {
      if (e.data.phase === 'end') endPhaseStarted = true;
    });
    bus.on('phaseEnd', (e) => {
      if (e.data.phase === 'end') endPhaseEnded = true;
    });

    pm.start();
    while (pm.nextPhase() !== 'end') { /* drain */ }

    expect(endPhaseStarted).toBe(true);
    expect(endPhaseEnded).toBe(true);
  });
});
