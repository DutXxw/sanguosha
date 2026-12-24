// F039 批5b-1:国色(大乔)——「你可以将一张方片牌当【乐不思蜀】使用」
// spec: docs/features/F039-flip-consumer-heroes.md 批5b(operator 000475 一手贴文,国色=方片牌定案)
// 实现面:奇袭(F032 批3 active transform)同构复刻 + suit 轴三处同源
// (authorizeTransform 授权单点 / deriveTransformOptions 响应窗下行 / deriveSkillTransformAxes 声明通道)
// + client 两处镜像(activeTransformOptionOf / transformOptionOf)。
// 关键判读:转化虚拟牌经 resolve() asName 分支进 routeResolve(name='乐不思蜀')→
// placeDelayedTrick + isKeeper 收口=零新管线(本文件 AC-3 是该链路的端到端钉)。
// 纪律:手牌开局全量钉(随机牌堆可能发真乐不思蜀/装备污染判定,f039-jiewei 首版红相同源教训);
// once 监听先于触发; authorizeTransform 为 F032 批3 public 权威单点,直接调用合法。
import { describe, it, expect, beforeEach } from 'vitest';
import {
  Game,
  STANDARD_HEROES,
  getHeroById,
  deriveHeroTransformAxes,
  deriveSkillTransformAxes,
} from '../src/index.js';
import type { Card, GamePrompt, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'],
  number = 1,
  subType?: Card['subType'],
): Card {
  return { id, name, suit, number, type, subType };
}

const noneProvider = {
  askForResponse: async (prompt: GamePrompt) => ({ playerId: prompt.playerId ?? '', type: 'none' as const }),
};

async function makeGame(): Promise<{ game: Game }> {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '大乔方', heroId: 'daqiao', faction: 'wu' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: '1v1' });
  game.setResponseProvider(noneProvider);
  await game.start();
  // 手牌开局全量钉(确定性纪律):清随机发牌,按用例现配
  game.getPlayer('p0')!.hand = [];
  game.getPlayer('p1')!.hand = [];
  return { game };
}

describe('F039 批5b-1 AC-1:大乔入池+国色声明形态', () => {
  it('daqiao:吴/3血/女/国色(奇袭同构 active transform 声明,无 interaction 字段)', () => {
    const hero = getHeroById('daqiao');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('大乔');
    expect(hero!.faction).toBe('wu');
    expect(hero!.maxHp).toBe(3);
    expect(hero!.gender).toBe('female');
    expect(hero!.skills).toHaveLength(2); // 流离批5b-2 入池后双技
    const guose = hero!.skills[0];
    expect(guose.id).toBe('guose');
    expect(guose.name).toBe('国色');
    expect(guose.interaction).toBeUndefined(); // 全池装配单分诊护栏共存面
    const effect = guose.effect?.[0] as Record<string, unknown> | undefined;
    expect(effect?.type).toBe('playAs');
    expect(effect?.cardName).toBe('乐不思蜀');
    expect(effect?.asNames).toEqual(['乐不思蜀']);
    const cost = guose.cost?.[0] as Record<string, unknown> | undefined;
    expect(cost?.type).toBe('playCard');
    expect(cost?.filter).toEqual({ suit: 'diamond' }); // operator 贴文定案=方片牌(压过摘要级「红色牌」)
  });

  it('护栏:标准池 26→27 转正(F039 批5c 曹丕入池)', () => {
    expect(STANDARD_HEROES.length).toBe(33); // F064 界司马懿入池 32→33
    expect(new Set(STANDARD_HEROES.map((h) => h.id)).size).toBe(33); // F064 界司马懿入池 32→33
  });
});

describe('F039 批5b-1 AC-2:授权单点 suit 轴(authorizeTransform)', () => {
  it('方片素材授权成立→虚拟牌(name=乐不思蜀,type=trick,suit 继承素材);非方片拒绝', async () => {
    const { game } = await makeGame();
    const p0 = game.getPlayer('p0')!;
    const diamond = makeCard('d1', '杀', 'basic', 'diamond', 6);
    const heart = makeCard('h1', '杀', 'basic', 'heart', 6);
    const spade = makeCard('s1', '杀', 'basic', 'spade', 6);
    const club = makeCard('c1', '杀', 'basic', 'club', 6);
    const ok = game.authorizeTransform(p0, diamond, '乐不思蜀');
    expect(ok).toBeDefined();
    expect(ok!.name).toBe('乐不思蜀');
    expect(ok!.type).toBe('trick');
    expect(ok!.suit).toBe('diamond'); // C5 虚拟牌语义:suit 继承素材
    expect(game.authorizeTransform(p0, heart, '乐不思蜀')).toBeUndefined();
    expect(game.authorizeTransform(p0, spade, '乐不思蜀')).toBeUndefined();
    expect(game.authorizeTransform(p0, club, '乐不思蜀')).toBeUndefined();
  });

  it('奇袭 color 轴不回退(改轴零回归护栏:color 与 suit 双轴并存)', async () => {
    const { game } = await makeGame();
    game.getPlayer('p0')!.heroId = 'ganning';
    const p0 = game.getPlayer('p0')!;
    const spade = makeCard('s1', '闪', 'basic', 'spade', 2);
    const heart = makeCard('h1', '闪', 'basic', 'heart', 2);
    expect(game.authorizeTransform(p0, spade, '过河拆桥')).toBeDefined();
    expect(game.authorizeTransform(p0, heart, '过河拆桥')).toBeUndefined();
  });
});

describe('F039 批5b-1 AC-3:转化乐端到端(routeResolve→placeDelayedTrick 零新管线钉)', () => {
  it('方片杀当乐不思蜀使用:置入目标判定区,素材离手不入弃堆(keeper 收口)', async () => {
    const { game } = await makeGame();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const diamond = makeCard('d1', '杀', 'basic', 'diamond', 6);
    p0.hand = [diamond];
    const r = await game.useCard('p0', 'd1', ['p1'], { asName: '乐不思蜀' });
    expect(r.success).toBe(true);
    expect(p1.judgeCards).toHaveLength(1);
    expect(p1.judgeCards[0].name).toBe('乐不思蜀');
    expect(p1.judgeCards[0].id).toBe('d1'); // 虚拟牌继承素材 id
    expect(p0.hand).toHaveLength(0); // 素材离手
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'd1')).toBe(false); // keeper:延时锦囊不消耗入堆
  });
});

describe('F039 批5b-1 AC-4/5/6:目标与素材合法性(canUseCard 单点复用)', () => {
  it('同名门:目标判定区已有乐不思蜀→拒绝(与真乐同判)', async () => {
    const { game } = await makeGame();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('pre_le', '乐不思蜀', 'trick', 'spade', 6, 'delay')];
    const diamond = makeCard('d1', '杀', 'basic', 'diamond', 6);
    p0.hand = [diamond];
    const r = await game.useCard('p0', 'd1', ['p1'], { asName: '乐不思蜀' });
    expect(r.success).toBe(false);
    expect(p1.judgeCards).toHaveLength(1); // 无副作用
    expect(p0.hand).toHaveLength(1); // 素材未消耗
  });

  it('自指门:目标含自己→拒绝(SELF_TARGET_FORBIDDEN 单点覆盖转化面)', async () => {
    const { game } = await makeGame();
    const p0 = game.getPlayer('p0')!;
    const diamond = makeCard('d1', '杀', 'basic', 'diamond', 6);
    p0.hand = [diamond];
    const r = await game.useCard('p0', 'd1', ['p0'], { asName: '乐不思蜀' });
    expect(r.success).toBe(false);
  });

  it('非方片素材走 asName 出牌→拒绝(授权单点 fail-closed)', async () => {
    const { game } = await makeGame();
    const p0 = game.getPlayer('p0')!;
    const spade = makeCard('s1', '杀', 'basic', 'spade', 6);
    p0.hand = [spade];
    const r = await game.useCard('p0', 's1', ['p1'], { asName: '乐不思蜀' });
    expect(r.success).toBe(false);
    expect(p0.hand).toHaveLength(1);
  });
});

describe('F039 批5b-1 AC-7:声明通道 suit 轴下发(三处同源)', () => {
  it('deriveSkillTransformAxes/deriveHeroTransformAxes:suit 随轴下发;color 轴技零污染不挂', () => {
    const guoseAxes = deriveSkillTransformAxes(getHeroById('daqiao')!.skills[0]);
    expect(guoseAxes).toHaveLength(1);
    expect(guoseAxes[0].asName).toBe('乐不思蜀');
    expect(guoseAxes[0].suit).toBe('diamond');

    const qixiAxes = deriveSkillTransformAxes(getHeroById('ganning')!.skills[0]);
    expect(qixiAxes[0].color).toBe('black');
    expect(qixiAxes[0].suit).toBeUndefined(); // 零污染:缺省不挂字段(批2a 误导 affordance 教训)

    const heroAxes = deriveHeroTransformAxes('daqiao');
    expect(heroAxes.some((a) => a.asName === '乐不思蜀' && a.suit === 'diamond')).toBe(true);
  });
});
