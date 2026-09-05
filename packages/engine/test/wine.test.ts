// F010 批1(酒) — M1 三重语义红先绿后。
// 官方口径(spec 多源交叉 2026-09-05,BWIKI/B站专栏/萌娘百科):
//   ①出牌阶段对自己使用 → 本回合下一张【杀】伤害+1,每回合限一次;
//   ②濒死状态时可以对自己使用,当作【桃】(仅濒死者本人——他人不能用酒救人);
//   ③限一次门只作用增益用法,濒死自救独立轴不受限(管家 review O-b 定案);
//   增益消耗语义:用即消耗(被【闪】抵消同样消耗,官方"下一张杀"非"命中");
//   牌堆:酒 5 张 ♠3 ♠9 ♣3 ♣9 ♥3(1红4黑,O-c 双源复核一致)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, AutoResponseProvider } from '../src/index.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

const wine = (id: string) => makeCard(id, '酒', 'basic', 'spade', 3);
const slash = (id: string) => makeCard(id, '杀', 'basic');
const dodge = (id: string) => makeCard(id, '闪', 'basic');

/**
 * 濒死链桩 provider:responders 名册内且牌真在手 → 回 peach 响应(含酒),
 * 其余一律 none。prompts 录制面供「窗轴差异化」断言(他人窗无 wine 轴)。
 * 刻意不做 wine 轴自查——引擎权威校验(askForPeach)才是被测面:
 * 桩在他人窗回酒必须被引擎拒(官方"对自己使用")。
 */
function makePeachProvider(responders: Record<string, Card>): {
  provider: { askForResponse: (prompt: GamePrompt, player: Player) => Promise<{ playerId: string; type: 'peach' | 'none'; card?: Card }> };
  prompts: Array<{ playerId: string; types: string[]; message: string }>;
} {
  const prompts: Array<{ playerId: string; types: string[]; message: string }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const types = prompt.cardFilter?.types ?? [];
      prompts.push({ playerId: player.id, types, message: prompt.message });
      if (types.includes('peach')) {
        const card = responders[player.id];
        if (card && player.hand.some((c) => c.id === card.id)) {
          return { playerId: player.id, type: 'peach' as const, card };
        }
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { provider, prompts };
}

function makeStartedGame(): Game {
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

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

describe('F010 批1 酒·牌堆(2026-09-05 四源原文复核口径)', () => {
  it('酒 5 张 ♠3 ♠9 ♣3 ♣9 ♦9 入堆,stats 127(total,AC-6 随批3铁索藤甲+8推进)/60(basic)', () => {
    const deck = createStandardDeck();
    const wines = deck.filter((c) => c.name === '酒');
    expect(wines.length).toBe(5);
    expect(
      wines.map((c) => `${c.suit}:${c.number}`).sort()
    ).toEqual(['club:3', 'club:9', 'diamond:9', 'spade:3', 'spade:9']);
    const stats = getDeckStats();
    expect(stats.total).toBe(127);
    expect(stats.basic).toBe(60);
  });
});

describe('F010 批1 酒·语义① 增益(出牌阶段,每回合限一次)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('增益:酒后下一张杀伤害+1(空目标自用,桃同款无目标轴)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [wine('w1'), slash('s1')];
    p2.hand = []; // 无闪必中
    const hpBefore = p2.hp;

    const r1 = await game.useCard('p1', 'w1', []);
    expect(r1.success).toBe(true);
    const r2 = await game.useCard('p1', 's1', ['p2']);
    expect(r2.success).toBe(true);

    expect(p2.hp).toBe(hpBefore - 2);
  });

  it('限一次:同回合第二张酒被拒(增益用法)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [wine('w1'), wine('w2')];

    const r1 = await game.useCard('p1', 'w1', []);
    const r2 = await game.useCard('p1', 'w2', []);

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(false);
    expect(p1.hand.some((c) => c.id === 'w2')).toBe(true); // 被拒牌不离手
  });

  it('限一次门在增益消费后仍闭合:杀吃完+1 后同回合依旧不能再出酒', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [wine('w1'), wine('w3'), slash('s1')];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'w1', []);
    await game.useCard('p1', 's1', ['p2']);
    expect(p2.hp).toBe(hpBefore - 2); // 增益已消费
    const r3 = await game.useCard('p1', 'w3', []);
    expect(r3.success).toBe(false); // 门仍闭(官方限一次,非"增益用完即解锁")
  });

  it('消耗语义:增益被【闪】抵消同样消耗,下一杀回 1 伤(官方"下一张杀")', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    // 同回合两杀需连弩解锁(杀限一次门,否则第二杀被 canUseCard 拒——非本测面)
    p1.equipment.weapon = { id: 'wpn_xb', name: '诸葛连弩', suit: 'spade', number: 1, type: 'equip', subType: 'weapon', range: 1 };
    p1.hand = [wine('w1'), slash('s1'), slash('s2')];
    p2.hand = [dodge('d1')];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'w1', []);
    await game.useCard('p1', 's1', ['p2']); // 被闪(AutoResponseProvider 自动出闪)
    expect(p2.hp).toBe(hpBefore); // 抵消确认
    await game.useCard('p1', 's2', ['p2']); // p2 手牌已空
    expect(p2.hp).toBe(hpBefore - 1); // 增益已被首杀消耗,不再 +1
  });

  it('跨回合清理:回合推进后限一次门重置,新回合酒可再用且增益生效', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [wine('w1')];
    expect((await game.useCard('p1', 'w1', [])).success).toBe(true);

    await game.nextTurn(); // → p2 回合

    const p2 = game.getPlayer('p2')!;
    const p1After = game.getPlayer('p1')!;
    p2.hand = [wine('w2'), slash('s2')];
    p1After.hand = [];
    const hpBefore = p1After.hp;

    const r = await game.useCard('p2', 'w2', []);
    expect(r.success).toBe(true); // 门已清
    await game.useCard('p2', 's2', ['p1']); // p2→p1 相邻距离1
    expect(p1After.hp).toBe(hpBefore - 2); // 新回合增益生效
  });
});

describe('F010 批1 酒·语义② 濒死自救(仅濒死者本人,不受限一次门)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('本人自救:濒死者用酒当桃回 1 血,酒入弃牌堆', async () => {
    const p2 = game.getPlayer('p2')!;
    p1clearHand(game);
    p2.hand = [wine('w1')];
    p2.hp = 1;
    const { provider } = makePeachProvider({ p2: p2.hand[0]! });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(p2.isDead).toBe(false);
    expect(p2.hp).toBe(1);
    expect(discardHas(game, 'w1')).toBe(true);
  });

  it('他人不能用酒救人:官方"对自己使用",他人窗无 wine 轴+引擎权威拒绝', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1clearHand(game);
    p2.hand = []; // 濒死者自己无牌
    p3.hand = [wine('w1')]; // 旁观者有酒无桃
    p2.hp = 1;
    const { provider, prompts } = makePeachProvider({ p3: p3.hand[0]! });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(p2.isDead).toBe(true); // 无人能救
    expect(p3.hand.some((c) => c.id === 'w1')).toBe(true); // 酒未被消耗
    // 窗轴差异化:濒死者本人窗才有 wine 轴,他人窗只开放桃
    const p3Ask = prompts.find((p) => p.playerId === 'p3');
    expect(p3Ask?.types).toEqual(['peach']);
  });

  it('O-b 定案:同回合已增益过的角色濒死,仍可用第二张酒自救(自救不受限一次门)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [wine('w1')];
    expect((await game.useCard('p1', 'w1', [])).success).toBe(true); // 增益轴先占用限一次

    p1.hp = 1;
    p1.hand = [wine('w2')];
    const { provider } = makePeachProvider({ p1: p1.hand[0]! });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p2', target: 'p1', amount: 1 });

    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(1);
    expect(discardHas(game, 'w2')).toBe(true);
  });

  it('自救窗轴:濒死者本人窗下发 types=[peach,wine]', async () => {
    const p2 = game.getPlayer('p2')!;
    p1clearHand(game);
    p2.hand = [wine('w1')];
    p2.hp = 1;
    const { provider, prompts } = makePeachProvider({ p2: p2.hand[0]! });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    const p2Ask = prompts.find((p) => p.playerId === 'p2');
    expect(p2Ask?.types).toEqual(['peach', 'wine']);
  });
});

/** 除指定玩家外清空其余人手牌(防随机起手牌干扰濒死链应答) */
function p1clearHand(game: Game): void {
  for (const p of game.getAlivePlayers()) {
    if (p.id !== 'p1') p.hand = [];
  }
  game.getPlayer('p1')!.hand = [];
}

describe('F010 批1 酒·AI 决策面', () => {
  it('AutoResponseProvider 自救权重:无桃有酒回酒(类型 peach,wine 轴窗)', async () => {
    const provider = new AutoResponseProvider();
    const player = { id: 'p2', hand: [wine('w1')] } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: 'test',
      cardFilter: { types: ['peach', 'wine'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.type).toBe('peach');
    expect(r.card?.name).toBe('酒');
  });

  it('AutoResponseProvider 桃优先:有桃有酒回桃(酒留增益更有价值)', async () => {
    const provider = new AutoResponseProvider();
    const player = { id: 'p2', hand: [wine('w1'), makeCard('p_t', '桃', 'basic', 'heart', 3)] } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: 'test',
      cardFilter: { types: ['peach', 'wine'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.card?.name).toBe('桃');
  });

  it('AutoResponseProvider 无 wine 轴的窗不回酒(他人窗)', async () => {
    const provider = new AutoResponseProvider();
    const player = { id: 'p3', hand: [wine('w1')] } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: 'test',
      cardFilter: { types: ['peach'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.type).toBe('none');
  });

  it('decidePlayPhase:手中有杀且射程内有敌 → 先出酒增益(酒优先于杀)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'liubei', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.identity = 'lord';
    p1.identity = 'rebel';
    p0.hand = [slash('s1'), wine('w1')];
    p1.hand = [];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);

    expect(action.type).toBe('playCard');
    expect((action as { cardId?: string }).cardId).toBe('w1');
  });

  it('decidePlayPhase:无杀或射程内无敌不出酒(不白耗限一次机会)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'liubei', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.identity = 'lord';
    p1.identity = 'rebel';
    p0.hand = [wine('w1')]; // 无杀
    p1.hand = [];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });
});
