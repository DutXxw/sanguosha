/**
 * reviewer 探针 r7 主树移植(宪宪_review,F059 反馈区选批复审 @f1fa22c 判定书
 * 0001797006427025 → 修单 N-F059-1 验收锚点;原件 sg-probe-f055-r3/
 * zz-review-probe-r7.test.ts,断言逐位保留)。
 * 检验面:
 * - F1a/F1b: 致死伤害(enterDyingState 异步 damageAfter 竞态) → 官方 FAQ「濒死时不能反馈除非被救回」+ V2-H「无尸体留牌」+ 终局后零副作用
 * - F1c: 对照——濒死被桃救回后反馈照常
 * - F2: post-await 状态漂移(等待期间来源失牌/失装) → 不得推 undefined 或抛 TypeError
 * - F3a/F3b: 安全面(P3a 伪造手牌 id / 伪造判定区 id / 仅判定区零窗)
 * - F4: F059×F026 枭姬交叉面(反馈拿走孙尚香装备 → 枭姬摸2)
 * - F5: F059×F052 义绝失效轴(黑牌封技 → 反馈零窗)
 * - F6: 自伤(source===player, 铁索传导自伤) → 拿己方装备/随机手牌牌数守恒
 * - F7: 标司马懿多点伤害(amount=2)恰 1 窗 + 闪电无来源零窗
 *
 * 移植勘正×1(F059-N1-PORT-1):F1a 期望 killerWeapon 由原件 'e1' 改 undefined——
 * 主公杀忠臣罚弃(Game.ts F001 #3,官方奖惩口径「弃置所有手牌和已装备的牌」)
 * 必然清武器,reviewer 判定书 F1a 文字段自述「罚弃清手清装」与原件期望值矛盾,
 * 系笔误; F1a-2(反贼杀忠臣无罚弃)/F1b(杀反贼无罚弃)武器留存期望不受影响。
 */
import { describe, it, expect, vi } from 'vitest';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 5,
): Card {
  return { id, name, suit, number, type, subType };
}

function mk5(heroes: [string, string, string, string, string] = ['liubei', 'simayi', 'sunquan', 'zhangjiao', 'huatuo']): Game {
  const players: PlayerConfig[] = heroes.map((h, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    heroId: h,
    faction: i === 1 ? 'wei' : 'shu',
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
  return game;
}

describe('reviewer 探针 r7·F059 反馈区选复审(找洞 + 交叉面,主树移植)', () => {
  it('F1a 致死伤害(5人局未终局):司马懿濒死无人救死亡 → 不应弹反馈窗、尸体不留牌、来源装备不被反馈剥夺', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 司马懿
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;
    const blade = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = blade;
    p1.hand = [makeCard('h1', '闪', 'basic')];

    const zonePrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          zonePrompts.push(player.id);
          // 模拟真实异步延迟(即使仅一个微任务/定时器)
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(true);
    // 官方 Wei FAQ:「司马懿濒死时是否可以发动【反馈】？不能，除非被救回」+ V2-H「无尸体留牌」
    // (F059-N1-PORT-1:killerWeapon 期望 undefined——主公杀忠臣罚弃必然清装备,见文件头勘正)
    expect({
      zonePrompts,
      corpseHand: p2.hand.map((c) => c?.id),
      killerWeapon: p1.equipment.weapon?.id,
    }).toEqual({
      zonePrompts: [],
      corpseHand: [],
      killerWeapon: undefined,
    });
  });

  it('F1a-2 致死伤害(反贼杀忠臣司马懿,无主公罚弃,游戏继续):不得弹窗、尸体不得留牌、反贼武器不得被剥夺', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 司马懿=忠臣
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');

    const zonePrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          zonePrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });
    expect(p2.isDead).toBe(true);
    expect({
      zonePrompts,
      corpseHand: p2.hand.map((c) => c?.id),
      killerWeapon: p1.equipment.weapon?.id,
    }).toEqual({
      zonePrompts: [],
      corpseHand: [],
      killerWeapon: 'e1',
    });
  });

  it('F1a-crash 真实对局零夹具注入崩溃:主公仅挂装备杀忠臣司马懿 → 主公罚弃清装后反馈回调崩 TypeError', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!; // 主公
    const p2 = game.getPlayer('p2')!; // 忠臣司马懿
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;
    p1.hand = []; // 仅装备
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await expect(
      game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' }),
    ).resolves.toBe(true);
    expect(p2.isDead).toBe(true);
    expect(p2.hand).toHaveLength(0);
  });

  it('F1b 致死伤害(触发终局 finished):死后不得弹反馈窗、终局后来源装备不得被剥夺', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 司马懿=最后反贼
    p1.identity = 'lord';
    p2.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p2.hp = 1;
    const blade = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = blade;

    const lostAfterFinish: string[] = [];
    game.getEventBus().on('equipLost', (e) => {
      if (game.getStatus() === 'finished') {
        lostAfterFinish.push(String(e.data.cardId));
      }
    });
    const zonePrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          zonePrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(game.getStatus()).toBe('finished');
    expect(p2.isDead).toBe(true);
    expect({
      zonePrompts,
      corpseHand: p2.hand.map((c) => c?.id),
      killerWeapon: p1.equipment.weapon?.id,
      lostAfterFinish,
    }).toEqual({
      zonePrompts: [],
      corpseHand: [],
      killerWeapon: 'e1',
      lostAfterFinish: [],
    });
  });

  it('F1c 对照:司马懿濒死被桃救回 → 反馈窗正常开启并点名拿到装备', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hp = 1;
    const peach = makeCard('peach1', '桃', 'basic', undefined, 'heart', 3);
    p2.hand = [peach];
    const blade = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = blade;

    const zonePrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p2' && prompt.message.includes('濒死')) {
          return { playerId: player.id, type: 'peach' as const, card: peach };
        }
        if (prompt.type === 'chooseFromZone') {
          zonePrompts.push(player.id);
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(false);
    expect(p2.hp).toBe(1);
    expect(zonePrompts).toEqual(['p2']);
    expect(p2.hand.map((c) => c.id)).toContain('e1');
    expect(p1.equipment.weapon).toBeUndefined();
  });

  it('F2 post-await 状态漂移:等待区选期间来源失装且手空 → 不抛 TypeError 且不向手牌推入 undefined', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const blade = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = blade;

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          // 模拟等待期间来源装备离槽(例如其他并发链/断局)
          (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = undefined;
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await expect(
      game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' }),
    ).resolves.toBe(true);
    expect(p2.hand.every((c) => c !== undefined)).toBe(true);
    expect(p2.hand).toHaveLength(0);
  });

  it('F2b post-await 状态漂移(手牌分支):等待区选期间来源手牌被清空 → 不得向手牌推入 undefined', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('h1', '闪', 'basic')];

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          p1.hand = [];
          return { playerId: player.id, type: 'none' as const, chosenCardId: HAND_RANDOM_PICK };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
    expect(p2.hand.every((c) => c !== undefined)).toBe(true);
    expect(p2.hand).toHaveLength(0);
  });

  it('F3a P3a 安全面:伪造手牌 cardId 不可点名指定 + 判定区牌不在候选且伪造判定区 id 不生效', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('h1', '闪', 'basic'), makeCard('h2', '桃', 'basic')];
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    p1.judgeCards = [makeCard('j_le', '乐不思蜀', 'trick', 'delay')];

    let seenIds: string[] = [];
    // 固定 random=0 → fallback 随机手牌必落 h1;恶意客户端点名 h2 必须被拒并回落随机(h1)
    const randSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (prompt.type === 'chooseFromZone') {
            seenIds = (prompt.cards ?? []).map((c) => c.id);
            return { playerId: player.id, type: 'none' as const, chosenCardId: 'h2' };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });
      await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
    } finally {
      randSpy.mockRestore();
    }

    expect(seenIds).toEqual(['e1']); // 判定区 j_le 与手牌均不可见下发
    expect(p2.hand.map((c) => c.id)).toEqual(['h1']); // 拒认点名 h2,回落随机 h1
    expect(p1.judgeCards.map((c) => c.id)).toEqual(['j_le']);

    // 再测伪造判定区 j_le:手牌只剩 h2 + 装备 e1,发送 j_le 不可偷判定区
    p2.hand = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'j_le' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
    expect(p1.judgeCards.map((c) => c.id)).toEqual(['j_le']);
    expect(p2.hand.map((c) => c.id)).toEqual(['h2']); // 回落随机手牌,判定区纹丝不动
  });

  it('F3b 仅判定区有牌(手牌+装备均空):官方「延时锦囊不属于对方的牌」→ 不开窗、判定区不动', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.judgeCards = [makeCard('j_le', '乐不思蜀', 'trick', 'delay')];
    let asked = false;
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') asked = true;
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
    expect(asked).toBe(false);
    expect(p1.judgeCards).toHaveLength(1);
    expect(p2.hand).toHaveLength(0);
  });

  it('F4 F059×F026 枭姬交叉面:反馈点名拿走孙尚香装备 → 孙尚香触发枭姬摸2张牌', async () => {
    const game = mk5(['sunshangxiang', 'simayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const ssx = game.getPlayer('p1')!;
    const smy = game.getPlayer('p2')!;
    (ssx as unknown as { equipment: Record<string, Card | undefined> }).equipment.armor = makeCard('bg1', '八卦阵', 'equip', 'armor');
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'bg1' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

    expect(smy.hand.map((c) => c.id)).toEqual(['bg1']);
    expect(ssx.equipment.armor).toBeUndefined();
    expect(ssx.hand).toHaveLength(2); // 枭姬摸 2
  });

  it('F5 F059×F052 义绝失效轴:司马懿非锁定技失效期受伤 → 反馈不开窗、零获牌', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('h1', '闪', 'basic')];
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = makeCard('e1', '青龙偃月刀', 'equip', 'weapon');
    game.setExtraState('yijueSkillDisabled_p2', true);

    let asked = false;
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') asked = true;
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

    expect(asked).toBe(false);
    expect(p2.hand).toHaveLength(0);
    expect(p1.equipment.weapon?.id).toBe('e1');
  });

  it('F6 自伤(source===player,如铁索传导自伤):拿己方装备入己手且发 equipLost;随机手牌守恒', async () => {
    const game = mk5();
    const p2 = game.getPlayer('p2')!;
    const shield = makeCard('e_self', '八卦阵', 'equip', 'armor');
    (p2 as unknown as { equipment: Record<string, Card | undefined> }).equipment.armor = shield;
    p2.hand = [makeCard('h_self', '闪', 'basic')];
    const lost: string[] = [];
    game.getEventBus().on('equipLost', (e) => lost.push(String(e.data.cardId)));

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          return { playerId: player.id, type: 'none' as const, chosenCardId: 'e_self' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await game.damage({ source: 'p2', target: 'p2', amount: 1, element: 'fire' });
    expect(p2.equipment.armor).toBeUndefined();
    expect(p2.hand.map((c) => c.id).sort()).toEqual(['e_self', 'h_self']);
    expect(lost).toEqual(['e_self']);

    // 再测自伤选 HAND_RANDOM_PICK:手牌数守恒(2→2)
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          return { playerId: player.id, type: 'none' as const, chosenCardId: HAND_RANDOM_PICK };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });
    await game.damage({ source: 'p2', target: 'p2', amount: 1, element: 'fire' });
    expect(p2.hand).toHaveLength(2);
    expect(new Set(p2.hand.map((c) => c.id)).size).toBe(2);
  });

  it('F7 标司马懿受2点伤害恰1窗 + 无来源伤害(闪电)0窗', async () => {
    const game = mk5();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('h1', '闪', 'basic'), makeCard('h2', '桃', 'basic')];
    let count = 0;
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseFromZone') {
          count++;
          return { playerId: player.id, type: 'none' as const, chosenCardId: HAND_RANDOM_PICK };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    // 无来源闪电伤害(先测,避免 3hp-2-1=0 死亡清手牌)
    await game.damage({ source: undefined, target: 'p2', amount: 1, element: 'thunder' });
    expect(count).toBe(0);
    expect(p2.hand).toHaveLength(0);

    // 再测一次 2 点伤害(先补血防死亡)
    p2.hp = p2.maxHp;
    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal' });
    expect(count).toBe(1);
    expect(p2.hand).toHaveLength(1);
  });
});
