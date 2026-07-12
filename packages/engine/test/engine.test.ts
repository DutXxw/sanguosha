import { describe, it, expect } from 'vitest';
import { EventBus } from '../src/events/EventBus.js';
import { PhaseMachine } from '../src/core/PhaseMachine.js';
import { CardPile } from '../src/core/CardPile.js';
import { createStandardDeck } from '../src/cards/standardDeck.js';
import { Game } from '../src/core/Game.js';
import type { PlayerConfig } from '../src/core/Game.js';

describe('PhaseMachine 阶段状态机', () => {
  it('应该按顺序推进阶段', () => {
    const bus = new EventBus();
    const machine = new PhaseMachine(bus);
    const phases: string[] = [];

    bus.on('phaseStart', (event) => {
      phases.push(event.data.phase as string);
    });

    machine.start();
    expect(machine.getCurrentPhase()).toBe('prepare');

    machine.nextPhase();
    expect(machine.getCurrentPhase()).toBe('judge');

    machine.nextPhase();
    expect(machine.getCurrentPhase()).toBe('draw');

    machine.nextPhase();
    expect(machine.getCurrentPhase()).toBe('play');

    machine.nextPhase();
    expect(machine.getCurrentPhase()).toBe('discard');

    const result = machine.nextPhase();
    expect(result).toBe('end');
  });

  it('应该能跳转到指定阶段', () => {
    const bus = new EventBus();
    const machine = new PhaseMachine(bus);

    machine.start();
    machine.jumpTo('play');
    expect(machine.getCurrentPhase()).toBe('play');
  });

  it('应该能暂停和恢复', () => {
    const bus = new EventBus();
    const machine = new PhaseMachine(bus);

    machine.start();
    machine.pause();
    expect(machine.isRunning()).toBe(false);

    machine.resume();
    expect(machine.isRunning()).toBe(true);
  });

  it('应该能重置', () => {
    const bus = new EventBus();
    const machine = new PhaseMachine(bus);

    machine.start();
    machine.nextPhase();
    machine.reset();
    expect(machine.getCurrentPhase()).toBeNull();
  });
});

describe('CardPile 牌堆', () => {
  it('应该能摸牌', () => {
    const deck = createStandardDeck();
    const pile = new CardPile(deck);

    const cards = pile.draw(2);
    expect(cards.length).toBe(2);
    expect(pile.drawPileSize()).toBe(deck.length - 2);
  });

  it('应该能弃牌', () => {
    const deck = createStandardDeck();
    const pile = new CardPile(deck);

    const cards = pile.draw(3);
    pile.discard(cards.slice(0, 1));
    expect(pile.discardPileSize()).toBe(1);
  });

  it('摸完牌堆后应该自动洗入弃牌堆', () => {
    const deck = createStandardDeck();
    const pile = new CardPile(deck);

    const allCards = pile.draw(deck.length);
    expect(allCards.length).toBe(deck.length);
    expect(pile.drawPileSize()).toBe(0);

    pile.discard(allCards.slice(0, 10));
    const moreCards = pile.draw(5);
    expect(moreCards.length).toBe(5);
  });

  it('应该能看牌', () => {
    const deck = createStandardDeck();
    const pile = new CardPile(deck);

    const top = pile.peek(3);
    expect(top.length).toBe(3);
  });
});

describe('EventBus 事件优先级', () => {
  it('高优先级应该先执行', () => {
    const bus = new EventBus();
    const order: number[] = [];

    bus.on('damageBefore', () => { order.push(1); }, 1);
    bus.on('damageBefore', () => { order.push(2); }, 10);

    bus.emit('damageBefore', {});
    expect(order).toEqual([2, 1]);
  });

  it('off 应该能移除监听器', () => {
    const bus = new EventBus();
    let count = 0;

    const unsub = bus.on('roundStart', () => { count++; });
    bus.emit('roundStart', {});
    expect(count).toBe(1);

    unsub();
    bus.emit('roundStart', {});
    expect(count).toBe(1);
  });
});

describe('1v1 模式', () => {
  it('应该正确初始化 1v1 游戏', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '玩家0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '玩家1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: '1v1' });
    game.start();

    const state = game.getState();
    expect(state.players.length).toBe(2);

    const identities = state.players.map((p) => p.identity);
    expect(identities).toContain('lord');
    expect(identities).toContain('rebel');
    expect(identities).not.toContain('loyalist');
    expect(identities).not.toContain('spy');
  });

  it('1v1 中主公死亡时反贼胜', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '玩家0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '玩家1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: '1v1' });
    game.start();

    const lord = game.getPlayersByIdentity('lord')[0];
    game.killPlayer(lord.id);

    expect(game.getStatus()).toBe('finished');
    expect(game.getWinner()).toBe('rebel');
  });

  it('1v1 中反贼死亡时主公胜', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '玩家0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '玩家1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: '1v1' });
    game.start();

    const rebels = game.getPlayersByIdentity('rebel');
    game.killPlayer(rebels[0].id);

    expect(game.getStatus()).toBe('finished');
    expect(game.getWinner()).toBe('lord');
  });

  it('1v1 主公不额外加血', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '玩家0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '玩家1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: '1v1' });
    game.start();

    const lord = game.getPlayersByIdentity('lord')[0];
    const hero = lord.heroId;
    // liubei maxHp=4, 1v1 不加血
    expect(lord.maxHp).toBe(4);
    expect(lord.hp).toBe(4);
  });
});

describe('8人身份局模式', () => {
  it('应该正确初始化 8 人身份局', () => {
    const players: PlayerConfig[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      name: `玩家${i}`,
      heroId: ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'][i],
      faction: ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'][i] as any,
    }));

    const game = new Game({ players, mode: 'identity-8' });
    game.start();

    const state = game.getState();
    expect(state.players.length).toBe(8);

    const identities = state.players.map((p) => p.identity);
    const counts = identities.reduce((acc, id) => { acc[id] = (acc[id] || 0) + 1; return acc; }, {} as Record<string, number>);
    expect(counts.lord).toBe(1);
    expect(counts.loyalist).toBe(2);
    expect(counts.rebel).toBe(4);
    expect(counts.spy).toBe(1);
  });

  it('8人身份局主公加 1 HP', () => {
    const players: PlayerConfig[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      name: `玩家${i}`,
      heroId: ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'][i],
      faction: ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'][i] as any,
    }));

    const game = new Game({ players, mode: 'identity-8' });
    game.start();

    const lord = game.getPlayersByIdentity('lord')[0];
    expect(lord.maxHp).toBe(5); // liubei 4 + 1
    expect(lord.hp).toBe(5);
  });

  it('8人身份局反贼和内奸全灭时主公方胜', () => {
    const players: PlayerConfig[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      name: `玩家${i}`,
      heroId: ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'][i],
      faction: ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'][i] as any,
    }));

    const game = new Game({ players, mode: 'identity-8' });
    game.start();

    const rebels = game.getPlayersByIdentity('rebel');
    for (const rebel of rebels) {
      game.killPlayer(rebel.id);
    }

    // 反贼全灭但内奸还活着，游戏不应结束
    expect(game.getStatus()).toBe('running');

    // 杀内奸
    const spy = game.getPlayersByIdentity('spy')[0];
    game.killPlayer(spy.id);

    expect(game.getStatus()).toBe('finished');
    expect(game.getWinner()).toBe('lord');
  });
});
