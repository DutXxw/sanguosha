// F030-b:延时锦囊使用路径不开无懈窗(002420 operator 实测点名+管家侦察实锤)
// 官方口径:F001 §七口径1(一手 FAQ,claim ledger 在案)「出牌时不可/判定牌翻开前可/
// 翻开后不可」——延时锦囊的唯一无懈窗在判定阶段(Game.handleDelayedTricks,
// judge-nullify.test.ts 红七轴已钉);使用置入路径再开一窗=双窗偏差。
// 旧契约迁移:bingliang.test.ts「置入时可被无懈」按 F028 ironchain 同款纪律
// 迁移至本文件(改语义+指向本检测器,非删除)。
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
 * 录制型桩 provider(judge-nullify.test.ts 同款):responders 名册应答 nullify
 * (持有才出),其余一律 none。prompts 录制面供「零询问」断言。
 */
function makeRecordingProvider(responders: Record<string, Card>) {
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

describe('F030-b:延时锦囊使用路径不开无懈窗(官方口径1:出牌时不可)', () => {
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

  it('红1:使用乐不思蜀 → 零无懈询问+落目标判定区+无懈不被消耗(现状:开窗被抵消,全红)', async () => {
    const p2 = game.getPlayer('p2')!;
    const les = makeCard('lb_u', '乐不思蜀', 'trick', 'delay', 'spade', 6);
    game.getPlayer('p1')!.hand = [les];
    const wx = makeCard('wx1', '无懈可击', 'trick', 'immediate');
    p2.hand = [wx];
    const { provider, prompts } = makeRecordingProvider({ p2: wx });
    game.setResponseProvider(provider);

    const r = await game.useCard('p1', 'lb_u', ['p2']);

    expect(r.success).toBe(true);
    expect(prompts.filter((p) => p.isNullify)).toHaveLength(0); // 窗不开(真检测器:现状开窗即红)
    expect(p2.judgeCards.some((c) => c.id === 'lb_u')).toBe(true); // 落判定区(官方:置入无窗)
    expect(p2.hand.some((c) => c.id === 'wx1')).toBe(true); // 无懈不被消耗
    expect(pileHas('lb_u')).toBe(false); // keeper 置判定区,不入弃牌堆
  });

  it('红2:兵粮寸断同构(旧契约 bingliang「置入时可被无懈」迁移至此)', async () => {
    const p2 = game.getPlayer('p2')!;
    const bl = makeCard('bl_u', '兵粮寸断', 'trick', 'delay', 'club', 4);
    game.getPlayer('p1')!.hand = [bl];
    const wx = makeCard('wx2', '无懈可击', 'trick', 'immediate');
    p2.hand = [wx];
    const { provider, prompts } = makeRecordingProvider({ p2: wx });
    game.setResponseProvider(provider);

    const r = await game.useCard('p1', 'bl_u', ['p2']);

    expect(r.success).toBe(true);
    expect(prompts.filter((p) => p.isNullify)).toHaveLength(0);
    expect(p2.judgeCards.some((c) => c.id === 'bl_u')).toBe(true);
    expect(p2.hand.some((c) => c.id === 'wx2')).toBe(true);
    expect(pileHas('bl_u')).toBe(false);
  });

  it('回归钉:非延时锦囊(无中生有)使用窗仍在——防修过头(本测须保持绿)', async () => {
    const p2 = game.getPlayer('p2')!;
    const wszy = makeCard('wsy_u', '无中生有', 'trick', 'immediate', 'heart', 7);
    game.getPlayer('p1')!.hand = [wszy];
    const wx = makeCard('wx3', '无懈可击', 'trick', 'immediate');
    p2.hand = [wx];
    const { provider, prompts } = makeRecordingProvider({ p2: wx });
    game.setResponseProvider(provider);

    await game.useCard('p1', 'wsy_u', []);

    expect(prompts.filter((p) => p.isNullify).length).toBeGreaterThanOrEqual(1); // 窗仍开
    expect(p2.hand.some((c) => c.id === 'wx3')).toBe(false); // 无懈被消耗=窗真实生效
    expect(pileHas('wsy_u')).toBe(true); // 被抵消主卡入弃牌堆(F001 #7/O1)
  });
});
