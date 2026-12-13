/**
 * F060 验收锚点:reviewer 探针 r8 主树移植(宪宪_review 同族故障模式审计,
 * 预研交接判定书 0001797045461576;原件 sg-probe-f055-r3/zz-review-probe-r8.test.ts,
 * 断言逐位保留;主树基线验证 2026-12-12 @681992a 8红/1绿逐位吻合在案)。
 *
 * 审计根因(F059 N-F059-1 同族追根):Game.enterDyingState 无人救死亡分支、killPlayer
 * 之前前移 emit('damageAfter')(V2-H 余留② `8615d82`,未走 F218,误信「官方遗计对
 * 致死伤害仍触发」历史假前提)。
 *
 * F218 双一手官方口径证伪(2026-12-12 reviewer 页面级亲采):
 * 1. gltjk 官方规则集 3.0:
 *    - flow/damage: 扣减体力 → (4)造成伤害后 → (5)受到伤害后(逐一列举 奸雄/反馈/刚烈/遗计/节命/放逐)
 *    - flow/decreaselife + flow/neardeath: 体力≤0 先插入濒死结算;无人救则插入死亡结算;濒死完毕再回伤害事件
 *    - flow/death: 「死亡角色于死亡结算中，不能发动任何于此结算流程中未列举的技能。」
 *    - rule/principle: 「角色因受到伤害而进入濒死状态，先结算插入的濒死事件，濒死结算完毕再继续结算伤害事件。」
 *    → 无人救死亡者在到达(5)「受到伤害后」之前已死亡离场,全族「受到伤害后」技能一律不得发动。
 * 2. 爱奇艺三国杀 OL《游戏FAQ集合【魏国武将】》四条逐字:
 *    曹操奸雄/郭嘉遗计/司马懿反馈/夏侯惇刚烈 濒死均「不能，除非被救回」。
 *
 * 检验面(D1a-D6 红 + D5 救回对照绿):
 * - D1a/D1b: 曹丕放逐致死弹窗+翻面摸牌数值污染 / 终局后仍弹窗+skillTriggered
 * - D2a/D2b: 荀彧节命死人连弹 2 窗补满 / 终局后仍弹窗
 * - D3a/D3b: 夏侯惇刚烈死人反噬凶手 / 终局后鬼才改判窗消耗手牌+judgeAfter
 * - D4: 郭嘉遗计死前非法摸 2 → 曹丕行殇白赚 2 张堆牌
 * - D6: KOF 换将阵亡前将仍弹放逐窗
 * - D5: 桃救回对照四技全过(救回路径走 damage() 存活侧,不受根因修影响)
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
  number = 5,
): Card {
  return { id, name, suit, number, type, subType };
}

function mk5(heroes: [string, string, string, string, string]): Game {
  const players: PlayerConfig[] = heroes.map((h, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    heroId: h,
    faction: 'wei',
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

describe('F060·enterDyingState 前移 damageAfter 同族根因批(r8 主树移植)', () => {
  it('D1a 曹丕放逐(非终局致死):无人救死亡后不得弹放逐窗、不得令其他存活角色翻面/摸牌', async () => {
    const game = mk5(['liubei', 'caopi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!; // 反贼
    const p2 = game.getPlayer('p2')!; // 忠臣曹丕
    const p3 = game.getPlayer('p3')!; // 主公
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    p3.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;

    const fangzhuPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseTarget' && prompt.message.includes('放逐')) {
          fangzhuPrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, targetIds: ['p3'] };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    // 2 点致死伤害(1-2=-1):若放逐误发,X=maxHp-hp=3-(-1)=4(甚至超过 maxHp!)
    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(true);
    expect({
      fangzhuPrompts,
      p3TurnedOver: p3.isTurnedOver,
      p3HandCount: p3.hand.length,
    }).toEqual({
      fangzhuPrompts: [],
      p3TurnedOver: false,
      p3HandCount: 0,
    });
  });

  it('D1b 曹丕放逐(终局 finished 致死):终局后不得弹窗、不得令主公翻面/摸牌/发 skillTriggered', async () => {
    const game = mk5(['liubei', 'caopi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!; // 主公
    const p2 = game.getPlayer('p2')!; // 最后反贼曹丕
    p1.identity = 'lord';
    p2.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p2.hp = 1;

    const triggeredAfterFinish: string[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      if (game.getStatus() === 'finished') triggeredAfterFinish.push(String(e.data.skillId));
    });

    const fangzhuPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseTarget' && prompt.message.includes('放逐')) {
          fangzhuPrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, targetIds: ['p1'] };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(game.getStatus()).toBe('finished');
    expect(p2.isDead).toBe(true);
    expect({
      fangzhuPrompts,
      p1TurnedOver: p1.isTurnedOver,
      // 主公杀最后反贼应有击杀奖励摸 3 张;若放逐误发会再多摸 3 张变成 6 张!
      p1HandCount: p1.hand.length,
      triggeredAfterFinish,
    }).toEqual({
      fangzhuPrompts: [],
      p1TurnedOver: false,
      p1HandCount: 3,
      triggeredAfterFinish: [],
    });
  });

  it('D2a 荀彧节命(非终局 2 点致死):无人救死亡后不得连弹 2 窗、不得令队友补牌', async () => {
    const game = mk5(['liubei', 'xunyu', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 忠臣荀彧
    const p3 = game.getPlayer('p3')!; // 主公(maxHp=4)
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    p3.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;

    const jiemingPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
          jiemingPrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, targetIds: ['p3'] };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(true);
    expect({
      jiemingPrompts,
      p3HandCount: p3.hand.length,
    }).toEqual({
      jiemingPrompts: [],
      p3HandCount: 0,
    });
  });

  it('D2b 荀彧节命(终局 finished 致死):终局后不得弹窗、不得令存活角色补牌/发 skillTriggered', async () => {
    const game = mk5(['liubei', 'xunyu', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 最后反贼荀彧
    const p3 = game.getPlayer('p3')!; // 存活忠臣
    p1.identity = 'lord';
    p2.identity = 'rebel';
    p3.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p2.hp = 1;

    const triggeredAfterFinish: string[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      if (game.getStatus() === 'finished') triggeredAfterFinish.push(String(e.data.skillId));
    });
    const jiemingPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
          jiemingPrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, targetIds: ['p3'] };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(game.getStatus()).toBe('finished');
    expect({
      jiemingPrompts,
      p3HandCount: p3.hand.length,
      triggeredAfterFinish,
    }).toEqual({
      jiemingPrompts: [],
      p3HandCount: 0,
      triggeredAfterFinish: [],
    });
  });

  it('D3a 夏侯惇刚烈(非终局致死):官方 FAQ「夏侯惇濒死时能否发动刚烈？不能，除非被救回」→ 不得判定/反噬', async () => {
    const game = mk5(['liubei', 'xiahoudun', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!; // 反贼
    const p2 = game.getPlayer('p2')!; // 忠臣夏侯惇
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p1.hp = 4;
    p2.hp = 1;
    // 播种牌堆顶为黑桃(非红桃 → 若刚烈触发必反噬 1 伤)
    (game.getState().cardPile as unknown as Card[]).push(makeCard('gj_s', '杀', 'basic', undefined, 'spade', 7));

    const judgeEvents: string[] = [];
    game.getEventBus().on('judgeBefore', (e) => judgeEvents.push(String(e.data.source)));

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(true);
    expect({
      judgeEvents,
      p1Hp: p1.hp,
    }).toEqual({
      judgeEvents: [],
      p1Hp: 4,
    });
  });

  it('D3b 夏侯惇刚烈(终局 finished 致死 + 场上司马懿鬼才):不得触发刚烈判定、不得在终局后弹鬼才窗/发 judgeAfter', async () => {
    const game = mk5(['liubei', 'xiahoudun', 'simayi', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!; // 主公
    const p2 = game.getPlayer('p2')!; // 最后反贼夏侯惇
    const p3 = game.getPlayer('p3')!; // 存活忠臣司马懿(手握牌可鬼才)
    p1.identity = 'lord';
    p2.identity = 'rebel';
    p3.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p2.hp = 1;
    const gcCard = makeCard('gc1', '闪', 'basic', undefined, 'heart', 2);
    p3.hand = [gcCard];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('gj_s2', '杀', 'basic', undefined, 'spade', 7));

    const guicaiPrompts: string[] = [];
    const judgeAfterFinished: string[] = [];
    game.getEventBus().on('judgeAfter', (e) => {
      if (game.getStatus() === 'finished') judgeAfterFinished.push(String(e.data.source));
    });
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.message.includes('鬼才')) {
          guicaiPrompts.push(player.id);
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'card' as const, card: gcCard };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(game.getStatus()).toBe('finished');
    expect({
      guicaiPrompts,
      judgeAfterFinished,
      simayiHandCount: p3.hand.length,
    }).toEqual({
      guicaiPrompts: [],
      judgeAfterFinished: [],
      simayiHandCount: 1,
    });
  });

  it('D4 郭嘉遗计(致死 × 曹丕行殇):官方 FAQ「郭嘉濒死时不能发动遗计除非被救回」→ 曹丕行殇不得白赚 2 张非法遗计牌', async () => {
    const game = mk5(['liubei', 'guojia', 'caopi', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!; // 反贼
    const p2 = game.getPlayer('p2')!; // 忠臣郭嘉(空手空装)
    const p3 = game.getPlayer('p3')!; // 存活曹丕(行殇)
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    p3.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p2.hp = 1;
    (game.getState().cardPile as unknown as Card[]).push(
      makeCard('yj_a', '桃', 'basic', undefined, 'heart', 3),
      makeCard('yj_b', '无中生有', 'trick', undefined, 'heart', 7),
    );
    const pileBefore = game.getState().cardPile.length;

    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'optionalConfirm' && prompt.skillOptions?.some((o) => o.skillId === 'xingshang')) {
          return { playerId: player.id, type: 'none' as const, skillId: 'xingshang' };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p2.isDead).toBe(true);
    expect({
      caopiHand: p3.hand.map((c) => c.id).sort(),
      pileDelta: pileBefore - game.getState().cardPile.length,
    }).toEqual({
      caopiHand: [], // 郭嘉死前本是空手,曹丕行殇不应白赚 2 张非法遗计牌!
      pileDelta: 0,
    });
  });

  it('D5 对照(濒死被桃救回):曹丕放逐/荀彧节命/夏侯惇刚烈/郭嘉遗计在被救回后均正常发动', async () => {
    // 1. 曹丕被桃救回 → 放逐照发(hp=1, maxHp=3 → X=2)
    {
      const game = mk5(['liubei', 'caopi', 'sunquan', 'zhangjiao', 'huatuo']);
      const p2 = game.getPlayer('p2')!;
      const p3 = game.getPlayer('p3')!;
      p2.hp = 1;
      const peach = makeCard('pch1', '桃', 'basic', undefined, 'heart', 3);
      p2.hand = [peach];
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p2' && prompt.message.includes('濒死')) {
            return { playerId: player.id, type: 'peach' as const, card: peach };
          }
          if (prompt.type === 'chooseTarget' && prompt.message.includes('放逐')) {
            return { playerId: player.id, type: 'none' as const, targetIds: ['p3'] };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });
      await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
      expect(p2.isDead).toBe(false);
      expect(p2.hp).toBe(1);
      expect(p3.isTurnedOver).toBe(true);
      expect(p3.hand).toHaveLength(2);
    }

    // 2. 荀彧被桃救回 → 节命照发
    {
      const game = mk5(['liubei', 'xunyu', 'sunquan', 'zhangjiao', 'huatuo']);
      const p2 = game.getPlayer('p2')!;
      const p3 = game.getPlayer('p3')!;
      p2.hp = 1;
      const peach = makeCard('pch2', '桃', 'basic', undefined, 'heart', 3);
      p2.hand = [peach];
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p2' && prompt.message.includes('濒死')) {
            return { playerId: player.id, type: 'peach' as const, card: peach };
          }
          if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
            return { playerId: player.id, type: 'none' as const, targetIds: ['p3'] };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });
      await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
      expect(p2.isDead).toBe(false);
      expect(p3.hand).toHaveLength(Math.min(p3.maxHp, 5));
    }

    // 3. 夏侯惇被桃救回 → 刚烈照发反噬
    {
      const game = mk5(['liubei', 'xiahoudun', 'sunquan', 'zhangjiao', 'huatuo']);
      const p1 = game.getPlayer('p1')!;
      const p2 = game.getPlayer('p2')!;
      p1.hp = 4;
      p2.hp = 1;
      const peach = makeCard('pch3', '桃', 'basic', undefined, 'heart', 3);
      p2.hand = [peach];
      (game.getState().cardPile as unknown as Card[]).push(makeCard('gj_ok', '杀', 'basic', undefined, 'spade', 9));
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p2' && prompt.message.includes('濒死')) {
            return { playerId: player.id, type: 'peach' as const, card: peach };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });
      await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
      expect(p2.isDead).toBe(false);
      expect(p1.hp).toBe(3);
    }

    // 4. 郭嘉被桃救回 → 遗计照发摸 2
    {
      const game = mk5(['liubei', 'guojia', 'sunquan', 'zhangjiao', 'huatuo']);
      const p2 = game.getPlayer('p2')!;
      p2.hp = 1;
      const peach = makeCard('pch4', '桃', 'basic', undefined, 'heart', 3);
      p2.hand = [peach];
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          if (player.id === 'p2' && prompt.message.includes('濒死')) {
            return { playerId: player.id, type: 'peach' as const, card: peach };
          }
          return { playerId: player.id, type: 'none' as const };
        },
      });
      await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
      expect(p2.isDead).toBe(false);
      expect(p2.hand).toHaveLength(2);
    }
  });

  it('D6 KOF 换将致死:前将曹丕阵亡换后将荀彧上场 → 阵亡前将不得弹放逐窗、替补后将亦不得承接前将伤害触发节命', async () => {
    const game = new Game({
      mode: 'kof',
      players: [
        { id: 'p0', name: '先手', heroId: 'liubei', faction: 'shu', lineup: ['liubei', 'guanyu', 'zhangfei'] },
        { id: 'p1', name: '后手', heroId: 'caopi', faction: 'wei', lineup: ['caopi', 'xunyu', 'guojia'] },
      ],
    });
    game.start();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.hand = [];
    p1.hand = [];
    p1.hp = 1;

    const skillPrompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'chooseTarget' && (prompt.message.includes('放逐') || prompt.message.includes('节命'))) {
          skillPrompts.push(prompt.message.includes('放逐') ? 'fangzhu' : 'jieming');
          await new Promise((r) => setTimeout(r, 5));
          return { playerId: player.id, type: 'none' as const, targetIds: ['p0'] };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    await game.damage({ source: 'p0', target: 'p1', amount: 1, element: 'normal', cardId: 'k1', cardName: '杀' });

    expect(p1.heroId).toBe('xunyu'); // 已换将上场
    expect(p1.isDead).toBe(false);
    expect({
      skillPrompts,
      p0TurnedOver: p0.isTurnedOver,
      p0HandCount: p0.hand.length,
    }).toEqual({
      skillPrompts: [],
      p0TurnedOver: false,
      p0HandCount: 0,
    });
  });
});
