/**
 * F055 复审第二轮(review 000039 探针移植,spec §7.6)——reviewer 死于 429 前的
 * 未落盘发现,dev 接棒实证+修复。断言一律写「官方正确行为」。
 *
 * 四组缺陷:
 * - C1 决斗次序(P6/P6b):duelLoop 换位写在轮尾 → 问序 T,S,S,T(边界连问同一人);
 *   官方=目标开始轮流 T,S,T,S,杀数相同时目标先无杀 → 目标掉血。
 * - C2 F056 FAQ 例外(P5/P5c):官方「若同时用到当前装备的红色装备效果时,不可把
 *   这张装备牌当【杀】来使用或打出」——连弩已用杀后自身当第2杀/麒麟弓自身当杀
 *   打射程外目标应拒;对照 P5b(第1杀)/P5d(手牌素材+弓射程)允许。
 * - C3 R3 残余虚拟牌身份(P1/P2/P2b/P3/P7):虚拟牌进持久区(判定区)与 handler
 *   预虚拟化路径,出口应回归实体素材牌。
 * - 交互钉(P4):R2 asName relay × F056 equip 素材在决斗响应窗端到端(修 C1 后
 *   官方序 p2,p1,p2 + 目标掉血)。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType };
}

function pile(game: Game): Card[] {
  return game.getState().discardPile as Card[];
}

function clearHands(game: Game, hands: Record<string, Card[]> = {}): void {
  for (const p of game.getAlivePlayers()) {
    p.hand = hands[p.id] ?? [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
}

function seedJudge(game: Game, card: Card): void {
  (game.getState().cardPile as unknown as Card[]).push(card);
}

function mk(players: PlayerConfig[]): Game {
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function equip(game: Game, playerId: string, slot: string, card: Card): void {
  (game.getPlayer(playerId)!.equipment as Record<string, Card | undefined>)[slot] = card;
}

type DelayedMark = { skipPlay: boolean; skipDraw: boolean };

const ROSTER_DQ: PlayerConfig[] = [
  { id: 'p1', name: '大乔', heroId: 'daqiao', faction: 'qun' },
  { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
  { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
  { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
];

const ROSTER_GY: PlayerConfig[] = [
  { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
  { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
  { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
  { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
];

/** 桩 provider:slash 窗真名杀有则出;extra(prompt, player) 优先命中 */
function slashProvider(game: Game, extra?: (prompt: import('@sanguosha/shared').GamePrompt, playerId: string) => Record<string, unknown> | undefined, log?: string[]) {
  return {
    askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
      const types = (prompt.cardFilter?.types ?? []) as string[];
      if (types.includes('slash')) {
        log?.push(player.id);
        const hit = extra?.(prompt, player.id);
        if (hit) return { playerId: player.id, type: 'respondCard', ...hit } as never;
        const c = game.getPlayer(player.id)!.hand.find((x) => x.name === '杀');
        if (c) return { playerId: player.id, type: 'respondCard', card: c } as never;
      }
      return { playerId: player.id, type: 'none' } as never;
    },
  };
}

describe('C1 决斗次序(官方=目标开始轮流 T,S,T,S)', () => {
  it('P6 双方各恰一张真名杀——目标先无杀 → 目标掉血,来源不掉', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game, {
      p1: [makeCard('duel', '决斗', 'trick', 'immediate', 'spade', 9), makeCard('s1', '杀', 'basic', undefined, 'spade', 7)],
      p2: [makeCard('s2', '杀', 'basic', undefined, 'club', 8)],
    });
    const order: string[] = [];
    game.setResponseProvider(slashProvider(game, undefined, order));
    const hp1 = game.getPlayer('p1')!.hp;
    const hp2 = game.getPlayer('p2')!.hp;
    await game.useCard('p1', 'duel', ['p2']);
    expect(order).toEqual(['p2', 'p1', 'p2']); // 目标开始,轮流,不重复连问
    expect(game.getPlayer('p2')!.hp).toBe(hp2 - 1); // 官方:各出一张后轮到目标 → 目标无杀 → 目标掉血
    expect(game.getPlayer('p1')!.hp).toBe(hp1);
  });

  it('P6b 双方各恰三张杀(t=s=3)——目标掉血', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game, {
      p1: [makeCard('duel', '决斗', 'trick', 'immediate', 'spade', 9), makeCard('a1', '杀', 'basic'), makeCard('a2', '杀', 'basic'), makeCard('a3', '杀', 'basic')],
      p2: [makeCard('b1', '杀', 'basic'), makeCard('b2', '杀', 'basic'), makeCard('b3', '杀', 'basic')],
    });
    const order: string[] = [];
    game.setResponseProvider(slashProvider(game, undefined, order));
    const hp1 = game.getPlayer('p1')!.hp;
    const hp2 = game.getPlayer('p2')!.hp;
    await game.useCard('p1', 'duel', ['p2']);
    expect(order.slice(0, 7)).toEqual(['p2', 'p1', 'p2', 'p1', 'p2', 'p1', 'p2']); // 严格轮流
    expect(game.getPlayer('p2')!.hp).toBe(hp2 - 1);
    expect(game.getPlayer('p1')!.hp).toBe(hp1);
  });
});

describe('C2 F056 FAQ 例外(装备效果依赖不可转)', () => {
  it('P5 关羽已用过杀后,诸葛连弩(♦)自身当第二张杀——官方「同时用到装备效果不可转」应拒', async () => {
    const game = mk([
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '刘备', heroId: 'liubei', faction: 'shu' },
    ]);
    clearHands(game, { p1: [makeCard('s1', '杀', 'basic', undefined, 'spade', 7)] });
    const p1 = game.getPlayer('p1')!;
    const crossbow = makeCard('zl1', '诸葛连弩', 'equip', 'weapon', 'diamond', 1);
    equip(game, 'p1', 'weapon', crossbow);
    const first = await game.useCard('p1', 's1', ['p2']);
    expect(first.success).toBe(true); // 本回合第 1 张杀
    const second = await game.useCard('p1', 'zl1', ['p2'], { asName: '杀' });
    expect(second.success).toBe(false); // 官方 FAQ:同时用到连弩「无限杀」效果 → 不可把连弩当杀
    expect(p1.equipment.weapon?.id).toBe('zl1'); // 拒绝=素材不消耗
  });

  it('P5b 对照:未用过杀时连弩自身当第一张杀——官方允许(不依赖连弩效果)', async () => {
    const game = mk([
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '刘备', heroId: 'liubei', faction: 'shu' },
    ]);
    clearHands(game);
    const p1 = game.getPlayer('p1')!;
    equip(game, 'p1', 'weapon', makeCard('zl1', '诸葛连弩', 'equip', 'weapon', 'diamond', 1));
    const r = await game.useCard('p1', 'zl1', ['p2'], { asName: '杀' });
    expect(r.success).toBe(true);
    expect(p1.equipment.weapon).toBeUndefined(); // 允许=素材消耗
  });

  it('P5c 麒麟弓♥(射程5)自身当杀,打距离2目标——官方「同时用到攻击范围不可转」应拒', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game);
    const p1 = game.getPlayer('p1')!;
    equip(game, 'p1', 'weapon', { ...makeCard('q1', '麒麟弓', 'equip', 'weapon', 'heart', 5), range: 5 });
    const hp3 = game.getPlayer('p3')!.hp; // 5 人环 p1→p3 距离 2
    const far = await game.useCard('p1', 'q1', ['p3'], { asName: '杀' });
    expect(far.success).toBe(false);
    expect(game.getPlayer('p3')!.hp).toBe(hp3);
    expect(p1.equipment.weapon?.id).toBe('q1');
  });

  it('P5d 对照:同弓在手,用红桃手牌当杀打距离2目标——官方允许(弓只提供射程,不当素材)', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game, { p1: [makeCard('hs', '闪', 'basic', undefined, 'heart', 3)] });
    equip(game, 'p1', 'weapon', { ...makeCard('q1', '麒麟弓', 'equip', 'weapon', 'heart', 5), range: 5 });
    const ok = await game.useCard('p1', 'hs', ['p3'], { asName: '杀' });
    expect(ok.success).toBe(true);
    expect(game.getPlayer('p1')!.equipment.weapon?.name).toBe('麒麟弓'); // 弓不消耗
  });
});

describe('C3 R3 残余虚拟牌身份(持久区出口回归实体素材牌)', () => {
  it('P1 庞统连环(handler 预虚拟化):♣杀当铁索连环 → 弃堆应是实体「杀」', async () => {
    const game = mk([
      { id: 'p1', name: '庞统', heroId: 'pangtong', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    ]);
    clearHands(game, { p1: [makeCard('c1', '杀', 'basic', undefined, 'club', 7)] });
    const p1 = game.getPlayer('p1')!;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['c1'], targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const r = await resolver.resolve('lianhuan', game, p1, event);
    expect(r.executed).toBe(true);
    const e = pile(game).filter((c) => c.id === 'c1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀'); // 官方:实体牌置入弃牌堆,不会变成虚拟牌名
  });

  it('P2 国色→乐不思蜀 判定后入堆:弃堆应是实体「♦杀」非「乐不思蜀」', async () => {
    const game = mk(ROSTER_DQ);
    clearHands(game);
    const p1 = game.getPlayer('p1')!;
    const material = makeCard('d1', '杀', 'basic', undefined, 'diamond', 8);
    const virtual = game.authorizeTransform(p1, material, '乐不思蜀', 'hand')!;
    expect(virtual.name).toBe('乐不思蜀'); // 与 placeDelayedTrick 入判定区同对象形态
    p1.judgeCards = [virtual];
    seedJudge(game, makeCard('jc', '杀', 'basic', undefined, 'spade', 7)); // 非♥ → 乐命中

    const mark = await (game as unknown as { handleDelayedTricks(): Promise<DelayedMark> }).handleDelayedTricks();
    expect(mark.skipPlay).toBe(true);
    const e = pile(game).filter((c) => c.id === 'd1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });

  it('P2b 国色→乐不思蜀 判定阶段被无懈:弃堆应是实体「♦杀」', async () => {
    const game = mk(ROSTER_DQ);
    clearHands(game, { p2: [makeCard('wx', '无懈可击', 'trick', 'immediate', 'spade', 11)] });
    const p1 = game.getPlayer('p1')!;
    const material = makeCard('d1', '杀', 'basic', undefined, 'diamond', 8);
    p1.judgeCards = [game.authorizeTransform(p1, material, '乐不思蜀', 'hand')!];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p2' && (prompt.cardFilter?.types ?? []).includes('nullify')) {
          return { playerId: 'p2', type: 'respondCard', card: game.getPlayer('p2')!.hand[0] } as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    await (game as unknown as { handleDelayedTricks(): Promise<DelayedMark> }).handleDelayedTricks();
    expect(p1.judgeCards).toHaveLength(0);
    const e = pile(game).filter((c) => c.id === 'd1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });

  it('P3 顺手牵羊拿走国色虚拟乐:到手应是实体「♦杀」,不可当真乐再放大', async () => {
    const game = mk(ROSTER_DQ);
    clearHands(game, {
      p1: [
        makeCard('d1', '杀', 'basic', undefined, 'diamond', 8),
        makeCard('ss1', '顺手牵羊', 'trick', 'immediate', 'spade', 3),
      ],
    });
    // 第一步:大乔国色 ♦杀 → 乐置入 p2 判定区(真实 useCard 流)
    const g = await game.useCard('p1', 'd1', ['p2'], { asName: '乐不思蜀' });
    expect(g.success).toBe(true);
    expect(game.getPlayer('p2')!.judgeCards.map((c) => c.name)).toEqual(['乐不思蜀']);
    // 第二步:顺手牵羊拿判定区牌(V2-E 官方:判定区牌可拿)
    const r = await game.useCard('p1', 'ss1', ['p2']);
    expect(r.success).toBe(true);
    const gained = game.getPlayer('p1')!.hand.find((c) => c.id === 'd1');
    expect(gained?.name).toBe('杀'); // 官方:获得的是实体牌(那张♦杀)
    expect(gained?.type).toBe('basic'); // 非 delay 锦囊——放大面封死(修前到手=乐不思蜀
    // 名的 delay 牌,任何角色可当真乐再使用;大乔本人用国色再转化任意♦牌属合法操作,
    // 与本缺陷无关,初版误设的 reuse 断言勘正于此)
  });

  it('P7 同族:过河拆桥拆掉国色虚拟乐 → 弃堆应是实体「♦杀」', async () => {
    const game = mk(ROSTER_DQ);
    clearHands(game, {
      p1: [
        makeCard('d1', '杀', 'basic', undefined, 'diamond', 8),
        makeCard('gc1', '过河拆桥', 'trick', 'immediate', 'spade', 3),
      ],
    });
    const g = await game.useCard('p1', 'd1', ['p2'], { asName: '乐不思蜀' });
    expect(g.success).toBe(true);
    const r = await game.useCard('p1', 'gc1', ['p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.judgeCards).toHaveLength(0);
    const e = pile(game).filter((c) => c.id === 'd1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });
});

describe('交互钉:R2 relay × F056 equip 素材 × 决斗次序', () => {
  it('P4 决斗窗武圣红装(麒麟弓♥)当杀打出——官方序 p2,p1,p2,素材消耗+实体入堆+目标掉血', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game, { p1: [makeCard('dd1', '决斗', 'trick', 'immediate', 'spade', 9)], p2: [makeCard('s2', '杀', 'basic', undefined, 'spade', 7)] });
    const p1 = game.getPlayer('p1')!;
    const qilin = makeCard('q1', '麒麟弓', 'equip', 'weapon', 'heart', 5);
    equip(game, 'p1', 'weapon', qilin);
    const hp2 = game.getPlayer('p2')!.hp;
    const order: string[] = [];
    game.setResponseProvider(slashProvider(game, (prompt, pid) => (pid === 'p1' ? { card: qilin, asName: '杀' } : undefined), order));
    const r = await game.useCard('p1', 'dd1', ['p2']);
    expect(r.success).toBe(true);
    expect(order).toEqual(['p2', 'p1', 'p2']); // 官方轮流序(C1 修后)
    expect(game.getPlayer('p2')!.hp).toBe(hp2 - 1); // 曹操第二轮无杀 → 目标掉血
    expect(p1.equipment.weapon).toBeUndefined(); // R2 relay 消耗装备素材
    const e = pile(game).filter((c) => c.id === 'q1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('麒麟弓'); // 打出轴弃实体
  });
});
