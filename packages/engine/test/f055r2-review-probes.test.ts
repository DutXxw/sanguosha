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

// ============================================================================
// N-R2-1 修单批(reviewer 判定书 000065,探针 zz-review-probe-r2 / r2b 移植):
// ① C3 出口穷举不全——判定区 3 条代码路径 / 5 个可达口未读 materialCard(Q1-Q5),
//   修法=CardPile.discard/discardOne 入口单点 c.materialCard ?? c(弃牌堆恒实体,
//   按构造封闭全部入堆口)+ 行殇 seize 判定区牌出区归实体(Q3)。
// ② Q7 形态钉——手牌恰 1 张 + 方天画戟自身当杀双目标:旧 canUseCard
//   hasFangtian&&hand.length===1 会错放行,C2 卸槽模拟重验封死(空手牌会因别因
//   素绿=空转,手牌必须恰 1 张)。
// 断言一律写官方正确行为(规则集3.0 专题二:实体牌置入弃牌堆等区域不会变成虚拟牌名)。
// ============================================================================

/** 全放行桩 provider:所有窗应答 none(extra 按 prompt/pid 命中时优先) */
function noneProvider(
  extra?: (prompt: import('@sanguosha/shared').GamePrompt, pid: string) => Record<string, unknown> | undefined,
) {
  return {
    askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
      const hit = extra?.(prompt, player.id);
      return { playerId: player.id, type: 'none', ...(hit ?? {}) } as never;
    },
  };
}

/** 大乔国色授权轴构造「在区虚拟乐」(与 useCard asName 通道落判定区同对象形态) */
function virtualLe(game: Game, placerId: string, material: Card): Card {
  const v = game.authorizeTransform(game.getPlayer(placerId)!, material, '乐不思蜀', 'hand');
  expect(v?.name).toBe('乐不思蜀');
  return v!;
}

/** handler 技直调(界国色 Q1/Q1b:canTrigger→resolve,绕 useCard 出牌窗) */
async function useSkill(
  game: Game,
  playerId: string,
  skillId: string,
  payload: { targetIds?: string[]; cardIds?: string[] } = {},
): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const def = resolver.getSkill(skillId);
  if (!def) return { executed: false };
  const player = game.getPlayer(playerId)!;
  const event = {
    type: def.trigger?.split(':')[0] || 'phaseStart',
    data: { phase: 'play', ...payload },
    timestamp: Date.now(),
    cancelled: false,
  } as never;
  if (!resolver.canTrigger(skillId, event, playerId, game)) return { executed: false };
  return resolver.resolve(skillId, game, player, event);
}

async function mkWith(
  players: PlayerConfig[],
  provider?: ReturnType<typeof noneProvider>,
): Promise<Game> {
  const game = new Game({ players, mode: 'identity-5' });
  game.setResponseProvider(provider ?? noneProvider());
  await game.start();
  return game;
}

const ROSTER_JIE: PlayerConfig[] = [
  { id: 'p0', name: '界大乔', heroId: 'jiedaqiao', faction: 'wu' },
  { id: 'p1', name: '大乔', heroId: 'daqiao', faction: 'qun' },
  { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

const ROSTER_XS: PlayerConfig[] = [
  { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
  { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
  { id: 'p3', name: '大乔', heroId: 'daqiao', faction: 'qun' },
];

const ROSTER_PT: PlayerConfig[] = [
  { id: 'p0', name: '大乔', heroId: 'daqiao', faction: 'qun' },
  { id: 'p1', name: '庞统', heroId: 'pangtong', faction: 'shu' },
  { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
  { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
];

describe('N-R2-1 修单:判定区出口按构造封闭(reviewer zz-review-probe-r2 移植)', () => {
  it('Q1 界国色双弃分支移除国色虚拟乐:弃堆应是实体素材「♦杀」非「乐不思蜀」', async () => {
    const game = await mkWith(ROSTER_JIE);
    clearHands(game);
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p2.judgeCards = [virtualLe(game, 'p1', makeCard('m1', '杀', 'basic', undefined, 'diamond', 7))];
    p0.hand = [makeCard('d1', '杀', 'basic', undefined, 'diamond', 8)];
    expect(game.getCurrentPlayer()?.id).toBe('p0');

    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(true);
    expect(p2.judgeCards).toHaveLength(0);
    const e = pile(game).filter((c) => c.id === 'm1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });

  it('Q1b 对照:界国色双弃真名乐——弃堆「乐不思蜀」(存量行为零迁移)', async () => {
    const game = await mkWith(ROSTER_JIE);
    clearHands(game);
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p2.judgeCards = [makeCard('j1', '乐不思蜀', 'trick', 'delay', 'heart', 6)];
    p0.hand = [makeCard('d1', '杀', 'basic', undefined, 'diamond', 8)];

    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(true);
    const e = pile(game).filter((c) => c.id === 'j1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('乐不思蜀');
  });

  it('Q2 死亡清场(killPlayer):死者判定区虚拟乐入堆应是实体素材', async () => {
    const game = await mkWith(ROSTER_XS.slice(1));
    clearHands(game);
    const p2 = game.getPlayer('p2')!;
    p2.judgeCards = [virtualLe(game, 'p3', makeCard('d1', '杀', 'basic', undefined, 'diamond', 8))];

    await game.killPlayer('p2', 'p1');
    const e = pile(game).filter((c) => c.id === 'd1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });

  it('Q3 行殇确认:曹丕获得死者判定区虚拟乐——到手应是实体素材,不可当真乐再使用', async () => {
    const game = await mkWith(
      ROSTER_XS,
      noneProvider((prompt, pid) => {
        if (
          prompt.type === 'optionalConfirm' &&
          (prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang')
        ) {
          return { skillId: 'xingshang' };
        }
        return undefined;
      }),
    );
    clearHands(game);
    game.getPlayer('p1')!.identity = 'renegade' as never; // 无奖惩分支=纯净夺牌场景
    game.getPlayer('p1')!.judgeCards = [virtualLe(game, 'p3', makeCard('m1', '杀', 'basic', undefined, 'diamond', 8))];

    await game.killPlayer('p1', 'p0');
    const got = game.getPlayer('p0')!.hand.find((c) => c.id === 'm1');
    expect(got).toBeDefined();
    expect(got?.name).toBe('杀'); // 官方:行殇获得其区域里的牌=实体♦杀;到手「乐不思蜀」=放大面
    expect(pile(game).filter((c) => c.id === 'm1')).toHaveLength(0); // 被夺走,不在弃堆
  });

  it('Q4 行殇放弃:死者判定区虚拟乐入堆应是实体素材', async () => {
    const game = await mkWith(ROSTER_XS, noneProvider());
    clearHands(game);
    game.getPlayer('p1')!.judgeCards = [virtualLe(game, 'p3', makeCard('m1', '杀', 'basic', undefined, 'diamond', 8))];

    await game.killPlayer('p1', 'p0');
    const e = pile(game).filter((c) => c.id === 'm1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });

  it('Q5 涅槃(弃置区域里所有牌):判定区虚拟乐入堆应是实体素材', async () => {
    const game = await mkWith(
      ROSTER_PT,
      noneProvider((prompt, pid) => {
        if (pid === 'p1' && (prompt.skillOptions ?? []).some((s) => s.skillId === 'nirvana')) {
          return { skillId: 'nirvana' };
        }
        return undefined;
      }),
    );
    clearHands(game);
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [virtualLe(game, 'p0', makeCard('m1', '杀', 'basic', undefined, 'diamond', 8))];
    p1.hp = 1;

    await game.damage({ source: 'p2', target: 'p1', amount: 2, element: 'normal' });
    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(3);
    const e = pile(game).filter((c) => c.id === 'm1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('杀');
  });
});

describe('N-R2-1 随批:Q7 形态钉(reviewer zz-review-probe-r2b,C2 gate 封存量错放行)', () => {
  it('Q7 方天画戟(♦)自身当杀指定两名目标(手牌恰1张使画戟多目标条件在场)——转化杀非手牌,画戟效果不适用,应拒', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game, { p1: [makeCard('h9', '桃', 'basic', undefined, 'heart', 3)] }); // 手牌恰1张:hasFangtian&&hand.length===1 前置成立,单刀观测 gate
    const p1 = game.getPlayer('p1')!;
    equip(game, 'p1', 'weapon', makeCard('fq', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4));
    const r = await game.useCard('p1', 'fq', ['p2', 'p3'], { asName: '杀' });
    expect(r.success).toBe(false);
    expect(p1.equipment.weapon?.id).toBe('fq'); // 拒=零副作用,槽位原样
  });

  it('Q7b 对照:方天画戟自身当杀指定单目标(首杀)——官方允许(不依赖画戟效果)', async () => {
    const game = mk(ROSTER_GY);
    clearHands(game);
    const p1 = game.getPlayer('p1')!;
    equip(game, 'p1', 'weapon', makeCard('fq', '方天画戟', 'equip', 'weapon', 'diamond', 12, 4));
    const r = await game.useCard('p1', 'fq', ['p2'], { asName: '杀' });
    expect(r.success).toBe(true);
  });
});

// ============================================================================
// N-F057-1 修单批(reviewer 判定书 000066,探针 zz-review-probe-r3 移植):
// 青龙窗预门谓词与设计意图不等价——spec 写「有真杀或可转化为杀素材」,实现
// deriveTransformOptions(...).length>0 是轴级(只判「有杀转化轴的技能」,从不扫
// 素材)→「有技无材」死窗(Y2:关羽只剩♠无懈可击,窗照样开=真人干等/AI 空转)。
// 修法=预门素材级:手牌+装备区存在任一 authorizeTransform(player,card,'杀',zone)
// 授权成立的牌(授权单点同源)。断言=官方正确行为。
// ============================================================================
const ROSTER_QL: PlayerConfig[] = [
  { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
  { id: 'p2', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
  { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
  { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
];

const isQinglongPrompt = (prompt: import('@sanguosha/shared').GamePrompt): boolean =>
  prompt.type === 'respondCard' && (prompt.message ?? '').includes('青龙');
const isDodgePrompt = (prompt: import('@sanguosha/shared').GamePrompt): boolean =>
  prompt.type === 'respondCard' && (prompt.cardFilter?.types ?? []).includes('dodge');

function mkQinglong(
  onAsk?: (prompt: import('@sanguosha/shared').GamePrompt, pid: string) => Record<string, unknown> | undefined,
  log?: string[],
): Game {
  const game = new Game({ players: ROSTER_QL, mode: 'identity-5' });
  game.setResponseProvider({
    askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
      if (prompt.type === 'respondCard' && (prompt.message ?? '').includes('青龙')) log?.push(player.id);
      const hit = onAsk?.(prompt, player.id);
      return { playerId: player.id, type: 'none', ...(hit ?? {}) } as never;
    },
  });
  game.start();
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
  return game;
}

describe('N-F057-1 修单:青龙窗预门素材级(reviewer zz-review-probe-r3 移植)', () => {
  it('Y1 关羽手无真杀(只剩♥闪)——青龙窗开,武圣红闪当杀追杀:素材消耗+实体入堆+伤害落地', async () => {
    const log: string[] = [];
    const game = mkQinglong((prompt, pid) => {
      if (isQinglongPrompt(prompt) && pid === 'p1')
        return { type: 'respondCard', card: game.getPlayer('p1')!.hand.find((c) => c.id === 'h-shan')!, asName: '杀' };
      if (isDodgePrompt(prompt) && pid === 'p2') return { type: 'respondCard', card: game.getPlayer('p2')!.hand[0]! };
      return undefined;
    }, log);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic', undefined, 'spade', 7), makeCard('h-shan', '闪', 'basic', undefined, 'heart', 2)];
    p2.hand = [makeCard('d1', '闪', 'basic', undefined, 'club', 3)];
    equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    const hp = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log).toEqual(['p1']); // 窗恰开一次(旧码:手无真杀窗不开)
    expect(p1.hand.some((c) => c.id === 'h-shan')).toBe(false); // 追杀素材被消耗
    const e = pile(game).filter((c) => c.id === 'h-shan');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('闪'); // 实体入堆(打出轴原牌)
    expect(p2.hp).toBe(hp - 1); // 现实现=追杀后原杀伤害落地(auto-hit 形态;再闪面=结算偏差独立批)
  });

  it('Y2 预门负守卫(有技无材=死窗):关羽只剩♠无懈可击(不可转化)——窗不开,素材不误耗,目标免伤', async () => {
    const log: string[] = [];
    const game = mkQinglong((prompt, pid) => {
      if (isDodgePrompt(prompt) && pid === 'p2') return { type: 'respondCard', card: game.getPlayer('p2')!.hand[0]! };
      return undefined;
    }, log);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic', undefined, 'spade', 7), makeCard('wx', '无懈可击', 'trick', 'immediate', 'spade', 11)];
    p2.hand = [makeCard('d1', '闪', 'basic', undefined, 'club', 3)];
    equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    const hp = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log).toEqual([]); // 旧码红:预门轴级,「有武圣技」就开窗=有技无材死窗
    expect(p1.hand.some((c) => c.id === 'wx')).toBe(true); // 素材不误耗
    expect(p2.hp).toBe(hp); // 目标免伤
  });

  it('Y3 关羽手牌打空+装备区赤兔(♥):青龙窗开,红装当杀追杀——卸槽+实体入堆+伤害落地(F056×F057 交叉面)', async () => {
    const log: string[] = [];
    const game = mkQinglong((prompt, pid) => {
      if (isQinglongPrompt(prompt) && pid === 'p1')
        return { type: 'respondCard', card: makeCard('ct1', '赤兔', 'equip', 'horseMinus', 'heart', 5), asName: '杀' };
      if (isDodgePrompt(prompt) && pid === 'p2') return { type: 'respondCard', card: game.getPlayer('p2')!.hand[0]! };
      return undefined;
    }, log);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic', undefined, 'spade', 7)];
    p2.hand = [makeCard('d1', '闪', 'basic', undefined, 'club', 3)];
    equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    equip(game, 'p1', 'horseMinus', makeCard('ct1', '赤兔', 'equip', 'horseMinus', 'heart', 5));
    const hp = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log).toEqual(['p1']);
    expect(p1.equipment.horseMinus).toBeUndefined(); // 卸槽
    const e = pile(game).filter((c) => c.id === 'ct1');
    expect(e).toHaveLength(1);
    expect(e[0]?.name).toBe('赤兔'); // 实体入堆恰 1
    expect(p2.hp).toBe(hp - 1);
  });
});

// ============================================================================
// reviewer 探针 r4 移植(宪宪_review,三修单批复审判定 000081 nits 之 nit1)——
// N-R2-1 入口单点两个「硬需求」子面(已提交钉 Q1-Q5 未直接覆盖):
// - Z1 洗回牌堆:弃堆虚拟乐经 reshuffleDiscard 并回牌堆后,摸到的应是实体(非「乐不思蜀」)。
// - Z3 放大面端到端:行殇确认到手的是实体 → 不可当真乐再使用(useCard asName 通道应拒)。
// 断言与 reviewer 原件(探针树 sg-probe-f055-r3/zz-review-probe-r4)逐位相同;
// 突变归因她已亲验:仅回退 CardPile 入口→恰 Z1 红 / 仅回退行殇→恰 Z3 红。
// 断言一律写「官方正确行为」(规则集3.0 专题二:实体牌置入弃牌堆等区域不会变成虚拟牌名;
// 爱奇艺 OL FAQ《游戏FAQ集合·吴国武将》一手:「大乔用作【乐不思蜀】的方块花色的牌,
// 如果被【顺手牵羊】得到,是否也可以当作【乐不思蜀】使用?——不能。按照原来的牌使用」)。
// ============================================================================

type PileInternals = {
  drawPileSize(): number;
  discardPileSize(): number;
  removeTop(count: number): Card[];
};

describe('N-R2-1 硬需求子面:洗回/放大面端到端(reviewer zz-review-probe-r4 移植)', () => {
  it('Z1 洗回牌堆:死亡清场入堆的虚拟乐实体 → 牌堆抽空洗回 → 摸到的应是实体「杀」非「乐不思蜀」', async () => {
    const game = await mkWith(ROSTER_XS.slice(1));
    clearHands(game);
    const p2 = game.getPlayer('p2')!;
    p2.judgeCards = [virtualLe(game, 'p3', makeCard('d1', '杀', 'basic', undefined, 'diamond', 8))];

    await game.killPlayer('p2', 'p1');
    expect(pile(game).filter((c) => c.id === 'd1')).toHaveLength(1);
    expect(pile(game).every((c) => c.materialCard === undefined)).toBe(true); // 弃堆恒实体

    // 抽空牌堆,迫使下一次摸牌走 reshuffleDiscard
    const cp = (game as unknown as { cardPile: PileInternals }).cardPile;
    cp.removeTop(cp.drawPileSize());
    expect(cp.drawPileSize()).toBe(0);
    expect(cp.discardPileSize()).toBeGreaterThan(0);

    const p1 = game.getPlayer('p1')!;
    const before = p1.hand.length;
    game.drawCards('p1', 1);
    expect(p1.hand.length).toBe(before + 1);
    const drawn = p1.hand.find((c) => c.id === 'd1');
    expect(drawn).toBeDefined(); // 弃堆仅此一张 → 洗回后必摸到
    expect(drawn?.name).toBe('杀'); // 官方:回归牌堆的是实体♦杀
    expect(drawn?.type).toBe('basic');
    expect(drawn?.subType).not.toBe('delay');
  });

  it('Z3 放大面端到端:行殇确认到手的实体 → 曹丕(无国色)不可把它当真乐再使用', async () => {
    const game = await mkWith(
      ROSTER_XS,
      noneProvider((prompt, pid) => {
        if (
          pid === 'p0' &&
          prompt.type === 'optionalConfirm' &&
          (prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang')
        ) {
          return { skillId: 'xingshang' };
        }
        return undefined;
      }),
    );
    clearHands(game);
    game.getPlayer('p1')!.identity = 'renegade' as never; // 无奖惩分支=纯净夺牌场景
    game.getPlayer('p1')!.judgeCards = [virtualLe(game, 'p3', makeCard('m1', '杀', 'basic', undefined, 'diamond', 8))];

    await game.killPlayer('p1', 'p0');
    const p0 = game.getPlayer('p0')!;
    const got = p0.hand.find((c) => c.id === 'm1');
    expect(got?.name).toBe('杀');

    // 放大面:到手若仍是虚拟乐,任何角色都能当真乐再使用(置入他人判定区)
    const reuse = await game.useCard('p0', 'm1', ['p2'], { asName: '乐不思蜀' });
    expect(reuse.success).toBe(false); // 曹丕无转化技 → 授权不成立
    expect(game.getPlayer('p2')!.judgeCards).toHaveLength(0);
    expect(p0.hand.some((c) => c.id === 'm1')).toBe(true); // 拒=素材不动
  });
});
