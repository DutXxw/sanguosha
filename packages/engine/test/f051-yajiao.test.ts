// F051 批1 绿相——界赵云入库+涯角显式驱动全链
// scope: docs/features/F051-jie-zhaoyun-yajiao.md(spec v1,co-creator 000305「继续开发」委托落码)
// 钉面:
//   AC-1 名册:界赵云注册 27→28(getHeroById+界/标准并存不移除+龙胆 asNames 零漂移)
//   AC-2 触发矩阵:回合外打出真流全链(confirm→翻顶→给牌→类别异自弃)/
//        回合内门(outOfTurn,独立布景 current=界赵云)/非界赵云短路(零窗零开销)/
//        AI 保守钉(optionalConfirm default 不发动,F034 同族)
//   AC-3 给牌全链:目标含自己(OQ1 缺省定案)/堆空链终止 fail-closed/
//        伪造目标 fail-closed 零副作用
//   AC-4 类别比对:同类不弃/异类强制弃一张(义务弃,chosenCardId 权威+兜底首张
//        =据守/反间纪律)/手牌空豁免
//   AC-5 使用面挂点:askForPeach 手牌分支(濒死窗真桃离手=「使用手牌」)
//   修单钉(2026-12-02 reviewer 复审):目标窗 allowSelfTarget:true 显式下发
//        (P1:client 缺省排除自己,桩 provider 盲区)+手牌空豁免异类实证+
//        confirm 拒绝堆顶不变断言
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById, STANDARD_HEROES } from '../src/heroes/standardHeroes.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, GamePrompt, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType: type === 'equip' ? 'weapon' : 'immediate' };
}

// 布景A:identity-5 不洗牌 seat0=lord 起手——p0=普通主公(当前回合),p1=界赵云(回合外触发者)
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
  { id: 'p1', name: '界赵云', heroId: 'jiezhaoyun', faction: 'shu' },
  { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
  { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
  { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
];
// 布景B:界赵云=当前行动者(回合内门钉专用)
const PLAYERS_SELF_TURN: PlayerConfig[] = [
  { id: 'p0', name: '界赵云', heroId: 'jiezhaoyun', faction: 'shu' },
  { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
  { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
  { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
];

// 桩 provider:脚本队列依次应答(涯角链 confirm→target→discard 窗编组);
// 队列项=函数(prompt 映射)或对象(直接返回)
function scripted(game: Game, responses: Array<unknown>): void {
  const q = [...responses];
  const stub = {
    async askForResponse(prompt: GamePrompt) {
      const next = q.shift();
      if (typeof next === 'function') return (next as (p: GamePrompt) => unknown)(prompt);
      return next ?? { type: 'pass' };
    },
  };
  game.setResponseProvider(stub as unknown as Parameters<Game['setResponseProvider']>[0]);
}

// 数组尾=堆顶(f049 播种范式)
function seedTop(game: Game, card: Card): void {
  (game.getState().cardPile as unknown as Card[]).push(card);
}

describe('F051 AC-1:界赵云名册注册', () => {
  it('getHeroById 命中+界/标准并存+龙胆 asNames 双向零漂移+涯角显式驱动形态', () => {
    const hero = getHeroById('jiezhaoyun');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('界赵云');
    expect(hero!.faction).toBe('shu');
    expect(hero!.maxHp).toBe(4);
    expect(STANDARD_HEROES.some((h) => h.id === 'zhaoyun')).toBe(true); // 界/标准并存不移除
    expect(STANDARD_HEROES.length).toBe(33); // F064 界司马懿入池 32→33
    const longdan = hero!.skills.find((s) => s.id === 'longdan')!;
    expect(longdan.effect?.[0]).toMatchObject({ type: 'playAs', cardName: '杀', asNames: ['杀', '闪'] });
    const yajiao = hero!.skills.find((s) => s.id === 'yajiao')!;
    expect(yajiao.effect).toBeUndefined(); // 显式驱动:零 effect(流离家族形态)
  });
});

describe('F051 AC-2/3/4:涯角打出面真流(takeResponseCard 挂点,布景A)', () => {
  let game: Game;
  beforeEach(() => {
    game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = []; // 密闭化(F046 纪律)
  });

  it('全链:回合外打出闪→发动→翻顶给 p2→类别异→强制弃一张(skillTriggered 双轴)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('d1', '闪', 'basic', 'heart');
    const spare = makeCard('sp1', '桃', 'basic'); // 备牌(弃置窗候选)
    p1.hand = [dodge, spare];
    const flip = makeCard('flip1', '无懈可击', 'trick', 'club'); // trick≠basic 类别异
    seedTop(game, flip);
    const types: string[] = [];
    const events: Array<{ skillId?: string; target?: string }> = [];
    game.getEventBus?.(); // eventBus 可达性(引擎事件面)
    scripted(game, [
      (p) => {
        types.push(p.type);
        return { type: 'useSkill', skillId: 'yajiao' };
      },
      (p) => {
        types.push(p.type);
        return { type: 'respond', targetIds: ['p2'] };
      },
      (p) => {
        types.push(p.type);
        return { type: 'respond', chosenCardId: (p as unknown as { cards?: Array<{ id: string }> }).cards?.[0]?.id };
      },
    ]);
    const taken = await game.takeResponseCard('p1', 'd1', { types: ['dodge'] });
    expect(taken?.id).toBe('d1'); // 闪真离手(打出面单源)
    expect(types).toEqual(['optionalConfirm', 'chooseTarget', 'chooseFromRevealed']); // 三窗链
    expect(p1.hand.length).toBe(0); // 触发牌离手+义务弃一张(spare)
    expect(p2.hand.map((c) => c.id)).toContain('flip1'); // 翻顶牌进目标手牌
    expect((game.getState().discardPile as Card[]).some((c) => c.id === 'd1')).toBe(true); // 触发牌入弃堆
    expect((game.getState().discardPile as Card[]).some((c) => c.id === 'sp1')).toBe(true); // 弃置牌入弃堆
  });

  it('同类不弃:翻出杀(basic)与闪(basic)同类→零弃置窗', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const dodge = makeCard('d2', '闪', 'basic');
    const spare = makeCard('sp2', '桃', 'basic');
    p1.hand = [dodge, spare];
    seedTop(game, makeCard('flip2', '杀', 'basic')); // basic=闪 同类
    scripted(game, [
      { type: 'useSkill', skillId: 'yajiao' },
      { type: 'respond', targetIds: ['p2'] },
    ]);
    await game.takeResponseCard('p1', 'd2', { types: ['dodge'] });
    expect(p2.hand.some((c) => c.id === 'flip2')).toBe(true);
    expect(p1.hand.map((c) => c.id)).toEqual(['sp2']); // 零弃置(仅触发牌离手)
  });

  it('目标含自己(OQ1 缺省定案)+堆空链终止 fail-closed', async () => {
    const p1 = game.getPlayer('p1')!;
    const dodge = makeCard('d3', '闪', 'basic');
    p1.hand = [dodge];
    seedTop(game, makeCard('flip3', '杀', 'basic'));
    scripted(game, [
      { type: 'useSkill', skillId: 'yajiao' },
      { type: 'respond', targetIds: ['p1'] }, // 交给自己
    ]);
    await game.takeResponseCard('p1', 'd3', { types: ['dodge'] });
    expect(p1.hand.map((c) => c.id)).toEqual(['flip3']); // 翻牌进自己手牌;同类零弃
    // 堆空:翻无可翻→链终止(仅 confirm 一窗)
    const dodge2 = makeCard('d4', '闪', 'basic');
    p1.hand = [dodge2];
    const pile = game.getState().cardPile as unknown as Card[];
    pile.splice(0, pile.length);
    const prompts: string[] = [];
    scripted(game, [
      (p) => {
        prompts.push(p.type);
        return { type: 'useSkill', skillId: 'yajiao' };
      },
    ]);
    await game.takeResponseCard('p1', 'd4', { types: ['dodge'] });
    expect(prompts).toEqual(['optionalConfirm']); // 堆空→无后续窗
    expect(p1.hand.length).toBe(0); // 触发牌照常离手(打出语义);涯角链零额外副作用
    expect((game.getState().discardPile as Card[]).some((c) => c.id === 'd4')).toBe(true);
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'flip3')).toBe(false); // flip3 已被前段移交
  });

  it('伪造目标 fail-closed:目标窗回不存在 id→零移交零弃置', async () => {
    const p1 = game.getPlayer('p1')!;
    const dodge = makeCard('d5', '闪', 'basic');
    p1.hand = [dodge];
    seedTop(game, makeCard('flip5', '杀', 'basic'));
    scripted(game, [
      { type: 'useSkill', skillId: 'yajiao' },
      { type: 'respond', targetIds: ['ghost'] }, // 不存在目标
    ]);
    await game.takeResponseCard('p1', 'd5', { types: ['dodge'] });
    expect(p1.hand.filter((c) => c.id === 'flip5').length).toBe(0);
    expect(game.getPlayer('p2')!.hand.length).toBe(0);
  });

  it('目标窗 prompt 携带 allowSelfTarget:true(P1 修单钉:client 缺省排除自己,窗面漏字段=OQ1 定案落空)', async () => {
    // 复审 P1 实锤链:client skillTargeting allowSelf = prompt.allowSelfTarget === true
    // → 缺省排除自己;桩 provider 钉(L139 targetIds:['p1'])绕过 client 门=绿但盲区,
    // 人类 UI 点不了自己。修前窗面照抄雷击/流离排除自己形态 → 本钉红;修后显式放行。
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('dp1', '闪', 'basic')];
    seedTop(game, makeCard('flipt1', '杀', 'basic'));
    const prompts: GamePrompt[] = [];
    scripted(game, [
      (p) => {
        prompts.push(p);
        return { type: 'useSkill', skillId: 'yajiao' };
      },
      (p) => {
        prompts.push(p);
        return { type: 'respond', targetIds: ['p1'] }; // 交给自己(OQ1 定案路径)
      },
    ]);
    await game.takeResponseCard('p1', 'dp1', { types: ['dodge'] });
    const targetWin = prompts.find((x) => x.type === 'chooseTarget');
    expect(targetWin?.allowSelfTarget).toBe(true); // 窗面必须显式(节命/解围先例同款)
    expect(p1.hand.map((c) => c.id)).toContain('flipt1'); // 含自己链真通
  });

  it('AC-4 手牌空豁免:异类但触发后手牌空→义务弃窗豁免(零 chooseFromRevealed 下发)', async () => {
    // 复审知悉①落档:既有钉只有同类不弃路径,actor.hand.length>0 守卫未经
    // 异类场景实证——本钉补盲区(异类+空手=守卫唯一生效形态)。
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('de1', '闪', 'basic')]; // 仅触发牌,离手后手牌空
    seedTop(game, makeCard('flipe1', '无懈可击', 'trick')); // trick≠basic 异类
    const prompts: string[] = [];
    scripted(game, [
      { type: 'useSkill', skillId: 'yajiao' },
      { type: 'respond', targetIds: ['p2'] },
      (p) => {
        prompts.push(p.type); // 不应到达(豁免短路)
        return { type: 'respond', chosenCardId: undefined };
      },
    ]);
    await game.takeResponseCard('p1', 'de1', { types: ['dodge'] });
    expect(prompts).toEqual([]); // 手牌空→弃置窗不下发
    expect(p1.hand.length).toBe(0); // 触发牌离手,零额外弃置
    expect(p2.hand.map((c) => c.id)).toContain('flipe1'); // 给牌照常
  });

  it('回合内门:current=界赵云(布景B)打闪→零窗(outOfTurn 门)', async () => {
    const g2 = new Game({ players: PLAYERS_SELF_TURN, mode: 'identity-5' });
    g2.start();
    for (const p of g2.getAlivePlayers()) p.hand = [];
    const p0 = g2.getPlayer('p0')!;
    p0.hand = [makeCard('d6', '闪', 'basic')];
    const prompts: string[] = [];
    scripted(g2, [
      (p) => {
        prompts.push(p.type);
        return { type: 'useSkill', skillId: 'yajiao' };
      },
    ]);
    await g2.takeResponseCard('p0', 'd6', { types: ['dodge'] });
    expect(prompts).toEqual([]); // 回合内不触发(突变刀1:砍门→本钉红)
    expect(p0.hand.length).toBe(0);
  });

  it('非界赵云短路:p1 换普通将零窗零开销', async () => {
    const PLAYERS_PLAIN: PlayerConfig[] = PLAYERS.map((c) =>
      c.id === 'p1' ? { ...c, heroId: 'caocao' } : c,
    );
    const g3 = new Game({ players: PLAYERS_PLAIN, mode: 'identity-5' });
    g3.start();
    for (const p of g3.getAlivePlayers()) p.hand = [];
    const p1 = g3.getPlayer('p1')!;
    p1.hand = [makeCard('d7', '闪', 'basic')];
    const prompts: string[] = [];
    scripted(g3, [
      (p) => {
        prompts.push(p.type);
        return { type: 'useSkill', skillId: 'yajiao' };
      },
    ]);
    await g3.takeResponseCard('p1', 'd7', { types: ['dodge'] });
    expect(prompts).toEqual([]);
  });

  it('AI 保守钉:真 OfflineAIProvider 对涯角 confirm 窗 default 不发动', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('d8', '闪', 'basic')];
    seedTop(game, makeCard('flip8', '无懈可击', 'trick'));
    game.setResponseProvider(new OfflineAIProvider(game));
    await game.takeResponseCard('p1', 'd8', { types: ['dodge'] });
    expect(game.getPlayer('p2')!.hand.length).toBe(0); // 零移交(AI 不发动=F034 保守纪律)
    // 知悉④落档:confirm 拒绝路径断言堆顶不变(resp.skillId 判定先于 removeTop)
    expect((game.getState().cardPile as unknown as Card[]).at(-1)?.id).toBe('flip8');
  });
});

describe('F051 AC-5:涯角使用面真流(askForPeach 手牌挂点)', () => {
  it('濒死窗手牌真桃离手→涯角触发全链', async () => {
    const game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p1 = game.getPlayer('p1')!;
    const p0 = game.getPlayer('p0')!;
    p0.hp = 2; // 濒死语境(askForPeach 不验濒死态,heal 门 maxHp 内即可)
    const peach = makeCard('pe1', '桃', 'basic', 'heart');
    p1.hand = [peach];
    seedTop(game, makeCard('flip9', '无懈可击', 'trick')); // trick≠basic 异类→链含弃置
    scripted(game, [
      { type: 'peach', card: peach }, // 濒死窗应答:出桃(先于涯角链)
      { type: 'useSkill', skillId: 'yajiao' },
      { type: 'respond', targetIds: ['p2'] },
      (p) => ({ type: 'respond', chosenCardId: (p as unknown as { cards?: Array<{ id: string }> }).cards?.[0]?.id }),
    ]);
    const saved = await (game as unknown as { askForPeach: (r: string, d: string) => Promise<boolean> }).askForPeach(
      'p1',
      'p0',
    );
    expect(saved).toBe(true);
    expect(p0.hp).toBe(3); // heal 正常(挂点在 heal 前,零扰动)
    expect(game.getPlayer('p2')!.hand.some((c) => c.id === 'flip9')).toBe(true);
    expect(p1.hand.length).toBe(0); // 桃离手+异类弃一张(原手仅桃)
  });
});
