// F001 §七 判定阶段无懈窗——红先绿后(红七轴,scope: F001-rules-audit.md §7.4)
// 官方口径(标准版FAQ逐字,claim ledger §7.1 全一手,provenance 在案):
//   口径1 窗口时机:出牌时不可/判定牌翻开前可/翻开后不可——本窗=「翻开前」段。
//   口径2 闪电被抵消:不判定、直接移动下家(而非判定后再移动)、不弃置。
//   口径3 乐被抵消:效果抵消不判定,结算后弃置(skip 标记不落)。
//   口径4 反无懈链:无懈本身是锦囊,可被无懈抵消(效果恢复)。
//   口径5 表态主体:任意持牌角色均可,含受害者本人(自救权)。
// 红轴切分(§7.4):红1 乐/红2 兵粮/红3 闪电处置 + 红4 反无懈链 + 红5 自救 +
//   红6 零持牌快路径(护栏) + 红7 技能判定不触发窗(护栏)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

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

interface RecordedPrompt {
  playerId: string;
  message: string;
  isNullify: boolean;
}

/**
 * 录制型桩 provider:按 responders 名册应答 nullify(持有才出),其余一律 none。
 * 返回 prompts 录制面供「零 prompt」断言(红6/红7 护栏)。
 */
function makeRecordingProvider(
  responders: Record<string, Card>,
): { provider: { askForResponse: (prompt: GamePrompt, player: Player) => Promise<{ playerId: string; type: 'nullify' | 'none'; card?: Card }> }; prompts: RecordedPrompt[] } {
  const prompts: RecordedPrompt[] = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isNullify = prompt.cardFilter?.types?.includes('nullify') ?? false;
      prompts.push({ playerId: player.id, message: prompt.message, isNullify });
      if (isNullify) {
        const wx = responders[player.id];
        if (wx && player.hand.some((c) => c.id === wx.id)) {
          return { playerId: player.id, type: 'nullify' as const, card: wx };
        }
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { provider, prompts };
}

type DelayedMark = { skipPlay: boolean; skipDraw: boolean };

describe('F001 §七:判定阶段无懈窗(红七轴)', () => {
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

  // 数组尾=堆顶(draw 从尾消费,bingliang.test.ts 播种范式同源)
  function seedJudge(card: Card): void {
    (game.getState().cardPile as unknown as Card[]).push(card);
  }

  function pileTopId(): string | undefined {
    const pile = game.getState().cardPile as unknown as Card[];
    return pile[pile.length - 1]?.id;
  }

  async function runDelayed(): Promise<DelayedMark> {
    return (game as unknown as { handleDelayedTricks(): Promise<DelayedMark> }).handleDelayedTricks();
  }

  it('红1:乐不思蜀被无懈抵消 → 不判定(堆顶不动)+弃置+skipPlay=false(官方口径3)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.judgeCards = [makeCard('lb_j', '乐不思蜀', 'trick', 'delay')];
    const wuxie = makeCard('wx1', '无懈可击', 'trick', 'immediate');
    p2.hand = [wuxie];
    // 判定牌若被误抽:♠7 对乐=非红桃命中——红1 用它证明「判定根本没发生」
    seedJudge(makeCard('jc1', '杀', 'basic', undefined, 'spade', 7));
    const { provider, prompts } = makeRecordingProvider({ p2: wuxie });
    game.setResponseProvider(provider);

    const r = await runDelayed();

    expect(r.skipPlay).toBe(false); // 效果未发生,标记不落(§7.3坑⑤)
    expect(r.skipDraw).toBe(false);
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lb_j')).toBe(true); // 被抵消即弃置(官方FAQ口径3)
    expect(pileHas('wx1')).toBe(true); // 无懈被消耗
    expect(pileTopId()).toBe('jc1'); // 不判定:判定牌原封堆顶
    // 判定阶段窗话术语境化(§7.2-1,非主动锦囊的「对X使用了锦囊」模板)
    expect(prompts.some((p) => p.isNullify && p.message.includes('判定阶段'))).toBe(true);
  });

  it('红2:兵粮寸断同构 → 不判定+弃置+skipDraw=false', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.judgeCards = [makeCard('bl_j', '兵粮寸断', 'trick', 'delay', 'club', 4)];
    const wuxie = makeCard('wx2', '无懈可击', 'trick', 'immediate');
    p2.hand = [wuxie];
    seedJudge(makeCard('jc2', '杀', 'basic', undefined, 'spade', 7)); // 若误抽:非♣命中
    const { provider, prompts } = makeRecordingProvider({ p2: wuxie });
    game.setResponseProvider(provider);

    const r = await runDelayed();

    expect(r.skipDraw).toBe(false);
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('bl_j')).toBe(true); // 军争无懈通用规则:抵消即弃置(§7.1 兵粮条)
    expect(pileHas('wx2')).toBe(true);
    expect(pileTopId()).toBe('jc2');
    expect(prompts.some((p) => p.isNullify)).toBe(true);
  });

  it('红3:闪电被无懈抵消 → 不判定+直接移动下家(不弃置)(官方口径2)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.judgeCards = [makeCard('sd_j', '闪电', 'trick', 'delay')];
    const wuxie = makeCard('wx3', '无懈可击', 'trick', 'immediate');
    p2.hand = [wuxie];
    // 若误判定:♠7 ∈ ♠2-9 → 3 点雷伤——hp 不变即证明「不判定」(§7.3坑②)
    seedJudge(makeCard('jc3', '杀', 'basic', undefined, 'spade', 7));
    const hpBefore = p1.hp;
    const { provider } = makeRecordingProvider({ p2: wuxie });
    game.setResponseProvider(provider);

    const r = await runDelayed();

    expect(r.skipPlay).toBe(false);
    expect(p1.hp).toBe(hpBefore); // 不判定:零伤害
    expect(p1.judgeCards.length).toBe(0); // 离开受害者判定区
    expect(p2.judgeCards.some((c) => c.id === 'sd_j')).toBe(true); // 直接移动下家
    expect(pileHas('sd_j')).toBe(false); // 不弃置:继续传递(官方口径2)
    expect(pileTopId()).toBe('jc3'); // 判定牌原封堆顶
  });

  it('红4:反无懈链——C 抵 B 后延时锦囊效果恢复(官方口径4)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.judgeCards = [makeCard('lb_c', '乐不思蜀', 'trick', 'delay')];
    const wx1 = makeCard('wx4', '无懈可击', 'trick', 'immediate');
    const wx2 = makeCard('wx5', '无懈可击', 'trick', 'immediate');
    p2.hand = [wx1]; // B 无懈延时锦囊
    p3.hand = [wx2]; // C 反无懈 B
    // 判定序:♠7 对乐=命中——链恢复效果后照常判定
    seedJudge(makeCard('jc4', '杀', 'basic', undefined, 'spade', 7));
    const { provider } = makeRecordingProvider({ p2: wx1, p3: wx2 });
    game.setResponseProvider(provider);

    const r = await runDelayed();

    expect(r.skipPlay).toBe(true); // 效果恢复:照常判定命中
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lb_c')).toBe(true); // 判定后弃置
    expect(p2.hand.some((c) => c.id === 'wx4')).toBe(false); // 两张无懈均消耗
    expect(p3.hand.some((c) => c.id === 'wx5')).toBe(false);
    expect(pileHas('wx4')).toBe(true);
    expect(pileHas('wx5')).toBe(true);
  });

  it('红5:受害者自救权——本人持无懈可抵消自己判定区的延时锦囊(官方口径5)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.judgeCards = [makeCard('lb_s', '乐不思蜀', 'trick', 'delay')];
    const wuxie = makeCard('wx6', '无懈可击', 'trick', 'immediate');
    p1.hand = [wuxie];
    seedJudge(makeCard('jc5', '杀', 'basic', undefined, 'spade', 7)); // 若误抽:命中
    const { provider, prompts } = makeRecordingProvider({ p1: wuxie });
    game.setResponseProvider(provider);

    const r = await runDelayed();

    // 红轴核心:受害者本人在窗内被询问(skipPlayerId=null,§7.3坑③)——
    // 旧 checkNullify skip-source 语义会把最大利益相关者排除在窗外
    expect(prompts.some((p) => p.isNullify && p.playerId === 'p1')).toBe(true);
    expect(r.skipPlay).toBe(false); // 自救成功:不跳弃牌
    expect(p1.judgeCards.length).toBe(0);
    expect(pileHas('lb_s')).toBe(true); // 抵消即弃置
    expect(p1.hand.some((c) => c.id === 'wx6')).toBe(false); // 无懈消耗
    expect(pileTopId()).toBe('jc5');
  });

  it('红6(护栏):无人持无懈 → 零 nullify prompt(快路径,判定照常)', async () => {
    const p1 = game.getPlayer('p1')!;
    // 密闭化:清空全场手牌——game.start() 随机发牌可能给某家发到无懈(全套跑实测
    // 命中过),不清则「零 prompt」断言随机翻红
    for (const p of [game.getPlayer('p1')!, game.getPlayer('p2')!, game.getPlayer('p3')!, game.getPlayer('p4')!, game.getPlayer('p5')!]) {
      p.hand = [];
    }
    p1.judgeCards = [makeCard('lb_n', '乐不思蜀', 'trick', 'delay')];
    seedJudge(makeCard('jc6', '杀', 'basic', undefined, 'spade', 7)); // 非红桃命中
    const { provider, prompts } = makeRecordingProvider({});
    game.setResponseProvider(provider);

    const r = await runDelayed();

    expect(prompts.filter((p) => p.isNullify).length).toBe(0); // 零询问(既有快路径)
    expect(r.skipPlay).toBe(true); // 判定照常
    expect(pileHas('lb_n')).toBe(true);
    expect(pileTopId()).not.toBe('jc6'); // 判定牌被消费(堆顶已让位)
  });

  it('红7(护栏):技能判定统一入口 performJudge 不开无懈窗(刚烈/雷击不可无懈)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const wuxie = makeCard('wx7', '无懈可击', 'trick', 'immediate');
    p2.hand = [wuxie]; // 场上有无懈:若窗误挂 performJudge,p2 必被询问
    seedJudge(makeCard('jc7', '杀', 'basic', undefined, 'spade', 7));
    const { provider, prompts } = makeRecordingProvider({ p2: wuxie });
    game.setResponseProvider(provider);

    const result = await game.performJudge({
      ownerId: p1.id,
      source: '雷击', // 技能判定标签(张角雷击同层入口)
      settleSuccess: (c) => c.suit === 'spade',
    });

    expect(prompts.filter((p) => p.isNullify).length).toBe(0); // 窗不进 performJudge(§7.3坑①)
    expect(result.judgeCard?.id).toBe('jc7');
    expect(result.success).toBe(true);
    expect(p2.hand.some((c) => c.id === 'wx7')).toBe(true); // 无懈未被消耗
  });
});
