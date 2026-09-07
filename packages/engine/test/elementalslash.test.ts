// F010 批4(属性杀) — M5 红先绿后。
// 官方口径(2026-09-05 BWIKI API wikitext 原文定案,批3 复核同通道;cv22299704/cv667905 原文交叉一致):
//   火【杀】5 张:♥4 ♥7 ♥10 ♦4 ♦5(BWIKI |花色=♥️4，7，10♦️4，5)
//   雷【杀】9 张:♠4 ♠5 ♠6 ♠7 ♠8 ♣5 ♣6 ♣7 ♣8(BWIKI |花色=♠️4，5，6，7，8♣️5，6，7，8)
// 语义面(引擎轴批2/批3 已预留,批4 用真实牌堆卡验证全链):
//   ①subType fire/thunder → element 轴(resolveSlashSingleTarget 既有映射);
//   ②藤甲对属性杀不免疫(免疫分支 !card.subType 既有);
//   ③藤甲火焰+1 仅 fire 轴(Game.damage vineArmorBonus 既有);
//   ④雷杀×铁索 = thunder 传导(damage() 尾部 hook 既有——传导即元素轴行为证明);
//   ⑤O-3 普查:青釭剑×藤甲(批3 review 遗留普查面)——真实牌堆卡全矩阵。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
  subType?: string,
): Card {
  return { id, name, suit, number, type, subType };
}

const vineArmor = (id: string) => makeCard(id, '藤甲', 'equip', 'spade', 2, 'armor');
const qinggang = (id: string) => makeCard(id, '青釭剑', 'equip', 'spade', 6, 'weapon');

/** 从真实牌堆取属性杀——必须带 subType 轴:♦5/♣5-8 与标准版普通杀点数重叠,
 *  find 不带 subType 会取到先入堆的标准杀(军争牌后入堆)。 */
function deckSlash(suit: Card['suit'], number: number, subType: 'fire' | 'thunder'): Card {
  const deck = createStandardDeck();
  const c = deck.find(
    (x) => x.name === '杀' && x.suit === suit && x.number === number && x.subType === subType,
  );
  if (!c) throw new Error(`deck card not found: 杀 ${suit}:${number} subType=${subType}`);
  return c;
}

function deckWine(): Card {
  const c = createStandardDeck().find((x) => x.name === '酒');
  if (!c) throw new Error('deck card not found: 酒');
  return c;
}

function makeStartedGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p3', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setupHands(game: Game, hands: Record<string, Card[]>): void {
  for (const p of game.getAlivePlayers()) p.hand = [];
  for (const [pid, cards] of Object.entries(hands)) {
    game.getPlayer(pid)!.hand = cards;
  }
}

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

function makeNoneProvider(): {
  provider: { askForResponse: (prompt: GamePrompt, player: Player) => Promise<{ playerId: string; type: string; card?: Card; chosenCardId?: string }> };
  prompts: Array<{ playerId: string; type: string; types?: string[] }>;
} {
  const prompts: Array<{ playerId: string; type: string; types?: string[] }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      prompts.push({ playerId: player.id, type: prompt.type, types: prompt.cardFilter?.types });
      if (prompt.type === 'chooseFromRevealed') {
        const first = prompt.cards?.[0];
        return { playerId: player.id, type: 'none', chosenCardId: first?.id };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
  return { provider, prompts };
}

describe('F010 批4 属性杀·牌堆(2026-09-05 BWIKI 原文定案口径)', () => {
  it('火杀 5 张 ♥4 ♥7 ♥10 ♦4 ♦5 入堆,basic/subType=fire', () => {
    const deck = createStandardDeck();
    const fire = deck.filter((c) => c.name === '杀' && c.subType === 'fire');
    expect(fire.length).toBe(5);
    expect(fire.map((c) => `${c.suit}:${c.number}`).sort()).toEqual([
      'diamond:4',
      'diamond:5',
      'heart:10', // 字符串字典序:'10'<'4'<'7'
      'heart:4',
      'heart:7',
    ]);
    expect(fire.every((c) => c.type === 'basic')).toBe(true);
  });

  it('雷杀 9 张 ♠4-8 ♣5-8 入堆,basic/subType=thunder', () => {
    const deck = createStandardDeck();
    const thunder = deck.filter((c) => c.name === '杀' && c.subType === 'thunder');
    expect(thunder.length).toBe(9);
    expect(thunder.map((c) => `${c.suit}:${c.number}`).sort()).toEqual([
      'club:5',
      'club:6',
      'club:7',
      'club:8',
      'spade:4',
      'spade:5',
      'spade:6',
      'spade:7',
      'spade:8',
    ]);
    expect(thunder.every((c) => c.type === 'basic')).toBe(true);
  });

  it('stats 口径推进:141(total)/74(basic)/48(trick)/19(equip)——AC-6 批4 收口', () => {
    const stats = getDeckStats();
    expect(stats.total).toBe(141); // 127 + 火杀5 + 雷杀9
    expect(stats.basic).toBe(74); // 60 + 14
    expect(stats.trick).toBe(48);
    expect(stats.equip).toBe(19);
  });
});

describe('F010 批4 属性杀·结算语义(真实牌堆卡全链)', () => {
  let game: Game;
  let p2: Player;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    p2 = game.getPlayer('p2')!;
  });

  it('火杀:element fire 生效——藤甲目标 1+1=2 伤且进闪窗(属性杀不免疫)', async () => {
    p2.equipment.armor = vineArmor('va1');
    const fs = deckSlash('heart', 4, 'fire');
    setupHands(game, { p1: [fs] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', fs.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 2); // 1 基础 + 1 藤甲火轴(element:'fire' 行为证明)
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 属性杀仍进闪窗
    expect(discardHas(game, fs.id)).toBe(true); // O1 管廊照常消耗
  });

  it('雷杀:element thunder——藤甲目标 1 伤(thunder 无火+1)且不免疫', async () => {
    p2.equipment.armor = vineArmor('va1');
    const ts = deckSlash('spade', 4, 'thunder');
    setupHands(game, { p1: [ts] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', ts.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 1); // thunder 非 fire:+1 不发动
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 不免疫
  });

  // F028 前哨(operator 002292 属性杀可观测性):cardUsed 载荷契约——subType 上
  // 事件面(GameRoom 原样透传 wire,client 日志/动画消费)。普通杀与转化杀
  // (subType 缺省)同契约钉:缺省=undefined 字段不上报误导。
  it('cardUsed 事件载荷携带 subType(火杀=fire),普通杀不带误导字段', async () => {
    // 杀限一回合一张(slashUsedThisTurn)——两张腿各用独立 game,共用收集器形状
    const collect = (g: Game) => {
      const seen: Array<Record<string, unknown>> = [];
      g.getEventBus().on('cardUsed', (e) => seen.push(e.data as Record<string, unknown>));
      return seen;
    };
    const { provider } = makeNoneProvider();

    // 火杀腿
    const g1 = makeStartedGame();
    const seen1 = collect(g1);
    const fs = deckSlash('heart', 4, 'fire');
    setupHands(g1, { p1: [fs] });
    g1.setResponseProvider(provider);
    await g1.useCard('p1', fs.id, ['p2']);
    expect(seen1.length).toBe(1);
    expect(seen1[0].subType).toBe('fire');
    expect(seen1[0].cardName).toBe('杀');

    // 普通杀腿(subType 显式 undefined=name='杀' 的普通形态)
    const g2 = makeStartedGame();
    const seen2 = collect(g2);
    const normal = deckSlash('club', 6, 'thunder');
    (normal as { subType?: string }).subType = undefined;
    setupHands(g2, { p1: [normal] });
    g2.setResponseProvider(provider);
    await g2.useCard('p1', normal.id, ['p2']);
    expect(seen2.length).toBe(1);
    expect(seen2[0].subType).toBeUndefined();
  });

  it('雷杀×铁索:thunder 传导(传导发生即元素轴行为证明)+全体解除', async () => {
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    const ts = deckSlash('club', 5, 'thunder');
    setupHands(game, { p1: [ts] });
    const { provider } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.useCard('p1', ts.id, ['p2']); // 打横置 p2(距离 1)

    expect(p2.hp).toBe(hp2 - 1); // 起点无甲 1 雷伤
    expect(p3.hp).toBe(hp3 - 1); // thunder 传导同额(normal 元素不传导=传导发生即元素证明)
    expect(p2.isChained).toBe(false); // 结算后全体解除
    expect(p3.isChained).toBe(false);
  });

  it('酒+火杀×藤甲=3 伤(酒增益+1 与藤甲火轴+1 双轴独立叠加)', async () => {
    p2.equipment.armor = vineArmor('va1');
    const wine = deckWine();
    const fs = deckSlash('diamond', 4, 'fire');
    setupHands(game, { p1: [wine, fs] });
    const { provider } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', wine.id, []); // 增益轴
    await game.useCard('p1', fs.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 3); // (1+酒增益1)+藤甲火轴1
  });
});

describe('F010 批4 O-3 普查:青釭剑×藤甲×属性杀矩阵(真实牌堆卡)', () => {
  let game: Game;
  let p2: Player;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    p2 = game.getPlayer('p2')!;
    p2.equipment.armor = vineArmor('va1');
    game.getPlayer('p1')!.equipment.weapon = qinggang('qg1');
  });

  it('青釭剑普杀×藤甲:免疫无视进闪窗 1 伤(B1 语义真实卡复核)', async () => {
    const deck = createStandardDeck();
    const ns = deck.find((c) => c.name === '杀' && !c.subType && c.suit === 'spade' && c.number === 6)!;
    setupHands(game, { p1: [ns] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', ns.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 1); // 青釭剑无视免疫,正常命中(B1 修复语义)
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 进正常闪窗
  });

  it('青釭剑火杀×藤甲:+1 压制 1 伤(B2 语义真实卡复核)', async () => {
    const fs = deckSlash('heart', 7, 'fire');
    setupHands(game, { p1: [fs] });
    const { provider } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', fs.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 1); // 官方 FAQ:+1 不发动
  });

  it('青釭剑雷杀×藤甲:不免疫 1 伤(雷轴无 +1 可压,钉不免疫面)', async () => {
    const ts = deckSlash('spade', 5, 'thunder');
    setupHands(game, { p1: [ts] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', ts.id, ['p2']);

    expect(p2.hp).toBe(hp2 - 1);
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 属性杀不免疫
  });
});
