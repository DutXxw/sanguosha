import { describe, it, expect } from 'vitest';
import { EventBus } from '../src/events/EventBus.js';
import { PhaseMachine } from '../src/core/PhaseMachine.js';
import { CardPile } from '../src/core/CardPile.js';
import { createStandardDeck } from '../src/cards/standardDeck.js';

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
