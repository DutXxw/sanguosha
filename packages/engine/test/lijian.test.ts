/**
 * 甲·离间(貂蝉技)——review P1 退回修单,2026-09-02 红先绿后。
 * 官方语义(三国杀官网貂蝉页一手,review 双源核实):
 *   出牌阶段限一次,你可以弃置一张牌并选择两名其他男性角色,
 *   然后令其中一名男性角色视为对另一名男性角色使用一张【决斗】。
 * 与退回版(杀)的机制差:决斗=双方轮流打出杀、先不出者受对方 1 伤
 * (出决斗者自己有风险);杀=单向攻击+闪。决斗非杀,不计入杀次数。
 * 约定:targetIds[0]=出决斗者(被迫视为使用决斗),targetIds[1]=决斗目标。
 * 核心原语:resolveForcedDuel(虚拟决斗不入堆+无懈窗口同真实锦囊)+ 通用限一次态。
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

describe('甲·离间——强制视为使用【决斗】(review P1 修单 红先绿后)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
    // F049 密闭化:决斗窗带 nullifyCtx 后,随机手牌含无懈的旁观 AI 按决策核出无懈
    // (新行为)会抵消离间强制决斗,干扰伤害断言——judge-nullify 红6 同款坑防
    // (输入面适配,断言语义不改写)
    for (const p of game.getAlivePlayers()) p.hand = [];
  });

  it('红a 主效果=决斗:双方无杀→决斗目标先出杀不出,受出决斗者 1 伤;虚拟决斗不入堆;不增杀次数', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('cost1', '杀', 'basic')];
    const duelist = game.getPlayer('p2')!;
    const victim = game.getPlayer('p3')!;
    duelist.hand = [];
    victim.hand = []; // 目标先出杀,无杀 → 目标受 1 伤(伤害来源=出决斗者)
    const baselineHp = victim.hp; // 双方同血量,作 victim/duelist 两断言的共同基准
    const pileBefore = game.getDiscardPile().length;

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['cost1']);

    expect(result.executed).toBe(true);
    expect(victim.hp).toBe(baselineHp - 1);
    expect(duelist.hp).toBe(baselineHp); // 出决斗者无伤
    // 弃置的 cost 牌入堆;虚拟决斗本身不产生第二张
    expect(game.getDiscardPile().length).toBe(pileBefore + 1);
    expect(game.getDiscardPile().filter((c) => c.id === 'cost1').length).toBe(1);
    // 决斗非杀:不递增任何在场者本回合杀次数(P1 语义轴,per-player 键归属轴)
    expect(game.getExtraState('slashUsedThisTurn_p1') ?? 0).toBe(0);
    expect(game.getExtraState('slashUsedThisTurn_p2') ?? 0).toBe(0);
    expect(game.getExtraState('slashUsedThisTurn_p3') ?? 0).toBe(0);
  });

  it('红b 轮流打杀:目标先出杀、出决斗者跟上,再轮到目标先断→受对方(出决斗者)1 伤', async () => {
    game.getPlayer('p1')!.hand = [makeCard('cost2', '桃', 'basic')];
    const duelist = game.getPlayer('p2')!;
    const victim = game.getPlayer('p3')!;
    victim.hand = [makeCard('s1', '杀', 'basic')]; // 目标先出
    duelist.hand = [makeCard('s2', '杀', 'basic')]; // 出决斗者跟上(官方轮流 T,S,T,S)
    const duelistHp = duelist.hp;
    const victimHp = victim.hp;

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['cost2']);

    expect(result.executed).toBe(true);
    // F055r2 C1 决斗次序修后:官方轮流序下资源相同时目标先断(旧钉「出决斗者先断」
    // 是 T,S,S,T 边界连问 bug 的产物——每轮末换位导致出决斗者被连问两次,随批翻转);
    // 伤害来源=对方(最后出杀者=出决斗者)
    expect(victim.hp).toBe(victimHp - 1);
    expect(duelist.hp).toBe(duelistHp);
    // 两张杀都被决斗消耗(真实牌出牌,入弃牌堆)
    expect(game.getDiscardPile().filter((c) => c.id === 's1').length).toBe(1);
    expect(game.getDiscardPile().filter((c) => c.id === 's2').length).toBe(1);
  });

  it('红c 限一次:同回合第二次发动被拒;nextTurn 后限一次态重置', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('c1', '杀', 'basic'), makeCard('c2', '杀', 'basic')];
    game.getPlayer('p2')!.hand = [];
    game.getPlayer('p3')!.hand = [];
    const hpFirst = game.getPlayer('p3')!.hp;

    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['c1'])).executed).toBe(true);
    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['c2'])).executed).toBe(false);
    expect(game.getPlayer('p3')!.hp).toBe(hpFirst - 1); // 第二次未生效

    await game.nextTurn(); // 移交下家;通用限一次态应重置
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once.size).toBe(0);
  });

  it('红d 拒绝轴全零副作用:非貂蝉/非当前回合角色/目标数≠2/重复目标/含自己/缺 cost/伪 cost id/他人装备牌', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('d1', '杀', 'basic')];
    // p2 手里一张装备牌 id——非貂蝉所有,不得作为 cost
    game.getPlayer('p2')!.hand = [makeCard('others_equip', '青龙偃月刀', 'equip', 'weapon')];
    const hpP2 = game.getPlayer('p2')!.hp;
    const hpP3 = game.getPlayer('p3')!.hp;
    const handBefore = diaochan.hand.length;

    // 非持有者(曹操没有离间)
    expect((await useLijian(game, 'p2', ['p1', 'p3'], ['d1'])).executed).toBe(false);
    // 非当前回合角色(貂蝉是当前,伪造他人回合:直接用 p3 身份调)
    expect((await useLijian(game, 'p3', ['p2', 'p5'], ['d1'])).executed).toBe(false);
    // 目标数≠2 / 重复 / 含自己(貂蝉自己为男性目标轴外)/ 出决斗者=目标
    expect((await useLijian(game, 'p1', ['p2'], ['d1'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p2'], ['d1'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p1'], ['d1'])).executed).toBe(false);
    // 缺 cost / 伪 cost id(不在自己任何区) / 他人手牌 id
    expect((await useLijian(game, 'p1', ['p2', 'p3'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['ghost_id'])).executed).toBe(false);
    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['others_equip'])).executed).toBe(false);

    expect(diaochan.hand.length).toBe(handBefore); // 零部分执行:cost 牌全程未动
    expect(game.getPlayer('p2')!.hp).toBe(hpP2);
    expect(game.getPlayer('p3')!.hp).toBe(hpP3);
  });

  it('红e 空城轴=决斗目标轴:空城者不可为决斗目标(拒绝零副作用);有手牌时可为目标', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('e1', '杀', 'basic'), makeCard('e2', '杀', 'basic')];
    const kongcheng = game.getPlayer('p4')!;
    const victim = game.getPlayer('p3')!;
    victim.hand = [];

    // 空城(无手牌)不可为决斗目标
    kongcheng.hand = [];
    expect((await useLijian(game, 'p1', ['p2', 'p4'], ['e1'])).executed).toBe(false);
    expect(diaochan.hand.length).toBe(2); // cost 未扣

    // 有手牌时空城条件不成立,可为决斗目标
    kongcheng.hand = [makeCard('e3', '闪', 'basic')];
    expect((await useLijian(game, 'p1', ['p2', 'p4'], ['e1'])).executed).toBe(true);
  });

  it('红e2 出决斗者轴不受空城限制:空城者被迫出决斗(是使用者非目标)合法', async () => {
    // 独立 game 实例:避免与红e 共回合消耗限一次态
    const g = makeGame();
    g.getPlayer('p1')!.hand = [makeCard('e4', '杀', 'basic')];
    const kongcheng = g.getPlayer('p4')!;
    kongcheng.hand = []; // 空城条件成立
    const victim = g.getPlayer('p3')!;
    victim.hand = [];
    const hpBefore = victim.hp;

    // [出决斗者=空城者, 目标=他人]——空城只禁"成为目标",不禁作为使用者
    const result = await useLijian(g, 'p1', ['p4', 'p3'], ['e4']);

    expect(result.executed).toBe(true);
    expect(victim.hp).toBe(hpBefore - 1);
  });

  it('红f 决斗不计杀次数:离间后出决斗者本回合仍可正常出杀', async () => {
    game.getPlayer('p1')!.hand = [makeCard('f1', '桃', 'basic')];
    const duelist = game.getPlayer('p2')!;
    duelist.hand = [makeCard('f2', '杀', 'basic')];
    game.getPlayer('p3')!.hand = [];

    expect((await useLijian(game, 'p1', ['p2', 'p3'], ['f1'])).executed).toBe(true);

    // 目标取 p3(距离1 内)——距离轴不得掩蔽杀次数轴(旧版此测被 p5 距离2 空转绿)
    const resolver = game.getCardEffectResolver();
    const slash = duelist.hand.find((c) => c.id === 'f2')!;
    expect(resolver.canUseCard(duelist, slash, [game.getPlayer('p3')!])).toBe(true);
  });

  it('红g cost 含装备区(P2a):弃自己的装备牌合法,装备离场;判定区不参与', async () => {
    const diaochan = game.getPlayer('p1')!;
    const equip = makeCard('eq1', '青龙偃月刀', 'equip', 'weapon');
    diaochan.hand = [];
    diaochan.equipment.weapon = equip;
    game.getPlayer('p2')!.hand = [];
    game.getPlayer('p3')!.hand = [];
    const hpBefore = game.getPlayer('p3')!.hp;

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['eq1']);

    expect(result.executed).toBe(true);
    expect(diaochan.equipment.weapon).toBeUndefined(); // 装备离场
    expect(game.getDiscardPile().some((c) => c.id === 'eq1')).toBe(true);
    expect(game.getPlayer('p3')!.hp).toBe(hpBefore - 1);
  });

  it('红h 无懈可响应(标准版口径,界版"不能被响应"为加限制的反证):无懈抵消决斗效果,离间本身已发动', async () => {
    const diaochan = game.getPlayer('p1')!;
    diaochan.hand = [makeCard('cost3', '杀', 'basic')];
    const victim = game.getPlayer('p3')!;
    const wuxie = makeCard('wx1', '无懈可击', 'trick');
    victim.hand = [wuxie];
    const hpBefore = victim.hp;
    const pileBefore = game.getDiscardPile().length;

    // 桩 provider(兵粮同款范式):仅对无懈询问应答,其余 none
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p3' && prompt.cardFilter?.types?.includes('nullify')) {
          return { playerId: player.id, type: 'nullify', card: wuxie };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    const result = await useLijian(game, 'p1', ['p2', 'p3'], ['cost3']);

    // 离间已发动(限一次已消耗/cost 已弃);无懈只抵决斗效果
    expect(result.executed).toBe(true);
    expect(victim.hp).toBe(hpBefore); // 决斗被抵消,零伤害
    expect(victim.hand.some((c) => c.id === 'wx1')).toBe(false); // 无懈被消耗
    // cost 牌 + 被消耗的无懈均入堆(takeResponseCard→discardCards);虚拟决斗不存在
    expect(game.getDiscardPile().length).toBe(pileBefore + 2);
    expect(game.getDiscardPile().some((c) => c.id === 'wx1')).toBe(true);
  });
});
