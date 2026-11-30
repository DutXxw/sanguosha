// F049 批1 绿相——决策核纯函数矩阵 + 三通道一致性(spec v1.1 AC-1/2/3/5)
// 红相(f049-nullify-red.test.ts)钉引擎真流行为(红→绿);本组钉决策核自身
// 语义面(实现随批落地,新模块直接覆盖):
//   AC-1 决策核阵营矩阵:identity-5 五轴 + KOF 轴 + spy 清场期轴 + AOE 修单两钉
//        (anti-self-harm 守卫 / v1 miss 守卫——P1 修单 reviewer 终审兑现)
//   AC-2 反无懈层:counter 敌方→出 / counter 己方→none / counter 轴缺失保守 none
//   AC-3 三通道接线对称:同 prompt 三 provider 同裁决;nullifyCtx 缺失保守 none 回落钉
//   AC-5 转化轴不烧:仅持转化素材无真无懈 → none(守卫钉)
import { describe, it, expect } from 'vitest';
import { shouldNullify, NULLIFY_TRICK_CLASS } from '../src/ai/NullifyStrategy.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import type { Card, Game, GamePrompt, NullifyCtx, Player } from '../src/core/types.js';

const mk = (id: string, identity: Player['identity']): Player => ({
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
});

const cardOf = (id: string, name: string): Card => ({ id, name, suit: 'heart', number: 1, type: 'trick' });

const rootCtx = (trickName: string, sourcePlayerId: string, targetPlayerId: string): NullifyCtx => ({
  layer: 'root',
  trickName,
  sourcePlayerId,
  targetPlayerId,
});

// identity-5 全座(不洗牌 seat0=lord;p0=lord/p1=loyalist/p2=p3=rebel/p4=spy)
const ALL = [mk('p0', 'lord'), mk('p1', 'loyalist'), mk('p2', 'rebel'), mk('p3', 'rebel'), mk('p4', 'spy')];
const othersOf = (id: string) => ALL.filter((p) => p.id !== id);

describe('F049 AC-1:决策核纯函数阵营矩阵', () => {
  it('identity-5 五轴', () => {
    const lord = mk('p0', 'lord');
    const loyalist = mk('p1', 'loyalist');
    const rebel = mk('p2', 'rebel');
    // a. 护己方延时锦囊(harmful-on-己方)
    expect(shouldNullify(lord, rootCtx('乐不思蜀', 'p2', 'p1'), [loyalist, rebel, mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(true);
    // b. 护己方决斗(harmful 单目标)
    expect(shouldNullify(loyalist, rootCtx('决斗', 'p2', 'p0'), [mk('p0', 'lord'), rebel, mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(true);
    // c. 拒己方收益锦囊(beneficial-on-己方=不浪费)
    expect(shouldNullify(rebel, rootCtx('无中生有', 'p2', 'p2'), [mk('p0', 'lord'), loyalist, mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(false);
    // d. harmful-on-enemy 不浪费(lord 打 loyalist——rebel 视角两者皆敌,敌打敌不护)
    expect(shouldNullify(rebel, rootCtx('乐不思蜀', 'p0', 'p1'), [mk('p0', 'lord'), loyalist, mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(false);
    // e. neutral 恒 none
    expect(shouldNullify(lord, rootCtx('铁索连环', 'p2', 'p2'), [loyalist, rebel, mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(false);
  });

  it('KOF/1v1 轴(两方对抗 lord/rebel 互敌)', () => {
    const lord = mk('p0', 'lord');
    const rebel = mk('p1', 'rebel');
    // f. 敌收益必反(敌方无中生有,beneficial-on-敌方 source 退化语义)
    expect(shouldNullify(rebel, rootCtx('无中生有', 'p0', 'p0'), [lord])).toBe(true);
    // g. 自保延时(敌方挂自己乐不思蜀)
    expect(shouldNullify(lord, rootCtx('乐不思蜀', 'p1', 'p0'), [rebel])).toBe(true);
  });

  it('spy 清场期轴(relation 单源翻转)', () => {
    const spy = mk('p4', 'spy');
    const lord = mk('p0', 'lord');
    const rebel = mk('p2', 'rebel');
    const others = [lord, mk('p1', 'loyalist'), rebel];
    // 清场期(lord+rebel 均存活):spy 敌=rebel+loyalist——反贼对敌(rebel)乐=harmful-on-enemy 不浪费
    expect(shouldNullify(spy, rootCtx('乐不思蜀', 'p0', 'p2'), others)).toBe(false);
    // 主公被乐=harmful-on-己方(spy 清场期帮主公)→ 出
    expect(shouldNullify(spy, rootCtx('乐不思蜀', 'p2', 'p0'), others)).toBe(true);
  });

  it('spy 自救轴无条件(harmful 硬化:isEnemyOf(spy,spy) 非自反,reviewer 终审知悉1)', () => {
    const spy = mk('p4', 'spy');
    // 主公已死形态(aliveOthers 无 lord):isEnemyOf(spy,spy) 落 relation 终局分支
    // return true → 修前 harmful 自救 !isEnemyOf=false 误判「自己被乐不护」;
    // 硬化后 target=自己 → 自救无条件(其余形态零行为变化:非 spy 身份
    // isEnemyOf(self,self) 恒 false,硬化短路项与原表达式真值相同)
    // 运行时该形态不可达(identity 模式主公死即 endGame,1v1/KOF 无 spy)——防御性硬化
    expect(shouldNullify(spy, rootCtx('乐不思蜀', 'p0', 'p4'), [mk('p1', 'loyalist'), mk('p2', 'rebel')])).toBe(true);
  });

  it('AOE 修单两钉(P1:multiTarget 恒 none fail-closed)', () => {
    const lord = mk('p0', 'lord');
    const rebel = mk('p2', 'rebel');
    const others = [mk('p1', 'loyalist'), rebel, mk('p3', 'rebel'), mk('p4', 'spy')];
    // i. anti-self-harm 守卫:敌方打桃园结义/五谷丰登(target 退化=敌方 source)
    //    → 按 targetPlayerId 判会 beneficial-on-敌方=出=反掉己方回血/摸牌确定性自伤
    //    → multiTarget 恒 none
    expect(shouldNullify(lord, rootCtx('桃园结义', 'p2', 'p2'), others)).toBe(false);
    expect(shouldNullify(lord, rootCtx('五谷丰登', 'p2', 'p2'), others)).toBe(false);
    // j. v1 miss 守卫:敌方打南蛮/万箭 AI 受害(target 退化=敌方 source)→ 恒 none
    //    (钉住防日后被误读为 bug;target-set 语义留 v2)
    expect(shouldNullify(lord, rootCtx('南蛮入侵', 'p2', 'p2'), others)).toBe(false);
    expect(shouldNullify(lord, rootCtx('万箭齐发', 'p2', 'p2'), others)).toBe(false);
    // multiTarget 无害自证:己方打桃园也不接(v1 全窗恒 none,零特判)
    expect(shouldNullify(rebel, rootCtx('南蛮入侵', 'p2', 'p2'), [mk('p0', 'lord'), mk('p1', 'loyalist'), mk('p3', 'rebel'), mk('p4', 'spy')])).toBe(false);
  });

  it('fail-closed 双轴:表外锦囊名 + target 不可辨', () => {
    const lord = mk('p0', 'lord');
    const rebel = mk('p2', 'rebel');
    const others = [mk('p1', 'loyalist'), rebel, mk('p3', 'rebel'), mk('p4', 'spy')];
    // 表外新锦囊默认 neutral(扩卡显式入表)
    expect(shouldNullify(lord, rootCtx('虚构锦囊', 'p2', 'p2'), others)).toBe(false);
    expect(NULLIFY_TRICK_CLASS['虚构锦囊']).toBeUndefined();
    // targetPlayerId 不在存活集(已死/非法 id)→ 保守 none
    expect(shouldNullify(lord, rootCtx('乐不思蜀', 'p2', 'ghost'), others)).toBe(false);
  });

  it('分类表完整性(P1 修单后家族面)', () => {
    // harmful 单目标族
    for (const n of ['乐不思蜀', '兵粮寸断', '闪电', '过河拆桥', '顺手牵羊', '决斗', '火攻', '借刀杀人']) {
      expect(NULLIFY_TRICK_CLASS[n]).toBe('harmful');
    }
    // beneficial(无中生有唯一——P1 修单把五谷/桃园移出)
    expect(NULLIFY_TRICK_CLASS['无中生有']).toBe('beneficial');
    // multiTarget(P1 修单新类:真多目标牌 v1 恒 none)
    for (const n of ['南蛮入侵', '万箭齐发', '桃园结义', '五谷丰登']) {
      expect(NULLIFY_TRICK_CLASS[n]).toBe('multiTarget');
    }
    // neutral
    for (const n of ['铁索连环', '缔盟']) {
      expect(NULLIFY_TRICK_CLASS[n]).toBe('neutral');
    }
  });
});

describe('F049 AC-2:反无懈层(counter)', () => {
  const lord = mk('p0', 'lord');
  const rebel = mk('p2', 'rebel');
  const others = [mk('p1', 'loyalist'), rebel, mk('p3', 'rebel'), mk('p4', 'spy')];
  const counterCtx = (counterPlayerId?: string): NullifyCtx => ({
    layer: 'counter',
    trickName: '无中生有',
    sourcePlayerId: 'p0',
    targetPlayerId: 'p0',
    ...(counterPlayerId !== undefined ? { counterPlayerId } : {}),
  });

  it('counter 敌方 → 出(敌方正抵消我方利益向的无懈)', () => {
    // rebel 无懈了 lord 的无中生有,lord 反无懈(counterPlayerId=rebel=敌方)
    expect(shouldNullify(lord, counterCtx('p2'), others)).toBe(true);
  });

  it('counter 己方 → none(OQ1 已裁:不反己方,不背刺己方决策)', () => {
    // loyalist 无懈了敌方锦囊,lord 无需反己方队友
    expect(shouldNullify(lord, counterCtx('p1'), others)).toBe(false);
  });

  it('counterPlayerId 缺失/不可辨 → 保守 none(fail-closed)', () => {
    expect(shouldNullify(lord, counterCtx(), others)).toBe(false);
    expect(shouldNullify(lord, counterCtx('ghost'), others)).toBe(false);
  });

  it('counter 层无视根 target 轴(防递归镜像错位——reviewer OQ1 精度点)', () => {
    // 根 target=敌方(source 轴),counter 层只看 counterPlayerId:己方 counter → none,
    // 即使根 target 是敌方(证明未误用本层 target/根 target 判 counter 层)
    const ctx: NullifyCtx = { layer: 'counter', trickName: '乐不思蜀', sourcePlayerId: 'p0', targetPlayerId: 'p2', counterPlayerId: 'p1' };
    expect(shouldNullify(lord, ctx, others)).toBe(false);
  });
});

describe('F049 AC-3/AC-5:三通道接线对称 + 保守回落 + 转化不烧', () => {
  function fixture() {
    const players: import('../src/core/types.js').PlayerConfig[] = [
      { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
    ];
    // Game 最小桩:provider 单测消费 getAlivePlayers(决策核观察集)+
    // getCardEffectResolver(OfflineAIProvider→AIDecisionEngine 构造依赖)
    const game = {
      getAlivePlayers: () => players.map((p, i) => mk(p.id, ['lord', 'loyalist', 'rebel', 'rebel', 'spy'][i])),
      getCardEffectResolver: () => ({}),
    } as unknown as Game;
    return game;
  }

  const hitPrompt = (overrides?: Partial<GamePrompt>): GamePrompt => ({
    type: 'respondCard',
    message: 'test',
    cardFilter: { types: ['nullify'] },
    nullifyCtx: rootCtx('乐不思蜀', 'p2', 'p0'), // lord 视角 harmful-on-己方 → 应出
    ...overrides,
  } as GamePrompt);

  it('三通道同输入同裁决:命中场景齐出首张真无懈', async () => {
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

  it('multiTarget 场景三通道齐 none(anti-self-harm 全通道生效)', async () => {
    const game = fixture();
    const player = mk('p0', 'lord');
    player.hand = [cardOf('wx1', '无懈可击')];
    const prompt = hitPrompt({ nullifyCtx: rootCtx('桃园结义', 'p2', 'p2') });
    for (const provider of [new AIResponseProvider(), new OfflineAIProvider(game), new AutoResponseProvider()]) {
      const r = await provider.askForResponse(prompt, player, game);
      expect(r.type).toBe('none');
    }
  });

  it('nullifyCtx 缺失三通道齐 none(保守回落钉,防未标记窗误触发)', async () => {
    const game = fixture();
    const player = mk('p0', 'lord');
    player.hand = [cardOf('wx1', '无懈可击')];
    const prompt = hitPrompt();
    delete (prompt as { nullifyCtx?: NullifyCtx }).nullifyCtx;
    for (const provider of [new AIResponseProvider(), new OfflineAIProvider(game), new AutoResponseProvider()]) {
      const r = await provider.askForResponse(prompt, player, game);
      expect(r.type).toBe('none');
      expect(r.card).toBeUndefined(); // 保守回落不消耗
    }
  });

  it('AC-5 转化不烧:仅持转化素材无真无懈 → none(守卫钉)', async () => {
    const game = fixture();
    const player = mk('p0', 'lord');
    player.hand = [cardOf('mat', '杀')]; // 无真无懈,窗资格走转化轴
    const prompt = hitPrompt({
      transformOptions: [{ skillId: 'jiewei', skillName: '解围', asName: '无懈可击' }],
    } as Partial<GamePrompt>);
    for (const provider of [new AIResponseProvider(), new OfflineAIProvider(game), new AutoResponseProvider()]) {
      const r = await provider.askForResponse(prompt, player, game);
      expect(r.type).toBe('none');
      expect(r.asName).toBeUndefined(); // 转化素材不烧(v1 保守)
    }
  });

  it('规则判 none 时真无懈留存(不误消耗)', async () => {
    const game = fixture();
    const player = mk('p0', 'lord');
    player.hand = [cardOf('wx1', '无懈可击')];
    // beneficial-on-己方(自己出的无中生有)→ 不浪费
    const prompt = hitPrompt({ nullifyCtx: rootCtx('无中生有', 'p0', 'p0') });
    const r = await new AIResponseProvider().askForResponse(prompt, player, game);
    expect(r.type).toBe('none');
    expect(player.hand.some((c) => c.id === 'wx1')).toBe(true);
  });
});
