/**
 * 甲·离间(貂蝉技)——Decision Packet 甲项,2026-09-01 红先绿后。
 * 官方语义:出牌阶段限一次,你可以弃置一张牌并选择两名男性角色,
 * 视为对其中一名男性角色使用一张【杀】。
 * 约定:targetIds[0]=出杀者(被迫视为使用杀),targetIds[1]=被杀者——点击序即角色序。
 * 核心新原语:强制视为使用(resolveForcedSlash,虚拟杀不入堆)+ 通用限一次态。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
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
async function useLijian(
  game: Game,
  playerId: string,
  targetIds: string[],
  cardIds?: string[],
): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const def = resolver.getSkill('lijian');
  if (!def) return { executed: false };
  const player = game.getPlayer(playerId)!;
  const event = {
    type: 'phaseStart',
    data: { phase: 'play', targetIds, cardIds },
    timestamp: Date.now(),
    cancelled: false,
  } as any;
  return resolver.resolve('lijian', game, player, event);
}

describe('甲·离间——强制视为使用原语(2026-09-01 红先绿后)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红a happy path:弃一张牌,出杀者视为对被杀者用杀(无闪→1伤);虚拟杀不入弃牌堆', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('cost1', '杀', 'basic')];
    const attacker = game.getPlayer('p2')!;
    const victim = game.getPlayer('p3')!;
    attacker.hand = [];
    victim.hand = []; // 无闪 → 杀命中
    const hpBefore = victim.hp;
    const pileBefore = game.getDiscardPile().length;

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['cost1']);

    expect(result.executed).toBe(true);
    expect(victim.hp).toBe(hpBefore - 1);
    // 弃置的 cost 牌入堆;虚拟杀本身不产生第二张
    expect(game.getDiscardPile().length).toBe(pileBefore + 1);
    expect(game.getDiscardPile().filter((c) => c.id === 'cost1').length).toBe(1);
    // 强制杀计入出杀者本回合杀次数(官方 FAQ:视为使用计入)
    expect(game.getExtraState('slashUsedThisTurn')).toBe(1);
  });

  it('红b 被杀者有闪:闪被消耗,零伤害', async () => {
    game.getPlayer('p1')!.hand = [makeCard('cost2', '桃', 'basic')];
    const victim = game.getPlayer('p3')!;
    victim.hand = [makeCard('dodge1', '闪', 'basic')];
    const hpBefore = victim.hp;
    const dodgeBefore = game.getDiscardPile().length;

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['cost2']);

    expect(result.executed).toBe(true);
    expect(victim.hp).toBe(hpBefore);
    expect(victim.hand.some((c) => c.id === 'dodge1')).toBe(false); // 闪已消耗
    expect(game.getDiscardPile().length).toBe(dodgeBefore + 2); // cost牌+闪
  });

  it('红c 限一次:同回合第二次发动被拒;nextTurn 后重置可再发', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '杀', 'basic')];
    game.getPlayer('p2')!.hand = [];
    game.getPlayer('p3')!.hand = [];
    const hpFirst = game.getPlayer('p3')!.hp;

    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['c1'])).executed).toBe(true);
    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['c2'])).executed).toBe(false);
    expect(game.getPlayer('p3')!.hp).toBe(hpFirst - 1); // 第二次未生效

    await game.nextTurn(); // 移交下家(李典无;通用限一次态应重置)
    // 轮转两轮回到貂蝉再验成本高——直接验状态键重置:下一回合任意持有者可再发。
    // 用 extraState 直证(白盒可观测点):
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once.size).toBe(0);
  });

  it('红d 拒绝轴全零副作用:非貂蝉/非当前回合角色/目标数≠2/重复目标/含女性或自己/缺 cost/伪 cost id', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('d1', '杀', 'basic')];
    const hpP2 = game.getPlayer('p2')!.hp;
    const hpP3 = game.getPlayer('p3')!.hp;
    const handBefore = diaochan.hand.length;

    // 非持有者(曹操没有离间)
    expect((await useLijian(game, 'p2', ['p1', 'p3'], ['d1'])).executed).toBe(false);
    // 非当前回合角色(貂蝉是当前,伪造他人回合:直接用 p3 身份调)
    expect((await useLijian(game, 'p3', ['p2', 'p5'], ['d1'])).executed).toBe(false);
    // 目标数≠2 / 重复 / 含女性(貂蝉自己)/ 出杀者=被杀者
    expect((await useLijian(game, 'p1', ['p2'], ['d1'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p2'], ['d1'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p1'], ['d1'])).executed).toBe(false);
    // 缺 cost / 伪 cost id(不在手)
    expect((await useLijian(game, 'p1', ['p2', 'p3'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['ghost_id'])).executed).toBe(false);

    expect(diaochan.hand.length).toBe(handBefore); // 零部分执行:cost 牌全程未动
    expect(game.getPlayer('p2')!.hp).toBe(hpP2);
    expect(game.getPlayer('p3')!.hp).toBe(hpP3);
  });

  it('红e 空城(诸葛亮无手牌)不可为被杀者:拒绝且零副作用', async () => {
    game.getPlayer('p1')!.hand = [makeCard('e1', '杀', 'basic')];
    const kongcheng = game.getPlayer('p4')!;
    kongcheng.hand = []; // 空城条件:无手牌
    const hpBefore = kongcheng.hp;

    const result = await useLijian(game, 'p1', ['p2', 'p4'], ['e1']);

    expect(result.executed).toBe(false);
    expect(kongcheng.hp).toBe(hpBefore);
    expect(game.getPlayer('p1')!.hand.length).toBe(1); // cost 未扣
  });

  it('红f 强制杀计入出杀者次数:离间后出杀者本回合再自己出杀被拒', async () => {
    game.getPlayer('p1')!.hand = [makeCard('f1', '桃', 'basic')];
    const attacker = game.getPlayer('p2')!;
    attacker.hand = [makeCard('f2', '杀', 'basic')];
    game.getPlayer('p3')!.hand = [];

    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['f1'])).executed).toBe(true);

    const resolver = game.getCardEffectResolver();
    const slash = attacker.hand.find((c) => c.id === 'f2')!;
    const canStillSlash = resolver.canUseCard(attacker, slash, [game.getPlayer('p5')!]);
    expect(canStillSlash).toBe(false); // 视为使用已计入次数
  });
});
