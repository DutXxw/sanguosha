// 丁·兵粮寸断(军争第三延时锦囊)——红先绿后
// 官方口径(双源核实:百度百科/4399 WIKI/游卡2012珍藏版点数速查表):
//   出牌阶段对距离1以内的一名其他角色使用;判定非♣ → 跳过其摸牌阶段(♣无效);
//   判定后入弃牌堆不轮转(对照闪电);置入时不开无懈窗(F030-b 迁移,唯一窗在判定阶段);判定区不能有同名牌。
// 构成:♠10 + ♣4 + ♣5 共 3 张(♣6 属乐不思蜀,本项目牌堆 L65 同证)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, createStandardDeck } from '../src/index.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { Card, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
}

type DelayedMark = { skipPlay: boolean; skipDraw: boolean };

describe('丁·兵粮寸断(军争第三延时锦囊)', () => {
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

  function pileHas(id: string): boolean {
    return (game.getState().discardPile as Card[]).some((c) => c.id === id);
  }

  // 数组尾=堆顶(draw 从尾消费,effects.test.ts 播种范式同源)
  function seedJudge(card: Card): void {
    (game.getState().cardPile as unknown as Card[]).push(card);
  }

  it('牌堆构成:♠10 + ♣4 + ♣5 共 3 张', () => {
    const deck = createStandardDeck();
    const cards = deck.filter((c) => c.name === '兵粮寸断');
    expect(cards.length).toBe(3);
    expect(cards.filter((c) => c.suit === 'spade').map((c) => c.number)).toEqual([10]);
    expect(
      cards
        .filter((c) => c.suit === 'club')
        .map((c) => c.number)
        .sort((a, b) => a - b),
    ).toEqual([4, 5]);
  });

  it('打出:距离1内其他角色 → 置入其判定区,主卡不误入弃牌堆(keeper)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 5人环相邻,距离 1
    p1.hand = [makeCard('bl1', '兵粮寸断', 'trick', 'delay', 'club', 4)];

    const result = await game.useCard('p1', 'bl1', ['p2']);

    expect(result.success).toBe(true);
    expect(p2.judgeCards.some((c) => c.id === 'bl1')).toBe(true);
    expect(p1.hand.some((c) => c.id === 'bl1')).toBe(false);
    expect(pileHas('bl1')).toBe(false); // keeper:判定阶段结算后才入堆
  });

  it('canUseCard 拒绝轴:距离2 / 自目标 / 判定区同名牌,且拒绝零副作用', async () => {
    const p1 = game.getPlayer('p1')!;
    const p3 = game.getPlayer('p3')!; // 5人环 p1→p3 = 距离 2
    p1.hand = [
      makeCard('bl1', '兵粮寸断', 'trick', 'delay'),
      makeCard('bl2', '兵粮寸断', 'trick', 'delay'),
      makeCard('bl3', '兵粮寸断', 'trick', 'delay'),
    ];

    expect((await game.useCard('p1', 'bl1', ['p3'])).success).toBe(false);
    expect((await game.useCard('p1', 'bl2', ['p1'])).success).toBe(false); // 官方:对其他角色
    p3.judgeCards.push(makeCard('bl_pre', '兵粮寸断', 'trick', 'delay'));
    expect((await game.useCard('p1', 'bl3', ['p3'])).success).toBe(false);

    expect(p1.hand.filter((c) => c.name === '兵粮寸断').length).toBe(3); // 拒绝不消耗
  });

  it('乐不思蜀:判定区已有同名牌时拒绝再置入(官方判定区无同名牌,同族缺口补齐)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('lb1', '乐不思蜀', 'trick', 'delay')];
    p2.judgeCards.push(makeCard('lb_pre', '乐不思蜀', 'trick', 'delay'));

    expect((await game.useCard('p1', 'lb1', ['p2'])).success).toBe(false);
    expect(p1.hand.some((c) => c.id === 'lb1')).toBe(true); // 拒绝零副作用
  });

  it('判定非♣命中:skipDraw=true;判定后入弃牌堆(不轮转)', async () => {
    const p1 = game.getPlayer('p1')!;
    // F049 密闭化:Auto provider 决策核上线后随机手牌含无懈即触发 AI 自救(新行为),
    // 干扰 skip 标记断言——judge-nullify 红6 同款坑防(输入面适配,断言语义不改写)
    for (const p of game.getAlivePlayers()) p.hand = [];
    p1.judgeCards = [makeCard('bl_j', '兵粮寸断', 'trick', 'delay', 'club', 4)];
    seedJudge(makeCard('jc1', '杀', 'basic', undefined, 'spade', 7)); // 非♣ → 命中

    const r = await (game as unknown as { handleDelayedTricks(): Promise<DelayedMark> }).handleDelayedTricks();

    expect(r.skipDraw).toBe(true);
    expect(r.skipPlay).toBe(false);
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('bl_j')).toBe(true);
  });

  it('判定♣无效:skipDraw=false(不跳摸牌)', async () => {
    const p1 = game.getPlayer('p1')!;
    // F049 密闭化(同上:防随机手牌触发 AI 自救干扰 skip 断言)
    for (const p of game.getAlivePlayers()) p.hand = [];
    p1.judgeCards = [makeCard('bl_j', '兵粮寸断', 'trick', 'delay', 'club', 4)];
    seedJudge(makeCard('jc2', '杀', 'basic', undefined, 'club', 7)); // ♣ → 无效

    const r = await (game as unknown as { handleDelayedTricks(): Promise<DelayedMark> }).handleDelayedTricks();

    expect(r.skipDraw).toBe(false);
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('bl_j')).toBe(true);
  });

  it('回合装配全链:命中跳摸牌(手牌不增)且进入出牌阶段', async () => {
    const p1 = game.getPlayer('p1')!;
    // F049 密闭化(同上:防随机手牌触发 AI 自救干扰 skip 断言)
    for (const p of game.getAlivePlayers()) p.hand = [];
    p1.judgeCards = [makeCard('bl_f', '兵粮寸断', 'trick', 'delay')];
    seedJudge(makeCard('jc3', '杀', 'basic', undefined, 'heart', 7)); // 非♣ → 命中
    const handBefore = p1.hand.length;

    await (game as unknown as { finishTurnSetup(p: Player): Promise<void> }).finishTurnSetup(p1);

    expect(p1.hand.length).toBe(handBefore); // 摸牌阶段被跳过
    expect(game.getState().currentPhase).toBe('play'); // 出牌阶段照常
  });

  it('双延时命中:兵粮(跳摸牌)+乐不思蜀(跳出牌)→ 不摸牌且跳弃牌阶段', async () => {
    const p1 = game.getPlayer('p1')!;
    // F049 密闭化(同上:防随机手牌触发 AI 自救干扰 skip 断言——本测试即修前
    // 隐式依赖「AI 恒 none」的翻红面,随机手牌含无懈时 p1 自救兵粮→skipDraw 解除)
    for (const p of game.getAlivePlayers()) p.hand = [];
    // 判定倒序结算:judgeCards 尾(乐)先判 → 播种时乐的判定牌放堆顶
    p1.judgeCards = [
      makeCard('bl_d', '兵粮寸断', 'trick', 'delay'),
      makeCard('lb_d', '乐不思蜀', 'trick', 'delay'),
    ];
    seedJudge(makeCard('jc5', '杀', 'basic', undefined, 'spade', 3)); // 兵粮判定:非♣ 命中
    seedJudge(makeCard('jc6', '杀', 'basic', undefined, 'club', 8)); // 乐判定:非红桃 命中
    const handBefore = p1.hand.length;

    // finishTurnSetup 内含 handleDelayedTricks(判定区已空则双标记归 false)——
    // 单次全链调用,不走"手动判定+装配"双跑(会二次摸牌)
    await (game as unknown as { finishTurnSetup(p: Player): Promise<void> }).finishTurnSetup(p1);

    expect(p1.hand.length).toBe(handBefore); // skipDraw:摸牌阶段被跳过
    expect(game.getState().currentPhase).toBe('discard'); // skipPlay:直接收牌
    expect(p1.judgeCards.length).toBe(0); // 双牌均判定结算
    expect(pileHas('bl_d')).toBe(true);
    expect(pileHas('lb_d')).toBe(true);
  });

  it('置入时不开无懈窗(F030-b 契约迁移:官方口径1「出牌时不可」,唯一窗在判定阶段——检测器 f030b-delay-nullify.test.ts,判定窗见 judge-nullify 红2)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('bl_w', '兵粮寸断', 'trick', 'delay')];
    const wuxie = makeCard('wx1', '无懈可击', 'trick', 'immediate');
    p2.hand = [wuxie];
    // AutoResponseProvider 对无懈询问钉死 none(引擎确定性基线契约)——
    // 无懈应答面须注入桩 provider(newfeatures.test.ts 同款范式)
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p2' && prompt.cardFilter?.types?.includes('nullify')) {
          return { playerId: player.id, type: 'nullify', card: wuxie };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    const result = await game.useCard('p1', 'bl_w', ['p2']);

    expect(result.success).toBe(true);
    expect((result.result as { cancelled?: boolean } | undefined)?.cancelled).toBeFalsy();
    expect(p2.judgeCards.some((c) => c.id === 'bl_w')).toBe(true); // 置入发生(无懈不问不耗)
    expect(p2.hand.some((c) => c.id === 'wx1')).toBe(true); // 无懈不被消耗
    expect(pileHas('bl_w')).toBe(false); // keeper 置判定区,不入弃牌堆
  });

  it('AI:出兵粮给距离1内的敌人(身份 poke 可控)', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'lord';
    p2.identity = 'rebel';
    p1.hand = [makeCard('bl_ai', '兵粮寸断', 'trick', 'delay')];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p1);

    expect(action.type).toBe('playCard');
    if (action.type === 'playCard') {
      expect(action.cardId).toBe('bl_ai');
      expect(action.targetIds).toEqual(['p2']);
    }
  });
});
