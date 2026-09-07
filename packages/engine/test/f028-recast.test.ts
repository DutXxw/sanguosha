// F028 铁索连环重铸轴(F010 OQ4 留档兑现;operator 002297「提上日程」)。
// spec: docs/features/F028-tiesuo-recast.md | reviewer 三件并批放行(002335)。
// 质量锚(reviewer Next 原文):AC-1② cardUsed 零 emit + AC-3 弃置族零 emit
// ——两个事件历史负面断言 = claim#2「重铸≠使用」/claim#3「重铸≠弃置」的检测钉
// (误走使用路径/误改 discardCards 通道,未来任何一处回归即红)。
// AC-2 官方序:「置入弃牌堆，然后摸一张牌」(BWIKI wikitext 一手,「然后」钉序)
// ——cardRecast 燃点弃牌堆快照已含主卡 + 事件序 recast < drawAfter(状态轴+事件轴)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import { CARD_DESCRIPTIONS } from '../src/cards/cardText.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

const ironChain = (id: string) => makeCard(id, '铁索连环', 'trick', 'spade', 11);
const slash = (id: string) => makeCard(id, '杀', 'basic');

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

function setupHands(game: Game, hands: Record<string, Card[]>): void {
  for (const p of game.getAlivePlayers()) p.hand = [];
  for (const [pid, cards] of Object.entries(hands)) {
    game.getPlayer(pid)!.hand = cards;
  }
}

describe('F028 AC-1 重铸闭环(0 目标出铁索=重铸)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('AC-1① 0 目标使用:主卡入弃牌堆+手牌净+0(splice 1 摸 1)+success', async () => {
    setupHands(game, { p1: [ironChain('ic1'), slash('s1')] });
    const r = await game.useCard('p1', 'ic1', []);
    expect(r.success).toBe(true);
    expect(game.getDiscardPile().some((c) => c.id === 'ic1')).toBe(true);
    // 离手 1 张+摸 1 张=手牌数不变,但 ic1 不再在手
    expect(game.getPlayer('p1')!.hand.length).toBe(2);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'ic1')).toBe(false);
  });

  it('AC-1② cardUsed 零 emit(claim#2「重铸≠使用」检测钉:误走使用路径即红)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    await game.useCard('p1', 'ic1', []);
    expect(
      game
        .getEventBus()
        .getHistory('cardUsed')
        .filter((e) => e.data.cardName === '铁索连环'),
    ).toHaveLength(0);
  });

  it('连铸两次:两次重铸均成功,无出牌计数干扰(spec 风险表#2)', async () => {
    setupHands(game, { p1: [ironChain('ic1'), ironChain('ic2')] });
    const r1 = await game.useCard('p1', 'ic1', []);
    const r2 = await game.useCard('p1', 'ic2', []);
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(game.getEventBus().getHistory('cardRecast')).toHaveLength(2);
  });

  it('AC-1③ cardRecast emit 且载荷带 source/cardId/cardName', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    await game.useCard('p1', 'ic1', []);
    const recasts = game.getEventBus().getHistory('cardRecast');
    expect(recasts).toHaveLength(1);
    expect(recasts[0].data.source).toBe('p1');
    expect(recasts[0].data.cardId).toBe('ic1');
    expect(recasts[0].data.cardName).toBe('铁索连环');
  });
});

describe('F028 AC-2 官方序(置堆 → 然后摸牌)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('cardRecast 燃点弃牌堆已含主卡 + 事件序 recast < drawAfter', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const order: string[] = [];
    let discardHasCardAtRecast = false;
    game.getEventBus().on('cardRecast', () => {
      discardHasCardAtRecast = game.getDiscardPile().some((c) => c.id === 'ic1');
      order.push('recast');
    });
    game.getEventBus().on('drawAfter', () => order.push('draw'));
    await game.useCard('p1', 'ic1', []);
    // 「先置堆」:燃点时主卡已在弃牌堆
    expect(discardHasCardAtRecast).toBe(true);
    // 「然后摸一张」:重铸事件先于摸牌落账
    expect(order).toEqual(['recast', 'draw']);
    expect(game.getPlayer('p1')!.hand.length).toBe(1);
  });
});

describe('F028 AC-3 重铸≠弃置(claim#3 检测钉:误改 discardCards 通道即红)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('discardBefore/discardAfter 零 emit(官方「置入」非「弃置」,F026 note#2 同源)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    await game.useCard('p1', 'ic1', []);
    expect(game.getEventBus().getHistory('discardBefore')).toHaveLength(0);
    expect(game.getEventBus().getHistory('discardAfter')).toHaveLength(0);
  });
});

describe('F028 AC-4/5 使用面与门禁轴不回归', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('AC-4② 1 目标仍走 cardUsed+横置(使用路径回归钉)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', ['p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.isChained).toBe(true);
    expect(
      game
        .getEventBus()
        .getHistory('cardUsed')
        .some((e) => e.data.cardName === '铁索连环'),
    ).toBe(true);
  });

  it('AC-5② 3 目标仍拒(门禁上界不变,拒=牌不离手)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', ['p2', 'p3', 'p4']);
    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand.length).toBe(1);
  });
});

describe('F028 AC-6 AI 守卫(v1 裁定②:AI 不重铸)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('AC-6① 敌全横置(AI targets=[])时 AI 不出铁索', () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    // 无守卫时:findBestTargets=[] → canUseCard(铁索,[]) 本批放开 → AI 意外重铸
    // (ai.test.ts 闪电空目标门禁同款风险面,同构守卫)
    for (const p of game.getAlivePlayers()) {
      if (p.id !== 'p1') p.isChained = true;
    }
    const ai = new AIDecisionEngine(game);
    const action = ai.decidePlayPhase(game.getPlayer('p1')!);
    const playedCardId = action.type === 'playCard' ? action.cardId : null;
    expect(playedCardId).not.toBe('ic1');
  });

  it('AC-6② 有未横置敌人时 AI 正常横置(策略回归钉)', () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const ai = new AIDecisionEngine(game);
    const action = ai.decidePlayPhase(game.getPlayer('p1')!);
    expect(action.type).toBe('playCard');
    expect((action as { cardId?: string }).cardId).toBe('ic1');
  });
});

describe('F028 AC-7③ 文案面(v1 未实现尾注退役)', () => {
  it('cardText 铁索条目无「v1 未实现」残留且重铸文案在', () => {
    const text = CARD_DESCRIPTIONS['铁索连环'] ?? '';
    expect(text).not.toContain('v1 未实现');
    expect(text).toContain('重铸');
  });
});
