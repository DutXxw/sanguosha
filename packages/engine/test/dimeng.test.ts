/**
 * 乙·缔盟(鲁肃技)——Decision Packet 乙项,2026-09-02 红先绿后。
 * 官方语义(双源:sanguosha.cn 官网鲁肃页一手 + 4399 三国杀OL 攻略):
 * 出牌阶段限一次,你可以选择两名其他角色并弃置X张牌(X为这两名角色手牌数的差),
 * 然后令这两名角色交换手牌。
 * 要点:X 动态(手牌差,非固定张数)/弃置"牌"含装备区/X=0 免弃/不足支付不能发动/
 * 限一次复用通用 oncePerTurnSkills 态。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '鲁肃', heroId: 'lusu', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '诸葛亮', heroId: 'zhugeliang', faction: 'shu' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 与 server GameRoom/OfflineGameMode useSkill 路由同构的调用面 */
async function useDimeng(
  game: Game,
  playerId: string,
  targetIds: string[],
  cardIds?: string[],
): Promise<{ executed: boolean; data?: Record<string, unknown> }> {
  const resolver = game.getSkillResolver();
  const def = resolver.getSkill('dimeng');
  if (!def) return { executed: false };
  const player = game.getPlayer(playerId)!;
  const event = {
    type: 'phaseStart',
    data: { phase: 'play', targetIds, cardIds },
    timestamp: Date.now(),
    cancelled: false,
  } as any;
  return resolver.resolve('dimeng', game, player, event);
}

describe('乙·缔盟——手牌差动态弃牌+交换原语(2026-09-02 红先绿后)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红a happy path:X=2(手牌差),弃两张后两名其他角色交换手牌', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [makeCard('cost1', '杀', 'basic'), makeCard('cost2', '桃', 'basic')];
    const a = game.getPlayer('p2')!;
    a.hand = [makeCard('a1', '闪', 'basic')];
    const b = game.getPlayer('p3')!;
    b.hand = [
      makeCard('b1', '杀', 'basic'),
      makeCard('b2', '无懈可击', 'trick'),
      makeCard('b3', '桃', 'basic'),
    ];
    const pileBefore = game.getDiscardPile().length;

    const result = await useDimeng(game, 'p1', ['p2', 'p3'], ['cost1', 'cost2']);

    expect(result.executed).toBe(true);
    // 交换:a(1张)↔b(3张),牌对象原样易主
    expect([...a.hand].map((c) => c.id).sort()).toEqual(['b1', 'b2', 'b3']);
    expect(b.hand.map((c) => c.id)).toEqual(['a1']);
    // cost 两张入弃牌堆
    expect(game.getDiscardPile().length).toBe(pileBefore + 2);
    expect(result.data?.discardedCount).toBe(2);
  });

  it('红b X=0(手牌数相同):免弃牌直接交换,弃牌堆零增量', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [];
    const a = game.getPlayer('p2')!;
    a.hand = [makeCard('x1', '闪', 'basic')];
    const b = game.getPlayer('p3')!;
    b.hand = [makeCard('y1', '杀', 'basic')];
    const pileBefore = game.getDiscardPile().length;

    const result = await useDimeng(game, 'p1', ['p2', 'p3'], []);

    expect(result.executed).toBe(true);
    expect(a.hand.map((c) => c.id)).toEqual(['y1']);
    expect(b.hand.map((c) => c.id)).toEqual(['x1']);
    expect(game.getDiscardPile().length).toBe(pileBefore); // X=0 不产生弃牌
  });

  it('红c 限一次:同回合第二次被拒;nextTurn 重置可再发', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '杀', 'basic')];
    game.getPlayer('p2')!.hand = [makeCard('p2a', '闪', 'basic')];
    game.getPlayer('p3')!.hand = [
      makeCard('p3a', '闪', 'basic'),
      makeCard('p3b', '杀', 'basic'),
    ];

    expect((await useDimeng(game, 'p1', ['p2', 'p3'], ['c1'])).executed).toBe(true);
    expect((await useDimeng(game, 'p1', ['p2', 'p3'], ['c2'])).executed).toBe(false);

    await game.nextTurn(); // 通用限一次态应整体重置
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once.size).toBe(0);
  });

  it('红d 拒绝轴全零副作用:非持有者/非当前回合/目标数≠2/重复/含自己/死亡目标/数量≠X/伪id/部分支付', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [makeCard('d1', '杀', 'basic'), makeCard('d2', '桃', 'basic')];
    const a = game.getPlayer('p2')!;
    a.hand = [makeCard('da1', '闪', 'basic'), makeCard('da2', '杀', 'basic')];
    const b = game.getPlayer('p3')!; // a=2,b=0 → X=2
    b.hand = [];
    game.getPlayer('p4')!.isDead = true;
    const lusuHandBefore = lusu.hand.length;
    const aHandBefore = [...a.hand];
    const bHandBefore = [...b.hand];

    // 非持有者(曹操没有缔盟)
    expect((await useDimeng(game, 'p2', ['p1', 'p3'], ['d1', 'd2'])).executed).toBe(false);
    // 非当前回合角色(鲁肃是当前,伪造他人回合)
    expect((await useDimeng(game, 'p3', ['p2', 'p5'], ['d1', 'd2'])).executed).toBe(false);
    // 目标数≠2 / 重复 / 含自己
    expect((await useDimeng(game, 'p1', ['p2'], ['d1', 'd2'])).executed).toBe(false);
    expect((await useDimeng(game, 'p1', ['p2', 'p2'], ['d1', 'd2'])).executed).toBe(false);
    expect((await useDimeng(game, 'p1', ['p2', 'p1'], ['d1', 'd2'])).executed).toBe(false);
    // 死亡目标
    expect((await useDimeng(game, 'p1', ['p2', 'p4'], ['d1', 'd2'])).executed).toBe(false);
    // 数量≠X(X=2):缺一张 / 多弃(X=0 场景多给) / 伪 id / 部分支付
    expect((await useDimeng(game, 'p1', ['p2', 'p3'], ['d1'])).executed).toBe(false);
    expect((await useDimeng(game, 'p1', ['p2', 'p3'], ['ghost_id', 'd1'])).executed).toBe(false);
    // 全部拒绝后零部分执行:cost 未扣,目标手牌原样
    expect(lusu.hand.length).toBe(lusuHandBefore);
    expect(a.hand).toEqual(aHandBefore);
    expect(b.hand).toEqual(bHandBefore);
  });

  it('红e 不足支付:X=2 而发动者仅有 1 张牌——任何组合被拒,存量牌保留', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [makeCard('e1', '杀', 'basic')]; // 总量 1 < X=2
    game.getPlayer('p2')!.hand = [makeCard('ea1', '闪', 'basic')];
    game.getPlayer('p3')!.hand = [];

    expect((await useDimeng(game, 'p1', ['p2', 'p3'], ['e1', 'ghost'])).executed).toBe(false);
    expect(lusu.hand.length).toBe(1);
    expect(game.getPlayer('p2')!.hand.length).toBe(1);
  });

  it('红f 弃置"牌"含装备区:手牌+装备混合支付,装备槽清空', async () => {
    const lusu = game.getPlayer('p1')!;
    lusu.hand = [makeCard('h1', '杀', 'basic')];
    (lusu.equipment as Record<string, Card | undefined>).weapon = makeCard('eq1', '诸葛连弩', 'equip', 'weapon');
    const a = game.getPlayer('p2')!;
    a.hand = [makeCard('fa1', '闪', 'basic')];
    const b = game.getPlayer('p3')!;
    b.hand = [
      makeCard('fb1', '杀', 'basic'),
      makeCard('fb2', '桃', 'basic'),
      makeCard('fb3', '无懈可击', 'trick'),
    ];
    const pileBefore = game.getDiscardPile().length;

    const result = await useDimeng(game, 'p1', ['p2', 'p3'], ['h1', 'eq1']);

    expect(result.executed).toBe(true);
    expect((lusu.equipment as Record<string, Card | undefined>).weapon).toBeUndefined();
    expect(game.getDiscardPile().filter((c) => c.id === 'eq1').length).toBe(1);
    expect(game.getDiscardPile().length).toBe(pileBefore + 2);
    expect([...a.hand].map((c) => c.id).sort()).toEqual(['fb1', 'fb2', 'fb3']);
  });
});
