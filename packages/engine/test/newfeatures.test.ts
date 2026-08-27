import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1, range?: number): Card {
  return { id, name, suit, number, type, subType, range };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

describe('SkillResolver - cost processing', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('rende giveCards cost gives cards to ally and tracks count', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    p1.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '杀', 'basic')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('rende', game, p1, event);
    expect(result.executed).toBe(true);
    expect(p2.hand.length).toBeGreaterThan(0);
    expect(game.getExtraState('givenCards_p1')).toBe(1);
  });

  it('rende cost fails when player has no cards', () => {
    const p1 = game.getPlayer('p1')!;
    p1.identity = 'lord';
    p1.hand = [];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('rende', game, p1, event);
    expect(result.executed).toBe(false);
  });

  it('zhiheng discardCards cost discards and draws equal count', () => {
    const p3 = game.getPlayer('p3')!;
    p3.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '闪', 'basic')];
    const before = p3.hand.length;

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('zhiheng', game, p3, event);
    expect(result.executed).toBe(true);
    expect(p3.hand.length).toBe(before);
  });

  it('zhiheng fails when hand is empty', () => {
    const p3 = game.getPlayer('p3')!;
    p3.hand = [];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('zhiheng', game, p3, event);
    expect(result.executed).toBe(false);
  });
});

describe('SkillResolver - rende conditional heal', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('rende heals when givenCards >= 2', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    p1.hp = p1.maxHp - 1;
    p1.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '杀', 'basic')];

    game.setExtraState('givenCards_p1', 2);

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    resolver.resolve('rende', game, p1, event);
    expect(p1.hp).toBe(p1.maxHp);
  });
});

describe('SkillResolver - replaceJudgeCard (鬼道)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('replaceJudgeCard finds black card in hand', () => {
    const p4 = game.getPlayer('p4')!;
    p4.hand = [makeCard('bc1', '杀', 'basic', undefined, 'spade')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'judgeBefore' as const,
      data: { player: 'p1', cardId: 'lightning_0', cardName: '闪电' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('guidao', game, p4, event);
    expect(result.executed).toBe(true);
  });

  it('replaceJudgeCard fails when no black card available', () => {
    const p4 = game.getPlayer('p4')!;
    p4.hand = [makeCard('rc1', '桃', 'basic', undefined, 'heart')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'judgeBefore' as const,
      data: { player: 'p1', cardId: 'lightning_0', cardName: '闪电' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('guidao', game, p4, event);
    expect(result.executed).toBe(false);
  });
});

describe('SkillResolver - qingnang (青囊)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('qingnang heals injured target', () => {
    const p5 = game.getPlayer('p5')!;
    const p1 = game.getPlayer('p1')!;
    p1.hp = p1.maxHp - 2;
    p5.hand = [makeCard('c1', '杀', 'basic')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('qingnang', game, p5, event);
    expect(result.executed).toBe(true);
    expect(p1.hp).toBe(p1.maxHp - 1);
  });

  it('qingnang fails when hand empty', () => {
    const p5 = game.getPlayer('p5')!;
    p5.hand = [];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = resolver.resolve('qingnang', game, p5, event);
    expect(result.executed).toBe(false);
  });
});

describe('SkillResolver - askFactionPlay effect', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('askFactionPlay emits skillTriggered event', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.faction = 'shu';
    p2.heroId = 'guanyu';

    let triggered = false;
    game.getEventBus().on('skillTriggered', () => { triggered = true; });

    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardUsed' as const,
      data: { source: 'p1', cardName: '杀', cardId: 'test_slash' },
      timestamp: Date.now(),
      cancelled: false,
    };

    resolver.resolve('jijiang', game, p1, event);
    expect(triggered).toBe(true);
  });
});

describe('SkillResolver - matchFilter with needPlay', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('jijiang filter requires cardName in event', () => {
    const resolver = game.getSkillResolver();
    const eventWithCard = {
      type: 'cardUsed' as const,
      data: { source: 'p1', cardName: '杀' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jijiang', eventWithCard)).toBe(true);

    const eventWithoutCard = {
      type: 'cardUsed' as const,
      data: { source: 'p1' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jijiang', eventWithoutCard)).toBe(false);
  });
});

describe('CardEffectResolver - new weapon effects', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('qinglong sword can追加杀 after dodge', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;

    const slash = makeCard('test_slash', '杀', 'basic');
    const qinglong = makeCard('ql', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    const extraSlash = makeCard('extra_slash', '杀', 'basic');
    const dodge = makeCard('test_dodge', '闪', 'basic');

    p1.hand.push(slash);
    p1.equipment.weapon = qinglong;
    p1.hand.push(extraSlash);
    p2.hand = [dodge];

    const result = await game.useCard('p1', 'test_slash', ['p2']);
    expect(result.success).toBe(true);
  });

  it('cixiong sword triggers on different faction target', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.faction = 'shu';
    p2.faction = 'wei';

    const slash = makeCard('test_slash', '杀', 'basic');
    const cixiong = makeCard('cx', '雌雄双股剑', 'equip', 'weapon', 'spade', 2, 2);
    p1.hand.push(slash);
    p1.equipment.weapon = cixiong;
    p2.hand = [];

    const result = await game.useCard('p1', 'test_slash', ['p2']);
    expect(result.success).toBe(true);
  });

  it('cixiong sword triggers on opposite gender, not on same gender', async () => {
    const p1 = game.getPlayer('p1')!; // 刘备 male
    const p2 = game.getPlayer('p2')!; // 曹操 male
    p1.gender = 'male';
    p2.gender = 'male';
    p1.hand = [];
    p2.hand = [];

    const slash = makeCard('test_slash', '杀', 'basic');
    const cixiong = makeCard('cx', '雌雄双股剑', 'equip', 'weapon', 'spade', 2, 2);
    p1.hand.push(slash);
    p1.equipment.weapon = cixiong;

    let drawCount = 0;
    game.getEventBus().on('drawBefore', (e) => {
      if (e.data.player === 'p1') drawCount++;
    });

    // 同性：不触发
    await game.useCard('p1', 'test_slash', ['p2']);
    const afterSame = drawCount;
    expect(afterSame).toBe(0);

    // 异性：触发（source 摸牌）
    p2.gender = 'female';
    game.setExtraState('slashUsedThisTurn', 0);
    const slash2 = makeCard('test_slash2', '杀', 'basic');
    p1.hand.push(slash2);
    const r2 = await game.useCard('p1', 'test_slash2', ['p2']);
    expect(r2.success).toBe(true);
    expect(drawCount).toBeGreaterThan(afterSame);
  });
});

describe('CardEffectResolver - zhangba spear explicit as-slash entry (F001 #5 redesign)', () => {
  let game: Game;
  let spear: Card;

  beforeEach(() => {
    game = makeGame();
    spear = makeCard('zb', '丈八蛇矛', 'equip', 'weapon', 'spade', 12, 3);
    game.getPlayer('p1')!.equipment.weapon = spear;
    // 目标清空手牌避免闪/八卦干扰伤害断言
    game.getPlayer('p2')!.hand = [];
  });

  it('converts two distinct in-hand cards into a slash: damage dealt and both cards spent', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [
      makeCard('m1', '闪', 'basic'),
      makeCard('m2', '顺手牵羊', 'trick'),
      makeCard('m3', '桃', 'basic'), // 无关牌不应被消耗
    ];
    const hpBefore = p2.hp;

    const r = await game.useCard('p1', 'm1', ['p2'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(true);
    expect(p2.hp).toBe(hpBefore - 1);
    expect(p1.hand.map((c) => c.id)).toEqual(['m3']);
  });

  it('accepts an equipment-type hand card as material (any two HAND cards, official wording)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [
      makeCard('e1', '诸葛连弩', 'equip', 'weapon'),
      makeCard('b1', '闪', 'basic'),
    ];
    const hpBefore = p2.hp;

    const r = await game.useCard('p1', 'b1', ['p2'], { asName: '杀', extraMaterialIds: ['e1'] });

    expect(r.success).toBe(true);
    expect(p2.hp).toBe(hpBefore - 1);
    expect(p1.hand.length).toBe(0);
  });

  it('converted material enters the discard pile (F1: splice-then-discardCards no-op regression)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [
      makeCard('m1', '闪', 'basic'),
      makeCard('m2', '桃', 'basic'),
    ];

    const r = await game.useCard('p1', 'm1', ['p2'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(true);
    const pile = game.getState().discardPile;
    // 素材卡必须真实进入弃牌堆——修复前"先 splice 再 discardCards"为静默 no-op(牌蒸发)
    expect(pile.some((c) => c.id === 'm2')).toBe(true);
  });

  it('requires the spear to be equipped', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.equipment.weapon = undefined;
    p1.hand = [makeCard('m1', '闪', 'basic'), makeCard('m2', '闪', 'basic')];

    const r = await game.useCard('p1', 'm1', ['p2'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(false);
    expect(p1.hand.length).toBe(2); // 拒绝时不扣任何牌
  });

  it('rejects when second material is missing or duplicates the lead card', async () => {
    const p1 = game.getPlayer('p1')!;

    p1.hand = [makeCard('only1', '闪', 'basic')];
    const noSecond = await game.useCard('p1', 'only1', [], { asName: '杀', extraMaterialIds: [] });
    expect(noSecond.success).toBe(false);

    p1.hand = [makeCard('a1', '闪', 'basic'), makeCard('a2', '桃', 'basic')];
    const dup = await game.useCard('p1', 'a1', [], { asName: '杀', extraMaterialIds: ['a1'] });
    expect(dup.success).toBe(false);
    expect(p1.hand.length).toBe(2);
  });

  it('enforces conversion whitelist: only 杀 is allowed', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '闪', 'basic')];

    const r = await game.useCard('p1', 'c1', ['p2'], { asName: '桃', extraMaterialIds: ['c2'] });

    expect(r.success).toBe(false);
  });

  it('once-per-turn slash limit still applies to converted slash (same-source legality)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [
      makeCard('k1', '闪', 'basic'),
      makeCard('k2', '桃', 'basic'),
      makeCard('k3', '闪', 'basic'),
      makeCard('k4', '无中生有', 'trick'),
    ];

    const first = await game.useCard('p1', 'k1', ['p2'], { asName: '杀', extraMaterialIds: ['k2'] });
    expect(first.success).toBe(true);

    const second = await game.useCard('p1', 'k3', ['p2'], { asName: '杀', extraMaterialIds: ['k4'] });
    expect(second.success).toBe(false);
    // 被拒后素材不得被扣
    expect(p1.hand.map((c) => c.id)).toEqual(['k3', 'k4']);
  });
});

describe('Game - dying state response validation (F001 V2-A)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('V2-A: cross-zone card (equipment) cannot fake a peach while dying', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = -1;
    const weapon = makeCard('w1', '诸葛连弩', 'equip', 'weapon', 'club', 1);
    p1.equipment.weapon = weapon;
    p1.hand = []; // 手中无桃

    // 攻击载荷:持续用装备牌冒充桃——修复前走 idx===-1 白嫖路径
    game.setResponseProvider({
      askForResponse: async () => ({ playerId: p1.id, type: 'peach', card: weapon }),
    });

    await game.damage({ source: 'p2', target: 'p1', amount: 1 });

    // 收口后期望:不在手的"桃"一律拒绝 → 求救失败身亡
    expect(p1.isDead).toBe(true);
  });

  it('genuine in-hand peaches still save a dying player (regression guard)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1; // damage 2 → -1,需两张真桃救回 >0(同时覆盖多轮自救循环)
    const peachA = makeCard('t1', '桃', 'basic', undefined, 'heart', 5);
    const peachB = makeCard('t2', '桃', 'basic', undefined, 'diamond', 6);
    p1.hand = [peachA, peachB];

    const playedPeaches: string[] = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id !== p1.id) return { playerId: player.id, type: 'none' };
        const peach = player.hand.find((c) => c.name === '桃');
        if (!peach) return { playerId: player.id, type: 'none' };
        playedPeaches.push(peach.id);
        return { playerId: player.id, type: 'peach', card: peach };
      },
    });

    await game.damage({ source: 'p2', target: 'p1', amount: 2 });

    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBeGreaterThan(0);
    expect(p1.hand.length).toBe(0);
    expect(playedPeaches).toEqual(['t1', 't2']);
  });
});

describe('Game - kill rewards (F001 #3)', () => {
  // identity-5 固定身份序(IDENTITY_5 按下标): p1=lord, p2=loyalist, p3/p4=rebel, p5=spy
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('反贼被杀 → 凶手摸三张牌', () => {
    const killer = game.getPlayer('p2')!; // loyalist
    const rebel = game.getPlayer('p3')!;
    const before = killer.hand.length;

    game.killPlayer(rebel.id, killer.id);

    expect(rebel.isDead).toBe(true);
    expect(killer.hand.length).toBe(before + 3);
  });

  it('任何身份的凶手杀反贼都摸三(反贼内讧亦然)', () => {
    const killer = game.getPlayer('p4')!; // rebel
    const victim = game.getPlayer('p3')!; // rebel
    const before = killer.hand.length;

    game.killPlayer(victim.id, killer.id);

    expect(victim.isDead).toBe(true);
    expect(killer.hand.length).toBe(before + 3);
  });

  it('主公杀忠臣 → 主公弃置所有手牌和已装备的牌(官方奖惩口径)', () => {
    const lord = game.getPlayer('p1')!;
    const loyalist = game.getPlayer('p2')!;
    const weapon = makeCard('kw1', '诸葛连弩', 'equip', 'weapon', 'club', 1);
    lord.equipment.weapon = weapon;
    expect(lord.hand.length).toBeGreaterThan(0);

    game.killPlayer(loyalist.id, lord.id);

    expect(lord.hand.length).toBe(0);
    expect(lord.equipment.weapon).toBeUndefined();
    expect(game.getDiscardPile().some((c) => c.id === 'kw1')).toBe(true);
  });

  it('主公杀忠臣奖惩不涉判定区(延时锦囊保留,R1 复审定案)', () => {
    const lord = game.getPlayer('p1')!;
    const loyalist = game.getPlayer('p2')!;
    const judgeCard = makeCard('kj1', '乐不思蜀', 'trick', 'delayed', 'spade', 6);
    lord.judgeCards.push(judgeCard);

    game.killPlayer(loyalist.id, lord.id);

    // 官方口径:误杀惩罚只弃手牌+装备;判定区是悬置结算区(乐不思蜀/闪电不随惩罚清除)
    expect(lord.hand.length).toBe(0);
    expect(lord.judgeCards.some((c) => c.id === 'kj1')).toBe(true);
  });

  it('反贼杀忠臣 → 无奖惩(弃全惩罚只对主公凶手生效)', () => {
    const rebel = game.getPlayer('p3')!;
    const loyalist = game.getPlayer('p2')!;
    const before = rebel.hand.length;

    game.killPlayer(loyalist.id, rebel.id);

    expect(loyalist.isDead).toBe(true);
    expect(rebel.hand.length).toBe(before);
  });

  it('无凶手来源的死亡不结算奖励(闪电等无来源路径)', () => {
    const rebel = game.getPlayer('p3')!;
    const survivors = game
      .getAlivePlayers()
      .filter((p) => p.id !== rebel.id)
      .map((p) => ({ id: p.id, count: p.hand.length }));

    game.killPlayer(rebel.id);

    expect(rebel.isDead).toBe(true);
    for (const { id, count } of survivors) {
      expect(game.getPlayer(id)!.hand.length).toBe(count);
    }
  });

  it('damage 链穿线:伤害来源作为凶手结算奖励', async () => {
    const killer = game.getPlayer('p2')!; // loyalist
    const rebel = game.getPlayer('p3')!;
    rebel.hp = 1;
    // 剥桃:默认 AutoResponseProvider 会在濒死时自动用手中的桃自救,须排除干扰
    rebel.hand = rebel.hand.filter((c) => c.name !== '桃');
    const before = killer.hand.length;

    await game.damage({ source: killer.id, target: rebel.id, amount: 1, element: 'normal' });

    expect(rebel.isDead).toBe(true);
    expect(killer.hand.length).toBe(before + 3);
  });
});
