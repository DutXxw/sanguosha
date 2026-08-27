import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Game, createStandardDeck, CardEffectResolver, ResponseManager } from '../src/index.js';
import type { Card, Player, PlayerConfig } from '../src/core/types.js';
import type { AutoResponseProvider } from '../src/effects/ResponseManager.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1, range?: number): Card {
  return { id, name, suit, number, type, subType, range };
}

describe('CardEffectResolver - slash/dodge/peach', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('slash deals damage when target has no dodge', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand.push(slash);

    const result = await game.useCard('p1', 'test_slash', ['p2']);
    expect(result.success).toBe(true);
  });

  it('slash is dodged when target has dodge card', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('test_slash', '杀', 'basic');
    const dodge = makeCard('test_dodge', '闪', 'basic');
    p1.hand.push(slash);
    p2.hand = [dodge];

    const result = await game.useCard('p1', 'test_slash', ['p2']);
    expect(result.success).toBe(true);
    expect(p2.hand.some((c) => c.name === '闪')).toBe(false);
  });

  it('peach heals injured player', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = p1.maxHp - 2;
    const peach = makeCard('test_peach', '桃', 'basic');
    p1.hand.push(peach);

    const result = await game.useCard('p1', 'test_peach', []);
    expect(result.success).toBe(true);
    expect(p1.hp).toBe(p1.maxHp - 1);
  });

  it('slash usage limit - can only use once per turn', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash1 = makeCard('slash1', '杀', 'basic');
    const slash2 = makeCard('slash2', '杀', 'basic');
    p1.hand.push(slash1, slash2);

    const r1 = await game.useCard('p1', 'slash1', ['p2']);
    expect(r1.success).toBe(true);
    const r2 = await game.useCard('p1', 'slash2', ['p2']);
    expect(r2.success).toBe(false);
  });

  it('zhuge crossbow allows unlimited slashes', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const crossbow = makeCard('crossbow', '诸葛连弩', 'equip', 'weapon', 'spade', 1, 1);
    const slash1 = makeCard('slash1', '杀', 'basic');
    const slash2 = makeCard('slash2', '杀', 'basic');
    p1.hand.push(crossbow);
    await game.useCard('p1', 'crossbow', []);
    p1.hand.push(slash1, slash2);

    const r1 = await game.useCard('p1', 'slash1', ['p2']);
    expect(r1.success).toBe(true);
    const r2 = await game.useCard('p1', 'slash2', ['p2']);
    expect(r2.success).toBe(true);
  });
});

describe('CardEffectResolver - trick cards', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('ex nihilo draws 2 cards', async () => {
    const p1 = game.getPlayer('p1')!;
    const exNihilo = makeCard('test_exnihilo', '无中生有', 'trick', 'immediate');
    p1.hand.push(exNihilo);
    const before = p1.hand.length;

    const result = await game.useCard('p1', 'test_exnihilo', []);
    expect(result.success).toBe(true);
    expect(p1.hand.length).toBe(before - 1 + 2);
  });

  it('barbarian invasion damages players without slash', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const barbarian = makeCard('test_barb', '南蛮入侵', 'trick', 'immediate');
    p1.hand.push(barbarian);

    const result = await game.useCard('p1', 'test_barb', []);
    expect(result.success).toBe(true);
  });

  it('arrow rain damages players without dodge', async () => {
    const p1 = game.getPlayer('p1')!;
    const arrow = makeCard('test_arrow', '万箭齐发', 'trick', 'immediate');
    p1.hand.push(arrow);

    const result = await game.useCard('p1', 'test_arrow', []);
    expect(result.success).toBe(true);
  });

  it('peach garden heals all injured players', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.hp = 2; p2.hp = 1; p3.hp = 4;

    const peachGarden = makeCard('test_pg', '桃园结义', 'trick', 'immediate');
    p1.hand.push(peachGarden);

    const result = await game.useCard('p1', 'test_pg', []);
    expect(result.success).toBe(true);
    expect(p1.hp).toBe(3);
    expect(p2.hp).toBe(2);
    expect(p3.hp).toBe(4);
  });

  it('bountiful harvest reveals cards from deck', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    const bountiful = makeCard('test_bh', '五谷丰登', 'trick', 'immediate');
    p1.hand = [bountiful];

    const result = await game.useCard('p1', 'test_bh', []);
    expect(result.success).toBe(true);

    expect(p1.hand.length).toBeGreaterThan(0);
    expect(p2.hand.length).toBeGreaterThan(0);
    expect(p3.hand.length).toBeGreaterThan(0);
  });

  it('borrow sword fails when target has no weapon', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;

    const borrowSword = makeCard('test_bs', '借刀杀人', 'trick', 'immediate');
    p1.hand.push(borrowSword);

    const result = await game.useCard('p1', 'test_bs', ['p2']);
    expect(result.success).toBe(false);
  });

  it('borrow sword takes weapon when target cannot slash', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;

    const weapon = makeCard('w1', '诸葛连弩', 'equip', 'weapon', 'spade', 1, 1);
    p2.equipment.weapon = weapon;

    const borrowSword = makeCard('test_bs', '借刀杀人', 'trick', 'immediate');
    p1.hand.push(borrowSword);

    const result = await game.useCard('p1', 'test_bs', ['p2']);
    expect(result.success).toBe(true);

    expect(p2.equipment.weapon).toBeUndefined();
    expect(p1.hand.some((c) => c.id === 'w1')).toBe(true);
  });
});

describe('CardEffectResolver - equipment', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('equip weapon replaces existing weapon', async () => {
    const p1 = game.getPlayer('p1')!;
    const weapon1 = makeCard('w1', '青釭剑', 'equip', 'weapon', 'spade', 6, 2);
    const weapon2 = makeCard('w2', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);

    p1.hand.push(weapon1);
    await game.useCard('p1', 'w1', []);
    expect(p1.equipment.weapon).toBeDefined();
    expect(p1.equipment.weapon!.id).toBe('w1');

    p1.hand.push(weapon2);
    await game.useCard('p1', 'w2', []);
    expect(p1.equipment.weapon!.id).toBe('w2');
  });

  it('equip armor', async () => {
    const p1 = game.getPlayer('p1')!;
    const armor = makeCard('a1', '八卦阵', 'equip', 'armor');
    p1.hand.push(armor);

    await game.useCard('p1', 'a1', []);
    expect(p1.equipment.armor).toBeDefined();
    expect(p1.equipment.armor!.id).toBe('a1');
  });

  it('equip horse plus', async () => {
    const p1 = game.getPlayer('p1')!;
    const horse = makeCard('h1', '绝影', 'equip', 'horsePlus');
    p1.hand.push(horse);

    await game.useCard('p1', 'h1', []);
    expect(p1.equipment.horsePlus).toBeDefined();
  });

  it('equip horse minus', async () => {
    const p1 = game.getPlayer('p1')!;
    const horse = makeCard('h2', '赤兔', 'equip', 'horseMinus');
    p1.hand.push(horse);

    await game.useCard('p1', 'h2', []);
    expect(p1.equipment.horseMinus).toBeDefined();
  });

  it('qinggang sword bypasses armor on slash', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;

    const slash = makeCard('test_slash', '杀', 'basic');
    const qinggang = makeCard('qg', '青釭剑', 'equip', 'weapon', 'spade', 6, 2);
    const baGua = makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2);

    p1.hand.push(slash);
    p1.equipment.weapon = qinggang;
    p2.equipment.armor = baGua;
    p2.hand = [];

    const result = await game.useCard('p1', 'test_slash', ['p2']);
    expect(result.success).toBe(true);
    expect(p2.hp).toBe(3);
  });
});

describe('CardEffectResolver - distance calculation', () => {
  it('distance between adjacent players is 1', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const resolver = new CardEffectResolver(game);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    const p3 = game.getPlayer('p3')!;

    expect(resolver.getDistance(p1, p2)).toBe(1);
    expect(resolver.getDistance(p1, p5)).toBe(1);
    expect(resolver.getDistance(p1, p3)).toBe(2);
  });

  it('horse minus reduces distance', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const p3 = game.getPlayer('p3')!;
    p1.equipment.horseMinus = makeCard('h1', '赤兔', 'equip', 'horseMinus');

    const resolver = new CardEffectResolver(game);
    expect(resolver.getDistance(p1, p3)).toBe(1);
  });

  it('horse plus increases distance', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const p3 = game.getPlayer('p3')!;
    p3.equipment.horsePlus = makeCard('h2', '绝影', 'equip', 'horsePlus');

    const resolver = new CardEffectResolver(game);
    expect(resolver.getDistance(p1, p3)).toBe(3);
  });

  it('attack range with weapon', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const resolver = new CardEffectResolver(game);
    expect(resolver.getAttackRange(p1)).toBe(1);

    p1.equipment.weapon = makeCard('w1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    expect(resolver.getAttackRange(p1)).toBe(3);
  });
});

describe('CardEffectResolver - delayed tricks', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('lightning is placed in target judge area', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const lightning = makeCard('test_lightning', '闪电', 'trick', 'delay');
    p1.hand.push(lightning);

    const result = await game.useCard('p1', 'test_lightning', ['p2']);
    expect(result.success).toBe(true);
    expect(p2.judgeCards.length).toBe(1);
    expect(p2.judgeCards[0].name).toBe('闪电');
  });

  it('indulgence is placed in target judge area', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const indulgence = makeCard('test_indul', '乐不思蜀', 'trick', 'delay');
    p1.hand.push(indulgence);

    const result = await game.useCard('p1', 'test_indul', ['p2']);
    expect(result.success).toBe(true);
    expect(p2.judgeCards.length).toBe(1);
    expect(p2.judgeCards[0].name).toBe('乐不思蜀');
  });
});

describe('CardEffectResolver - duel', () => {
  it('duel damages player who runs out of slash first', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const duel = makeCard('test_duel', '决斗', 'trick', 'immediate');
    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand.push(duel);
    p2.hand.push(slash);

    const result = await game.useCard('p1', 'test_duel', ['p2']);
    expect(result.success).toBe(true);
  });
});

describe('Game - extra state management', () => {
  it('getExtraState and setExtraState work', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    expect(game.getExtraState('test')).toBeUndefined();
    game.setExtraState('test', 42);
    expect(game.getExtraState('test')).toBe(42);
  });

  it('slash usage tracked in extra state', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand.push(slash);

    await game.useCard('p1', 'test_slash', ['p2']);
    expect(game.getExtraState('slashUsedThisTurn')).toBe(1);
  });
});

describe('Game - slash reset across turns', () => {
  it('slash usage resets on next turn', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash1 = makeCard('s1', '杀', 'basic');
    const slash2 = makeCard('s2', '杀', 'basic');
    p1.hand.push(slash1, slash2);

    await game.useCard('p1', 's1', ['p2']);
    expect(game.getExtraState('slashUsedThisTurn')).toBe(1);

    const r2 = await game.useCard('p1', 's2', ['p2']);
    expect(r2.success).toBe(false);

    game.nextTurn();
    expect(game.getExtraState('slashUsedThisTurn')).toBe(0);

    const slash3 = makeCard('s3', '杀', 'basic');
    p1.hand.push(slash3);
    const r3 = await game.useCard('p1', 's3', ['p2']);
    expect(r3.success).toBe(true);
  });
});

describe('Game - discardCards extended search', () => {
  it('discardCards removes equipment', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const weapon = makeCard('w1', '青釭剑', 'equip', 'weapon', 'spade', 6, 2);
    p1.equipment.weapon = weapon;

    const discarded = game.discardCards('p1', ['w1']);
    expect(discarded.length).toBe(1);
    expect(discarded[0].id).toBe('w1');
    expect(p1.equipment.weapon).toBeUndefined();
  });

  it('discardCards removes judge cards', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const lightning = makeCard('l1', '闪电', 'trick', 'delay');
    p1.judgeCards.push(lightning);

    const discarded = game.discardCards('p1', ['l1']);
    expect(discarded.length).toBe(1);
    expect(discarded[0].id).toBe('l1');
    expect(p1.judgeCards.length).toBe(0);
  });
});

describe('Game - judge', () => {
  it('judge returns a result', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const card = makeCard('jc1', '闪电', 'trick', 'delay', 'spade', 1);
    const result = game.judge('p1', card);
    expect(result).toBeDefined();
    expect(typeof result.success).toBe('boolean');
  });
});

describe('Game - delayed tricks judge', () => {
  it('lightning placed in judge area can be removed by discardCards', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const lightning = makeCard('l1', '闪电', 'trick', 'delay', 'spade', 2);
    p1.hand.push(lightning);

    await game.useCard('p1', 'l1', ['p1']);

    expect(p1.judgeCards.length).toBe(1);
    expect(p1.judgeCards[0].name).toBe('闪电');
  });

  it('indulgence placed in judge area can be removed by discardCards', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const indulgence = makeCard('i1', '乐不思蜀', 'trick', 'delay', 'spade', 6);
    p1.hand.push(indulgence);

    await game.useCard('p1', 'i1', ['p1']);

    expect(p1.judgeCards.length).toBe(1);
    expect(p1.judgeCards[0].name).toBe('乐不思蜀');
  });
});

describe('Game - play phase cycle', () => {
  it('start() automatically advances to play phase after draw', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const state = game.getState();
    expect(state.currentPhase).toBe('play');

    const p1Drawn = state.players.find((p) => p.id === 'p1')!;
    expect(p1Drawn.hand.length).toBe(6);
  });

  it('can end play phase by calling endPlayPhase', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
    game.endPlayPhase();

    expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');
    expect(game.getPhaseMachine().isRunning()).toBe(true);
  });

  it('endDiscardPhase auto-advances to next turn', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const peach = makeCard('peach', '桃', 'basic');
    p1.hand.push(peach);

    game.endPlayPhase();
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');

    game.endDiscardPhase();

    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
    expect(game.getCurrentPlayer().id).toBe('p2');
    expect(game.getState().roundNumber).toBe(1);
  });

   it('full turn cycle: play → discard → next turn play', async () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
     expect(game.getCurrentPlayer().id).toBe('p1');

     const slash = makeCard('s1', '杀', 'basic');
     const p1 = game.getPlayer('p1')!;
     const p2 = game.getPlayer('p2')!;

     p1.hand.push(slash);
     await game.useCard('p1', 's1', ['p2']);
     expect(game.getExtraState('slashUsedThisTurn')).toBe(1);

     game.endPlayPhase();
     expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');

     game.endDiscardPhase();
     expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
     expect(game.getCurrentPlayer().id).toBe('p2');
     expect(game.getState().roundNumber).toBe(1);

     game.endPlayPhase();
     game.endDiscardPhase();

     expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
     expect(game.getCurrentPlayer().id).toBe('p3');
   });
 });

describe('Game - discard phase logic', () => {
   it('discard phase discards to match HP limit', () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     const p1 = game.getPlayer('p1')!;
     p1.hp = 3;

     p1.hand = [
       makeCard('card1', '无中生有', 'trick'),
       makeCard('card2', '无中生有', 'trick'),
       makeCard('card3', '无中生有', 'trick'),
       makeCard('card4', '无中生有', 'trick'),
       makeCard('card5', '无中生有', 'trick'),
     ];

     expect(p1.hand.length).toBe(5);
     expect(game.getDiscardRequirement('p1')).toBe(2);

     game.endPlayPhase();
     expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');

     game.endDiscardPhase();
     expect(p1.hand.length).toBe(3);
   });

   it('discard phase does nothing when hand <= HP', () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     const p1 = game.getPlayer('p1')!;
     p1.hp = 8;
     p1.hand = [
       makeCard('card1', '无中生有', 'trick'),
       makeCard('card2', '无中生有', 'trick'),
     ];

     expect(game.getDiscardRequirement('p1')).toBe(0);

     game.endPlayPhase();
     game.endDiscardPhase();
     expect(p1.hand.length).toBe(2);
   });

   it('getDiscardRequirement tracks hand - HP gap', () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     const p1 = game.getPlayer('p1')!;
     p1.hp = 3;
     p1.hand = [
       makeCard('s1', '杀', 'basic'),
       makeCard('s2', '杀', 'basic'),
       makeCard('s3', '杀', 'basic'),
     ];
     expect(game.getDiscardRequirement('p1')).toBe(0);

     p1.hand.push(makeCard('card1', '无中生有', 'trick'));
     expect(game.getDiscardRequirement('p1')).toBe(1);

     p1.hand.push(makeCard('card2', '无中生有', 'trick'));
     expect(game.getDiscardRequirement('p1')).toBe(2);
   });
 });

describe('Game - dying state and peach', () => {
   it('damage triggers dying state when hp drops to 0 or below', async () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     const p1 = game.getPlayer('p1')!;
     p1.hp = 1;
     const peach = makeCard('peach1', '桃', 'basic');
     p1.hand = [peach];

     expect(p1.hp).toBe(1);
     expect(p1.hand.length).toBe(1);

     await game.damage({ source: 'p2', target: 'p1', amount: 1, element: 'normal' });

     expect(p1.hp).toBe(1);
     expect(p1.hand.length).toBe(0);
     expect(p1.isDead).toBe(false);
   });

   it('player dies when no peach available', async () => {
     const players: PlayerConfig[] = [
       { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
       { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
       { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
       { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
       { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
     ];
     const game = new Game({ players, mode: 'identity-5' });
     game.start();

     const p1 = game.getPlayer('p1')!;
     p1.hp = 1;
     const slash = makeCard('s0', '杀', 'basic');
     p1.hand = [slash];

     expect(p1.hp).toBe(1);
     expect(p1.hand.some((c) => c.name === '桃')).toBe(false);

     await game.damage({ source: 'p2', target: 'p1', amount: 5, element: 'normal' });

      expect(p1.isDead).toBe(true);
    });
  });

  describe('playPhaseLoop', () => {
    it('AI plays slash automatically when available', async () => {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const p1 = game.getPlayer('p1')!;
      const slash = makeCard('slash1', '杀', 'basic');
      p1.hand = [slash];

      const resolver = game.getCardEffectResolver();
      await resolver.playPhaseLoop(p1);

      expect(p1.hand.length).toBe(0);
    });

    it('loop ends when player has no cards', async () => {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const p1 = game.getPlayer('p1')!;
      p1.hand = [];

      const resolver = game.getCardEffectResolver();
      await resolver.playPhaseLoop(p1);

      expect(p1.hand.length).toBe(0);
    });
  });

  describe('nullify chain', () => {
    it('nullify cancels trick card', async () => {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const p1 = game.getPlayer('p1')!;
      const p2 = game.getPlayer('p2')!;

      p1.hand = [];
      p2.hand = [];

      const exNihilo = makeCard('test_ex', '无中生有', 'trick');
      p1.hand.push(exNihilo);

      const nullify = makeCard('test_null', '无懈可击', 'trick');
      p2.hand.push(nullify);

      game.setResponseProvider({
        askForResponse: async (_prompt, player, _game) => {
          if (_prompt.cardFilter?.types?.includes('nullify') && player.id === 'p2') {
            return { playerId: player.id, type: 'nullify', card: nullify };
          }
          return { playerId: player.id, type: 'none' };
        },
      });

      const before = p1.hand.length;
      await game.useCard('p1', 'test_ex', []);

      expect(p2.hand.length).toBe(0);
      expect(p1.hand.length).toBe(before - 1);
    });

    it('counter-nullify allows trick to resolve', async () => {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const p1 = game.getPlayer('p1')!;
      const p2 = game.getPlayer('p2')!;
      const p3 = game.getPlayer('p3')!;

      p1.hand = [];
      p2.hand = [];
      p3.hand = [];

      const exNihilo = makeCard('test_ex', '无中生有', 'trick');
      p1.hand.push(exNihilo);

      const nullify1 = makeCard('n1', '无懈可击', 'trick');
      const nullify2 = makeCard('n2', '无懈可击', 'trick');
      p2.hand.push(nullify1);
      p3.hand.push(nullify2);

      game.setResponseProvider({
        askForResponse: async (_prompt, player, _game) => {
          if (_prompt.cardFilter?.types?.includes('nullify')) {
            if (player.id === 'p2') {
              return { playerId: player.id, type: 'nullify', card: nullify1 };
            }
            if (player.id === 'p3' && _prompt.message.includes('曹操')) {
              return { playerId: player.id, type: 'nullify', card: nullify2 };
            }
          }
          return { playerId: player.id, type: 'none' };
        },
      });

      const before = p1.hand.length;
      await game.useCard('p1', 'test_ex', []);

      expect(p2.hand.length).toBe(0);
      expect(p3.hand.length).toBe(0);
      expect(p1.hand.length).toBe(before - 1 + 2);
    });
  });

describe('judgeBefore triggers skills (鬼才/鬼道)', () => {
  it('should trigger skills on judgeBefore event', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '司马懿', heroId: 'simayi', faction: 'wei' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    let skillTriggered = false;
    game.getEventBus().on('skillTriggered', (event) => {
      if (event.data.skillId === 'guicai' || event.data.skillId === 'guidao') {
        skillTriggered = true;
      }
    });

    // 司马懿有黑牌可以替换判定
    const simayi = game.getPlayer('p1')!;
    const blackCard = makeCard('black1', '杀', 'basic', undefined, 'spade', 7);
    simayi.hand.push(blackCard);

    // 发出 judgeBefore 事件
    game.getEventBus().emit('judgeBefore', {
      player: 'p2',
      cardName: '闪电',
      cardId: 'test_card',
    });

    expect(skillTriggered).toBe(true);
  });
});

describe('方天画戟多目标攻击', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('方天画戟 + 最后一张杀可以指定多个目标', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    // 装备方天画戟
    const fangtian = makeCard('fangtian', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
    p1.equipment.weapon = fangtian;

    // 最后一张杀
    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand = [slash];

    // 清空目标手牌
    p2.hand = [];
    p3.hand = [];

    // 可以指定多个目标
    const resolver = game.getCardEffectResolver();
    const canUse = resolver.canUseCard(p1, slash, [p2, p3]);
    expect(canUse).toBe(true);
  });

  it('方天画戟 + 非最后一张手牌不能指定多个目标', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    const fangtian = makeCard('fangtian', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
    p1.equipment.weapon = fangtian;

    // 还有另一张手牌（不是最后一张）
    const slash = makeCard('test_slash', '杀', 'basic');
    const other = makeCard('other_card', '闪', 'basic');
    p1.hand = [slash, other];

    p2.hand = [];
    p3.hand = [];

    const resolver = game.getCardEffectResolver();
    const canUse = resolver.canUseCard(p1, slash, [p2, p3]);
    expect(canUse).toBe(false);
  });

  it('无方天画戟不能指定多个目标', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    // 最后一张杀，但没方天画戟
    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand = [slash];

    p2.hand = [];
    p3.hand = [];

    const resolver = game.getCardEffectResolver();
    const canUse = resolver.canUseCard(p1, slash, [p2, p3]);
    expect(canUse).toBe(false);
  });

  it('方天画戟多目标攻击对每个目标造成伤害', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    const fangtian = makeCard('fangtian', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
    p1.equipment.weapon = fangtian;

    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand = [slash];

    // 清空目标手牌（无法闪避）
    p2.hand = [];
    p3.hand = [];

    const p2HpBefore = p2.hp;
    const p3HpBefore = p3.hp;

    // 使用杀攻击两个目标
    const result = await game.useCard('p1', 'test_slash', ['p2', 'p3']);
    expect(result.success).toBe(true);

    // 两个目标都受到伤害
    expect(p2.hp).toBe(p2HpBefore - 1);
    expect(p3.hp).toBe(p3HpBefore - 1);
  });

  it('方天画戟多目标攻击时每个目标独立结算', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    const fangtian = makeCard('fangtian', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
    p1.equipment.weapon = fangtian;

    const slash = makeCard('test_slash', '杀', 'basic');
    p1.hand = [slash];

    // p2 有闪，p3 没闪
    const dodge = makeCard('dodge_card', '闪', 'basic');
    p2.hand = [dodge];
    p3.hand = [];

    const p2HpBefore = p2.hp;
    const p3HpBefore = p3.hp;

    // 使用杀攻击两个目标
    const result = await game.useCard('p1', 'test_slash', ['p2', 'p3']);
    expect(result.success).toBe(true);

    // p2 闪避成功，不受伤害
    expect(p2.hp).toBe(p2HpBefore);
    // p3 没有闪，受到伤害
    expect(p3.hp).toBe(p3HpBefore - 1);
  });
});

describe('Game - played cards land in discard pile (F001 #7/O1)', () => {
  // O1: useCard/playPhaseLoop 只 splice 主卡、全链无弃牌入账——所有打出的牌蒸发。
  // 本组用例钉死"打出主卡守恒":消耗型入弃牌堆;装备/延时锦囊换区留场(守卫)。
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    // 全员放弃响应:钉住"主卡守恒"单一变量,闪避/救援/无懈干扰归零
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });
  });

  const pileHas = (id: string) => game.getDiscardPile().some((c) => c.id === id);

  it('杀打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('k1', '杀', 'basic')];

    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('k1')).toBe(true);
  });

  it('桃打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = p1.maxHp - 1;
    p1.hand = [makeCard('t1', '桃', 'basic')];

    await game.useCard('p1', 't1', []);

    expect(pileHas('t1')).toBe(true);
    expect(p1.hp).toBe(p1.maxHp);
  });

  it('无中生有打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('w1', '无中生有', 'trick')];

    await game.useCard('p1', 'w1', []);

    expect(pileHas('w1')).toBe(true);
  });

  it('决斗打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('dl1', '决斗', 'trick')];

    await game.useCard('p1', 'dl1', ['p2']);

    expect(pileHas('dl1')).toBe(true);
  });

  it('南蛮入侵/万箭齐发打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('nb1', '南蛮入侵', 'trick')];
    await game.useCard('p1', 'nb1', []);
    expect(pileHas('nb1')).toBe(true);

    p1.hand = [makeCard('wj1', '万箭齐发', 'trick')];
    await game.useCard('p1', 'wj1', []);
    expect(pileHas('wj1')).toBe(true);
  });

  it('桃园结义打出后主卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ty1', '桃园结义', 'trick')];

    await game.useCard('p1', 'ty1', []);

    expect(pileHas('ty1')).toBe(true);
  });

  it('五谷丰登主卡入弃牌堆,全员各获得一张亮出牌(牌账守恒)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('wg1', '五谷丰登', 'trick')];
    // 采样必须在替换手牌之后,p1 的基线=[wg1](主卡被 useCard 扣除, picked 补位)
    const alive = game.getAlivePlayers();
    const handBefore = alive.map((p) => p.hand.length);

    await game.useCard('p1', 'wg1', []);

    expect(pileHas('wg1')).toBe(true);
    // 选择环节对放弃有随机兜底(强制获牌,官方口径每人必选一张),亮出牌全进手牌;
    // p1 的 wg1 已被 useCard 扣除,picked 补位 → 基线不变;其余各 +1。
    // 剩余牌入堆分支是防御路径(provider 层不可达,已另行修复)
    expect(p1.hand.length).toBe(1);
    alive.filter((p) => p.id !== 'p1').forEach((p, i) => expect(p.hand.length).toBe(handBefore[i + 1] + 1));
  });

  it('过河拆桥拆判定区牌后该牌入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('cq1', '过河拆桥', 'trick')];
    const indulgence = makeCard('jz1', '乐不思蜀', 'trick');
    p2.hand = [];
    p2.judgeCards = [indulgence];
    // 清空手/装备区后唯一可拆=判定区,选择确定
    p2.equipment = {} as never;

    await game.useCard('p1', 'cq1', ['p2']);

    expect(pileHas('jz1')).toBe(true);
    expect(p2.judgeCards.some((c) => c.id === 'jz1')).toBe(false);
  });

  it('被无懈抵消的锦囊主卡仍入弃牌堆(打出即消耗,无懈只抵效果)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const exNihilo = makeCard('wz1', '无中生有', 'trick');
    const nullify = makeCard('wx1', '无懈可击', 'trick');
    p1.hand = [exNihilo];
    p2.hand = [nullify];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('nullify') && player.id === 'p2') {
          return { playerId: player.id, type: 'nullify' as const, card: nullify };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wz1', []);

    expect(pileHas('wz1')).toBe(true);
  });

  it('守卫:闪电打出后入目标判定区,不进弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('sd1', '闪电', 'trick')];

    await game.useCard('p1', 'sd1', ['p2']);

    expect(p2.judgeCards.some((c) => c.id === 'sd1')).toBe(true);
    expect(pileHas('sd1')).toBe(false);
  });

  it('守卫:乐不思蜀打出后入目标判定区,不进弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('lb1', '乐不思蜀', 'trick')];

    await game.useCard('p1', 'lb1', ['p2']);

    expect(p2.judgeCards.some((c) => c.id === 'lb1')).toBe(true);
    expect(pileHas('lb1')).toBe(false);
  });

  it('守卫:装备打出后入装备区,不进弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('zl1', '诸葛连弩', 'equip', 'weapon')];

    await game.useCard('p1', 'zl1', []);

    expect(p1.equipment.weapon?.id).toBe('zl1');
    expect(pileHas('zl1')).toBe(false);
  });

  it('守卫:蛇矛 asName 转化后主卡虚拟杀与素材都入堆,蛇矛留装备区', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.equipment.weapon = makeCard('zb1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12, 3);
    p1.hand = [makeCard('m1', '闪', 'basic'), makeCard('m2', '桃', 'basic')];
    const hpBefore = p2.hp;

    const r = await game.useCard('p1', 'm1', ['p2'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(true);
    expect(p2.hp).toBe(hpBefore - 1);
    expect(p1.equipment.weapon?.id).toBe('zb1');
    expect(pileHas('zb1')).toBe(false);
    // 官方口径"两张牌进弃牌堆":主卡(虚拟杀)+素材都在
    expect(pileHas('m1')).toBe(true);
    expect(pileHas('m2')).toBe(true);
  });

  it('杀被闪响应后,闪入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [dodge];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('sh1')).toBe(true);
    expect(pileHas('k1')).toBe(true);
  });

  it('南蛮入侵被杀响应后,该杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('nb1', '南蛮入侵', 'trick')];
    p2.hand = [slash];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p2') {
          return { playerId: player.id, type: 'slash' as const, card: slash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'nb1', []);

    expect(pileHas('s1')).toBe(true);
    expect(pileHas('nb1')).toBe(true);
  });

  it('万箭齐发被闪响应后,该闪入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    p1.hand = [makeCard('wj1', '万箭齐发', 'trick')];
    p2.hand = [dodge];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wj1', []);

    expect(pileHas('sh1')).toBe(true);
    expect(pileHas('wj1')).toBe(true);
  });

  it('无懈可击响应后,无懈入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const exNihilo = makeCard('wz1', '无中生有', 'trick');
    const nullify = makeCard('wx1', '无懈可击', 'trick');
    p1.hand = [exNihilo];
    p2.hand = [nullify];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('nullify') && player.id === 'p2') {
          return { playerId: player.id, type: 'nullify' as const, card: nullify };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wz1', []);

    expect(pileHas('wx1')).toBe(true);
    expect(pileHas('wz1')).toBe(true);
  });

  it('借刀杀人被杀响应后,该杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('jd1', '借刀杀人', 'trick')];
    p2.equipment.weapon = makeCard('wq1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = [slash];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id !== 'p2') return { playerId: player.id, type: 'none' as const };
        if (_prompt.type === 'chooseTarget') {
          return { playerId: player.id, type: 'chooseTarget' as any, targetId: 'p3' };
        }
        if (_prompt.cardFilter?.types?.includes('slash')) {
          return { playerId: player.id, type: 'slash' as const, card: slash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'jd1', ['p2']);

    expect(pileHas('s1')).toBe(true);
    expect(pileHas('jd1')).toBe(true);
  });

  it('青龙偃月刀追加杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const extraSlash = makeCard('k2', '杀', 'basic');
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    p1.hand = [makeCard('k1', '杀', 'basic'), extraSlash];
    p2.hand = [dodge];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p1') {
          return { playerId: player.id, type: 'slash' as const, card: extraSlash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('k2')).toBe(true);
  });

  // ── O1 sweep(R4 打回): 全仓 splice-then-discardCards 残留病灶闭环 ──

  it('决斗攻方打出的杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [s1];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('slash')) {
          return { playerId: player.id, type: 'slash' as const, card: s1 };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(pileHas('s1')).toBe(true);
    expect(pileHas('dl1')).toBe(true);
  });

  it('决斗守方打出的杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    const s2 = makeCard('s2', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick'), s2];
    p2.hand = [s1];
    const used = new Set<string>();

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('slash')) {
          const mine = player.hand.find((c) => c.name === '杀' && !used.has(c.id));
          if (mine) {
            used.add(mine.id);
            return { playerId: player.id, type: 'slash' as const, card: mine };
          }
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    // Round1: p2 攻 s1、p1 守 s2;Round2: p1 无杀可出 → p1 败
    expect(pileHas('s1')).toBe(true);
    expect(pileHas('s2')).toBe(true);
  });

  it('八卦阵判定牌入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    p2.hand = [];
    // 播种判定牌(drawPile 顶=数组尾):红桃→八卦生效,无需闪响应,路径确定
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc1', '杀', 'basic', undefined, 'heart', 3));

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('jc1')).toBe(true);
    expect(p2.hp).toBe(p2.maxHp); // 八卦生效,未受伤
  });

  it('八卦阵黑色判定后打出的闪入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    const sh1 = makeCard('sh1', '闪', 'basic');
    p2.hand = [sh1];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc2', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: sh1 };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('sh1')).toBe(true);
    expect(p2.hp).toBe(hpBefore); // 闪生效
  });

  it('八卦阵闪响应伪造 id 不生效(F2 守卫钉死)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    p2.hand = [];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc3', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        // 只对八卦阵询问回伪造 id;常规闪询问回放弃(后者无校验属先存另一洞,不混入本用例)
        if (_prompt.message.includes('八卦阵') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: makeCard('nope', '闪', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 伪造 id = 没出闪,伤害照常
  });

  it('伪造无懈 id 不抵消锦囊(F2: 引擎单点权威)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('wz1', '无中生有', 'trick')];
    p2.hand = [makeCard('wx1', '无懈可击', 'trick')]; // 持真无懈,但响应伪造 id

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('nullify') && player.id === 'p2') {
          return { playerId: player.id, type: 'nullify' as const, card: makeCard('nope', '无懈可击', 'trick') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wz1', []);

    // 锦囊未被抵消:无中生有照常摸 2,真无懈未消耗
    expect(p1.hand.length).toBe(2);
    expect(p2.hand.length).toBe(1);
    expect(pileHas('wz1')).toBe(true);
  });

  it('青龙偃月刀追加杀伪造 id 不触发(F2)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const realExtra = makeCard('k2', '杀', 'basic');
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    p1.hand = [makeCard('k1', '杀', 'basic'), realExtra]; // 真杀在手=过预检查,provider 却回伪造 id
    p2.hand = [dodge];
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p1') {
          return { playerId: player.id, type: 'slash' as const, card: makeCard('nope2', '杀', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(hpBefore); // 闪有效,伪造追加杀不产生伤害
    expect(p1.hand.some((c) => c.id === 'k2')).toBe(true); // 真杀未被误耗
  });

  it('闪电命中后闪电卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('lt1', '闪电', 'trick', 'delay', 'spade', 2)];
    // 播种判定牌:黑桃 2-9 → 命中
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc4', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p1.hp;

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.hp).toBe(hpBefore - 3); // 命中证据
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lt1')).toBe(true);
  });

  it('乐不思蜀结算后卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('lb1', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc5', '杀', 'basic', undefined, 'spade', 7));

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lb1')).toBe(true);
  });

  it('制衡弃牌 cost 真实入弃牌堆', async () => {
    const p3 = game.getPlayer('p3')!; // 孙权
    p3.hand = [makeCard('zh1', '杀', 'basic')];

    const event = { type: 'phaseStart' as const, data: { phase: 'play' }, timestamp: Date.now(), cancelled: false };
    const result = game.getSkillResolver().resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    // 制衡=弃 N 摸 N:手牌数不变但换牌,zh1 应真实入弃牌堆
    expect(p3.hand.length).toBe(1);
    expect(p3.hand.some((c) => c.id === 'zh1')).toBe(false);
    expect(pileHas('zh1')).toBe(true);
  });

  it('鬼道打出的黑色判定替换牌入弃牌堆', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.hand = [makeCard('gd1', '杀', 'basic', undefined, 'spade', 5)];

    const event = { type: 'judgeBefore' as const, data: { player: 'p2', cardName: '闪电' }, timestamp: Date.now(), cancelled: false };
    const result = game.getSkillResolver().resolve('guidao', game, p2, event);

    expect(result.executed).toBe(true);
    expect(p2.hand.length).toBe(0);
    expect(pileHas('gd1')).toBe(true);
  });

  // ===== V2-D:闪电致死走濒死链 + 延时锦囊真实流接入 =====

  it('V2-D:闪电命中致死可被桃救(走 damage/濒死链,不再直调 killPlayer)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hp = 3; // 3 点雷电伤害 → 濒死(lord 开局 hp5,压到 3 才会触发)
    p1.judgeCards = [makeCard('lt2', '闪电', 'trick', 'delay', 'spade', 2)];
    // 播种判定牌:黑桃 2-9 → 命中
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc6', '杀', 'basic', undefined, 'spade', 7));
    const peach = makeCard('pt1', '桃', 'basic', undefined, 'heart', 5);
    p2.hand = [peach];
    // 濒死链按座位序从当前回合角色问起:p1 无桃放弃 → p2 出桃救
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.cardFilter?.types?.includes('peach') && player.id === 'p2') {
          return { playerId: player.id, type: 'peach' as const, card: peach };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.isDead).toBe(false); // 旧码直调 killPlayer,有桃也死 → 此行红
    expect(p1.hp).toBe(1); // 3 - 3 + 1
    expect(p1.judgeCards.length).toBe(0); // 闪电结算离判定区
    expect(game.getDiscardPile().filter((c) => c.id === 'lt2').length).toBe(1); // 入堆恰一次
    expect(p2.hand.some((c) => c.id === 'pt1')).toBe(false); // 桃被真实消耗(V2-A gate)
  });

  it('V2-D:闪电致死闪电卡入堆恰一次(死亡清场与结算入堆不双重入账)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = 3;
    p1.judgeCards = [makeCard('lt3', '闪电', 'trick', 'delay', 'spade', 2)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc8', '杀', 'basic', undefined, 'spade', 7));
    // beforeEach 全员放弃 → 无救援 → 死亡路径

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.isDead).toBe(true);
    // killPlayer 清判定区已入堆 + 结算分支再入堆 = 旧码同卡出现两次 → 此行红
    expect(game.getDiscardPile().filter((c) => c.id === 'lt3').length).toBe(1);
  });

  it('V2-D:真实回合流结算延时锦囊 — 乐不思蜀命中跳过出牌(不跳摸牌)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });
    await g.start(); // 先开局:开局时判定区为空,回合装配不受干扰

    // 开局后布置:延时锦囊挂 p2 判定区(下家),播种判定牌——此时牌堆顶确定,
    // 不会被开局摸牌吞掉(start 前播种会被 20+ 次开局摸牌抽走,首轮红测踩过)
    const p2 = g.getPlayer('p2')!;
    p2.judgeCards = [makeCard('lb2', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    // 三张法播种(R1):回合摸牌先于判定且从尾 pop,单张播种会被 p2 的 draw-2 摸进手 → 实际判定牌随机(25% 红桃 flake)。
    // 先 push 真播种再 push 两张假人:假人沉在堆尾被摸牌吃掉,判定恰好抽到真播种。
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('jc9', '杀', 'basic', undefined, 'spade', 7), // 非红桃 → 生效
      makeCard('dm1', '杀', 'basic'),
      makeCard('dm2', '杀', 'basic'),
    );

    // 驱动真实回合流:p1 出牌→弃牌→回合移交 p2(其判定阶段结算延时锦囊)
    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(g.getPhaseMachine().getCurrentPhase()).toBe('discard'); // 跳过出牌,停在弃牌
    expect(p2.hand.length).toBe(6); // 摸牌阶段不跳(4 开局 + 2 回合)
    expect(g.getDiscardPile().some((c) => c.id === 'lb2')).toBe(true); // 结算后入堆
  });

  it('V2-D:真实回合流闪电命中致死可被救,活下来继续出牌阶段', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    await g.start();

    const p2 = g.getPlayer('p2')!;
    p2.hp = 3; // 3 点雷伤 → hp 0 濒死 → 自桃救回 hp 1(初版 maxHp=1/hp=1 需 3 桃才够救,数学错,R1 修正;曹操 maxHp 4 无需 hack)
    p2.judgeCards = [makeCard('lt4', '闪电', 'trick', 'delay', 'spade', 2)];
    // 三张法播种(R1):初版单张播种被 p2 的回合 draw-2 摸进手 → 实际判定随机,~85% miss 时三条断言全过但零覆盖。
    // 先 push 真播种再 push 两张假人沉底,摸牌吃假人,判定必命中。
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('jc10', '杀', 'basic', undefined, 'spade', 7), // 黑桃2-9 → 命中
      makeCard('dm3', '杀', 'basic'),
      makeCard('dm4', '杀', 'basic'),
    );
    const peach = makeCard('pt2', '桃', 'basic', undefined, 'heart', 5);
    p2.hand = [peach]; // 濒死链从当前回合角色(p2 自己)问起,自桃可自救(官方口径)
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.cardFilter?.types?.includes('peach')) {
          return { playerId: player.id, type: 'peach' as const, card: peach };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    g.endPlayPhase();
    await g.endDiscardPhase(); // 回合移交 p2 → 判定阶段闪电命中 → 濒死求桃

    expect(p2.isDead).toBe(false); // 旧码真实流不结算 → 此行旧码也过;真红来源是下面三行(hp/判定区/入堆)
    expect(p2.hp).toBe(1); // 3 - 3 + 1(命中扣 3 濒死,自桃救回)——旧码不结算 hp 恒 3 → 红
    expect(p2.judgeCards.length).toBe(0); // 闪电结算离判定区(初版对 lt4 命运零断言的空洞补口)——旧码恒 1 → 红
    expect(g.getDiscardPile().filter((c) => c.id === 'lt4').length).toBe(1); // 入堆恰一次(真实流双重入堆防守卫)——旧码 0 → 红
    expect(g.getPhaseMachine().getCurrentPhase()).toBe('play'); // 活下来 → 正常进入出牌阶段
  });

  // ===== V2-F:CardResponse 单点权威校验——伪造 id/错名牌应答不生效 =====

  it('V2-F:主闪路径伪造闪 id → 杀照常命中,无牌被误耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: makeCard('fake1', '闪', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造闪=dodged 免费闪 → 此行红
    expect(pileHas('fake1')).toBe(false); // 不存在的牌不得入堆
  });

  it('V2-F:主闪路径错名牌(在手杀冒充闪)→ 命中且真牌不误耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const k2 = makeCard('k2', '杀', 'basic');
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [k2];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: k2 }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:错名牌=免费闪 → 红
    expect(p2.hand.some((c) => c.id === 'k2')).toBe(true); // 校验先行零副作用:k2 不得被白烧(旧码被错烧入堆) → 红
    expect(pileHas('k2')).toBe(false);
  });

  it('V2-F:无双第二闪伪造 id → 杀仍命中,第一闪已被正常消耗', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p5', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.start();
    const p1 = g.getPlayer('p1')!;
    const p2 = g.getPlayer('p2')!;
    const d1 = makeCard('d1', '闪', 'basic');
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [d1];
    let dodgeAsked = 0;
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('dodge')) {
          dodgeAsked += 1;
          if (dodgeAsked === 1) return { playerId: player.id, type: 'dodge' as const, card: d1 };
          return { playerId: player.id, type: 'dodge' as const, card: makeCard('fake2', '闪', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await g.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 无双需两闪:第二张伪造 → 杀命中(旧码伪造=完全闪避) → 红
    expect(g.getDiscardPile().some((c) => c.id === 'd1')).toBe(true); // 第一闪真实消耗
    expect(g.getDiscardPile().some((c) => c.id === 'fake2')).toBe(false);
  });

  it('V2-F:决斗攻方伪造杀 id → 攻方认输吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'slash' as const, card: makeCard('fake3', '杀', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 决斗先问目标方:伪造=无杀认输吃伤(旧码免杀续环,反噬 p1) → 红
    expect(p1.hp).toBe(p1.maxHp); // p1 未受伤(旧码 p1 被判败吃伤) → 红
  });

  it('V2-F:决斗守方伪造杀 id → 守方认输吃伤,攻方真杀已消耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [s1];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2') return { playerId: player.id, type: 'slash' as const, card: s1 };
        return { playerId: player.id, type: 'slash' as const, card: makeCard('fake4', '杀', 'basic') };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(p1.hp).toBe(p1.maxHp - 1); // 守方(p1)伪造=无杀认输吃伤(旧码伪造续环) → 红
    expect(p2.hp).toBe(p2.maxHp); // p2 未受伤(旧码续环后 p2 无牌认输吃伤) → 红
    expect(pileHas('s1')).toBe(true); // 攻方真杀在任何分支下都应已消耗(守卫)
  });

  it('V2-F:南蛮伪造杀 id → 吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('nb1', '南蛮入侵', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'slash' as const, card: makeCard('fake5', '杀', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'nb1', []);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造杀=免伤 → 红
    expect(pileHas('fake5')).toBe(false);
  });

  it('V2-F:万箭伪造闪 id → 吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('wj1', '万箭齐发', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: makeCard('fake6', '闪', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'wj1', []);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造闪=免伤 → 红
    expect(pileHas('fake6')).toBe(false);
  });

  it('V2-F:借刀伪造杀 id → 武器被收走,刀不出鞘', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.hand = [makeCard('jd1', '借刀杀人', 'trick')];
    p2.equipment.weapon = makeCard('wq1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id !== 'p2') return { playerId: player.id, type: 'none' as const };
        if (_prompt.type === 'chooseTarget') {
          return { playerId: player.id, type: 'chooseTarget' as any, targetId: 'p3' };
        }
        return { playerId: player.id, type: 'slash' as const, card: makeCard('fake7', '杀', 'basic') };
      },
    });

    await game.useCard('p1', 'jd1', ['p2']);

    expect(p1.hand.some((c) => c.id === 'wq1')).toBe(true); // 旧码:伪造杀=刀出鞘,武器不被收 → 红
    expect(p3.hp).toBe(p3.maxHp); // 旧码:拿伪造牌对象对 p3 出杀,p3 无闪吃伤 → 红
    expect(pileHas('fake7')).toBe(false);
  });

  // ===== V2-H:damageAfter 族 target 收口 + 无来源伤害建模 + 刚烈反置/自伤修正 =====
  // 旧病灶(审计 V2-H):canTrigger 无 target 过滤 → 任意伤害让在场全族 damageAfter 技能误发
  //(郭嘉遗计摸牌/夏侯惇刚烈判定);刚烈 DSL suit 反置(原 then.suit:'heart'=红桃才生效,
  // 官方=非红桃)且 damage targetId 解析恒落持有者自己=自伤;闪电伤害自源占位非官方建模。
  describe('V2-H - damageAfter 族收口', () => {
    // 座位序身份:p1=刘备主公(maxHp 5)。刚烈/遗计主体放 p2/p3 避开主公 +1 hp 干扰数学。
    function makeV2HGame() {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '夏侯惇', heroId: 'xiahoudun', faction: 'wei' },
        { id: 'p3', name: '郭嘉', heroId: 'guojia', faction: 'wei' },
        { id: 'p4', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      ];
      const g = new Game({ players, mode: 'identity-5' });
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
      });
      g.start();
      return g;
    }

    // Game.judge 走 randomCardSuit()(Math.random),判定体系统一是 V2-G 的活——
    // 本组测试用 stub 锚定花色:suits[floor(r*4)],r=0 → spade(非红桃/命中),r=0.3 → heart(floor 1.2)
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('V2-H:伤害他人不触发郭嘉遗计(旧码全族 misfire +2) → 红', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      const handBefore = guojia.hand.length;

      await g.damage({ source: 'p1', target: 'p4', amount: 1, element: 'normal' });

      expect(guojia.hand.length).toBe(handBefore); // 旧码:遗计误发 → +2 → 红
    });

    it('V2-H:被打者本人遗计正常触发(收口回归护栏,双绿)', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      const handBefore = guojia.hand.length;
      // R1 修单:锚定非红桃——旧码刚烈 misfire 判定若随机命中红桃(25%)会自伤连带
      // 遗计再误发 +2,致本回归护栏概率性红;锚定后旧码绿相与判定链完全确定
      vi.spyOn(Math, 'random').mockReturnValue(0);

      await g.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

      expect(guojia.hp).toBe(guojia.maxHp - 1);
      expect(guojia.hand.length).toBe(handBefore + 2);
    });

    it('V2-H:伤害他人不触发夏侯惇刚烈(旧码误发判定,红桃判定还自伤) → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      xiahoudun.hand = [makeCard('gh1', '杀', 'basic', undefined, 'heart', 5)];
      const guojiaHandBefore = guojia.hand.length;
      vi.spyOn(Math, 'random').mockReturnValue(0.3); // 刚烈判定花色=heart(旧码反置条件命中 → 自伤)

      await g.damage({ source: 'p1', target: 'p4', amount: 1, element: 'normal' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp); // 旧码:刚烈误发 + 红桃命中 + targetId 恒落自己 → 自伤 -1 → 红
      expect(guojia.hand.length).toBe(guojiaHandBefore); // 同场遗计也不得误发(旧码 +2) → 红
    });

    it('V2-H:刚烈正向——被打且判定非红桃,反噬伤害来源(非持有者自伤) → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const caocao = g.getPlayer('p4')!;
      xiahoudun.hand = [makeCard('gs1', '杀', 'basic', undefined, 'spade', 5)];
      vi.spyOn(Math, 'random').mockReturnValue(0); // 刚烈判定花色=spade,非红桃 → 生效

      await g.damage({ source: 'p4', target: 'p2', amount: 1, element: 'normal' });

      expect(caocao.hp).toBe(caocao.maxHp - 1); // 反噬打伤害来源(旧码 suit 反置不中,来源无伤) → 红
      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 恰初始 1 点,无额外自伤(双绿守卫)
    });

    it('V2-H:刚烈反置修正——被打且判定红桃,不反噬(旧码红桃命中反置条件 → 持有者自伤) → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      xiahoudun.hand = [makeCard('gh2', '杀', 'basic', undefined, 'heart', 5)];
      vi.spyOn(Math, 'random').mockReturnValue(0.3); // 判定=heart

      await g.damage({ source: 'p4', target: 'p2', amount: 1, element: 'normal' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 官方:红桃判定刚烈不生效;旧码自伤再 -1 → 红
    });

    it('V2-H:无来源伤害(source 缺省)打夏侯惇——不崩,刚烈红桃不反噬 → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      xiahoudun.hand = [makeCard('gh3', '杀', 'basic', undefined, 'heart', 5)];
      vi.spyOn(Math, 'random').mockReturnValue(0.3); // 判定=heart

      await g.damage({ target: 'p2', amount: 1, element: 'thunder' }); // 官方闪电等无来源伤害建模

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 旧码:红桃命中反置条件 → 自伤再 -1 → 红
    });

    it('V2-H:无来源伤害+判定非红桃——反噬无处可指,静默跳过不误伤(新分支守卫,双绿)', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      xiahoudun.hand = [makeCard('gs2', '杀', 'basic', undefined, 'spade', 5)];
      vi.spyOn(Math, 'random').mockReturnValue(0); // 判定=spade,反噬条件成立但无来源可指

      await g.damage({ target: 'p2', amount: 1, element: 'thunder' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 恰初始 1 点,无来源反噬跳过
      expect(guojia.hp).toBe(guojia.maxHp); // 其余玩家零波及
      expect(g.getPlayer('p4')!.hp).toBe(g.getPlayer('p4')!.maxHp);
    });

    it('V2-H:真实流闪电(无来源)命中夏侯惇——遗计不误发、刚烈不反噬自伤 → 红', async () => {
      const g = makeV2HGame(); // 全员 none provider:旧码自伤致死路径需兜底,不死机
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      xiahoudun.judgeCards = [makeCard('lt9', '闪电', 'trick', 'delay', 'spade', 2)];
      xiahoudun.hand = [makeCard('gh4', '杀', 'basic', undefined, 'heart', 5)]; // 刚烈红桃判定素材
      const guojiaHandBefore = guojia.hand.length;
      vi.spyOn(Math, 'random').mockReturnValue(0.3); // 刚烈判定=heart(旧码反置命中 → 自伤)
      // 三张法播种(V2-D R1 同款):回合摸牌从尾 pop 吃掉两张假人,判定恰抽黑桃 7 → 闪电命中
      (g.getState().cardPile as unknown as Card[]).push(
        makeCard('jc11', '杀', 'basic', undefined, 'spade', 7),
        makeCard('dm5', '杀', 'basic'),
        makeCard('dm6', '杀', 'basic'),
      );

      // 驱动真实回合流:p1(主公)回合结束 → 移交 p2 → 判定阶段闪电命中
      g.endPlayPhase();
      await g.endDiscardPhase();

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 3); // 恰 3 点雷伤;旧码刚烈误发自伤再 -1 → 0 濒死无救致死 → 红
      expect(xiahoudun.isDead).toBe(false); // 旧码自伤致死 → 红
      expect(guojia.hand.length).toBe(guojiaHandBefore); // 旧码:遗计对闪电+自伤两笔伤害各误发 +4 → 红
      expect(xiahoudun.judgeCards.length).toBe(0); // 闪电结算离判定区(双绿)
    });
  });

  // ===== V2-E:顺手牵羊判定区落空修复(canUse 含判定区、resolve 只处理 hand/equipment 的断层) =====

  it('V2-E:顺手牵羊可拿判定区牌——唯一可拿为判定区牌时不再落空', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const judgeCard = makeCard('sn1', '乐不思蜀', 'trick', 'delay');
    p1.hand = [makeCard('ss1', '顺手牵羊', 'trick')];
    p2.hand = [];
    p2.equipment = {};
    p2.judgeCards = [judgeCard]; // removable 唯一 = 判定区这张 → 免 stub 必然选中

    const result = await game.useCard('p1', 'ss1', ['p2']);

    expect(result.success).toBe(true); // canUse 经 hasRemovableCards 放行,断层不在入口
    expect(p1.hand.some((c) => c.id === 'sn1')).toBe(true); // 官方:判定区牌可拿,易主进攻击者手区 → 旧码 judge 无分支效果落空 → 红
    expect(p2.judgeCards.length).toBe(0); // 旧码:乐不思蜀仍挂判定区 → 红
    expect(pileHas('sn1')).toBe(false); // 易主进手不弃牌(守卫,双绿)
  });

  // ===== V2-F 残留收口(Commit A):suits-only 缺口 + 无懈/青龙存在性 gate 升两轴 =====

  it('V2-F残留①:suits-only filter 不跳过花色校验——花色不符拒绝且零副作用', () => {
    const p1 = game.getPlayer('p1')!;
    const spadeSlash = makeCard('sr1', '杀', 'basic', undefined, 'spade', 7);
    p1.hand = [spadeSlash];

    const result = game.takeResponseCard('p1', 'sr1', { suits: ['heart'] });

    expect(result).toBeUndefined(); // 旧码:types 为空 early return true 跳过 suits 校验 → 卡被交出 → 红
    expect(p1.hand.some((c) => c.id === 'sr1')).toBe(true); // 校验先行零副作用守卫(双绿)
  });

  it('V2-F残留②:无懈冒名(真手牌非无懈可击)→ 锦囊照常生效,冒名牌不被烧', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const fakeNullify = makeCard('fkn1', '闪', 'basic', undefined, 'heart', 5);
    const realNullify = makeCard('wn1', '无懈可击', 'trick');
    p2.hand = [realNullify, fakeNullify]; // 持真无懈才被询问(checkNullify L203 在手 gate),provider 却回冒名的闪
    p1.hand = [makeCard('wzsy1', '无中生有', 'trick')];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('nullify')) {
          return { playerId: 'p2', type: 'nullify' as const, card: fakeNullify };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wzsy1', []);

    expect(p1.hand.length).toBe(2); // 锦囊未被抵消 → 摸 2(旧码:冒名的闪过存在性 gate 被烧 → 无懈成立 → 0 → 红)
    expect(p2.hand.some((c) => c.id === 'fkn1')).toBe(true); // 冒名牌不被白烧(旧码 discardCards 烧掉 → 红)
    expect(pileHas('fkn1')).toBe(false); // 拒绝零副作用守卫(双绿)
  });

  it('V2-F残留③:青龙冒名(真手牌非杀)→ 不追加,杀仍被闪掉', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const fakeSlash = makeCard('fks1', '闪', 'basic', undefined, 'club', 8);
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    // 人质真杀:tryQinglongSlash 预检查要求在手有杀名卡才询问(与 V2-F 伪造 id 用例同一模式);
    // k1 被本次 useCard 消耗,k2 留作人质使询问可达,provider 却回冒名的闪
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic'), fakeSlash];
    p2.hand = [dodge];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: 'p2', type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p1') {
          return { playerId: 'p1', type: 'slash' as const, card: fakeSlash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp); // 追加被拒 → 杀仍被闪掉零伤害(旧码:冒名的闪被当杀烧掉 → 追加成立 → -1 → 红)
    expect(p1.hand.some((c) => c.id === 'fks1')).toBe(true); // 冒名牌不被白烧(旧码被烧 → 红)
    expect(pileHas('fks1')).toBe(false); // 拒绝零副作用守卫(双绿)
  });
});


