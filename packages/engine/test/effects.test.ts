import { describe, it, expect, beforeEach } from 'vitest';
import { Game, createStandardDeck, CardEffectResolver, ResponseManager } from '../src/index.js';
import type { Card, Player, PlayerConfig } from '../src/core/types.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';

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
    // F049 收官密闭化:无中生有窗带 nullifyCtx 后,随机手牌含无懈的旁观 AI(identity
    // 轴视 p1 为敌=beneficial-on-敌方)会反制抵消(新行为),干扰摸2断言(同 f026-xiaoji ②)
    for (const p of game.getAlivePlayers()) p.hand = [];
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
    // F050 销账密闭化(同族坑④:随机手牌含无懈+target-set 反制开闸=敌 AI 抵消整卡,
    // ex-nihilo F049 注释原话同款):AOE 真流三测试统一清全场手牌,断言面零改写。
    for (const p of game.getAlivePlayers()) p.hand = [];
    const barbarian = makeCard('test_barb', '南蛮入侵', 'trick', 'immediate');
    p1.hand.push(barbarian);

    const result = await game.useCard('p1', 'test_barb', []);
    expect(result.success).toBe(true);
  });

  it('arrow rain damages players without dodge', async () => {
    const p1 = game.getPlayer('p1')!;
    for (const p of game.getAlivePlayers()) p.hand = []; // 同上密闭化(坑④家族)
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
    for (const p of game.getAlivePlayers()) p.hand = []; // 同上密闭化(坑④家族)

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
    p2.hand = []; // 无杀 → 武器被收(operator 6连:双目标协议夹具,[持械者,被杀者])

    // F052 批1 密闭化(F051 gotcha② 同族根治):本文件用缺省随机 AI provider
    // (ResponseManager 内置均匀四选一)——随机发牌摸到无懈+随机反制开闸=借刀
    // cancelled 偶发红(main 基线 10 连跑 3 红)。清空全场手牌(仅留夹具牌)=
    // 无懈无源,窗可开但恒空过。
    for (const p of game.getAlivePlayers()) p.hand = [];

    const borrowSword = makeCard('test_bs', '借刀杀人', 'trick', 'immediate');
    p1.hand.push(borrowSword);

    const result = await game.useCard('p1', 'test_bs', ['p2', 'p3']);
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

describe('CardEffectResolver - 麒麟弓(体验优化③:可选发动+使用者选马)', () => {
  /**
   * 官方口径双源(2026-09-03 核实,百度百科引官方原文+三国杀官方国站国战页同文):
   * 「当你使用【杀】对目标角色造成伤害时,你可以弃置其装备区里的一张坐骑牌。」
   * Wiki FAQ 钉死争议轴:双马并存时弃哪张由装备麒麟弓的使用者选择。
   * 现状偏差两处:无条件自动发动(官方"可以"=可选)、固定弃 +1 马(官方使用者任选)。
   */
  function setupGame() {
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

  function setupQilinSlash(game: Game, weaponId: string) {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.equipment.weapon = makeCard(weaponId, '麒麟弓', 'equip', 'weapon', 'heart', 5, 5);
    p1.hand = [makeCard(`slash_${weaponId}`, '杀', 'basic')];
    p2.hand = []; // 空手无闪,闪询问 none → 确定性吃伤
    return { p1, p2 };
  }

  it('双马并存:由使用者选择弃哪匹(点 -1 马则 +1 马保留)', async () => {
    const game = setupGame();
    const { p1, p2 } = setupQilinSlash(game, 'qilin_a');
    const plusHorse = makeCard('horse_a_p', '绝影', 'equip', 'horsePlus', 'spade', 5);
    const minusHorse = makeCard('horse_a_m', '赤兔', 'equip', 'horseMinus', 'heart', 5);
    p2.equipment.horsePlus = plusHorse;
    p2.equipment.horseMinus = minusHorse;

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone' && player.id === 'p1') {
          return { playerId: 'p1', type: 'none', chosenCardId: minusHorse.id };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.useCard('p1', `slash_qilin_a`, ['p2']);

    expect(p2.equipment.horseMinus).toBeUndefined(); // 使用者点名的马被弃
    expect(p2.equipment.horsePlus).toBeDefined();    // 未选中的马保留
  });

  it('官方"可以":使用者放弃发动则坐骑全保留', async () => {
    const game = setupGame();
    const { p1, p2 } = setupQilinSlash(game, 'qilin_b');
    p2.equipment.horsePlus = makeCard('horse_b_p', '绝影', 'equip', 'horsePlus', 'spade', 5);
    p2.equipment.horseMinus = makeCard('horse_b_m', '赤兔', 'equip', 'horseMinus', 'heart', 5);

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
    });

    await game.useCard('p1', 'slash_qilin_b', ['p2']);

    expect(p2.equipment.horsePlus).toBeDefined();
    expect(p2.equipment.horseMinus).toBeDefined();
  });

  it('单马:询问后发动弃置该马(伤害先结算)', async () => {
    const game = setupGame();
    const { p1, p2 } = setupQilinSlash(game, 'qilin_c');
    const horse = makeCard('horse_c', '大宛', 'equip', 'horsePlus', 'spade', 13);
    p2.equipment.horsePlus = horse;

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone' && player.id === 'p1') {
          return { playerId: 'p1', type: 'none', chosenCardId: horse.id };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    const hpBefore = p2.hp;
    await game.useCard('p1', 'slash_qilin_c', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 伤害照常
    expect(p2.equipment.horsePlus).toBeUndefined();
    expect(game.getDiscardPile().some((c) => c.id === 'horse_c')).toBe(true);
  });

  it('目标无坐骑:不发起麒麟弓询问', async () => {
    const game = setupGame();
    const { p1, p2 } = setupQilinSlash(game, 'qilin_d');
    const askedPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        askedPrompts.push(`${player.id}:${prompt.type}`);
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.useCard('p1', 'slash_qilin_d', ['p2']);

    expect(askedPrompts.some((p) => p.startsWith('p1:chooseFromZone'))).toBe(false);
    expect(p2.hp).toBe(p2.maxHp - 1);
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

  it('lightning is placed in own judge area (P2:官方自挂语义,挂他人已收口)', async () => {
    const p1 = game.getPlayer('p1')!;
    const lightning = makeCard('test_lightning', '闪电', 'trick', 'delay');
    p1.hand.push(lightning);

    // P2 夹具勘误:闪电官方语义=置于你的判定区,自挂是唯一合法用法
    const result = await game.useCard('p1', 'test_lightning', ['p1']);
    expect(result.success).toBe(true);
    expect(p1.judgeCards.length).toBe(1);
    expect(p1.judgeCards[0].name).toBe('闪电');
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
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(1);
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
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(1);

    const r2 = await game.useCard('p1', 's2', ['p2']);
    expect(r2.success).toBe(false);

    game.nextTurn();
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(0);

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

// (旧 "Game - judge" describe 已随 V2-G 删除:Game.judge 占位实现(success:true 硬编码+
// randomCardSuit 随机花色)按设计案整体移除,统一入口契约由 V2-G describe 全量承接)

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

    // P1 夹具还原(ddde05e 误把闪电收进自指禁用名单):官方语义"出牌阶段,将闪电置于
    // 你的判定区"——自挂是唯一合法用法,判定未中 ♠2-9 轮转下家(轮转机制已在
    // Game.handleDelayedTricks 实装,F006b-绿c 补实证)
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
    const p2 = game.getPlayer('p2')!;
    const indulgence = makeCard('i1', '乐不思蜀', 'trick', 'delay', 'spade', 6);
    p1.hand.push(indulgence);

    // bug⑤ 夹具修正:同闪电——对他人使用,不依赖自指缺口
    await game.useCard('p1', 'i1', ['p2']);

    expect(p2.judgeCards.length).toBe(1);
    expect(p2.judgeCards[0].name).toBe('乐不思蜀');
  });
});

// ===== F006b: 闪电完整官方化(bug⑤ review 链收官后排期项, 2026-08-29 红先绿后) =====
describe('Game - F006b 闪电官方语义(免选目标自动自挂+未中轮转)', () => {
  const makeLightningGame = () => {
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
  };

  it('F006b-红a canUse 空目标放行(官方:无需选目标);显式自挂兼容;挂他人仍拒', () => {
    const game = makeLightningGame();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const lightning = makeCard('lt_a', '闪电', 'trick', 'delay');
    const resolver = game.getCardEffectResolver();
    expect(resolver.canUseCard(p1, lightning, [])).toBe(true); // 官方免选自动置入你的判定区
    expect(resolver.canUseCard(p1, lightning, [p1])).toBe(true); // 显式自目标保持兼容
    expect(resolver.canUseCard(p1, lightning, [p2])).toBe(false); // P2 收口不回退
  });

  it('F006b-红b useCard 空目标端到端:免选自动置入自己判定区', async () => {
    const game = makeLightningGame();
    const p1 = game.getPlayer('p1')!;
    p1.hand.push(makeCard('lt_b', '闪电', 'trick', 'delay'));

    const result = await game.useCard('p1', 'lt_b', []);

    expect(result.success).toBe(true);
    expect(p1.judgeCards.some((c) => c.id === 'lt_b')).toBe(true);
    expect(p1.hand.some((c) => c.id === 'lt_b')).toBe(false); // 闪电已离手
  });

  it('F006b-红d 判定区已有闪电时不可再置(官方:判定区不能有同名牌——F001 双挂缺口收口)', async () => {
    const game = makeLightningGame();
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards.push(makeCard('lt_d0', '闪电', 'trick', 'delay'));
    const lightning = makeCard('lt_d', '闪电', 'trick', 'delay');
    p1.hand.push(lightning);
    const resolver = game.getCardEffectResolver();

    expect(resolver.canUseCard(p1, lightning, [])).toBe(false); // 免选自挂路径同拒
    expect(resolver.canUseCard(p1, lightning, [p1])).toBe(false); // 显式自指路径同拒

    const result = await game.useCard('p1', 'lt_d', []);
    expect(result.success).toBe(false); // e2e 出牌轴被门禁拦截
    expect(p1.hand.some((c) => c.id === 'lt_d')).toBe(true); // 牌仍在手,未消耗
  });

  it('F001-红e 官方FAQ:轮转遇下家判定区已有同名牌跳过传再下一家(不叠双雷)', async () => {
    // 官方标准版FAQ逐字:「是否可以在同一个角色面前放置多个【闪电】?——不能。
    // 如果上一个【闪电】判定结束之后下家(按照行动顺序)的判定区里已经有【闪电】,
    // 那么直接跳过下家传给再下一家(按照行动顺序)。」——同名限制覆盖移动路径,
    // 与置入路径(canUseCard 0a8fc28 收口)同构。F218 source-audit 一手核实后修。
    const game = makeLightningGame();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    const lightningA = makeCard('lt_e0', '闪电', 'trick', 'delay', 'heart', 12);
    const lightningB = makeCard('lt_e1', '闪电', 'trick', 'delay');
    p1.judgeCards.push(lightningA);
    p2.judgeCards.push(lightningB); // 下家已有闪电
    // 播种判定牌(尾=堆顶):红桃 5 非 ♠2-9 → 未命中 → 轮转
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc_e', '杀', 'basic', undefined, 'heart', 5));

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.judgeCards.length).toBe(0); // 离开原判定区
    expect(p2.judgeCards.some((c) => c.id === 'lt_e0')).toBe(false); // 不叠下家
    expect(p3.judgeCards.some((c) => c.id === 'lt_e0')).toBe(true); // 跳过 p2 传 p3
    expect(p2.judgeCards.some((c) => c.id === 'lt_e1')).toBe(true); // p2 原有闪电不动
  });

  it('F006b-绿c 判定未中♠2-9轮转至下家判定区(机制实证,零伤害)', async () => {
    const game = makeLightningGame();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const lightning = makeCard('lt_c', '闪电', 'trick', 'delay', 'heart', 12);
    p1.judgeCards.push(lightning);
    // 播种判定牌(尾=堆顶):红桃 5 非 ♠2-9 → 未命中 → 轮转
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc_c', '杀', 'basic', undefined, 'heart', 5));
    const hpBefore = p1.hp;

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.hp).toBe(hpBefore); // 未命中零伤害
    expect(p1.judgeCards.length).toBe(0); // 离开原判定区
    expect(p2.judgeCards.some((c) => c.id === 'lt_c')).toBe(true); // 轮转至下家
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
     expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(1);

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

     // 砚砚批5 复审附加发现①(2026-09-13 顺手兑现):起手牌未清——华佗 AI 随机
     // 起手低概率持桃/红牌走急救转化,濒死询问把 p1 救活→isDead 断言假红
     // (自批2 AI 急救转化起潜在)。清全桌手牌固定「无桃可救」布景
     // (f032-b2 clearHandsExcept 同款先例),p1 单独置断言牌。
     for (const p of game.getAlivePlayers()) p.hand = [];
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

    // F001 #6 / V2-B: 方天画戟多目标在 playPhase 协议层不可达——
    // 旧码 L79 `response.targetId ? [response.targetId] : []` 单值收窄,
    // provider 返回 targetIds 数组时被丢弃 → targets=[] → canUseCard false → 杀留在手里。
    // 新码: targetIds 数组优先、targetId 单值兜底,多目标各自独立结算。
    it('fangtian halberd multi-target slash via provider targetIds array', async () => {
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
      // 方天画戟多目标条件: 装备方天画戟 + 杀是最后一张手牌
      p1.equipment.weapon = makeCard('ft1', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
      const slash = makeCard('ft_slash', '杀', 'basic');
      p1.hand = [slash];
      p2.hand = [];
      p3.hand = [];

      // provider: p1 出牌询问返回 targetIds 数组(两目标);闪询问一律 none(确定性吃伤)
      game.setResponseProvider({
        async askForResponse(prompt, player) {
          if (prompt.type === 'playCard' && player.id === 'p1') {
            return { playerId: 'p1', type: 'slash', card: slash, targetIds: ['p2', 'p3'] };
          }
          return { playerId: player.id, type: 'none' };
        },
      });

      const resolver = game.getCardEffectResolver();
      await resolver.playPhaseLoop(p1);

      // 杀离手 + 两目标各吃 1 伤(4→3,同 maxHp 无跨玩家差值问题)
      expect(p1.hand.length).toBe(0);
      expect(p2.hp).toBe(p2.maxHp - 1);
      expect(p3.hp).toBe(p3.maxHp - 1);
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

// (旧 "judgeBefore triggers skills (鬼才/鬼道)" describe 已随 V2-G 删除:旧架构下替换逻辑
// 挂在 SkillResolver 事件分发、裸 emit judgeBefore 即"触发";V2-G 后替换发生在 performJudge
// 统一询问窗,真实流 + skillTriggered 留痕由"鬼道替换成立"/"官方替换口径"两用例承接)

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

    // 目标=p5(华佗,无受伤害类被动):p2=曹操有奸雄,受杀伤害会合法拿走主卡
    // (operator 第四单修复后);且杀有攻击距离,p5 是 p1 环上距离 1 的另一邻座
    await game.useCard('p1', 'k1', ['p5']);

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

    // 目标=p3:曹操奸雄会拿走造成伤害的主卡(见上)
    await game.useCard('p1', 'dl1', ['p3']);

    expect(pileHas('dl1')).toBe(true);
  });

  it('南蛮入侵/万箭齐发打出后主卡入弃牌堆', async () => {
    // AOE 必波及全员,无法像单点测试换目标绕开曹操——自建无"受伤害拿牌"被动
    // 技能武将的布景,保持"主卡落账"机制单一变量
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p4', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });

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

  it('守卫:闪电打出后入判定区,不进弃牌堆(P2:自挂合法路径)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('sd1', '闪电', 'trick')];

    await game.useCard('p1', 'sd1', ['p1']);

    expect(p1.judgeCards.some((c) => c.id === 'sd1')).toBe(true);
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
    const p5 = game.getPlayer('p5')!;
    p1.equipment.weapon = makeCard('zb1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12, 3);
    p1.hand = [makeCard('m1', '闪', 'basic'), makeCard('m2', '桃', 'basic')];
    const hpBefore = p5.hp;

    // 目标=p5(无受伤害类被动+距离 1 邻座):曹操奸雄会拿走虚拟杀主卡(见上)
    const r = await game.useCard('p1', 'm1', ['p5'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(true);
    expect(p5.hp).toBe(hpBefore - 1);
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
        // operator 6连:双目标协议夹具——被杀者由 useCard 目标数组点名,
        // 旧"问持械者攻击谁"的 chooseTarget 窗已随协议废弃删除
        if (_prompt.cardFilter?.types?.includes('slash')) {
          return { playerId: player.id, type: 'slash' as const, card: slash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'jd1', ['p2', 'p3']);

    expect(pileHas('s1')).toBe(true);
    expect(pileHas('jd1')).toBe(true);
  });

  it('青龙偃月刀追加杀入弃牌堆(F058 后目标须非奸雄:追杀牌=独立造伤之牌)', async () => {
    // F058 行为变化落账(2026-12-12,实现批):旧钉基于旧结算形态(追杀 auto-hit 用
    // 原杀 k1 造伤,追杀素材 k2 纯落堆无人问津)。F058 官方语义=追杀是独立使用事件、
    // 伤害由追杀牌自身结算(spec §三/B7),奸雄(曹操)「受到伤害后可获得造成伤害的
    // 牌」将合法从弃堆获得 k2(debug trace 亲采:discard=[sh1,k1]→k2 入曹操手,
    // 事件序官方正确)。本用例目标换孙权(非奸雄)保原管廊意图(追杀素材消耗落堆
    // 单源);奸雄×追杀交叉面钉见 f058-chase-resolution.test.ts JX-1。
    const players: PlayerConfig[] = [
      { id: 'a1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'a2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'a3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'a4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'a5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.start();
    const a1 = g.getPlayer('a1')!;
    const a2 = g.getPlayer('a2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const extraSlash = makeCard('k2', '杀', 'basic');
    a1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    a1.hand = [makeCard('k1', '杀', 'basic'), extraSlash];
    a2.hand = [dodge];

    g.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'a2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'a1') {
          return { playerId: player.id, type: 'slash' as const, card: extraSlash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await g.useCard('a1', 'k1', ['a2']);

    expect(g.getDiscardPile().some((c) => c.id === 'k2')).toBe(true);
  });

  // ── O1 sweep(R4 打回): 全仓 splice-then-discardCards 残留病灶闭环 ──

  it('决斗攻方打出的杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [s1];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('slash')) {
          return { playerId: player.id, type: 'slash' as const, card: s1 };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(pileHas('s1')).toBe(true);
    expect(pileHas('dl1')).toBe(true);
  });

  it('决斗守方打出的杀入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    const s2 = makeCard('s2', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick'), s2];
    p2.hand = [s1];
    const used = new Set<string>();

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('slash')) {
          const mine = player.hand.find((c) => c.name === '杀' && !used.has(c.id));
          if (mine) {
            used.add(mine.id);
            return { playerId: player.id, type: 'slash' as const, card: mine };
          }
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    // Round1: p2 攻 s1、p1 守 s2;Round2: p1 无杀可出 → p1 败
    expect(pileHas('s1')).toBe(true);
    expect(pileHas('s2')).toBe(true);
  });

  it('八卦阵判定牌入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    p2.hand = [];
    // 播种判定牌(drawPile 顶=数组尾):红桃→八卦生效,无需闪响应,路径确定
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc1', '杀', 'basic', undefined, 'heart', 3));

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('jc1')).toBe(true);
    expect(p2.hp).toBe(p2.maxHp); // 八卦生效,未受伤
  });

  it('八卦阵黑色判定后打出的闪入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    const sh1 = makeCard('sh1', '闪', 'basic');
    p2.hand = [sh1];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc2', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: sh1 };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(pileHas('sh1')).toBe(true);
    expect(p2.hp).toBe(hpBefore); // 闪生效
  });

  it('八卦阵闪响应伪造 id 不生效(F2 守卫钉死)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    p2.hand = [];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc3', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        // 只对八卦阵询问回伪造 id;常规闪询问回放弃(后者无校验属先存另一洞,不混入本用例)
        if (_prompt.message.includes('八卦阵') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: makeCard('nope', '闪', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    p1.hand = [makeCard('k1', '杀', 'basic')];
    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 伪造 id = 没出闪,伤害照常
  });

  it('伪造无懈 id 不抵消锦囊(F2: 引擎单点权威)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('wz1', '无中生有', 'trick')];
    p2.hand = [makeCard('wx1', '无懈可击', 'trick')]; // 持真无懈,但响应伪造 id

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('nullify') && player.id === 'p2') {
          return { playerId: player.id, type: 'nullify' as const, card: makeCard('nope', '无懈可击', 'trick') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wz1', []);

    // 锦囊未被抵消:无中生有照常摸 2,真无懈未消耗
    expect(p1.hand.length).toBe(2);
    expect(p2.hand.length).toBe(1);
    expect(pileHas('wz1')).toBe(true);
  });

  it('青龙偃月刀追加杀伪造 id 不触发(F2)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const realExtra = makeCard('k2', '杀', 'basic');
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    p1.hand = [makeCard('k1', '杀', 'basic'), realExtra]; // 真杀在手=过预检查,provider 却回伪造 id
    p2.hand = [dodge];
    const hpBefore = p2.hp;

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: player.id, type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p1') {
          return { playerId: player.id, type: 'slash' as const, card: makeCard('nope2', '杀', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(hpBefore); // 闪有效,伪造追加杀不产生伤害
    expect(p1.hand.some((c) => c.id === 'k2')).toBe(true); // 真杀未被误耗
  });

  it('闪电命中后闪电卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('lt1', '闪电', 'trick', 'delay', 'spade', 2)];
    // 播种判定牌:黑桃 2-9 → 命中
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc4', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p1.hp;

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.hp).toBe(hpBefore - 3); // 命中证据
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lt1')).toBe(true);
  });

  it('乐不思蜀结算后卡入弃牌堆', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('lb1', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc5', '杀', 'basic', undefined, 'spade', 7));

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lb1')).toBe(true);
  });

  it('制衡弃牌 cost 真实入弃牌堆', async () => {
    const p3 = game.getPlayer('p3')!; // 孙权
    p3.hand = [makeCard('zh1', '杀', 'basic')];

    const event = { type: 'phaseStart' as const, data: { phase: 'play' }, timestamp: Date.now(), cancelled: false };
    const result = await game.getSkillResolver().resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    // 制衡=弃 N 摸 N:手牌数不变但换牌,zh1 应真实入弃牌堆
    expect(p3.hand.length).toBe(1);
    expect(p3.hand.some((c) => c.id === 'zh1')).toBe(false);
    expect(pileHas('zh1')).toBe(true);
  });

  // (旧"鬼道打出的黑色判定替换牌入弃牌堆"用例随 V2-G 删除:直调 resolve('guidao') 走的是
  // 已移除的 SkillResolver replaceJudgeCard 旧分支;F001 #7-O1"替换牌不蒸发"不变量由
  // V2-G"官方替换口径"的 ga1 入堆断言承接)

  // ===== V2-D:闪电致死走濒死链 + 延时锦囊真实流接入 =====

  it('V2-D:闪电命中致死可被桃救(走 damage/濒死链,不再直调 killPlayer)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hp = 3; // 3 点雷电伤害 → 濒死(lord 开局 hp5,压到 3 才会触发)
    p1.judgeCards = [makeCard('lt2', '闪电', 'trick', 'delay', 'spade', 2)];
    // 播种判定牌:黑桃 2-9 → 命中
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc6', '杀', 'basic', undefined, 'spade', 7));
    const peach = makeCard('pt1', '桃', 'basic', undefined, 'heart', 5);
    p2.hand = [peach];
    // 濒死链按座位序从当前回合角色问起:p1 无桃放弃 → p2 出桃救
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.cardFilter?.types?.includes('peach') && player.id === 'p2') {
          return { playerId: player.id, type: 'peach' as const, card: peach };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.isDead).toBe(false); // 旧码直调 killPlayer,有桃也死 → 此行红
    expect(p1.hp).toBe(1); // 3 - 3 + 1
    expect(p1.judgeCards.length).toBe(0); // 闪电结算离判定区
    expect(game.getDiscardPile().filter((c) => c.id === 'lt2').length).toBe(1); // 入堆恰一次
    expect(p2.hand.some((c) => c.id === 'pt1')).toBe(false); // 桃被真实消耗(V2-A gate)
  });

  it('V2-D:闪电致死闪电卡入堆恰一次(死亡清场与结算入堆不双重入账)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = 3;
    p1.judgeCards = [makeCard('lt3', '闪电', 'trick', 'delay', 'spade', 2)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jc8', '杀', 'basic', undefined, 'spade', 7));
    // beforeEach 全员放弃 → 无救援 → 死亡路径

    await (game as unknown as { handleDelayedTricks(): Promise<void> }).handleDelayedTricks();

    expect(p1.isDead).toBe(true);
    // killPlayer 清判定区已入堆 + 结算分支再入堆 = 旧码同卡出现两次 → 此行红
    expect(game.getDiscardPile().filter((c) => c.id === 'lt3').length).toBe(1);
  });

  it('V2-D:真实回合流结算延时锦囊 — 乐不思蜀命中跳过出牌(不跳摸牌)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });
    await g.start(); // 先开局:开局时判定区为空,回合装配不受干扰

    // 开局后布置:延时锦囊挂 p2 判定区(下家),播种判定牌——此时牌堆顶确定,
    // 不会被开局摸牌吞掉(start 前播种会被 20+ 次开局摸牌抽走,首轮红测踩过)
    const p2 = g.getPlayer('p2')!;
    p2.judgeCards = [makeCard('lb2', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    // 三张法播种(V2-L 官方序镜像):判定先于摸牌且从尾 pop → 判定牌最后 push(尾=判定位)。
    // 先 push 两张假人再 push 真播种:判定恰好抽到真播种,摸牌吃掉两张假人。
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('dm1', '杀', 'basic'),
      makeCard('dm2', '杀', 'basic'),
      makeCard('jc9', '杀', 'basic', undefined, 'spade', 7), // 非红桃 → 生效
    );

    // 驱动真实回合流:p1 出牌→弃牌→回合移交 p2(其判定阶段结算延时锦囊)
    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(g.getPhaseMachine().getCurrentPhase()).toBe('discard'); // 跳过出牌,停在弃牌
    expect(p2.hand.length).toBe(6); // 摸牌阶段不跳(4 开局 + 2 回合)
    expect(g.getDiscardPile().some((c) => c.id === 'lb2')).toBe(true); // 结算后入堆
  });

  it('V2-L:官方相位序——判定消费先于摸牌消费(顶牌喂判定,次序喂摸牌)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });
    await g.start();

    // 顺序判别播种(尾先 pop):官方序(判定先)判定吃 heart杀 → 未命中 → play 相位,
    // 摸牌吃两张 spade 杀;旧现序(摸牌先)摸牌吃 heart杀+spade杀、判定吃 spade 杀 →
    // 命中 → discard 相位。断言对旧码红,钉死官方序不被回退(V2-L 设计案 §3.3)。
    const p2 = g.getPlayer('p2')!;
    p2.judgeCards = [makeCard('lb9', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('vx1', '杀', 'basic', undefined, 'spade', 4),
      makeCard('vx2', '杀', 'basic', undefined, 'spade', 5),
      makeCard('vx3', '杀', 'basic', undefined, 'heart', 3),
    );

    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(g.getPhaseMachine().getCurrentPhase()).toBe('play'); // 判定吃 heart → 未命中 → 有出牌阶段
    expect(p2.hand.some((c) => c.id === 'vx1')).toBe(true); // spade 杀被摸牌消费(非判定)
    expect(p2.hand.some((c) => c.id === 'vx2')).toBe(true);
  });

  it('V2-D:真实回合流闪电命中致死可被救,活下来继续出牌阶段', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    await g.start();

    const p2 = g.getPlayer('p2')!;
    p2.hp = 3; // 3 点雷伤 → hp 0 濒死 → 自桃救回 hp 1(初版 maxHp=1/hp=1 需 3 桃才够救,数学错,R1 修正;曹操 maxHp 4 无需 hack)
    p2.judgeCards = [makeCard('lt4', '闪电', 'trick', 'delay', 'spade', 2)];
    // 三张法播种(V2-L 官方序镜像):判定先于摸牌且从尾 pop → 判定牌最后 push(尾=判定位)。
    // 判定吃真播种(黑桃2-9 命中),摸牌吃掉两张假人。
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('dm3', '杀', 'basic'),
      makeCard('dm4', '杀', 'basic'),
      makeCard('jc10', '杀', 'basic', undefined, 'spade', 7), // 黑桃2-9 → 命中
    );
    const peach = makeCard('pt2', '桃', 'basic', undefined, 'heart', 5);
    p2.hand = [peach]; // 濒死链从当前回合角色(p2 自己)问起,自桃可自救(官方口径)
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.cardFilter?.types?.includes('peach')) {
          return { playerId: player.id, type: 'peach' as const, card: peach };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    g.endPlayPhase();
    await g.endDiscardPhase(); // 回合移交 p2 → 判定阶段闪电命中 → 濒死求桃

    expect(p2.isDead).toBe(false); // 旧码真实流不结算 → 此行旧码也过;真红来源是下面三行(hp/判定区/入堆)
    expect(p2.hp).toBe(1); // 3 - 3 + 1(命中扣 3 濒死,自桃救回)——旧码不结算 hp 恒 3 → 红
    expect(p2.judgeCards.length).toBe(0); // 闪电结算离判定区(初版对 lt4 命运零断言的空洞补口)——旧码恒 1 → 红
    // F061 既有测试翻转×1(官方语义修正,F058 JX-1 同族先例):受害者=曹操(奸雄),
    // 被桃救回走 damage() 存活侧(F060 口径「除非被救回」)→ 官方 FAQ 一手「曹操中
    // 闪电可将【闪电】收入手牌」——claim 挂起→discardToPile 单一收口移交入手,
    // 不落弃堆。旧断言「入堆恰一次」系奸雄闪电线开通前旧形态;双重入堆防守卫语义
    // 等价换轴=入手恰一次+弃堆/判定区零残留。
    expect(p2.hand.filter((c) => c.id === 'lt4').length).toBe(1); // 奸雄获得闪电入手恰一次(F061)
    expect(g.getDiscardPile().filter((c) => c.id === 'lt4').length).toBe(0); // claim 移交,零弃堆残留
    expect(g.getPhaseMachine().getCurrentPhase()).toBe('play'); // 活下来 → 正常进入出牌阶段
  });

  // ===== V2-F:CardResponse 单点权威校验——伪造 id/错名牌应答不生效 =====

  it('V2-F:主闪路径伪造闪 id → 杀照常命中,无牌被误耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: makeCard('fake1', '闪', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造闪=dodged 免费闪 → 此行红
    expect(pileHas('fake1')).toBe(false); // 不存在的牌不得入堆
  });

  it('V2-F:主闪路径错名牌(在手杀冒充闪)→ 命中且真牌不误耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const k2 = makeCard('k2', '杀', 'basic');
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [k2];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: k2 }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:错名牌=免费闪 → 红
    expect(p2.hand.some((c) => c.id === 'k2')).toBe(true); // 校验先行零副作用:k2 不得被白烧(旧码被错烧入堆) → 红
    expect(pileHas('k2')).toBe(false);
  });

  it('V2-F:无双第二闪伪造 id → 杀仍命中,第一闪已被正常消耗', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p5', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.start();
    const p1 = g.getPlayer('p1')!;
    const p2 = g.getPlayer('p2')!;
    const d1 = makeCard('d1', '闪', 'basic');
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p2.hand = [d1];
    let dodgeAsked = 0;
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('dodge')) {
          dodgeAsked += 1;
          if (dodgeAsked === 1) return { playerId: player.id, type: 'dodge' as const, card: d1 };
          return { playerId: player.id, type: 'dodge' as const, card: makeCard('fake2', '闪', 'basic') };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await g.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 无双需两闪:第二张伪造 → 杀命中(旧码伪造=完全闪避) → 红
    expect(g.getDiscardPile().some((c) => c.id === 'd1')).toBe(true); // 第一闪真实消耗
    expect(g.getDiscardPile().some((c) => c.id === 'fake2')).toBe(false);
  });

  it('V2-F:决斗攻方伪造杀 id → 攻方认输吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'slash' as const, card: makeCard('fake3', '杀', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 决斗先问目标方:伪造=无杀认输吃伤(旧码免杀续环,反噬 p1) → 红
    expect(p1.hp).toBe(p1.maxHp); // p1 未受伤(旧码 p1 被判败吃伤) → 红
  });

  it('V2-F:决斗守方伪造杀 id → 守方认输吃伤,攻方真杀已消耗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const s1 = makeCard('s1', '杀', 'basic');
    p1.hand = [makeCard('dl1', '决斗', 'trick')];
    p2.hand = [s1];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2') return { playerId: player.id, type: 'slash' as const, card: s1 };
        return { playerId: player.id, type: 'slash' as const, card: makeCard('fake4', '杀', 'basic') };
      },
    });

    await game.useCard('p1', 'dl1', ['p2']);

    expect(p1.hp).toBe(p1.maxHp - 1); // 守方(p1)伪造=无杀认输吃伤(旧码伪造续环) → 红
    expect(p2.hp).toBe(p2.maxHp); // p2 未受伤(旧码续环后 p2 无牌认输吃伤) → 红
    expect(pileHas('s1')).toBe(true); // 攻方真杀在任何分支下都应已消耗(守卫)
  });

  it('V2-F:南蛮伪造杀 id → 吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('nb1', '南蛮入侵', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'slash' as const, card: makeCard('fake5', '杀', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'nb1', []);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造杀=免伤 → 红
    expect(pileHas('fake5')).toBe(false);
  });

  it('V2-F:万箭伪造闪 id → 吃伤', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('wj1', '万箭齐发', 'trick')];
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) =>
        player.id === 'p2'
          ? { playerId: player.id, type: 'dodge' as const, card: makeCard('fake6', '闪', 'basic') }
          : { playerId: player.id, type: 'none' as const },
    });

    await game.useCard('p1', 'wj1', []);

    expect(p2.hp).toBe(p2.maxHp - 1); // 旧码:伪造闪=免伤 → 红
    expect(pileHas('fake6')).toBe(false);
  });

  it('V2-F:借刀伪造杀 id → 武器被收走,刀不出鞘', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.hand = [makeCard('jd1', '借刀杀人', 'trick')];
    p2.equipment.weapon = makeCard('wq1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id !== 'p2') return { playerId: player.id, type: 'none' as const };
        // operator 6连:双目标协议夹具(chooseTarget 窗已废弃,被杀者由目标数组点名)
        return { playerId: player.id, type: 'slash' as const, card: makeCard('fake7', '杀', 'basic') };
      },
    });

    await game.useCard('p1', 'jd1', ['p2', 'p3']);

    expect(p1.hand.some((c) => c.id === 'wq1')).toBe(true); // 旧码:伪造杀=刀出鞘,武器不被收 → 红
    expect(p3.hp).toBe(p3.maxHp); // 旧码:拿伪造牌对象对 p3 出杀,p3 无闪吃伤 → 红
    expect(pileHas('fake7')).toBe(false);
  });

  // ===== V2-H:damageAfter 族 target 收口 + 无来源伤害建模 + 刚烈反置/自伤修正 =====
  // 旧病灶(审计 V2-H):canTrigger 无 target 过滤 → 任意伤害让在场全族 damageAfter 技能误发
  //(郭嘉遗计摸牌/夏侯惇刚烈判定);刚烈 DSL suit 反置(原 then.suit:'heart'=红桃才生效,
  // 官方=非红桃)且 damage targetId 解析恒落持有者自己=自伤;闪电伤害自源占位非官方建模。
  describe('V2-H - damageAfter 族收口', () => {
    // 座位序身份:p1=刘备主公(maxHp 5)。刚烈/遗计主体放 p2/p3 避开主公 +1 hp 干扰数学。
    function makeV2HGame() {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '夏侯惇', heroId: 'xiahoudun', faction: 'wei' },
        { id: 'p3', name: '郭嘉', heroId: 'guojia', faction: 'wei' },
        { id: 'p4', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      ];
      const g = new Game({ players, mode: 'identity-5' });
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
      });
      g.start();
      return g;
    }

    // V2-G 后判定=真抽牌堆顶(旧码 randomCardSuit 的 Math.random stub 随 Game.judge 整体删除)
    // 随机面=牌堆顶,播种即确定(设计案 §6:V2-H stub 用例迁移播种法);刚烈判定抽单一牌堆顶,
    // 无摸牌阶段干预 → 单牌播种足够;2091 走真实回合流仍用三张法。

    it('V2-H:伤害他人不触发郭嘉遗计(旧码全族 misfire +2) → 红', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      const handBefore = guojia.hand.length;

      await g.damage({ source: 'p1', target: 'p4', amount: 1, element: 'normal' });

      expect(guojia.hand.length).toBe(handBefore); // 旧码:遗计误发 → +2 → 红
    });

    it('V2-H:被打者本人遗计正常触发(收口回归护栏,双绿)', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      const handBefore = guojia.hand.length;
      // (旧 R1 修单的 Math.random stub 随 V2-G 迁移删除:新码 damageAfter holder 收口后
      // 本场景根本无判定发生,遗留 stub 反成误导)

      await g.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

      expect(guojia.hp).toBe(guojia.maxHp - 1);
      expect(guojia.hand.length).toBe(handBefore + 2);
    });

    it('V2-H:伤害他人不触发夏侯惇刚烈(旧码误发判定,红桃判定还自伤) → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      const guojiaHandBefore = guojia.hand.length;
      // (旧码 hand[0] 占位素材 + Math.random stub 随 V2-G 迁移删除:新码误发路径已收口,
      // damage 目标非持有者 → 根本无判定发生)

      await g.damage({ source: 'p1', target: 'p4', amount: 1, element: 'normal' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp); // 旧码:刚烈误发 + 红桃命中 + targetId 恒落自己 → 自伤 -1 → 红
      expect(guojia.hand.length).toBe(guojiaHandBefore); // 同场遗计也不得误发(旧码 +2) → 红
    });

    it('V2-H:刚烈正向——被打且判定非红桃,反噬伤害来源(非持有者自伤)', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const caocao = g.getPlayer('p4')!;
      // V2-G 迁移:判定随机面=牌堆顶,单牌播种黑桃 → 刚烈必生效(hand[0] 占位+stub 随旧码删除)
      (g.getState().cardPile as unknown as Card[]).push(makeCard('gs1', '杀', 'basic', undefined, 'spade', 5));

      await g.damage({ source: 'p4', target: 'p2', amount: 1, element: 'normal' });

      expect(caocao.hp).toBe(caocao.maxHp - 1); // 反噬打伤害来源(旧码 suit 反置不中,来源无伤) → 红
      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 恰初始 1 点,无额外自伤(双绿守卫)
    });

    it('V2-H:刚烈反置修正——被打且判定红桃,不反噬(旧码红桃命中反置条件 → 持有者自伤) → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      // V2-G 迁移:播种红桃于牌堆顶 → 刚烈判定不生效
      (g.getState().cardPile as unknown as Card[]).push(makeCard('gh2', '杀', 'basic', undefined, 'heart', 5));

      await g.damage({ source: 'p4', target: 'p2', amount: 1, element: 'normal' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 官方:红桃判定刚烈不生效;旧码自伤再 -1 → 红
    });

    it('V2-H:无来源伤害(source 缺省)打夏侯惇——不崩,刚烈红桃不反噬 → 红', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      // V2-G 迁移:播种红桃于牌堆顶 → 刚烈判定不生效(无来源伤害建模同场验证)
      (g.getState().cardPile as unknown as Card[]).push(makeCard('gh3', '杀', 'basic', undefined, 'heart', 5));

      await g.damage({ target: 'p2', amount: 1, element: 'thunder' }); // 官方闪电等无来源伤害建模

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 旧码:红桃命中反置条件 → 自伤再 -1 → 红
    });

    it('V2-H:无来源伤害+判定非红桃——反噬无处可指,静默跳过不误伤(新分支守卫,双绿)', async () => {
      const g = makeV2HGame();
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      // V2-G 迁移:播种黑桃于牌堆顶 → 刚烈生效但无来源可指
      (g.getState().cardPile as unknown as Card[]).push(makeCard('gs2', '杀', 'basic', undefined, 'spade', 5));

      await g.damage({ target: 'p2', amount: 1, element: 'thunder' });

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 1); // 恰初始 1 点,无来源反噬跳过
      expect(guojia.hp).toBe(guojia.maxHp); // 其余玩家零波及
      expect(g.getPlayer('p4')!.hp).toBe(g.getPlayer('p4')!.maxHp);
    });

    it('V2-H:真实流闪电(无来源)命中夏侯惇——遗计不误发、刚烈不反噬自伤 → 红', async () => {
      const g = makeV2HGame(); // 全员 none provider:旧码自伤致死路径需兜底,不死机
      const xiahoudun = g.getPlayer('p2')!;
      const guojia = g.getPlayer('p3')!;
      xiahoudun.judgeCards = [makeCard('lt9', '闪电', 'trick', 'delay', 'spade', 2)];
      const guojiaHandBefore = guojia.hand.length;
      // 四张法播种(V2-L 官方序镜像):判定先于摸牌且从尾 pop → 闪电判定牌最后 push(尾=判定位)
      // 黑桃 7 → 命中;摸牌吃 dm6/dm5;若判定族误触发(如刚烈误发自伤回归)先吃 dm6(非红)
      // → 反噬 → hp 断言即红(旧码 hand[0] 占位素材+Math.random stub 随 V2-G 迁移删除)
      (g.getState().cardPile as unknown as Card[]).push(
        makeCard('gh4', '杀', 'basic', undefined, 'heart', 5),
        makeCard('dm5', '杀', 'basic'),
        makeCard('dm6', '杀', 'basic'),
        makeCard('jc11', '杀', 'basic', undefined, 'spade', 7),
      );

      // 驱动真实回合流:p1(主公)回合结束 → 移交 p2 → 判定阶段闪电命中
      g.endPlayPhase();
      await g.endDiscardPhase();

      expect(xiahoudun.hp).toBe(xiahoudun.maxHp - 3); // 恰 3 点雷伤;旧码刚烈误发自伤再 -1 → 0 濒死无救致死 → 红
      expect(xiahoudun.isDead).toBe(false); // 旧码自伤致死 → 红
      expect(guojia.hand.length).toBe(guojiaHandBefore); // 旧码:遗计对闪电+自伤两笔伤害各误发 +4 → 红
      expect(xiahoudun.judgeCards.length).toBe(0); // 闪电结算离判定区(双绿)
    });

    // ===== F060:致死伤害不发被打者 damageAfter 族(F060 翻转旧假前提钉) =====
    // 旧钉(V2-H 余留② `8615d82`)断言「遗计对致死伤害仍触发」——该口径未走 F218,
    // 系历史假前提,已被双一手官方口径证伪:gltjk 规则集3.0 flow/death「死亡角色于
    // 死亡结算中，不能发动任何于此结算流程中未列举的技能」+rule/principle「濒死结算
    // 完毕再继续结算伤害事件」+爱奇艺 OL 魏国 FAQ 四条「濒死不能发动,除非被救回」。
    // 无人救死亡者在到达「受到伤害后」时点前已死亡离场,全族 damageAfter 技一律不发;
    // 本钉按官方口径翻转(enterDyingState 前移 emit 已随 F060 根因修移除,救回路径
    // 不受影响见下条+D5 对照)。
    it('F060:致死伤害无人救——遗计不触发,播种牌经击杀奖励进凶手手而非弃堆,尸体零留牌', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      const lord = g.getPlayer('p1')!; // identity-5 座位序:p1=主公,p3=反贼(击杀奖励摸 3)
      // 播种遗计摸入物(draw 尾弹,push 顺序即摸牌序):遗计不触发,二牌留牌堆顶
      (g.getState().cardPile as unknown as Card[]).push(
        makeCard('yj1', '杀', 'basic', undefined, 'heart', 5),
        makeCard('yj2', '闪', 'basic', undefined, 'diamond', 6),
      );

      await g.damage({ source: 'p1', target: 'p3', amount: 3, element: 'normal' }); // 3-3=0 濒死,全员 none → 死亡

      expect(guojia.isDead).toBe(true);
      // 遗计未发 → 二牌不被郭嘉摸走再随死亡清牌入弃堆(旧钉假前提正是这条入弃堆路径)
      expect(g.getDiscardPile().some((c) => c.id === 'yj1')).toBe(false);
      expect(g.getDiscardPile().some((c) => c.id === 'yj2')).toBe(false);
      // 二牌留牌堆顶 → 被主公杀反贼击杀奖励摸 3(F001 #3 官方奖惩)合法吃进凶手手
      expect(lord.hand.some((c) => c.id === 'yj1')).toBe(true);
      expect(lord.hand.some((c) => c.id === 'yj2')).toBe(true);
      expect(guojia.hand.length).toBe(0); // 尸体零留牌(防尸体留牌脏状态守卫语义不变)
    });

    it('V2-H 余留②:濒死被救活后遗计照发(窗口与清尸不波及救活路径,双绿守卫)', async () => {
      const g = makeV2HGame();
      const guojia = g.getPlayer('p3')!;
      guojia.hp = 1;
      const peach = makeCard('yjp1', '桃', 'basic', undefined, 'heart', 5);
      guojia.hand = [peach]; // 自救素材(askForPeach 收口:牌必须真实在应答者手中)
      g.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p3' && prompt.message.includes('濒死')) {
            return { playerId: player.id, type: 'peach' as const, card: peach };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });

      await g.damage({ source: 'p1', target: 'p3', amount: 1, element: 'normal' });

      expect(guojia.isDead).toBe(false); // 自救成功
      expect(guojia.hp).toBe(1);
      expect(guojia.hand.length).toBe(2); // 1(桃耗)-1+2(遗计)= 2;窗口/清尸不误伤救活路径
    });

    // R1 修单(砚砚复审发现):前移 emit 使刚烈链以 fire-and-forget 登记后,killPlayer →
    // checkVictory 可先 endGame(finished),尾部 drainPendingChains 里反噬 damage 落在已
    // 终局棋盘——主公被反噬致死 → checkVictory 无守卫再 endGame → winner 翻转。
    // 修法=damage() 入口 finished 守卫(单点切断终局后伤害结算,兼消终局后濒死 prompt)
    // + checkVictory 顶部同款守卫(防御双保险)。本用例同时即刚烈致死路径的首条覆盖。
    it('V2-H 余留② R1:终局后刚烈反噬不结算——winner 不被翻转,终局后零状态变更', async () => {
      const g = makeV2HGame();
      // 布景:主公(p1)对最后反贼(p2 夏侯惇)造成致命伤;spy(p5)已死 → p2 死即 endGame('lord')
      const p1 = g.getPlayer('p1')!;
      const p2 = g.getPlayer('p2')!;
      p1.identity = 'lord';
      p1.hp = 1; // 反噬 1 伤即濒死(旧码:终局后反噬链杀死主公 → winner 翻转)
      p2.identity = 'rebel';
      p2.hp = 1;
      g.getPlayer('p3')!.identity = 'loyalist';
      g.getPlayer('p4')!.identity = 'loyalist';
      g.getPlayer('p5')!.identity = 'spy';
      g.getPlayer('p5')!.isDead = true; // checkVictory:rebel+spy 全灭 → endGame('lord')
      // 播种刚烈判定牌(非红桃 → 刚烈命中反噬,抽牌堆顶=数组尾)
      (g.getState().cardPile as unknown as Card[]).push(makeCard('gj1', '杀', 'basic', undefined, 'spade', 7));
      let capturedWinner: string | undefined;
      g.getEventBus().on('gameOver', (e) => {
        capturedWinner = String(e.data.winner);
      });

      await g.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

      expect(p2.isDead).toBe(true); // 主公击杀最后反贼
      expect(capturedWinner).toBe('lord'); // 旧码:终局后反噬链杀死主公 → checkVictory 再 endGame('rebel') → 红
      expect(p1.isDead).toBe(false); // 终局后反噬不得致死主公(旧码 → 红)
      expect(p1.hp).toBe(1); // 终局后零状态变更(旧码:反噬 -1 → 红)
    });
  });

  // ===== V2-E:顺手牵羊判定区落空修复(canUse 含判定区、resolve 只处理 hand/equipment 的断层) =====

  it('V2-E:顺手牵羊可拿判定区牌——唯一可拿为判定区牌时不再落空', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const judgeCard = makeCard('sn1', '乐不思蜀', 'trick', 'delay');
    p1.hand = [makeCard('ss1', '顺手牵羊', 'trick')];
    p2.hand = [];
    p2.equipment = {};
    p2.judgeCards = [judgeCard]; // removable 唯一 = 判定区这张 → 免 stub 必然选中

    const result = await game.useCard('p1', 'ss1', ['p2']);

    expect(result.success).toBe(true); // canUse 经 hasRemovableCards 放行,断层不在入口
    expect(p1.hand.some((c) => c.id === 'sn1')).toBe(true); // 官方:判定区牌可拿,易主进攻击者手区 → 旧码 judge 无分支效果落空 → 红
    expect(p2.judgeCards.length).toBe(0); // 旧码:乐不思蜀仍挂判定区 → 红
    expect(pileHas('sn1')).toBe(false); // 易主进手不弃牌(守卫,双绿)
  });

  // ===== V2-F 残留收口(Commit A):suits-only 缺口 + 无懈/青龙存在性 gate 升两轴 =====

  it('V2-F残留①:suits-only filter 不跳过花色校验——花色不符拒绝且零副作用', async () => {
    const p1 = game.getPlayer('p1')!;
    const spadeSlash = makeCard('sr1', '杀', 'basic', undefined, 'spade', 7);
    p1.hand = [spadeSlash];

    const result = await game.takeResponseCard('p1', 'sr1', { suits: ['heart'] });

    expect(result).toBeUndefined(); // 旧码:types 为空 early return true 跳过 suits 校验 → 卡被交出 → 红
    expect(p1.hand.some((c) => c.id === 'sr1')).toBe(true); // 校验先行零副作用守卫(双绿)
  });

  it('V2-F残留②:无懈冒名(真手牌非无懈可击)→ 锦囊照常生效,冒名牌不被烧', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const fakeNullify = makeCard('fkn1', '闪', 'basic', undefined, 'heart', 5);
    const realNullify = makeCard('wn1', '无懈可击', 'trick');
    p2.hand = [realNullify, fakeNullify]; // 持真无懈才被询问(checkNullify L203 在手 gate),provider 却回冒名的闪
    p1.hand = [makeCard('wzsy1', '无中生有', 'trick')];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (player.id === 'p2' && _prompt.cardFilter?.types?.includes('nullify')) {
          return { playerId: 'p2', type: 'nullify' as const, card: fakeNullify };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'wzsy1', []);

    expect(p1.hand.length).toBe(2); // 锦囊未被抵消 → 摸 2(旧码:冒名的闪过存在性 gate 被烧 → 无懈成立 → 0 → 红)
    expect(p2.hand.some((c) => c.id === 'fkn1')).toBe(true); // 冒名牌不被白烧(旧码 discardCards 烧掉 → 红)
    expect(pileHas('fkn1')).toBe(false); // 拒绝零副作用守卫(双绿)
  });

  it('V2-F残留③:青龙冒名(真手牌非杀)→ 不追加,杀仍被闪掉', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('sh1', '闪', 'basic');
    const fakeSlash = makeCard('fks1', '闪', 'basic', undefined, 'club', 8);
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    // 人质真杀:tryQinglongSlash 预检查要求在手有杀名卡才询问(与 V2-F 伪造 id 用例同一模式);
    // k1 被本次 useCard 消耗,k2 留作人质使询问可达,provider 却回冒名的闪
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic'), fakeSlash];
    p2.hand = [dodge];

    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        if (_prompt.cardFilter?.types?.includes('dodge') && player.id === 'p2') {
          return { playerId: 'p2', type: 'dodge' as const, card: dodge };
        }
        if (_prompt.cardFilter?.types?.includes('slash') && player.id === 'p1') {
          return { playerId: 'p1', type: 'slash' as const, card: fakeSlash };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.hp).toBe(p2.maxHp); // 追加被拒 → 杀仍被闪掉零伤害(旧码:冒名的闪被当杀烧掉 → 追加成立 → -1 → 红)
    expect(p1.hand.some((c) => c.id === 'fks1')).toBe(true); // 冒名牌不被白烧(旧码被烧 → 红)
    expect(pileHas('fks1')).toBe(false); // 拒绝零副作用守卫(双绿)
  });

  // ===== V2-G:判定族统一入口 performJudge(真抽牌堆顶 + 替换询问窗 + 天妒 + 三处迁移) =====
  // 设计案 docs/features/F001-V2G-judge-flow-design.md:旧判定体系三套实现并存
  //(Game.judge 随机花色占位/延时锦囊真牌面无 judgeAfter/八卦阵 payload 缺字段),
  // 替换从不发生(鬼才/鬼道双双无效)、judgeAfter 零监听(天妒零可达)。
  describe('V2-G - 判定族统一入口 performJudge', () => {
    // 座位序:p1=主公(当前回合角色=替换窗起点),p2=司马懿(鬼才=任意手牌),
    // p3=张角(鬼道=黑色手牌),p4=郭嘉(天妒),p5=曹操(无判定族技能)。
    function makeV2GGame() {
      const players: PlayerConfig[] = [
        { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p2', name: '司马懿', heroId: 'simayi', faction: 'wei' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '郭嘉', heroId: 'guojia', faction: 'wei' },
        { id: 'p5', name: '曹操', heroId: 'caocao', faction: 'wei' },
      ];
      const g = new Game({ players, mode: 'identity-5' });
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
      });
      g.start();
      return g;
    }

    // 播种(drawPile 顶=数组尾,draw 尾弹):push 顺序即结算顺序
    const seedPile = (g: Game, ...cards: Card[]) => {
      (g.getState().cardPile as unknown as Card[]).push(...cards);
    };
    const pileHasOf = (g: Game, id: string) => g.getDiscardPile().some((c) => c.id === id);
    const isHeart = (c: Card) => c.suit === 'heart';

    it('V2-G:performJudge 基本流——真抽牌堆顶为判定牌,settleSuccess 定 success,判定牌入弃牌堆', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj1', '杀', 'basic', undefined, 'heart', 3);
      seedPile(g, seed);
      let beforePayload: Record<string, unknown> | undefined;
      g.getEventBus().on('judgeBefore', (e) => {
        beforePayload = e.data;
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '测试判定', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('vj1'); // 旧码无统一入口(三套实现并存) → 红(TypeError)
      expect(r.success).toBe(true); // success 由消费方语义定义(heart → true),旧码 Math.random<0.3 占位 → 红
      expect(pileHasOf(g, 'vj1')).toBe(true); // 判定牌结算后入弃牌堆
      // judgeBefore 事件契约(旧"judgeBefore triggers skills"裸 emit 用例随旧架构删除,契约并入此处)
      expect(beforePayload).toBeDefined();
      expect(beforePayload!.owner).toBe('p5');
      expect((beforePayload!.judgeCard as Card).id).toBe('vj1');
    });

    it('V2-G:judgeAfter 统一 payload——{owner, source, judgeCard 引用, success}', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj2', '杀', 'basic', undefined, 'heart', 3);
      seedPile(g, seed);
      let payload: Record<string, unknown> | undefined;
      g.getEventBus().on('judgeAfter', (e) => {
        payload = e.data;
      });

      await g.performJudge({ ownerId: 'p5', source: '测试判定', settleSuccess: isHeart });

      expect(payload).toBeDefined();
      expect(payload!.owner).toBe('p5'); // 旧码 payload 键三处三样(cardId/judgeCardId/缺字段) → 红
      expect(payload!.source).toBe('测试判定');
      expect((payload!.judgeCard as Card).id).toBe('vj2'); // 统一为卡引用(替换与获得需要对象本体)
      expect(payload!.success).toBe(true);
    });

    it('V2-G:鬼道替换成立——黑牌离手成新判定牌,原判定牌入弃牌堆,skillTriggered 留痕', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj3', '杀', 'basic', undefined, 'heart', 3);
      const blackCard = makeCard('gb1', '杀', 'basic', undefined, 'spade', 5);
      g.getPlayer('p3')!.hand = [blackCard]; // 张角鬼道:黑色手牌
      seedPile(g, seed);
      const triggered: string[] = [];
      g.getEventBus().on('skillTriggered', (e) => {
        if (e.data.skillId === 'guidao') triggered.push(String(e.data.skillId));
      });
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => {
          if (player.id === 'p3' && _prompt.message.includes('鬼道')) {
            return { playerId: player.id, type: 'slash' as const, card: blackCard };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('gb1'); // 替换牌成为新判定牌(旧码 replaceJudgeCard 只烧牌不换判定牌 → 红)
      expect(r.success).toBe(false); // settleSuccess 吃最终判定牌:spade → heart 判定翻 false
      expect(pileHasOf(g, 'vj3')).toBe(true); // 原判定牌入弃牌堆(旧码:原判定牌纹丝不动 → 红)
      expect(g.getPlayer('p3')!.hand.length).toBe(0); // 替换牌真实离手
      expect(triggered).toEqual(['guidao']); // 替换窗留痕,且不重复发动
    });

    it('V2-G:鬼道颜色轴——provider 出红牌被拒,判定牌不变、牌不白烧', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj4', '杀', 'basic', undefined, 'heart', 3);
      const redCard = makeCard('gr1', '闪', 'basic', undefined, 'heart', 5);
      g.getPlayer('p3')!.hand = [redCard];
      seedPile(g, seed);
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => {
          if (player.id === 'p3' && _prompt.message.includes('鬼道')) {
            return { playerId: player.id, type: 'dodge' as const, card: redCard };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('vj4'); // 颜色不符 → 拒绝替换(旧码无校验语义可比对 → 红)
      expect(r.success).toBe(true);
      expect(g.getPlayer('p3')!.hand.some((c) => c.id === 'gr1')).toBe(true); // 拒绝零副作用,牌不白烧
      expect(pileHasOf(g, 'gr1')).toBe(false);
    });

    it('V2-G:伪造 id 应答拒绝——provider 出不在手的牌,判定牌不变', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj5', '杀', 'basic', undefined, 'heart', 3);
      g.getPlayer('p3')!.hand = [];
      seedPile(g, seed);
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => {
          if (player.id === 'p3' && _prompt.message.includes('鬼道')) {
            return { playerId: player.id, type: 'slash' as const, card: makeCard('nope9', '杀', 'basic') };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('vj5'); // 轴1:不在手 → 拒绝(V2-F 单点权威同原则)
      expect(pileHasOf(g, 'nope9')).toBe(false);
    });

    it('V2-G:官方替换口径——后手可反制,每技能每判定至多一次,直至一轮无替换', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj6', '杀', 'basic', undefined, 'heart', 3);
      const spadeSlash = makeCard('ga1', '杀', 'basic', undefined, 'spade', 6);
      const clubDodge = makeCard('gz1', '闪', 'basic', undefined, 'club', 8);
      g.getPlayer('p2')!.hand = [spadeSlash]; // 司马懿鬼才:任意手牌
      g.getPlayer('p3')!.hand = [clubDodge]; // 张角鬼道:黑色手牌
      seedPile(g, seed);
      const triggered: string[] = [];
      g.getEventBus().on('skillTriggered', (e) => {
        if (e.data.skillId === 'guicai' || e.data.skillId === 'guidao') triggered.push(String(e.data.skillId));
      });
      g.setResponseProvider({
        askForResponse: async (_prompt, player) => {
          if (player.id === 'p2' && _prompt.message.includes('鬼才')) {
            return { playerId: player.id, type: 'slash' as const, card: spadeSlash };
          }
          if (player.id === 'p3' && _prompt.message.includes('鬼道')) {
            return { playerId: player.id, type: 'dodge' as const, card: clubDodge };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });

      // 座位序询问窗从当前回合角色(p1)起:p2 鬼才先换(heart→spade杀),p3 鬼道后手反制(→club闪)
      const r = await g.performJudge({ ownerId: 'p5', source: '乐不思蜀', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('gz1'); // 最终判定牌=后手反制者的牌(官方口径;旧码替换从不发生 → 红)
      expect(r.success).toBe(false); // club 非红桃
      expect(pileHasOf(g, 'vj6')).toBe(true); // 最初判定牌入弃牌堆
      expect(pileHasOf(g, 'ga1')).toBe(true); // 被反制换下的牌也入弃牌堆
      expect(g.getPlayer('p2')!.hand.length).toBe(0);
      expect(g.getPlayer('p3')!.hand.length).toBe(0);
      expect(triggered.sort()).toEqual(['guicai', 'guidao']); // 每技能每判定至多一次(sort=字母序,断言集合不比顺序)
    });

    // ===== V2-G 余留①(server prompt 打磨):无合法替换牌的挂技者不发无效询问 =====
    // 旧码:替换窗对每个挂 replaceJudgeCard 技者无条件 askForJudgeReplace,两轴校验
    // (在手+颜色)全在响应后——鬼才空手/鬼道全红也收 prompt,AI 落 none 无碍,
    // 人类对局多一次无效询问。修点=Game.performJudge 询问发起前的前置守卫。
    it('V2-G 余留①:鬼道手牌全红 → 不发替换询问(prompt 零发放,判定牌不变)', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj10', '杀', 'basic', undefined, 'heart', 3);
      g.getPlayer('p3')!.hand = [makeCard('gr10', '闪', 'basic', undefined, 'heart', 5)]; // 全红,鬼道无合法牌
      seedPile(g, seed);
      const promptsToP3: string[] = [];
      g.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p3') promptsToP3.push(prompt.message);
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(promptsToP3).toEqual([]); // 旧码:无合法牌仍收替换询问 → 红(server prompt 打磨点)
      expect(r.judgeCard?.id).toBe('vj10'); // 判定牌不变
    });

    it('V2-G 余留①:鬼才空手牌 → 不发替换询问(空手=无可打牌)', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj11', '杀', 'basic', undefined, 'heart', 3);
      g.getPlayer('p2')!.hand = []; // 司马懿鬼才:空手
      seedPile(g, seed);
      const promptsToP2: string[] = [];
      g.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p2') promptsToP2.push(prompt.message);
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(promptsToP2).toEqual([]); // 旧码:空手仍收询问 → 红
      expect(r.judgeCard?.id).toBe('vj11');
    });

    it('V2-G 余留①:鬼道手牌含黑仍正常询问(对照——前置守卫不过度收窄)', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj12', '杀', 'basic', undefined, 'heart', 3);
      g.getPlayer('p3')!.hand = [
        makeCard('gr12', '闪', 'basic', undefined, 'heart', 5),
        makeCard('gb12', '杀', 'basic', undefined, 'club', 6),
      ]; // 有黑有红 → 询问照发
      seedPile(g, seed);
      const promptsToP3: string[] = [];
      g.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p3') promptsToP3.push(prompt.message);
          return { playerId: player.id, type: 'none' as const };
        },
      });

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(promptsToP3.length).toBeGreaterThan(0); // 有合法牌 → 询问必须发出(守卫不过度收窄)
      expect(r.judgeCard?.id).toBe('vj12'); // provider 落 none → 不替换
    });

    it('V2-G:天妒获得判定牌免入堆——判定者本人(judgeAfter owner 过滤,V2-H holder 模式同源)', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj7', '杀', 'basic', undefined, 'spade', 4);
      const guojiaHandBefore = g.getPlayer('p4')!.hand.length;
      seedPile(g, seed);

      const r = await g.performJudge({ ownerId: 'p4', source: '测试判定', settleSuccess: isHeart });

      expect(r.judgeCard?.id).toBe('vj7');
      expect(g.getPlayer('p4')!.hand.some((c) => c.id === 'vj7')).toBe(true); // 天妒获得(旧码 judgeAfter 零监听+DSL 无 effect 双重死 → 红)
      expect(g.getPlayer('p4')!.hand.length).toBe(guojiaHandBefore + 1);
      expect(pileHasOf(g, 'vj7')).toBe(false); // 免入堆
    });

    it('V2-G:非本人判定天妒不获得(官方"你的判定牌")', async () => {
      const g = makeV2GGame();
      const seed = makeCard('vj8', '杀', 'basic', undefined, 'spade', 4);
      const guojiaHandBefore = g.getPlayer('p4')!.hand.length;
      seedPile(g, seed);

      await g.performJudge({ ownerId: 'p5', source: '测试判定', settleSuccess: isHeart });

      expect(g.getPlayer('p4')!.hand.length).toBe(guojiaHandBefore); // owner 过滤:别人的判定牌不获得 → 红
      expect(pileHasOf(g, 'vj8')).toBe(true); // 无人获得 → 入弃牌堆
    });

    it('V2-G:牌堆+弃牌堆全空 → 判定取消(judgeCard null 不崩,空抽守卫同层保留)', async () => {
      const g = makeV2GGame();
      (g.getState().cardPile as unknown as Card[]).length = 0; // drawPile 为活引用,直接清空
      g.removeFromDiscard(g.getDiscardPile().map((c) => c.id)); // 弃牌堆同清(draw 空时会再洗弃牌堆)

      const r = await g.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: isHeart });

      expect(r.judgeCard).toBeNull(); // 判定取消(设计案 §2 修单②:牌堆耗尽 → 判定取消)
      expect(r.success).toBeUndefined();
    });

    it('V2-G:延时锦囊判定遇空堆取消——闪电不掉血不离判定区(空抽守卫迁移回归,双绿守卫)', async () => {
      const g = makeV2GGame();
      (g.getState().cardPile as unknown as Card[]).length = 0;
      g.removeFromDiscard(g.getDiscardPile().map((c) => c.id));
      const p1 = g.getPlayer('p1')!;
      p1.judgeCards = [makeCard('lt20', '闪电', 'trick', 'delay', 'spade', 2)];
      const hpBefore = p1.hp;

      await g.handleDelayedTricks();

      expect(p1.hp).toBe(hpBefore); // 判定取消 → 无伤害
      expect(p1.judgeCards.length).toBe(1); // 闪电留在判定区,待下回合再判
    });

    it('V2-G:八卦阵迁移回归——判定走统一入口,红判定生效且天妒获得判定牌免入堆', async () => {
      const g = makeV2GGame();
      const guojia = g.getPlayer('p4')!;
      guojia.equipment.armor = makeCard('ba1', '八卦阵', 'equip', 'armor');
      guojia.hand = [];
      const seed = makeCard('vj9', '杀', 'basic', undefined, 'heart', 3);
      seedPile(g, seed);
      const liubei = g.getPlayer('p1')!;
      // 郭嘉在座位 4(距离 2):刘备裸装杀程 1 出不了杀,先装长程武器过距离门
      liubei.equipment.weapon = makeCard('vw1', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4);
      liubei.hand = [makeCard('vk1', '杀', 'basic')];

      await g.useCard('p1', 'vk1', ['p4']);

      expect(guojia.hp).toBe(guojia.maxHp); // 八卦红判定生效 → 杀被闪掉(旧码独立实现,行为保持)
      expect(guojia.hand.some((c) => c.id === 'vj9')).toBe(true); // 天妒:自己的判定牌生效后获得(旧码 judgeAfter 旧 payload 零监听 → 红)
      expect(guojia.hand.length).toBe(1);
      expect(pileHasOf(g, 'vj9')).toBe(false); // 获得则免入弃牌堆(统一入口 gained 语义覆盖八卦阵)
    });
  });
});

// ===== F001 #9 观星(viewTopRearrange)——交互型技能第一块 =====
// 设计案:docs/features/F001-guanxing-design.md。hook=beginPlayerTurn 官方序头部,
// 引擎权威校验划分,非法/不发动均零副作用回落。红先绿后,断言对无实现旧码红。
describe('F001 #9 观星(viewTopRearrange)', () => {
  const makeGuanxingGame = (p2HeroId = 'zhugeliang') => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '诸葛亮', heroId: p2HeroId, faction: 'shu' },
      { id: 'p3', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p5', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];
    return new Game({ players, mode: 'identity-5' });
  };
  const seedPileGx = (g: Game, ...cards: Card[]) => {
    (g.getState().cardPile as unknown as Card[]).push(...cards);
  };

  it('红①观星者回合开始收到 viewTopRearrange prompt——X=存活数(5人局 cap5),prompt 携带被查看牌面', async () => {
    const g = makeGuanxingGame();
    const prompts: { type: string; count?: number; cards?: { id: string }[] }[] = [];
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') {
          prompts.push(prompt as unknown as { type: string; count?: number; cards?: { id: string }[] });
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g.start(); // p1(刘备)回合:无观星
    g.endPlayPhase();
    await g.endDiscardPhase(); // 回合移交 p2(诸葛亮)→ 官方序头部观星窗

    expect(prompts.length).toBe(1); // 恰一次,且仅观星者回合(p1 无)
    expect(prompts[0].type).toBe('viewTopRearrange');
    expect(prompts[0].count).toBe(5); // 5 人局存活 5,cap 5
    expect(prompts[0].cards?.length).toBe(5);
  });

  it('红②topIds 定序——重排后顶牌喂判定(spade 命中乐不思蜀),次顶喂摸牌(官方序可达)', async () => {
    const g = makeGuanxingGame();
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') {
          return {
            playerId: player.id,
            type: 'none' as const,
            topIds: ['gx_t2', 'gx_t1'],
            bottomIds: ['gx_b1', 'gx_b2', 'gx_b3'],
          } as never;
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g.start(); // 先开局:开局摸牌会抽走 start 前播种(先例同坑),播种必须在开局后
    // 播种堆尾 5 张=被查看全集(尾=最顶 gx_t1);原序判定吃 gx_t1(heart 解除→play)。
    // 响应 topIds=[gx_t2, gx_t1](gx_t2 升顶)→ 判定吃 gx_t2(spade 命中→discard),gx_t1 转喂摸牌。
    seedPileGx(
      g,
      makeCard('gx_b1', '闪', 'basic', undefined, 'heart', 1),
      makeCard('gx_b2', '闪', 'basic', undefined, 'heart', 2),
      makeCard('gx_b3', '闪', 'basic', undefined, 'heart', 3),
      makeCard('gx_t2', '杀', 'basic', undefined, 'spade', 4),
      makeCard('gx_t1', '杀', 'basic', undefined, 'heart', 5),
    );
    const p2 = g.getPlayer('p2')!;
    p2.judgeCards = [makeCard('gx_lb', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(g.getPhaseMachine().getCurrentPhase()).toBe('discard'); // 判定吃 gx_t2 → 乐不思蜀命中(旧码原序吃 gx_t1 解除 → play,红)
    expect(p2.hand.some((c) => c.id === 'gx_t1')).toBe(true); // 次顶 gx_t1 喂摸牌(官方序判别)
    expect(p2.hand.some((c) => c.id === 'gx_t2')).toBe(false); // gx_t2 被判定消费不入手
    expect(g.getDiscardPile().some((c) => c.id === 'gx_t2')).toBe(true); // 判定牌结算后入弃牌堆
  });

  it('红③bottomIds 落堆底——底组四张不被判定/摸牌消费,顶组唯一留顶牌照常喂判定', async () => {
    const g = makeGuanxingGame();
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') {
          return {
            playerId: player.id,
            type: 'none' as const,
            topIds: ['gx_v1'],
            bottomIds: ['gx_s1', 'gx_s2', 'gx_s3', 'gx_s4'],
          } as never;
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g.start(); // 播种在开局后(开局摸牌会抽走 start 前播种,先例同坑)
    // 播种尾 5 张(尾=最顶 gx_v1);响应:gx_v1 留顶,其余四张全落底。
    seedPileGx(
      g,
      makeCard('gx_s1', '闪', 'basic', undefined, 'heart', 1),
      makeCard('gx_s2', '闪', 'basic', undefined, 'heart', 2),
      makeCard('gx_s3', '闪', 'basic', undefined, 'heart', 3),
      makeCard('gx_s4', '闪', 'basic', undefined, 'heart', 4),
      makeCard('gx_v1', '杀', 'basic', undefined, 'heart', 5),
    );
    const p2 = g.getPlayer('p2')!;
    p2.judgeCards = [makeCard('gx_lb2', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(g.getPhaseMachine().getCurrentPhase()).toBe('play'); // 判定吃 gx_v1(heart) → 解除
    for (const id of ['gx_s1', 'gx_s2', 'gx_s3', 'gx_s4']) {
      expect(p2.hand.some((c) => c.id === id)).toBe(false); // 底组不被摸(旧码原序摸牌吃 gx_s4/gx_s3 → 红)
    }
  });

  it('红④守卫:无观星技零 prompt / 余量<存活数 X 收缩 / 非法响应(外来+重复 ID)回落原序不卡死', async () => {
    // a. 无观星技 → 零 viewTopRearrange prompt
    const g0 = makeGuanxingGame('caocao');
    const prompts0: unknown[] = [];
    g0.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') prompts0.push(prompt);
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g0.start();
    g0.endPlayPhase();
    await g0.endDiscardPhase();
    expect(prompts0.length).toBe(0);

    // b. 牌堆余量 < 存活数 → X 收缩到余量(清堆在开局后,否则 3 张会被开局摸牌抽光)
    const g = makeGuanxingGame();
    let seenCount = -1;
    g.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') {
          seenCount = (prompt as unknown as { count?: number }).count ?? -1;
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g.start();
    const pile = g.getState().cardPile as unknown as Card[];
    pile.length = 0;
    pile.push(
      makeCard('gx_r1', '闪', 'basic', undefined, 'heart', 1),
      makeCard('gx_r2', '闪', 'basic', undefined, 'heart', 2),
      makeCard('gx_r3', '杀', 'basic', undefined, 'spade', 3),
    );
    g.endPlayPhase();
    await g.endDiscardPhase();
    expect(seenCount).toBe(3); // min(存活5, cap5, 余量3) = 3

    // c. 非法响应(外来 ID+组内重复)→ 回落原序:判定吃原最顶(heart 解除→play),次顶喂摸牌,不 crash 不卡窗
    const g2 = makeGuanxingGame();
    g2.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'viewTopRearrange') {
          return {
            playerId: player.id,
            type: 'none' as const,
            topIds: ['foreign_id'],
            bottomIds: ['gx_f5', 'gx_f5'], // 外来 ID + 组内重复,双非法
          } as never;
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await g2.start(); // 播种在开局后(先例同坑)
    seedPileGx(
      g2,
      makeCard('gx_f1', '闪', 'basic', undefined, 'heart', 1),
      makeCard('gx_f2', '闪', 'basic', undefined, 'heart', 2),
      makeCard('gx_f3', '闪', 'basic', undefined, 'heart', 3),
      makeCard('gx_f4', '杀', 'basic', undefined, 'spade', 4),
      makeCard('gx_f5', '杀', 'basic', undefined, 'heart', 5),
    );
    const p22 = g2.getPlayer('p2')!;
    p22.judgeCards = [makeCard('gx_lb3', '乐不思蜀', 'trick', 'delay', 'spade', 6)];
    g2.endPlayPhase();
    await g2.endDiscardPhase();

    expect(g2.getPhaseMachine().getCurrentPhase()).toBe('play'); // 回落原序:判定吃 gx_f5(heart)解除
    expect(p22.hand.some((c) => c.id === 'gx_f4')).toBe(true); // 次顶照常喂摸牌
  });

  it('红⑤AI provider:观星窗确定性落 none(不发动,牌堆原样;判定牌智能留顶留待 v2)', async () => {
    const g = makeGuanxingGame();
    await g.start();
    const provider = new AutoResponseProvider();
    const p2 = g.getPlayer('p2')!;
    const resp = await provider.askForResponse(
      { type: 'viewTopRearrange', message: '观星', count: 5, cards: [] },
      p2,
      g,
    );
    expect(resp.type).toBe('none');
    expect(resp.topIds).toBeUndefined();
    expect(resp.bottomIds).toBeUndefined();
  });
});

// ===== F061: 闪电 damage cardId 透传——奸雄可获得闪电牌 =====
// 官方 FAQ 一手(爱奇艺 OL《游戏FAQ集合【魏国武将】》,F060 批 F218 已采页面):
// 「[Q] 曹操中闪电,可以将【闪电】收为手牌吗? [A] 可以。」——闪电=对曹操造成
// 伤害的牌,奸雄「受到伤害后可获得对自己造成伤害的牌」合法获得。旧码 handleDelayedTricks
// 闪电 damage() 未传 cardId → gainDamageCard 静默跳过(SkillResolver「无牌伤害:静默跳过」)
// =规则保真缺口(F060 spec §四尾旁录,reviewer 判定书 0001797159808008 留观项)。
describe('F061 - 闪电伤害牌透传(奸雄闪电线)', () => {
  function makeJXGame(): Game {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' });
    g.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
    });
    g.start();
    return g;
  }

  it('曹操被闪电命中存活——奸雄经 claim 收口获得闪电牌入手(旧码无 cardId → 红)', async () => {
    const g = makeJXGame();
    const caocao = g.getPlayer('p2')!; // identity-5 座位序:p1=主公,曹操 maxHp=4
    caocao.hp = caocao.maxHp; // 4-3=1 存活(濒死门槛之上,奸雄经 damage() 存活侧触发)
    const lightning = makeCard('lt_f061', '闪电', 'trick', 'delay', 'spade', 2);
    caocao.judgeCards = [lightning];
    // 四张法播种(V2-L 官方相位序:判定→摸牌,draw 尾弹):判定吃 lt_j(♠7 命中),
    // 摸牌阶段吃 dm2/dm1
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('dm1', '杀', 'basic'),
      makeCard('dm2', '杀', 'basic'),
      makeCard('lt_j', '杀', 'basic', undefined, 'spade', 7),
    );

    // 驱动真实回合流:p1 回合结束 → 移交 p2 → 判定阶段闪电命中(V2-H 真实流同构)
    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(caocao.isDead).toBe(false);
    expect(caocao.hp).toBe(1); // 4-3=1,存活路径 damageAfter 正常发(F060 后死亡路径不发)
    expect(caocao.judgeCards.length).toBe(0); // 闪电命中结算离判定区
    // 核心断言(旧码:奸雄 gainDamageCard cardId=undefined 静默跳过 → 闪电滞留弃堆 → 红):
    // damageAfter 时点闪电仍在结算流(未入堆)→ claim 挂起 → discardToPile 单一收口移交
    expect(caocao.hand.some((c) => c.id === 'lt_f061')).toBe(true);
    expect(g.getDiscardPile().some((c) => c.id === 'lt_f061')).toBe(false); // claim 移交,不滞留弃堆
  });

  it('对照:闪电未命中(♥判定)轮转下家——无伤害无获得,牌不在任何人手里', async () => {
    const g = makeJXGame();
    const caocao = g.getPlayer('p2')!;
    const lightning = makeCard('lt_f061b', '闪电', 'trick', 'delay', 'spade', 2);
    caocao.judgeCards = [lightning];
    (g.getState().cardPile as unknown as Card[]).push(
      makeCard('dm1b', '杀', 'basic'),
      makeCard('dm2b', '杀', 'basic'),
      makeCard('lt_jb', '杀', 'basic', undefined, 'heart', 5), // 红桃 → 闪电未命中
    );

    g.endPlayPhase();
    await g.endDiscardPhase();

    expect(caocao.isDead).toBe(false);
    expect(caocao.hp).toBe(caocao.maxHp); // 零伤害
    expect(caocao.judgeCards.length).toBe(0); // 轮转离 p2 判定区
    expect(caocao.hand.some((c) => c.id === 'lt_f061b')).toBe(false); // 未命中零获得
    expect(g.getDiscardPile().some((c) => c.id === 'lt_f061b')).toBe(false); // 官方:未命中不弃置,移下家
    expect(g.getPlayer('p3')!.judgeCards.some((c) => c.id === 'lt_f061b')).toBe(true); // 轮转落点
  });
});


