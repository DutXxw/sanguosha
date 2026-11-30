// F049 批1 红相——AI 无懈可击策略(阵营感知响应窗开闸)
// scope: docs/features/F049-ai-nullify-strategy.md(spec v1.1,reviewer 终审修单后放行)
// 立项根基(F001 审计 L152/L176):三通道 AI 恒 never-nullify——
//   AIResponseProvider/OfflineAIProvider typeToCardName('nullify') 永不匹配真牌名
//   「无懈可击」恒落 none;AutoResponseProvider L97-99 显式 none。
// 红轴(修前行为实证,全部走真 OfflineAIProvider 决策——桩 provider 测试
// (judge-nullify 七轴钉)与本红相正交:桩注入应答不走决策核,零扰):
//   红1 反制主钉:human(lord)出无中生有,敌方 AI(rebel)持无懈 → 修后应反制
//     (beneficial-on-敌方;无中生有 targets=[] 退化 target=source 恰好正确语义);
//     现状:AI 恒 none → 无中生有生效摸 2 → 红。
//   红2 自救钉:AI(rebel)判定区乐不思蜀,判定窗(skipPlayerId=null 含受害者自救,
//     官方口径5)→ 修后 harmful-on-己方(target=自己)自救;现状 none → 判定
//     ♠7 命中 skipPlay → 红。
//   红3 护主钉:rebel 对 lord 置入乐不思蜀,loyalist AI 持无懈 → 修后护主
//     (harmful-on-己方队友);现状 none → 判定命中 → 红。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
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

// identity-5 身份表不洗牌 seat0=lord(Game.ts L183 确定性前提):
// p0=lord / p1=loyalist / p2=p3=rebel / p4=spy
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
  { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
  { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
  { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
];

describe('F049 批1 红相:AI 恒 never-nullify(修前行为实证,真 OfflineAIProvider)', () => {
  let game: Game;

  beforeEach(() => {
    game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.start();
    // 密闭化:清全场手牌(game.start() 随机发牌可能给某家带入无懈——零资格零窗,
    // judge-nullify 红6 同款坑防)
    for (const p of game.getAlivePlayers()) p.hand = [];
  });

  function pileHas(id: string): boolean {
    return (game.getState().discardPile as Card[]).some((c) => c.id === id);
  }

  // 数组尾=堆顶(draw 从尾消费,judge-nullify 播种范式同源)
  function seedJudge(card: Card): void {
    (game.getState().cardPile as unknown as Card[]).push(card);
  }

  async function runDelayed(): Promise<{ skipPlay: boolean; skipDraw: boolean }> {
    return (game as unknown as { handleDelayedTricks(): Promise<{ skipPlay: boolean; skipDraw: boolean }> }).handleDelayedTricks();
  }

  it('红1 反制主钉:human(lord)出无中生有,敌方 AI(rebel)持无懈应反制', async () => {
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    const zss = makeCard('zss_r1', '无中生有', 'trick', 'immediate');
    const wx = makeCard('wx_r1', '无懈可击', 'trick', 'immediate');
    p0.hand = [zss];
    p2.hand = [wx];
    game.setResponseProvider(new OfflineAIProvider(game));

    await game.useCard('p0', 'zss_r1', []);

    // 修后:p2 决策核 beneficial-on-敌方(p0=lord 是 rebel 的敌)→ 出无懈 →
    // 无中生有抵消,p0 零摸牌(zss 出手后手牌 0);现状(修前):AI 恒 none →
    // 摸 2 张 = 手牌 2 → 本断言红
    expect(p0.hand.length).toBe(0);
    expect(p2.hand.some((c) => c.id === 'wx_r1')).toBe(false); // 无懈被消耗
    expect(pileHas('wx_r1')).toBe(true);
    expect(pileHas('zss_r1')).toBe(true); // 主卡打出即消耗(F001 #7/O1)
  });

  it('红2 自救钉:受害者本人判定窗自救乐不思蜀(harmful-on-己方,官方口径5)', async () => {
    // 布景约束:handleDelayedTricks 处理 getCurrentPlayer()(seat0=p0=lord)的判定区
    // (judge-nullify 全轴同款先例)——受害者=p0 本人持无懈,自救轴与红3 护主轴
    // (同 target 不同应答者)正交区分。
    const p0 = game.getPlayer('p0')!;
    p0.judgeCards = [makeCard('lb_r2', '乐不思蜀', 'trick', 'delay')];
    const wx = makeCard('wx_r2', '无懈可击', 'trick', 'immediate');
    p0.hand = [wx];
    // 若误判定:♠7 对乐=非红桃命中 → skipPlay=true——红2 用它证明「判定根本不该发生」
    seedJudge(makeCard('jc_r2', '杀', 'basic', undefined, 'spade', 7));
    game.setResponseProvider(new OfflineAIProvider(game));

    const r = await runDelayed();

    // 修后:rootCtx.trickName='乐不思蜀' harmful,targetPlayerId=p0 自己=己方 →
    // 自救出无懈 skipPlay=false;现状:none → 判定发生命中 → skipPlay=true → 红
    expect(r.skipPlay).toBe(false);
    expect(p0.judgeCards.length).toBe(0);
    expect(pileHas('lb_r2')).toBe(true); // 抵消即弃置
    expect(p0.hand.some((c) => c.id === 'wx_r2')).toBe(false); // 无懈消耗
  });

  it('红3 护主钉:loyalist AI 反制 rebel 挂 lord 的乐不思蜀(harmful-on-己方队友)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.judgeCards = [makeCard('lb_r3', '乐不思蜀', 'trick', 'delay')];
    const wx = makeCard('wx_r3', '无懈可击', 'trick', 'immediate');
    p1.hand = [wx];
    seedJudge(makeCard('jc_r3', '杀', 'basic', undefined, 'spade', 7)); // 若误判定:命中
    game.setResponseProvider(new OfflineAIProvider(game));

    const r = await runDelayed();

    // 修后:p1 决策核 harmful-on-己方(target=p0=lord 队友)→ 护主 skipPlay=false;
    // 现状:none → 判定命中 → 红
    expect(r.skipPlay).toBe(false);
    expect(p0.judgeCards.length).toBe(0);
    expect(p1.hand.some((c) => c.id === 'wx_r3')).toBe(false); // 护主消耗
  });
});
