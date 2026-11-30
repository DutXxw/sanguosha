import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

/**
 * F026 批1:孙尚香枭姬——债3 装备失去事件面(equipLost)。
 *
 * 官方口径(sanguosha.cn hero-detail-25 亲读,spec claim ledger):
 * 「当你失去装备区里的一张牌时，你可以摸两张牌」。
 * v1「可以」自动必发(闭月家族先例留痕)。
 *
 * AC-1 分立路径红测(闭月「全绿证不了穷举」教训:每移除路径单独钉):
 * ①替换装备触发 ②过拆触发 ③顺牵触发 ④主动弃置触发 ⑤阵亡清牌不触发
 * +归属轴(F021 归属教训:非持有者失去装备零触发)。
 *
 * 移除路径普查(实现批 2026-09-07 亲核):
 * - discardCards 装备分支=唯一咽喉(替换/过拆/主动弃/主公罚弃全经此)
 * - 顺牵缴械直写 undefined+入攻击者手区(独立 emit)
 * - 借刀缴械直写 undefined(独立 emit)
 * - 鬼道以装备区黑牌改判卸槽(独立 emit)
 * - 死亡清场直走 cardPile.discardOne 绕行=官方「死亡时点不再发动技能」(零 emit,
 *   本文件 AC-1⑤ 钉死该契约)
 */

function makeEquipCard(id: string, name: string, suit: Card['suit'] = 'spade'): Card {
  return { id, name, suit, number: 1, type: 'equip', subType: 'weapon' };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '孙尚香', heroId: 'sunshangxiang', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p5', name: '刘备', heroId: 'liubei', faction: 'shu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

function equipTo(game: Game, playerId: string, card: Card): void {
  const player = game.getPlayer(playerId)!;
  (player.equipment as Record<string, Card | undefined>).weapon = card;
}

function handCount(game: Game, playerId: string): number {
  return game.getPlayer(playerId)!.hand.length;
}

describe('F026 批1:枭姬注册面', () => {
  it('孙尚香双技:结姻+枭姬,官方原文 description', () => {
    const h = getHeroById('sunshangxiang');
    expect(h).toBeDefined();
    const xiaoji = h!.skills.find((s) => s.id === 'xiaoji');
    expect(xiaoji).toBeDefined();
    expect(xiaoji!.name).toBe('枭姬');
    expect(xiaoji!.description).toBe('当你失去装备区里的一张牌时，你可以摸两张牌');
    expect(xiaoji!.type).toBe('passive');
    expect(h!.skills.length).toBe(2);
  });
});

describe('F026 AC-1:枭姬失去装备分立路径', () => {
  it('①替换装备触发:新武器换下旧武器 → 摸2', async () => {
    const game = makeGame();
    equipTo(game, 'p1', makeEquipCard('eq-old', '青釭剑'));
    setHand(game, 'p1', [makeEquipCard('eq-new', '诸葛连弩', 'club')]);
    const r = await game.useCard('p1', 'eq-new');
    expect(r.success).toBe(true);
    // 旧装离装备区(咽喉 emit)→ 枭姬摸2:手中新装已入场,摸2张牌堆牌
    expect(handCount(game, 'p1')).toBe(2);
  });

  it('②过河拆桥拆装备触发:目标孙尚香摸2', async () => {
    const game = makeGame();
    // F049 密闭化:过拆窗带 nullifyCtx 后,随机手牌含无懈的旁观 AI(identity 轴视 p1
    // 为己方=harmful-on-己方;relation.isEnemyOf 是身份轴非势力轴)会出无懈抵消过拆
    // (新行为),干扰摸2断言(坑防同 judge-nullify 红6)
    for (const p of game.getAlivePlayers()) p.hand = [];
    equipTo(game, 'p1', makeEquipCard('eq-1', '青釭剑'));
    setHand(game, 'p1', []);
    setHand(game, 'p2', [{ id: 'guocai', name: '过河拆桥', suit: 'spade', number: 3, type: 'trick' } as Card]);
    const before = handCount(game, 'p1');
    expect(before).toBe(0);
    const r = await game.useCard('p2', 'guocai', ['p1']);
    expect(r.success).toBe(true);
    expect(handCount(game, 'p1')).toBe(2);
  });

  it('③顺手牵羊牵走装备触发:目标孙尚香摸2', async () => {
    const game = makeGame();
    // F049 密闭化(同②:顺牵窗同族,防旁观 AI 无懈干扰)
    for (const p of game.getAlivePlayers()) p.hand = [];
    equipTo(game, 'p1', makeEquipCard('eq-2', '青釭剑'));
    setHand(game, 'p1', []);
    setHand(game, 'p2', [{ id: 'shunqian', name: '顺手牵羊', suit: 'spade', number: 3, type: 'trick' } as Card]);
    const r = await game.useCard('p2', 'shunqian', ['p1']);
    expect(r.success).toBe(true);
    // 牵走=失去(进攻击者手区非弃牌堆,独立 emit 路径)→ 摸2
    expect(handCount(game, 'p1')).toBe(2);
  });

  it('④主动弃置装备触发:discardCards 咽喉路径摸2(主公罚弃同通道)', () => {
    const game = makeGame();
    equipTo(game, 'p1', makeEquipCard('eq-3', '青釭剑'));
    setHand(game, 'p1', []);
    game.discardCards('p1', ['eq-3']);
    expect(handCount(game, 'p1')).toBe(2);
  });

  it('⑤阵亡清牌不触发:死亡路径零 equipLost(官方「死亡时点不再发动技能」)', async () => {
    const game = makeGame();
    equipTo(game, 'p1', makeEquipCard('eq-4', '青釭剑'));
    setHand(game, 'p1', []);
    let equipLostCount = 0;
    let drawAfterP1 = 0;
    game.getEventBus().on('equipLost', () => {
      equipLostCount += 1;
    });
    game.getEventBus().on('drawAfter', (e) => {
      if (e.data.player === 'p1') drawAfterP1 += 1;
    });
    await game.damage({ source: 'p2', target: 'p1', amount: 99, element: 'normal' });
    expect(game.getPlayer('p1')!.isDead).toBe(true);
    // 死亡清场(手牌+装备+判定区)全程零 equipLost 零枭姬摸牌——
    // 契约钉法:若日后死亡清场误走 discardCards 咽喉,本断言红
    expect(equipLostCount).toBe(0);
    expect(drawAfterP1).toBe(0);
  });
});

describe('F026 AC-1:归属轴(F021 教训:非持有者红测)', () => {
  it('非持有者失去装备:孙尚香零触发,无技能者也零副作用', () => {
    const game = makeGame();
    equipTo(game, 'p2', makeEquipCard('eq-5', '青釭剑'));
    setHand(game, 'p2', []);
    setHand(game, 'p1', []);
    game.discardCards('p2', ['eq-5']);
    // p2(曹操,无枭姬)失去装备:p1 孙尚香不代发,p2 也零摸牌
    expect(handCount(game, 'p1')).toBe(0);
    expect(handCount(game, 'p2')).toBe(0);
  });
});
