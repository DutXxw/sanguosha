/**
 * operator 第四单定性测试(00:21 报告"曹操枭雄技能似乎没生效"——实际技能名奸雄)。
 *
 * 根因(本文件钉面):
 * 1. DamageInfo 无 cardId 字段,resolveSlashSingleTarget 构造伤害 payload 不带伤害牌信息;
 * 2. SkillResolver 'gainDamageCard' effect 读 event.data.cardId → 永远 undefined →
 *    if (damageCard) 永远 false → 静默跳过——奸雄/反馈(共用该 effect)从未生效;
 * 3. 既有测试假绿:手工构造带 cardId 的事件(生产代码不产生该形状),只证"手工事件可触发"。
 *
 * 本文件用真流(useCard 出杀命中)钉住端到端行为,红先绿后。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

function makeGame(p2Hero: string, p2Name: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: p2Name, heroId: p2Hero, faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

describe('奸雄(曹操)— 真流出杀命中', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame('caocao', '曹操');
  });

  it('曹操受到杀伤害后获得该杀(牌移入手牌,不入弃牌堆)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jx_slash', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'jx_slash', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 杀命中前置确认
    expect(p2.hand.some((c) => c.id === 'jx_slash')).toBe(true);
    // 单一真相源:牌从弃牌堆移除,不在两处(防同 id 状态分裂)
    expect(game.getDiscardPile().some((c) => c.id === 'jx_slash')).toBe(false);
  });

  it('闪避后不触发奸雄(未受伤害)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jx_slash2', '杀', 'basic');
    const dodge = makeCard('jx_dodge', '闪', 'basic');
    p1.hand = [slash];
    p2.hand = [dodge];

    await game.useCard('p1', 'jx_slash2', ['p2']);

    expect(p2.hp).toBe(p2.maxHp); // 闪避确认
    expect(p2.hand.some((c) => c.id === 'jx_slash2')).toBe(false); // 未受伤害不拿牌
  });

  it('无牌伤害(闪电类无 cardId)不崩、不加牌', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.damage({ source: 'p3', target: 'p2', amount: 1, element: 'thunder' });

    expect(p2.hp).toBe(hpBefore - 1);
    expect(p2.hand.length).toBe(0); // 无伤害牌可拿,静默跳过不崩
  });
});

describe('反馈(司马懿)— 真流出杀命中', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame('simayi', '司马懿');
  });

  it('司马懿受到杀伤害后获得伤害来源的一张手牌', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('fk_slash', '杀', 'basic');
    const extra = makeCard('fk_extra', '闪', 'basic');
    p1.hand = [slash, extra];
    p2.hand = [];

    await game.useCard('p1', 'fk_slash', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 杀命中确认
    // 反馈:获得伤害来源的一张牌(p1 手牌被抽走一张)
    expect(p2.hand.length).toBe(1);
    expect(p1.hand.length).toBe(0);
  });
});
