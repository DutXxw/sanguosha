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

describe('SkillResolver - registration and triggering', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('standard heroes are registered in SkillResolver', () => {
    const resolver = game.getSkillResolver();
    expect(resolver.getSkill('rende')).toBeDefined();
    expect(resolver.getSkill('jianxiong')).toBeDefined();
    expect(resolver.getSkill('zhiheng')).toBeDefined();
    expect(resolver.getSkill('leiji')).toBeDefined();
    expect(resolver.getSkill('qingnang')).toBeDefined();
  });

  it('canTrigger returns false for non-existent skill', () => {
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('nonexistent', { type: 'damageAfter', data: {}, timestamp: 0, cancelled: false })).toBe(false);
  });

  it('jianxiong triggers on damageAfter event', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'damageAfter' as const,
      data: { source: 'p2', target: 'p2', amount: 1, element: 'normal', cardId: 'slash_001' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jianxiong', event)).toBe(true);
  });

  it('jianxiong gains the damage card when caocao takes damage', () => {
    // operator 第四单改造:原版手工 emit 带 cardId 的事件(生产代码不产生该形状,假绿)
    // 且断言拿"伪造卡"。现改为"牌已落账"路径——伤害牌先入弃牌堆,gainDamageCard
    // 从弃牌堆取真牌(单一真相源:牌离堆进手,不在两处)。
    const p2 = game.getPlayer('p2')!;
    const before = p2.hand.length;
    const damageCard = { id: 'dmg_slash', name: '杀', suit: 'spade' as const, number: 7, type: 'basic' as const };
    game.discardToPile(damageCard); // 模拟伤害牌已落账路径

    game.getEventBus().emit('damageAfter', {
      source: 'p1',
      target: 'p2',
      amount: 1,
      element: 'normal',
      cardId: 'dmg_slash',
      cardName: '杀',
    });

    expect(p2.hand.length).toBe(before + 1);
    expect(p2.hand.some((c) => c.id === 'dmg_slash')).toBe(true);
    expect(game.getDiscardPile().some((c) => c.id === 'dmg_slash')).toBe(false);
  });
});

describe('SkillResolver - zhiheng (制衡)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('zhiheng skill is registered', () => {
    const resolver = game.getSkillResolver();
    const skill = resolver.getSkill('zhiheng');
    expect(skill).toBeDefined();
    expect(skill!.name).toBe('制衡');
  });

  it('zhiheng trigger 匹配 phaseStart:play(canTrigger 语义;自动触发由 Game.triggerSkills 分发点门禁拦截,2026-09-05 闭月批)', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('zhiheng', event)).toBe(true);
  });

  it('zhiheng does not trigger on wrong phase', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'draw' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('zhiheng', event)).toBe(false);
  });
});

describe('SkillResolver - leiji (雷击)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('leiji skill is registered', () => {
    const resolver = game.getSkillResolver();
    const skill = resolver.getSkill('leiji');
    expect(skill).toBeDefined();
    expect(skill!.name).toBe('雷击');
  });

  it('leiji triggers on cardResolved with 闪 (张角②:本人打出,selfSource 轴)', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardResolved' as const,
      data: { cardName: '闪', source: 'p4', target: 'p2' },
      timestamp: Date.now(),
      cancelled: false,
    };
    // 语义修正(2026-09-05 张角②):原断言不传 holderId——官方「当你使用或打出闪」
    // =仅持有者本人打出闪触发,匹配须带 holder 与 source 同人
    expect(resolver.canTrigger('leiji', event, 'p4')).toBe(true);
  });

  it('leiji does not trigger on non-闪 cards', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardResolved' as const,
      data: { cardName: '杀', source: 'p4', target: 'p2' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('leiji', event, 'p4')).toBe(false);
  });

  it('leiji does not trigger when another player plays 闪 (selfSource 轴,张角②)', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardResolved' as const,
      data: { cardName: '闪', source: 'p2', target: 'p4' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('leiji', event, 'p4')).toBe(false);
  });
});

describe('SkillResolver - jiuyuan (救援)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('jiuyuan skill is registered', () => {
    const resolver = game.getSkillResolver();
    const skill = resolver.getSkill('jiuyuan');
    expect(skill).toBeDefined();
    expect(skill!.name).toBe('救援');
  });

  it('jiuyuan triggers on healAfter from wu faction to sunquan', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'healAfter' as const,
      data: { source: 'p3', target: 'p3_other', amount: 1, sourceFaction: 'wu' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jiuyuan', event)).toBe(true);
  });

  it('jiuyuan does not trigger from non-wu faction', () => {
    const resolver = game.getSkillResolver();
    const event = {
      type: 'healAfter' as const,
      data: { source: 'p2', target: 'p3', amount: 1, sourceFaction: 'wei' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jiuyuan', event)).toBe(false);
  });
});

describe('SkillResolver - evaluateCondition', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('qingnang trigger 匹配 phaseStart:play(原「injured condition」标题系假覆盖,如实修正)', () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = p1.maxHp - 2;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    // 原用例标题「injured condition checks hp < maxHp」与断言语义不符:青囊无
    // def.filter(injured 在 effect.chooseTarget.filter 内),canTrigger 不走
    // evaluateCondition,掉血设置不影响结果——真实断言的是 trigger 匹配。
    // injured 求值语义由 F003 conditional 用例真实钉死(2026-09-05 闭月批如实修正)。
    expect(resolver.canTrigger('qingnang', event)).toBe(true);
  });
});

describe('SkillResolver - custom handler registration', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('can register custom handler for skill', () => {
    const resolver = game.getSkillResolver();
    let called = false;
    resolver.registerHandler('rende', () => {
      called = true;
      return { executed: true };
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('rende', game, game.getPlayer('p1')!, event);
    expect(called).toBe(true);
  });
});

describe('F003: DSL Effect Primitives', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: 'P1', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: 'P2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'P3', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: 'P4', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: 'P5', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('discardCards effect should discard from target', () => {
    const p2 = game.getPlayer('p2')!;
    const initialHand = p2.hand.length;
    p2.hand.push(makeCard('test_d1', '杀', 'basic', undefined, 'spade', 3));

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_discard_effect',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'discardCards', count: 1, filter: { color: 'black' } }],
    });

    const p1 = game.getPlayer('p1')!;
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_discard_effect', game, p1, event);
    expect(p2.hand.length).toBe(initialHand); // one card discarded
  });

  it('recast effect should discard and redraw', () => {
    const p1 = game.getPlayer('p1')!;
    const initialHand = p1.hand.length;

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_recast',
      name: '重铸',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'recast', count: 2 }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_recast', game, p1, event);
    expect(p1.hand.length).toBe(initialHand); // discard 2, draw 2
  });

  it('mark effect should add mark to player', () => {
    const p1 = game.getPlayer('p1')!;

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_mark',
      name: '标记',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'mark', markType: 'yin' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_mark', game, p1, event);
    const mark = game.getExtraState('mark_yin_p1');
    expect(mark).toBe(1);
  });

  it('turnOver effect should toggle isTurnedOver', () => {
    const p2 = game.getPlayer('p2')!;
    const before = p2.isTurnedOver;

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_turnover',
      name: '翻面',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'turnOver' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_turnover', game, game.getPlayer('p1')!, event);
    expect(p2.isTurnedOver).toBe(!before);
  });

  it('conditional with injured condition should work', () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = 2;
    p1.maxHp = 4;

    const resolver = game.getSkillResolver();
    let effectCalled = false;
    resolver.register({
      id: 'test_conditional',
      name: '条件',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'injured',
        effect: { type: 'drawCards', count: 1 },
      }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    const before = p1.hand.length;
    resolver.resolve('test_conditional', game, p1, event);
    expect(p1.hand.length).toBe(before + 1);
  });

  it('discardCards effect with suit filter should discard matching suit only', () => {
    const p2 = game.getPlayer('p2')!;
    // Clear hand and add specific cards
    p2.hand = [
      makeCard('test_h1', '杀', 'basic', undefined, 'heart', 5),
      makeCard('test_s1', '杀', 'basic', undefined, 'spade', 7),
      makeCard('test_c1', '杀', 'basic', undefined, 'club', 3),
    ];

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_suit_filter',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'discardCards', count: 1, filter: { suit: 'spade' } }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_suit_filter', game, game.getPlayer('p1')!, event);
    // Should have discarded the spade card
    expect(p2.hand.find((c) => c.id === 'test_s1')).toBeUndefined();
    expect(p2.hand.find((c) => c.id === 'test_h1')).toBeDefined();
    expect(p2.hand.find((c) => c.id === 'test_c1')).toBeDefined();
  });

  it('gainCard from discardPile should remove card from pile', () => {
    const p1 = game.getPlayer('p1')!;
    // Put a card in discard pile by discarding
    const testCard = makeCard('gain_test', '桃', 'basic', undefined, 'heart', 5);
    p1.hand.push(testCard);
    game.discardCards('p1', ['gain_test']);

    const discardBefore = game.getDiscardPile().find((c) => c.id === 'gain_test');
    expect(discardBefore).toBeDefined();

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_gain_discard',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'gainCard', from: 'discardPile', cardName: '桃', count: 1 }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    const handBefore = p1.hand.length;
    resolver.resolve('test_gain_discard', game, p1, event);
    expect(p1.hand.length).toBe(handBefore + 1);
    // Card should be removed from discard pile
    expect(game.getDiscardPile().find((c) => c.id === 'gain_test')).toBeUndefined();
  });

  it('targetHp condition should check target HP', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hp = 1;

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_target_hp',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'targetHp <= 2',
        effect: { type: 'drawCards', count: 1 },
      }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const before = p1.hand.length;
    resolver.resolve('test_target_hp', game, p1, event);
    expect(p1.hand.length).toBe(before + 1); // drew 1 card because hp <= 2
  });

  it('equipped:weapon condition should check weapon', () => {
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('test_w1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_equipped',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'equipped:weapon',
        effect: { type: 'drawCards', count: 1 },
      }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    const before = p1.hand.length;
    resolver.resolve('test_equipped', game, p1, event);
    expect(p1.hand.length).toBe(before + 1);
  });

  it('transformCard should change suit and number of target hand card', () => {
    const p2 = game.getPlayer('p2')!;
    p2.hand = [
      makeCard('tf_1', '杀', 'basic', undefined, 'spade', 7),
    ];

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_transform',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'transformCard',
        suit: 'heart',
        number: 13,
        cardName: '桃',
        filter: { suit: 'spade' },
      }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_transform', game, game.getPlayer('p1')!, event);

    const card = p2.hand.find((c) => c.id === 'tf_1')!;
    expect(card.suit).toBe('heart');
    expect(card.number).toBe(13);
    expect(card.name).toBe('桃');
  });

  it('transformCard without filter transforms first card', () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('tf_2', '杀', 'basic', undefined, 'club', 3)];

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_transform2',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'transformCard', cardName: '闪' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_transform2', game, p1, event);
    expect(p1.hand[0].name).toBe('闪');
  });

  it('addSkill should register skill in player extraState', () => {
    const p1 = game.getPlayer('p1')!;

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_add_skill',
      name: '获得技能',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'addSkill', skillId: 'qinglong', targetId: 'p1' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_add_skill', game, p1, event);

    const added = game.getExtraState('addedSkills_p1') as string[];
    expect(added).toContain('qinglong');
  });

  it('addSkill should not duplicate existing skill', () => {
    const p1 = game.getPlayer('p1')!;
    game.setExtraState('addedSkills_p1', ['wusheng']);

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_add_dup',
      name: 'test',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'addSkill', skillId: 'wusheng', targetId: 'p1' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_add_dup', game, p1, event);

    const added = game.getExtraState('addedSkills_p1') as string[];
    expect(added.filter((s) => s === 'wusheng').length).toBe(1);
  });

  it('removeSkill should remove from addedSkills and track in removedSkills', () => {
    const p1 = game.getPlayer('p1')!;
    game.setExtraState('addedSkills_p1', ['keji', 'yiji']);

    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_remove_skill',
      name: '失去技能',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'removeSkill', skillId: 'keji', targetId: 'p1' }],
    });

    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_remove_skill', game, p1, event);

    const added = game.getExtraState('addedSkills_p1') as string[];
    expect(added).not.toContain('keji');
    expect(added).toContain('yiji');

    const removed = game.getExtraState('removedSkills_p1') as string[];
    expect(removed).toContain('keji');
  });

  it('cardPlayedThisRound:should count cards used this round from history', () => {
    game = new Game({ players: [{ id: 'p1', name: 'P1', heroId: 'liubei', faction: 'shu' }], mode: 'identity-1' });
    game.start();

    const p1 = game.getPlayer('p1')!;
    const createCard = (name: string) => makeCard(`c_${name}`, name, 'basic', undefined, 'spade', 5);
    p1.hand = [createCard('杀'), createCard('闪'), createCard('桃')];

    // 触发 cardUsed 事件（通过 playAs，触发时 emit cardUsed）
    const resolver = game.getSkillResolver();
    resolver.register({
      id: 'test_play_used',
      name: '测试出牌',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{ type: 'playAs', cardName: '杀' }],
    });

    const playEvent = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_play_used', game, p1, playEvent);

    // 现在检查 cardPlayedThisRound:杀 == 1
    const shooterCondition: SkillDefinition = {
      id: 'test_shooter',
      name: '测试射手',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'cardPlayedThisRound:杀 == 1',
        effect: { type: 'drawCards', count: 1 },
      }],
    };
    resolver.register(shooterCondition);
    resolver.resolve('test_shooter', game, p1, playEvent);

    expect(p1.hand.length).toBe(3); // playAs 移除 1 张(杀)，drawCards +1 → 最终 3
  });

  it('cardPlayedThisRound:should work with via manual cardUsed emit', () => {
    const p1 = game.getPlayer('p1')!;
    const createCard = (name: string) => makeCard(`c_${name}`, name, 'basic', undefined, 'spade', 5);
    p1.hand = [createCard('闪'), createCard('闪'), createCard('闪')];

    // 手动 emit cardUsed 事件（在 playSpan，模拟手牌出闪）
    const cardUsedEvent = {
      type: 'cardUsed' as const,
      data: {
        source: p1.id,
        cardId: 'c_闪',
        cardName: '闪',
        cardType: 'basic',
        targetIds: [],
      },
      timestamp: Date.now(),
      cancelled: false,
    };
    game.getEventBus().emit('cardUsed', cardUsedEvent.data);

    const resolver = game.getSkillResolver();

    // 测试: cardPlayedThisRound:闪 == 1 → 条件为 true
    const checkGtCondition: SkillDefinition = {
      id: 'test_gt',
      name: '测试大于',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'cardPlayedThisRound:闪 == 1',
        effect: { type: 'damage', value: 1 },
      }],
    };
    resolver.register(checkGtCondition);

    let effectExecuted = false;
    const originalDamage = game.damage;
    game.damage = (info) => {
      effectExecuted = true;
      return originalDamage.call(game, info);
    };

    const playEvent = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_gt', game, p1, playEvent);

    expect(effectExecuted).toBe(true); // 闪==1 → 触发 damage
  });

  it('cardPlayedThisRound:should filter by card name when multiple card types played', () => {
    // 砚砚 review 指出的 colon 解析 bug 回归测试
    // 先 emit 杀 + 闪 + 桃 三种牌，验证 cardPlayedThisRound:杀 == 1（只统计杀，不是所有牌）
    const p1 = game.getPlayer('p1')!;

    const emitCardUsed = (cardName: string, cardId: string) => {
      game.getEventBus().emit('cardUsed', {
        source: p1.id,
        cardId,
        cardName,
        cardType: 'basic',
        targetIds: [],
      });
    };
    emitCardUsed('杀', 'c_sha_1');
    emitCardUsed('闪', 'c_shan_1');
    emitCardUsed('桃', 'c_tao_1');

    const resolver = game.getSkillResolver();

    // cardPlayedThisRound:杀 == 1 → 应该为 true（只统计杀，出过 1 张）
    // 如果 colon 解析 bug 存在（cardName="" → 统计所有牌），count 会是 3，条件为 false
    const checkShaCondition: SkillDefinition = {
      id: 'test_sha_filter',
      name: '测试杀过滤',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'cardPlayedThisRound:杀 == 1',
        effect: { type: 'damage', value: 1 },
      }],
    };
    resolver.register(checkShaCondition);

    let effectExecuted = false;
    const originalDamage = game.damage;
    game.damage = (info) => {
      effectExecuted = true;
      return originalDamage.call(game, info);
    };

    const playEvent = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    resolver.resolve('test_sha_filter', game, p1, playEvent);

    expect(effectExecuted).toBe(true); // 杀==1 → 触发（证明 cardName 过滤生效）

    // 再验证: cardPlayedThisRound:闪 == 1 也为 true（出过 1 张闪）
    game.damage = originalDamage;
    let effect2Executed = false;
    const originalDamage2 = game.damage;
    game.damage = (info) => {
      effect2Executed = true;
      return originalDamage2.call(game, info);
    };

    const checkShanCondition: SkillDefinition = {
      id: 'test_shan_filter',
      name: '测试闪过滤',
      description: 'test',
      type: 'active',
      trigger: 'phaseStart:play',
      effect: [{
        type: 'conditional',
        condition: 'cardPlayedThisRound:闪 == 1',
        effect: { type: 'damage', value: 1 },
      }],
    };
    resolver.register(checkShanCondition);
    resolver.resolve('test_shan_filter', game, p1, playEvent);

    expect(effect2Executed).toBe(true); // 闪==1 → 触发
  });
});
