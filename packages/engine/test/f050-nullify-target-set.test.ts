// F050 批1 绿相——target-set 语义决策核矩阵 + 受影响集 helper 直钉 + B 轴回落
// scope: docs/features/F050-nullify-target-set.md(spec v1,co-creator 000264 委托落码)
// 红相(f050-nullify-target-set-red.test.ts)钉引擎真流翻转(红→绿);本组钉:
//   AC-1 策略纯函数矩阵:harmful 极性(自保/护友/全敌不出)+ beneficial 极性
//        (全敌反/含己不反)+ 五谷恒不反公式钉 + 集缺失保守回落对照 + 极性表
//        结构钉(键集与分类表 multiTarget 全等,防扩卡漂移)+ spy 清场期轴
//   AC-2 helper 纯函数直钉:藤甲排除/桃园 wounded 门禁/五谷全员/表外 undefined
//   AC-5 B 轴回落真流钉:借刀缺被杀者形态回落既有行为(target 轴 targets[0],
//        引擎零效果,无懈不烧)
//   AC-6 三通道接线对称:affectedPlayerIds 下发窗三 provider 同裁决
//        (F049 同源架构继承)+ 策略 counter 分支不消费集合(零扰钉)
import { describe, it, expect } from 'vitest';
import { shouldNullify, NULLIFY_TRICK_CLASS, MULTI_TARGET_POLARITY } from '../src/ai/NullifyStrategy.js';
import { computeNullifyAffectedSet } from '../src/effects/CardEffectResolver.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { Game } from '../src/index.js';
import type { Card, GamePrompt, NullifyCtx, Player } from '../src/core/types.js';
import type { PlayerConfig } from '../src/core/types.js';

const mk = (id: string, identity: Player['identity'], over?: Partial<Player>): Player => ({
  id,
  name: id,
  heroId: 'liubei',
  faction: 'shu',
  identity,
  hp: 4,
  maxHp: 4,
  hand: [],
  equipment: {},
  judgeCards: [],
  isDead: false,
  isChained: false,
  isTurnedOver: false,
  ...over,
});

// identity-5 全座(不洗牌 seat0=lord;p0=lord/p1=loyalist/p2=p3=rebel/p4=spy)
const ALL = [mk('p0', 'lord'), mk('p1', 'loyalist'), mk('p2', 'rebel'), mk('p3', 'rebel'), mk('p4', 'spy')];
const othersOf = (id: string) => ALL.filter((p) => p.id !== id);

const mtCtx = (
  trickName: string,
  sourcePlayerId: string,
  targetPlayerId: string,
  affectedPlayerIds: string[],
): NullifyCtx => ({ layer: 'root', trickName, sourcePlayerId, targetPlayerId, affectedPlayerIds });

describe('F050 AC-1:target-set 决策核纯函数矩阵', () => {
  it('harmful 极性三轴:自保/护友/全敌不出(南蛮形态)', () => {
    const lord = mk('p0', 'lord');
    const loyalist = mk('p1', 'loyalist');
    const rebel = mk('p2', 'rebel');
    // a. 自保:集含 responder(lord 在敌方南蛮受影响集)→ 出
    expect(shouldNullify(lord, mtCtx('南蛮入侵', 'p2', 'p2', ['p0', 'p1', 'p2', 'p3']), othersOf('p0'))).toBe(true);
    // b. 护友:集含己方(loyalist)不含自己 → 出(卡级窗抵消护全场己方)
    expect(shouldNullify(loyalist, mtCtx('万箭齐发', 'p2', 'p2', ['p0', 'p2', 'p3']), othersOf('p1'))).toBe(true);
    // c. 全敌:集只含敌方(rebel+spy)→ 不出(敌互殴/敌挨打不浪费)
    expect(shouldNullify(loyalist, mtCtx('南蛮入侵', 'p0', 'p0', ['p2', 'p3', 'p4']), othersOf('p1'))).toBe(false);
  });

  it('beneficial 极性两轴:全敌反/含己不反(桃园/五谷形态)', () => {
    const lord = mk('p0', 'lord');
    const loyalist = mk('p1', 'loyalist');
    // a. 全敌:敌桃园集只含敌方受伤者 → 反(deny 全敌收益)
    expect(shouldNullify(loyalist, mtCtx('桃园结义', 'p2', 'p2', ['p2', 'p3']), othersOf('p1'))).toBe(true);
    // b. 含己:敌桃园集含任一己方(受伤 loyalist)→ 不反(anti-self-harm,
    //    卡级窗连己方回血一起 deny,F049 守卫语义在集表达延续)
    expect(shouldNullify(loyalist, mtCtx('桃园结义', 'p2', 'p2', ['p1', 'p2']), othersOf('p1'))).toBe(false);
    // c. 五谷恒不反公式钉:set=存活全员恒含 responder → beneficial 恒 !hasFriendly
    //    =false(卡级窗下反=净自损,spec OQ2 记档)
    expect(shouldNullify(lord, mtCtx('五谷丰登', 'p2', 'p2', ['p0', 'p1', 'p2', 'p3', 'p4']), othersOf('p0'))).toBe(false);
  });

  it('集缺失保守回落 none(两极性,F049 旧钉保持绿的结构依据)', () => {
    const lord = mk('p0', 'lord');
    // 同上下文,affectedPlayerIds 缺失 → none(同 nullifyCtx 缺失纪律)
    const noSet: NullifyCtx = { layer: 'root', trickName: '南蛮入侵', sourcePlayerId: 'p2', targetPlayerId: 'p2' };
    expect(shouldNullify(lord, noSet, othersOf('p0'))).toBe(false);
    const noSetB: NullifyCtx = { layer: 'root', trickName: '桃园结义', sourcePlayerId: 'p2', targetPlayerId: 'p2' };
    expect(shouldNullify(lord, noSetB, othersOf('p0'))).toBe(false);
  });

  it('空集两极性 → none(P2 销账修单:零效果面不浪费无懈)', () => {
    // 空 affectedPlayerIds=[](非缺失)两形态:harmful=全场藤甲(南蛮无可伤)/
    // beneficial=无人受伤(桃园零效果)。修前 beneficial 空集落 !hasFriendly=true
    // → AI 烧无懈反一张零效果桃园(reviewer 空集边界探针实证,AI-vs-AI 可达:
    // 桃园 canUseCard 恒真+AI 打桃园无受伤门禁);修后 ? .length 守卫两极性均 none。
    const lord = mk('p0', 'lord');
    expect(shouldNullify(lord, mtCtx('南蛮入侵', 'p2', 'p2', []), othersOf('p0'))).toBe(false);
    expect(shouldNullify(lord, mtCtx('桃园结义', 'p2', 'p2', []), othersOf('p0'))).toBe(false);
  });

  it('极性表结构钉:键集与分类表 multiTarget 类全等(扩卡同步纪律)', () => {
    const classMt = Object.entries(NULLIFY_TRICK_CLASS)
      .filter(([, c]) => c === 'multiTarget')
      .map(([n]) => n)
      .sort();
    expect(Object.keys(MULTI_TARGET_POLARITY).sort()).toEqual(classMt);
    expect(classMt).toEqual(['万箭齐发', '五谷丰登', '南蛮入侵', '桃园结义']);
  });

  it('spy 清场期轴(relation 单源动态,继承 F049)', () => {
    const spy = mk('p4', 'spy');
    const lord = mk('p0', 'lord');
    const rebel = mk('p2', 'rebel');
    // a. 自保:敌方南蛮集含 spy → 出(清场期 spy 仍护命)
    expect(shouldNullify(spy, mtCtx('南蛮入侵', 'p0', 'p0', ['p2', 'p3', 'p4']), [lord, mk('p1', 'loyalist'), rebel])).toBe(true);
    // b. 敌群体收益反制:敌桃园集全敌(不含 spy,spy 满血)→ 反
    expect(shouldNullify(spy, mtCtx('桃园结义', 'p0', 'p0', ['p1', 'p2']), [lord, mk('p1', 'loyalist'), rebel])).toBe(true);
  });

  it('counter 层不消费集合(集透传零扰,继承 F049 精度裁定)', () => {
    const lord = mk('p0', 'lord');
    const rebel = mk('p2', 'rebel');
    // 己方 counter(loyalist 抵消)→ none,即使 affectedPlayerIds 在 ctx 上
    const ctx: NullifyCtx = {
      layer: 'counter',
      trickName: '南蛮入侵',
      sourcePlayerId: 'p2',
      targetPlayerId: 'p2',
      affectedPlayerIds: ['p0', 'p1', 'p2', 'p3'],
      counterPlayerId: 'p1',
    };
    expect(shouldNullify(lord, ctx, [mk('p1', 'loyalist'), rebel, mk('p3', 'rebel')])).toBe(false);
  });
});

describe('F050 AC-2:computeNullifyAffectedSet 纯函数直钉', () => {
  const vineArmor: Card = { id: 'vjia', name: '藤甲', suit: 'club', number: 2, type: 'equip', subType: 'armor' };
  const alive = () => [
    mk('p0', 'lord'),
    mk('p1', 'loyalist'),
    mk('p2', 'rebel', { equipment: { armor: vineArmor } }),
    mk('p3', 'rebel', { hp: 3, maxHp: 4 }),
  ];

  it('南蛮入侵:存活 − source − 藤甲佩戴者', () => {
    // p2 佩藤甲 → 排除;p0 是 source → 排除;剩 p1/p3
    expect(computeNullifyAffectedSet('南蛮入侵', 'p0', alive())).toEqual(['p1', 'p3']);
  });

  it('万箭齐发:同构藤甲排除轴', () => {
    expect(computeNullifyAffectedSet('万箭齐发', 'p3', alive())).toEqual(['p0', 'p1']);
  });

  it('桃园结义:存活 ∩ hp<maxHp(满血者不入集)', () => {
    // p3 受伤(hp3<4)入集;其余满血不入(p0/p1/p2 全 4/4)
    expect(computeNullifyAffectedSet('桃园结义', 'p0', alive())).toEqual(['p3']);
  });

  it('五谷丰登:存活全员含 source', () => {
    expect(computeNullifyAffectedSet('五谷丰登', 'p1', alive())).toEqual(['p0', 'p1', 'p2', 'p3']);
  });

  it('表外/单目标牌 undefined(不下发,策略走 target 轴)', () => {
    expect(computeNullifyAffectedSet('杀', 'p0', alive())).toBeUndefined();
    expect(computeNullifyAffectedSet('决斗', 'p0', alive())).toBeUndefined();
    expect(computeNullifyAffectedSet('虚构锦囊', 'p0', alive())).toBeUndefined();
  });
});

describe('F050 AC-6:三通道接线对称(affectedPlayerIds 下发窗)', () => {
  function fixture() {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = {
      getAlivePlayers: () => players.map((p, i) => mk(p.id, ['lord', 'loyalist', 'rebel', 'rebel', 'spy'][i])),
      getCardEffectResolver: () => ({}),
    } as unknown as import('../src/core/types.js').Game;
    return game;
  }

  const cardOf = (id: string, name: string): Card => ({ id, name, suit: 'heart', number: 1, type: 'trick' });
  const hitPrompt = (overrides?: Partial<GamePrompt>): GamePrompt => ({
    type: 'respondCard',
    message: 'test',
    cardFilter: { types: ['nullify'] },
    // 敌方南蛮,p0(lord)在受影响集=自保 → 应出
    nullifyCtx: mtCtx('南蛮入侵', 'p2', 'p2', ['p0', 'p1', 'p2', 'p3']),
    ...overrides,
  } as GamePrompt);

  it('三通道同输入同裁决:受害自保窗齐出首张真无懈', async () => {
    const game = fixture();
    const player = mk('p0', 'lord');
    const wx1 = cardOf('wx1', '无懈可击');
    const wx2 = cardOf('wx2', '无懈可击');
    player.hand = [cardOf('other', '杀'), wx1, wx2]; // 「首张」确定性:取 wx1
    for (const provider of [new AIResponseProvider(), new OfflineAIProvider(game), new AutoResponseProvider()]) {
      const r = await provider.askForResponse(hitPrompt(), player, game);
      expect(r.type).toBe('nullify');
      expect(r.card?.id).toBe('wx1');
    }
  });

  it('beneficial 含己窗三通道齐 none(anti-self-harm 全通道生效)', async () => {
    const game = fixture();
    const player = mk('p1', 'loyalist');
    player.hand = [cardOf('wx1', '无懈可击')];
    const prompt = hitPrompt({
      nullifyCtx: mtCtx('桃园结义', 'p2', 'p2', ['p1', 'p2']), // 集含己方 p1
      } as Partial<GamePrompt>);
    for (const provider of [new AIResponseProvider(), new OfflineAIProvider(game), new AutoResponseProvider()]) {
      const r = await provider.askForResponse(prompt, player, game);
      expect(r.type).toBe('none');
      expect(player.hand.some((c) => c.id === 'wx1')).toBe(true); // 不误消耗
    }
  });
});

describe('F050 AC-5:B 轴回落真流钉(缺被杀者形态同修前)', () => {
  // 定性注(复审知悉①落档):本钉为回归守卫——借刀 canUseCard 要求恰双目标
  // (CardEffectResolver canUseCard 借刀 case `targets.length !== 2 → false` L552),
  // 真实 useCard 流无单目标形态,
  // 「target 轴回落 targets[0]」分支本身不可达;断言(无懈留存+武器不动)在
  // canUseCard 前置拒卡路径下恒成立,守未来 resolveBorrowSword 形状漂移。
  const PLAYERS: PlayerConfig[] = [
    { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
    { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
    { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
  ];
  const makeCard = (
    id: string, name: string, type: Card['type'], subType?: string,
    suit: Card['suit'] = 'spade', number = 1,
  ): Card => ({ id, name, suit, number, type, subType });

  it('借刀 targets 仅持械者 → target 轴回落 targets[0],己方 AI 不烧无懈,引擎零效果', async () => {
    const game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const jd = makeCard('jd_f1', '借刀杀人', 'trick', 'immediate');
    const wx = makeCard('wx_f1', '无懈可击', 'trick', 'immediate');
    const wp = makeCard('wp_f1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = [];
    p1.hand = [wx];
    p2.equipment.weapon = wp;
    game.setResponseProvider(new OfflineAIProvider(game));

    // 缺被杀者(targets 仅 [p2]):窗 targetPlayerId=targets[1]?.id ?? targets[0]=p2
    // → harmful-on-enemy(p1 视角)→ 不反;resolveBorrowSword 缺 victim 零效果
    await game.useCard('p0', 'jd_f1', ['p2']);

    expect(p1.hand.some((c) => c.id === 'wx_f1')).toBe(true); // 无懈留存不烧
    expect(p2.equipment.weapon?.id).toBe('wp_f1'); // 武器不动=零效果实证
  });
});
