/**
 * operator 实测 4 连 bug 回归面(engine 侧)——2026-08-29 红先绿后。
 * bug③ 弃牌时机:回合内(非弃牌阶段)可主动弃牌 → playerDiscard 引擎权威门禁
 * bug④ 制衡多选:cost 弃牌无视玩家选择、max??min 塌缩恒 1 → cardIds 显式选牌通道
 * (bug① 装备栏字段断层在 server 测试覆盖;bug② 南蛮引擎链路实机复验本就全通,无码可修)
 */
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

describe('operator bug③ 玩家主动弃牌门禁 playerDiscard', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('出牌阶段主动弃牌零副作用返回空数组(协议面不可在回合内弃牌)', () => {
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
    const p1 = game.getPlayer('p1')!;
    const before = p1.hand.length;
    expect(before).toBeGreaterThan(0);

    const discarded = game.playerDiscard('p1', [p1.hand[0].id]);

    expect(discarded).toEqual([]);
    expect(p1.hand.length).toBe(before);
  });

  it('弃牌阶段当前回合角色可主动弃指定牌', () => {
    game.endPlayPhase();
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');
    const p1 = game.getPlayer('p1')!;
    const before = p1.hand.length;
    const targetId = p1.hand[0].id;

    const discarded = game.playerDiscard('p1', [targetId]);

    expect(discarded.map((c) => c.id)).toEqual([targetId]);
    expect(p1.hand.length).toBe(before - 1);
  });

  it('弃牌阶段非当前回合角色被拒', () => {
    game.endPlayPhase();
    const p2 = game.getPlayer('p2')!;
    const before = p2.hand.length;

    expect(game.playerDiscard('p2', [p2.hand[0].id])).toEqual([]);
    expect(p2.hand.length).toBe(before);
  });
});

describe('operator bug④ 制衡显式选牌通道', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  /** 播种在 makeGame 同步段之后(开局摸牌先于测试体执行);追加唯一 id 种子牌避开开局手牌碰撞 */
  function seedSunquanHand(g: Game): void {
    const p3 = g.getPlayer('p3')!;
    p3.hand.push(
      makeCard('zh_a', '杀', 'basic'),
      makeCard('zh_b', '闪', 'basic'),
      makeCard('zh_c', '桃', 'basic'),
      makeCard('zh_d', '杀', 'basic'),
    );
  }

  it('指定 cardIds:精确弃所选 2 张并等量摸 2 张', () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['zh_a', 'zh_c'] },
      timestamp: Date.now(),
      cancelled: false,
    };

    expect(resolver.canTrigger('zhiheng', event)).toBe(true);
    const result = resolver.resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    expect(p3.hand.some((c) => c.id === 'zh_a')).toBe(false);
    expect(p3.hand.some((c) => c.id === 'zh_c')).toBe(false);
    expect(p3.hand.some((c) => c.id === 'zh_b')).toBe(true);
    expect(p3.hand.length).toBe(before); // 弃 2 摸 2 净变化 0
  });

  it('空 cardIds 不发动零副作用(客户端未选牌不得静默弃第一张)', () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: [] },
      timestamp: Date.now(),
      cancelled: false,
    };

    expect(resolver.resolve('zhiheng', game, p3, event).executed).toBe(false);
    expect(p3.hand.length).toBe(before);
  });

  it('cardIds 含不在手牌的伪造 id 整体拒绝零副作用(provider 不可信,不允许部分弃)', () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['zh_a', 'fake_id'] },
      timestamp: Date.now(),
      cancelled: false,
    };

    expect(resolver.resolve('zhiheng', game, p3, event).executed).toBe(false);
    expect(p3.hand.length).toBe(before);
    expect(p3.hand.some((c) => c.id === 'zh_a')).toBe(true);
  });

  it('缺省 cardIds(AI/内部路径)回落旧行为:自动弃 1 摸 1(兼容不破)', () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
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
    expect(event.data.discardedCount).toBe(1);
    expect(p3.hand.length).toBe(before); // 弃 1 摸 1
  });
});

describe('operator bug⑤ 单目标牌自指校验(决斗可对自己使用, 2026-08-29 红先绿后)', () => {
  // 官方规则:杀/决斗/过河拆桥/顺手牵羊/借刀杀人/闪电/乐不思蜀 均只能对其他角色使用。
  // 根因:canUseCard 各分支目标校验均不含"目标≠使用者"轴,单点收口修复。
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  const canUse = (p: string, card: Card, targetIds: string[]) => {
    const player = game.getPlayer(p)!;
    const targets = targetIds.map((id) => game.getPlayer(id)!);
    return game.getCardEffectResolver().canUseCard(player, card, targets);
  };

  it('红a 决斗对自己被拒,对他人放行(co-creator 实测项)', () => {
    const duel = makeCard('duel_1', '决斗', 'trick', 'immediate');
    expect(canUse('p1', duel, ['p1'])).toBe(false);
    expect(canUse('p1', duel, ['p2'])).toBe(true);
  });

  it('红b 杀/顺手牵羊/过河拆桥对自己被拒(同族缺口一并收口)', () => {
    const slash = makeCard('slash_1', '杀', 'basic');
    const snatch = makeCard('snatch_1', '顺手牵羊', 'trick', 'immediate');
    const ditch = makeCard('ditch_1', '过河拆桥', 'trick', 'immediate');
    expect(canUse('p1', slash, ['p1'])).toBe(false);
    expect(canUse('p1', slash, ['p2'])).toBe(true); // 射程内他人仍放行
    expect(canUse('p1', snatch, ['p1'])).toBe(false);
    expect(canUse('p1', ditch, ['p1'])).toBe(false);
  });

  it('红c-P2 闪电自挂放行(官方唯一合法路径)+挂他人被拒(P2 补丁收口);乐不思蜀自指仍被拒', () => {
    const lightning = makeCard('light_1', '闪电', 'trick', 'delay');
    const indulgence = makeCard('indul_1', '乐不思蜀', 'trick', 'delay');
    expect(canUse('p1', lightning, ['p1'])).toBe(true); // 官方"置于你的判定区"
    expect(canUse('p1', lightning, ['p2'])).toBe(false); // P2:可瞄准敌人的雷伤核弹偏差收口
    expect(canUse('p1', indulgence, ['p1'])).toBe(false);
    expect(canUse('p1', indulgence, ['p2'])).toBe(true);
  });

  it('红d 借刀杀人对自己被拒(自己有武器也不行);对持械他人仍放行', () => {
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('weapon_1', '诸葛连弩', 'equip', 'weapon');
    const p2 = game.getPlayer('p2')!;
    p2.equipment.weapon = makeCard('weapon_2', '青釭剑', 'equip', 'weapon');
    const borrow = makeCard('borrow_1', '借刀杀人', 'trick', 'immediate');
    expect(canUse('p1', borrow, ['p1'])).toBe(false);
    expect(canUse('p1', borrow, ['p2'])).toBe(true); // 持械他人=合法目标
  });

  it('红e useCard 端到端:对自己用决斗 success:false 且零副作用(不掉血)', async () => {
    const p1 = game.getPlayer('p1')!;
    const duel = makeCard('duel_e2e', '决斗', 'trick', 'immediate');
    p1.hand.push(duel);
    const hpBefore = p1.hp;
    const handBefore = p1.hand.length;

    const result = await game.useCard('p1', 'duel_e2e', ['p1']);

    expect(result.success).toBe(false);
    expect(p1.hp).toBe(hpBefore);
    expect(p1.hand.length).toBe(handBefore); // 牌留在手里,未进弃牌堆
  });
});
