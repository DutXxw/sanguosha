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

  it('rende giveCards cost gives cards to ally and tracks count', async () => {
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

    const result = await resolver.resolve('rende', game, p1, event);
    expect(result.executed).toBe(true);
    expect(p2.hand.length).toBeGreaterThan(0);
    expect(game.getExtraState('givenCards_p1')).toBe(1);
  });

  it('rende cost fails when player has no cards', async () => {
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

    const result = await resolver.resolve('rende', game, p1, event);
    expect(result.executed).toBe(false);
  });

  it('zhiheng discardCards cost discards and draws equal count', async () => {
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

    const result = await resolver.resolve('zhiheng', game, p3, event);
    expect(result.executed).toBe(true);
    expect(p3.hand.length).toBe(before);
  });

  it('zhiheng fails when hand is empty', async () => {
    const p3 = game.getPlayer('p3')!;
    p3.hand = [];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('zhiheng', game, p3, event);
    expect(result.executed).toBe(false);
  });
});

describe('SkillResolver - rende conditional heal', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('rende heals when givenCards >= 2', async () => {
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

    await resolver.resolve('rende', game, p1, event);
    expect(p1.hp).toBe(p1.maxHp);
  });
});

describe('SkillResolver - replaceJudgeCard (鬼道)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('replaceJudgeCard finds black card in hand', async () => {
    const p4 = game.getPlayer('p4')!;
    p4.hand = [makeCard('bc1', '杀', 'basic', undefined, 'spade')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'judgeBefore' as const,
      data: { player: 'p1', cardId: 'lightning_0', cardName: '闪电' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('guidao', game, p4, event);
    expect(result.executed).toBe(true);
  });

  it('replaceJudgeCard fails when no black card available', async () => {
    const p4 = game.getPlayer('p4')!;
    p4.hand = [makeCard('rc1', '桃', 'basic', undefined, 'heart')];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'judgeBefore' as const,
      data: { player: 'p1', cardId: 'lightning_0', cardName: '闪电' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('guidao', game, p4, event);
    expect(result.executed).toBe(false);
  });
});

describe('SkillResolver - qingnang (青囊)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('qingnang heals injured target', async () => {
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

    const result = await resolver.resolve('qingnang', game, p5, event);
    expect(result.executed).toBe(true);
    expect(p1.hp).toBe(p1.maxHp - 1);
  });

  it('qingnang fails when hand empty', async () => {
    const p5 = game.getPlayer('p5')!;
    p5.hand = [];

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('qingnang', game, p5, event);
    expect(result.executed).toBe(false);
  });
});

// F046 批1(2026-10-10)拆除钉:旧「askFactionPlay emits skillTriggered」广播桩测试重写——
// 广播桩(SkillResolver askFactionPlay case)删除,交互链改走 Game 级扇出窗链
// (spec 定案1;窗链 AC 见 f046-jijiang-faction-play.test.ts)。resolve 直调不触发
// 广播=拆除面钉;trigger 装饰化(方案 i)同步钉 cardUsed 载具失配。
describe('SkillResolver - askFactionPlay 拆除钉(F046 批1)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('广播桩拆除:resolve(jijiang) 不再发「势力请求」事件', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.faction = 'shu';
    p2.heroId = 'guanyu';

    const names: string[] = [];
    game.getEventBus().on('skillTriggered', (e) => { names.push(((e.data as { skillName?: string }).skillName) ?? ''); });

    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardUsed' as const,
      data: { source: 'p1', cardName: '杀', cardId: 'test_slash' },
      timestamp: Date.now(),
      cancelled: false,
    };

    await resolver.resolve('jijiang', game, p1, event);
    expect(names).not.toContain('势力请求');
  });

  it('trigger 装饰化(方案 i):cardUsed 载具失配,phaseStart:play 匹配', () => {
    const p1 = game.getPlayer('p1')!;
    p1.identity = 'lord'; // 谓词轴(f042 门)与触发匹配轴分开钉,此处只钉触发轴
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', {
      type: 'cardUsed' as const,
      data: { source: 'p1', cardName: '杀' },
      timestamp: Date.now(),
      cancelled: false,
    }, p1.id, game)).toBe(false);
    expect(resolver.canTrigger('jijiang', {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    }, p1.id, game)).toBe(true);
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
    game.setExtraState('slashUsedThisTurn_p1', 0);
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
    // #4 濒死链升级后座位序全员可被询问,剥桃仅对受害者不再足够——
    // 注入全员放弃响应的 provider,免受初始手牌随机含桃的旁观者自救干扰
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
    });
    const before = killer.hand.length;

    await game.damage({ source: killer.id, target: rebel.id, amount: 1, element: 'normal' });

    expect(rebel.isDead).toBe(true);
    expect(killer.hand.length).toBe(before + 3);
  });
});

describe('Game - dying chain seat-order rescue (F001 #4)', () => {
  // 经典规则口径:从当前回合角色开始按行动顺序,每名存活角色依次获得一次
  // 使用桃的机会;仍未脱离濒死则重新询问一轮。p1=lord(开局回合角色)。
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('濒死时他人可救:无自桃的濒死者由座位序中的队友用桃救回', async () => {
    const p3 = game.getPlayer('p3')!;
    const p4 = game.getPlayer('p4')!;
    p3.hp = 1;
    // 全局剥桃:初始手牌随机含桃会让"谁救"不确定,剥净后精确播种
    for (const p of game.getAlivePlayers()) p.hand = p.hand.filter((c) => c.name !== '桃');
    const rescuePeach = makeCard('sv1', '桃', 'basic', undefined, 'heart', 5);
    p4.hand = [rescuePeach];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        const peach = player.hand.find((c) => c.name === '桃');
        if (peach) return { playerId: player.id, type: 'peach', card: peach };
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

    // 修复前:只问 p3 本人 → 无桃 → 死亡
    expect(p3.isDead).toBe(false);
    expect(p3.hp).toBe(1);
    expect(p4.hand.length).toBe(0);
    expect(game.getDiscardPile().some((c) => c.id === 'sv1')).toBe(true);
  });

  it('询问顺序从当前回合角色开始按行动顺序(濒死者在自己的座位位次被问)', async () => {
    const p3 = game.getPlayer('p3')!;
    p3.hp = 1;
    const asked: string[] = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        asked.push(player.id);
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

    // 修复前:只问 ['p3']
    expect(asked).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(p3.isDead).toBe(true);
  });

  it('需多张桃时多轮询问:两张桃可来自不同救援者', async () => {
    const p3 = game.getPlayer('p3')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p3.hp = 1; // damage 2 → -1,需两张桃
    // 全局剥桃再播种:保证场上仅 dc1/dc2 两张桃,救援序列确定
    for (const p of game.getAlivePlayers()) p.hand = p.hand.filter((c) => c.name !== '桃');
    p2.hand.push(makeCard('dc1', '桃', 'basic', undefined, 'heart', 5));
    p5.hand.push(makeCard('dc2', '桃', 'basic', undefined, 'diamond', 6));
    const p2Before = p2.hand.length;
    const p5Before = p5.hand.length;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        const peach = player.hand.find((c) => c.name === '桃');
        if (peach) return { playerId: player.id, type: 'peach', card: peach };
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 2, element: 'normal' });

    expect(p3.isDead).toBe(false);
    expect(p3.hp).toBe(1);
    expect(p2.hand.length).toBe(p2Before - 1);
    expect(p5.hand.length).toBe(p5Before - 1);
  });

  it('V2-A 校验不放松:应答者虚报他人手中的桃仍被拒(询问面扩大≠校验放松)', async () => {
    const p3 = game.getPlayer('p3')!;
    const p4 = game.getPlayer('p4')!;
    p3.hp = 1;
    p3.hand = p3.hand.filter((c) => c.name !== '桃');
    const p4Peach = makeCard('gt1', '桃', 'basic', undefined, 'heart', 5);
    p4.hand = [p4Peach];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p3') {
          // p3 试图花 p4 手里的桃
          return { playerId: player.id, type: 'peach', card: p4Peach };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

    expect(p3.isDead).toBe(true);
    expect(p4.hand.some((c) => c.id === 'gt1')).toBe(true);
  });

  it('全员无桃时完整询问一轮后才死亡', async () => {
    const p3 = game.getPlayer('p3')!;
    p3.hp = 1;
    const asked: string[] = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        asked.push(player.id);
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

    // 修复前:只问 1 人(濒死者本人)
    expect(asked).toHaveLength(5);
    expect(p3.isDead).toBe(true);
  });

  it('R2 话术:应答者收到的濒死询问指向濒死者本人而非应答者', async () => {
    const p3 = game.getPlayer('p3')!;
    const p4 = game.getPlayer('p4')!;
    p3.hp = 1;
    for (const p of game.getAlivePlayers()) p.hand = p.hand.filter((c) => c.name !== '桃');
    p4.hand = [makeCard('r2p', '桃', 'basic', undefined, 'heart', 5)];

    const prompts: Array<{ playerId: string; message: string }> = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        prompts.push({ playerId: player.id, message: prompt.message });
        const peach = player.hand.find((c) => c.name === '桃');
        if (peach) return { playerId: player.id, type: 'peach', card: peach };
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

    // 修复前:应答者收到"<应答者名> 濒死，是否使用桃？"——话术指错人
    const p4Prompt = prompts.find((r) => r.playerId === 'p4');
    expect(p4Prompt).toBeDefined();
    expect(p4Prompt!.message).toContain('孙权'); // 濒死者
    expect(p4Prompt!.message).not.toContain('张角'); // 应答者自己
  });
});

describe('SkillResolver - jijiu playAs real-deduction (F001 #4/V2-C)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  const cardUsedEvent = {
    type: 'cardUsed' as const,
    data: { source: 'p2', cardName: '桃' },
    timestamp: Date.now(),
    cancelled: false,
  };

  it('急救代救:红牌当桃真扣(离手+入弃牌堆)且濒死目标回血', async () => {
    const p3 = game.getPlayer('p3')!;
    const huatou = game.getPlayer('p5')!; // 华佗
    p3.hp = 0; // 濒死(未死)
    huatou.hand = [makeCard('jr1', '杀', 'basic', undefined, 'diamond', 5)]; // 红色素材

    const result = await game.getSkillResolver().resolve('jijiu', game, huatou, cardUsedEvent);

    expect(result.executed).toBe(true);
    expect(p3.hp).toBe(1);
    expect(huatou.hand.length).toBe(0);
    // 原实现 splice 后不入堆=素材蒸发(O1 家族病)
    expect(game.getDiscardPile().some((c) => c.id === 'jr1')).toBe(true);
  });

  it('急救素材按 cost 红色过滤:黑牌不背扣(原实现扣任意第一张手牌)', async () => {
    const p3 = game.getPlayer('p3')!;
    const huatou = game.getPlayer('p5')!;
    p3.hp = 0;
    const black = makeCard('jb1', '杀', 'basic', undefined, 'spade', 3);
    const red = makeCard('jr3', '杀', 'basic', undefined, 'diamond', 5);
    huatou.hand = [black, red];

    await game.getSkillResolver().resolve('jijiu', game, huatou, cardUsedEvent);

    expect(huatou.hand.map((c) => c.id)).toEqual(['jb1']);
    expect(game.getDiscardPile().some((c) => c.id === 'jr3')).toBe(true);
    expect(p3.hp).toBe(1);
  });

  it('无濒死目标时不消耗素材(原实现白扣红牌)', async () => {
    const huatou = game.getPlayer('p5')!;
    huatou.hand = [makeCard('jr2', '杀', 'basic', undefined, 'diamond', 5)];

    await game.getSkillResolver().resolve('jijiu', game, huatou, cardUsedEvent);

    expect(huatou.hand.length).toBe(1);
    expect(game.getDiscardPile().some((c) => c.id === 'jr2')).toBe(false);
  });
});
