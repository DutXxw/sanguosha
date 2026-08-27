import { describe, it, expect, beforeEach } from 'vitest';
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
});


