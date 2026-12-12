/**
 * F058 青龙追杀=完整再使用(spec docs/features/F058-qinglong-chase-resolution.md §五,
 * 验收锚点=reviewer 探针移植)。
 * 探针 provenance:
 * - B1-B13(13 例)移植自 sg-probe-f055-r3/zz-review-probe-r5.test.ts(宪宪_review
 *   审阅侧预研,13/13 红@3cef298=HEAD 红相基线),断言逐位保留。
 *   移植勘正×1(PORT-2):B2 dodge 预期原件 ['p2','p2'] → ['p2','p2','p2']——追2 是
 *   完整使用事件必开闪窗(p2 手空=询问无牌 none→命中),debug trace 亲采确认执行序,
 *   原件漏计追2 闪窗询问与其自身桩逻辑(「被问即记录」)矛盾。
 * - D3 移植自同树 zz-review-probe-r6.test.ts 借刀原杀 cardUsed 案(原件用例名 B12,
 *   spec v1.2 更名 D3 防撞号;cardUsed 口径定案=使用轴一律发、打出轴不发)。
 * - D2 为 spec AC 表新增(非探针原件):追杀记使用轴不记打出轴不双记(F021 克己
 *   判定面),断言 extraState 双轴计数。
 * 官方语义(gltjk 规则集3.0 装备牌页青龙条目+太史慈例+F057 §二 claim ledger):
 *   追杀=对目标「使用一张【杀】」的完整使用事件(无距离限制、不计次数),目标可
 *   再出闪;追杀被闪 → 青龙可链式再追;酒只加成原杀;元素属性随追杀牌本身;目标
 *   合法性不豁免(空城/流离照常);原杀记 dodged=true,伤害由追杀自身结算。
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
  number = 1,
): Card {
  return { id, name, suit, number, type, subType };
}

function pile(game: Game): Card[] {
  return game.getState().discardPile as Card[];
}

function equip(game: Game, playerId: string, slot: string, card: Card): void {
  (game.getPlayer(playerId)!.equipment as Record<string, Card | undefined>)[slot] = card;
}

type Logs = { dodge: string[]; qinglong: string[]; leiji: string[]; other: string[] };

/** 桩 provider:闪窗出手中第一张闪;青龙窗出手中第一张杀;雷击窗计数后放弃;其余 none */
function chaseProvider(game: Game, log: Logs) {
  return {
    askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
      const pid = player.id;
      const types = (prompt.cardFilter?.types ?? []) as string[];
      const msg = prompt.message ?? '';
      if (JSON.stringify(prompt).includes('雷击')) log.leiji.push(pid);
      if (prompt.type === 'respondCard' && msg.includes('青龙')) {
        log.qinglong.push(pid);
        const next = game.getPlayer(pid)!.hand.find((c) => c.name === '杀');
        return (next ? { type: 'respondCard', card: next } : { type: 'none' }) as never;
      }
      if (prompt.type === 'respondCard' && types.includes('dodge')) {
        log.dodge.push(pid);
        const d = game.getPlayer(pid)!.hand.find((c) => c.name === '闪');
        return (d ? { type: 'respondCard', card: d } : { type: 'none' }) as never;
      }
      log.other.push(`${pid}:${prompt.type}`);
      return { playerId: pid, type: 'none' } as never;
    },
  };
}

function mk(targetHeroId: string, sourceHeroId = 'guanyu'): { game: Game; log: Logs } {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '杀使用者', heroId: sourceHeroId, faction: 'shu' },
    { id: 'p2', name: '目标', heroId: targetHeroId, faction: 'qun' },
    { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
    { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  const log: Logs = { dodge: [], qinglong: [], leiji: [], other: [] };
  game.setResponseProvider(chaseProvider(game, log));
  game.start();
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
  equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5));
  return { game, log };
}

describe('F058 青龙追杀=完整再使用(可再闪+可链式再追+雷击交叉面)', () => {
  it('B1 再闪:目标有两张闪——第一张闪原杀、第二张闪追杀,双方零伤害,两杀两闪全入堆', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']); // 追杀窗恰开一次(第二次预门:手无杀)
    expect(log.dodge).toEqual(['p2', 'p2']); // 官方:追杀是完整使用,目标可再闪
    expect(p2.hp).toBe(hp2); // 追杀也被闪 → 零伤害
    expect(p1.hand).toHaveLength(0);
    expect(p2.hand).toHaveLength(0);
    for (const id of ['k1', 'k2', 'd1', 'd2']) {
      expect(pile(game).filter((c) => c.id === id)).toHaveLength(1); // 各恰一次入堆
    }
  });

  it('B2 链式再追:追杀被闪后青龙再次发动(太史慈例)——两窗两追,末杀命中 1 点', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic'), makeCard('k3', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1', 'p1']); // 原杀被闪→追1;追1被闪→青龙再发动→追2
    // 移植勘正×1(PORT-2):dodge 预期原件 ['p2','p2'] → ['p2','p2','p2']——桩「被问
    // 即记录」,追杀=完整使用事件 → 追2 k3 落地必开闪窗(p2 手空=询问无牌 none→命中);
    // debug trace 亲采(原杀 d1/追1 d2/追2 空手三次 DODGE + 两窗 QL + hp-1 + 三杀入堆),
    // 原件漏计追2 闪窗询问,与其自身桩逻辑矛盾(F059 PORT-1 同构:原件对自身行为
    // 预测笔误,官方语义自洽推勘)。
    expect(log.dodge).toEqual(['p2', 'p2', 'p2']);
    expect(p2.hp).toBe(hp2 - 1); // 追2 无闪可挡 → 恰 1 点(非酒非属性)
    expect(p1.hand).toHaveLength(0); // 三张杀全部作为三次使用消耗
    expect(pile(game).filter((c) => c.name === '杀')).toHaveLength(3); // 每张杀各入堆恰一次
  });

  it('B3 酒加成绑定原杀:酒只加成被闪的原杀(用即消耗),追杀伤害恒 1', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('j9', '酒', 'basic', undefined, 'spade', 9), makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    const hp2 = p2.hp;
    expect((await game.useCard('p1', 'j9', [])).success).toBe(true);

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']);
    expect(p2.hp).toBe(hp2 - 1); // 官方:酒归原杀(被闪同耗),追杀=普通 1 点
  });

  it('B4 属性/防具随追杀牌重判:火杀被闪后普通杀追杀 vs 藤甲——追杀无效,零伤害', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic', 'fire', 'spade', 7), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    equip(game, 'p2', 'armor', makeCard('tj', '藤甲', 'equip', 'armor', 'spade', 2));
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']); // 火杀不被藤甲免疫 → 被闪 → 追杀窗开
    expect(p2.hp).toBe(hp2); // 官方:追杀=普通杀,对藤甲无效(旧实现按原火杀落地=属性错配)
  });

  it('B5 空城:目标打出手里最后一张闪进入空城——追杀不可指定其为目标,零伤害且素材不误耗', async () => {
    const { game, log } = mk('zhugeliang');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.dodge).toEqual(['p2']);
    expect(p2.hp).toBe(hp2); // 官方:空城=不能成为杀的目标 → 青龙追杀无合法目标
    expect(p1.hand.some((c) => c.id === 'k2')).toBe(true); // 无合法目标=不消耗素材
  });

  it('B6 雷击再触发(F014 口径:打出闪即触发):目标对原杀与追杀各打出一张闪——雷击询问两次', async () => {
    const { game, log } = mk('zhangjiao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.dodge).toEqual(['p2', 'p2']);
    expect(log.leiji).toHaveLength(2); // 每打出一张闪=一次独立雷击触发事实(两次均放弃)
    expect(p2.hp).toBe(hp2); // 追杀亦被闪 → 零伤害
  });

  it('B7 事件叙事:原杀记为「被闪避」,追杀是独立一次使用(cardUsed×2 / cardEffect 先 dodged=true 后命中)', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const effects: { cardName: string; dodged: boolean }[] = [];
    const used: string[] = [];
    game.getEventBus().on('cardEffect', (e) => {
      effects.push({ cardName: e.data.cardName as string, dodged: e.data.dodged as boolean });
    });
    game.getEventBus().on('cardUsed', (e) => {
      used.push(e.data.cardId as string);
    });
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']);
    // 官方:原杀 k1 被闪(事件=dodged),追杀 k2 是另一次完整使用(独立 cardUsed)
    expect(used).toEqual(['k1', 'k2']);
    expect(effects.filter((e) => e.cardName === '杀')).toEqual([
      { cardName: '杀', dodged: true },
      { cardName: '杀', dodged: false },
    ]);
    expect(p2.hp).toBe(hp2 - 1); // 追杀无闪可挡 → 1 点
  });

  it('B8 八卦阵:判红视为闪原杀 → 青龙窗开;追杀需闪时八卦阵重判(两次判定)', async () => {
    // 规则面(provenance 2026-12-12,gltjk 官方规则集3.0 装备牌页页面级一手亲采):
    //    青龙「被目标角色使用的【闪】抵消时」× 八卦阵「视为使用/打出一张【闪】」→ 文本推导成立;
    //    该页无八卦×青龙的逐字 FAQ 例(诚实边界)。引擎同族先例:护驾代出闪在触发块内。
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    let judges = 0;
    game.getEventBus().on('judgeBefore', () => {
      judges += 1;
    });
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [];
    equip(game, 'p2', 'armor', makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2));
    const hp2 = p2.hp;
    // 判定牌序:先红(原杀被八卦闪)后黑(追杀时八卦失效,且无手牌闪)——draw 取数组尾
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jb', '杀', 'basic', undefined, 'spade', 8));
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jr', '桃', 'basic', undefined, 'heart', 3));

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']); // 八卦视为闪=原杀被闪抵消 → 青龙可发动
    expect(judges).toBe(2); // 「每当你需要使用或打出一张闪时」各判一次
    expect(p2.hp).toBe(hp2 - 1); // 追杀:八卦判黑且无手牌闪 → 命中 1 点
  });

  it('B9 同位结构性面·贯石斧:八卦阵判红视为闪——贯石斧应可弃2张强制命中', async () => {
    // 与 B8 同根:八卦闪把 dodged 置真后,旧码武器后处理嵌在 if(!dodged) 闪窗块内被
    // 短路。规则面 provenance 同 B8(贯石斧文本同页一手:「被目标角色使用的【闪】
    // 抵消时」);本例证明这不是青龙独有,是触发块位置的结构性问题。
    const { game } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const guanshiAsks: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if ((prompt.message ?? '').includes('贯石斧')) {
          guanshiAsks.push(player.id);
          return { playerId: player.id, type: 'respondCard' } as never; // 发动:弃2张强制命中
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('a1', '桃', 'basic', undefined, 'heart', 3), makeCard('a2', '闪', 'basic', undefined, 'heart', 2)];
    equip(game, 'p1', 'weapon', makeCard('gs', '贯石斧', 'equip', 'weapon', 'diamond', 5));
    p2.hand = [];
    equip(game, 'p2', 'armor', makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2));
    const hp2 = p2.hp;
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jr', '桃', 'basic', undefined, 'heart', 3)); // 八卦判红

    await game.useCard('p1', 'k1', ['p2']);
    expect(guanshiAsks).toEqual(['p1']); // 八卦视为闪=被闪抵消 → 贯石斧可发动
    expect(p2.hp).toBe(hp2 - 1); // 弃 a1/a2 → 此杀依然命中
  });

  it('B10 流离对追杀生效(官方例:马岱/大乔——青龙不影响目标合法性):大乔闪掉原杀后把追杀流离给他人', async () => {
    const { game, log } = mk('daqiao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    let liuliConfirms = 0;
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const pid = player.id;
        const msg = prompt.message ?? '';
        if (prompt.type === 'optionalConfirm' && (prompt.skillOptions ?? []).some((s) => s.skillId === 'liuli')) {
          liuliConfirms += 1;
          return (liuliConfirms >= 2 ? { skillId: 'liuli' } : { type: 'none' }) as never; // 原杀不流离,只流离追杀
        }
        if (prompt.type === 'chooseFromRevealed') {
          return { discardCard: p2.hand.find((c) => c.name === '桃') } as never; // 流离弃牌代价
        }
        if (prompt.type === 'chooseTarget') return { targetIds: ['p3'] } as never; // 转移给邻座曹仁
        if (prompt.type === 'respondCard' && msg.includes('偃月刀触发')) {
          log.qinglong.push(pid);
          const next = p1.hand.find((c) => c.name === '杀');
          return (next ? { type: 'respondCard', card: next } : { type: 'none' }) as never;
        }
        if (prompt.type === 'respondCard' && ((prompt.cardFilter?.types ?? []) as string[]).includes('dodge')) {
          log.dodge.push(pid);
          const d = game.getPlayer(pid)!.hand.find((c) => c.name === '闪');
          return (d ? { type: 'respondCard', card: d } : { type: 'none' }) as never;
        }
        return { playerId: pid, type: 'none' } as never;
      },
    });
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic'), makeCard('t1', '桃', 'basic', undefined, 'heart', 3)];
    p3.hand = [];
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']);
    expect(liuliConfirms).toBe(2); // 官方:追杀是完整使用 → 大乔再度「成为杀的目标」→ 流离可发动
    expect(p2.hp).toBe(hp2); // 追杀被流离,大乔不掉血(旧实现 auto-hit 直接打在大乔身上)
    expect(p3.hp).toBe(hp3 - 1); // 曹仁吃下被流离的追杀
    expect(p2.hand.some((c) => c.id === 't1')).toBe(false); // 流离弃牌代价已付
  });

  it('B11 借刀场景(他人回合):持青龙者被借刀出杀被闪——追杀同样完整再使用,目标可再闪,无回合/阶段门', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    // 青刀移到持械者 p2 手上(p1 是借刀使用者=回合角色,p2 是杀的使用者但非回合角色)
    equip(game, 'p1', 'weapon', undefined as never);
    equip(game, 'p2', 'weapon', makeCard('ql2', '青龙偃月刀', 'equip', 'weapon', 'spade', 5));
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const pid = player.id;
        const msg = prompt.message ?? '';
        const types = (prompt.cardFilter?.types ?? []) as string[];
        if (prompt.type === 'respondCard' && msg.includes('偃月刀触发')) {
          log.qinglong.push(pid);
          const next = game.getPlayer(pid)!.hand.find((c) => c.name === '杀');
          return (next ? { type: 'respondCard', card: next } : { type: 'none' }) as never;
        }
        if (prompt.type === 'respondCard' && msg.includes('借刀杀人')) {
          const next = game.getPlayer(pid)!.hand.find((c) => c.name === '杀'); // 持械者应借刀出杀
          return (next ? { type: 'respondCard', card: next } : { type: 'none' }) as never;
        }
        if (prompt.type === 'respondCard' && types.includes('dodge')) {
          log.dodge.push(pid);
          const d = game.getPlayer(pid)!.hand.find((c) => c.name === '闪');
          return (d ? { type: 'respondCard', card: d } : { type: 'none' }) as never;
        }
        return { playerId: pid, type: 'none' } as never;
      },
    });
    p1.hand = [makeCard('jd', '借刀杀人', 'trick', 'immediate', 'spade', 12)];
    p2.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p3.hand = [makeCard('d1', '闪', 'basic'), makeCard('d2', '闪', 'basic')];
    const hp3 = p3.hp;

    const r = await game.useCard('p1', 'jd', ['p2', 'p3']);
    expect(r.success).toBe(true);
    expect(log.qinglong).toEqual(['p2']); // 追杀窗问的是杀的使用者(非回合角色)
    expect(log.dodge).toEqual(['p3', 'p3']); // 目标对原杀与追杀各闪一次
    expect(p3.hp).toBe(hp3); // 两闪两杀 → 零伤害
  });

  it('B12 无双(吕布持青龙):原杀与追杀各需两张闪抵消——四闪全出,零伤害', async () => {
    const { game, log } = mk('sunquan', 'lvbu');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [
      makeCard('d1', '闪', 'basic'),
      makeCard('d2', '闪', 'basic', undefined, 'heart', 2),
      makeCard('d3', '闪', 'basic', undefined, 'club', 3),
      makeCard('d4', '闪', 'basic', undefined, 'diamond', 4),
    ];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']);
    expect(log.dodge).toHaveLength(4); // 官方:无双「你使用的杀需两张闪抵消」对追杀这张杀同样成立
    expect(p2.hp).toBe(hp2);
  });

  it('B13 属性传导:普通杀被闪后火杀追杀命中横置目标——火焰伤害沿铁索传导', async () => {
    const { game, log } = mk('sunquan');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic', 'fire', 'spade', 7)];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(log.qinglong).toEqual(['p1']);
    expect(p2.hp).toBe(hp2 - 1); // 追杀无闪可挡 → 命中
    expect(p3.hp).toBe(hp3 - 1); // 官方:命中的是火杀 → 火焰伤害沿铁索传导(旧实现按原普通杀落地=不传导)
  });

  it('D2 克己记账面:追杀记使用轴(slashUsedThisTurn 原杀+追杀=2)不记打出轴(slashPlayedThisTurn 不双记)', async () => {
    // F021 克己判定=使用+打出双轴;spec §三记账迁移:追杀素材消耗 recordSlashPlay:false,
    // 使用轴由内层 resolveSlash 单点记账。旧码缺第 5 参=追杀素材消耗误记打出轴(M4 红)。
    const { game } = mk('sunquan', 'lvmeng');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')]; // 只闪原杀,追杀命中
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(p2.hp).toBe(hp2 - 1); // 追杀命中(结算事实成立)
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(2); // 原杀+追杀各 +1 使用轴
    const played = game.getExtraState('slashPlayedThisTurn_p1') as number | undefined;
    expect(played ?? 0).toBe(0); // 打出轴不双记(追杀素材消耗已显式关账)
  });

  it('D3 借刀原杀 cardUsed(使用轴口径自洽):持械者出杀命中=一次 cardUsed,与借刀牌并存', async () => {
    // cardUsed 口径定案(spec §三,裁定并批):使用轴的杀一律发 cardUsed、打出轴不发。
    // 旧码借刀自出杀路径直接 resolveSlash 绕过 useCard 前置 emit=零 cardUsed(探针
    // r6 原件用例名 B12,spec v1.2 更名 D3)。cardUsed 唯一消费方=client ReplayScreen。
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const used: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if ((prompt.message ?? '').includes('借刀杀人')) {
          const next = game.getPlayer(player.id)!.hand.find((c) => c.name === '杀');
          return (next ? { type: 'respondCard', card: next } : { type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    for (const p of game.getAlivePlayers()) {
      p.hand = [];
      (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
      p.judgeCards = [];
    }
    game.getEventBus().on('cardUsed', (e) => {
      used.push(e.data.cardId as string);
    });
    game.getPlayer('p1')!.hand = [makeCard('jd', '借刀杀人', 'trick', 'immediate', 'spade', 12)];
    game.getPlayer('p2')!.hand = [makeCard('k1', '杀', 'basic')];
    (game.getPlayer('p2')!.equipment as Record<string, Card | undefined>).weapon = makeCard('zl', '诸葛连弩', 'equip', 'weapon', 'diamond', 1);
    const hp3 = game.getPlayer('p3')!.hp;

    const r = await game.useCard('p1', 'jd', ['p2', 'p3']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p3')!.hp).toBe(hp3 - 1); // 持械者确实使用了杀并命中(使用事实成立)
    expect(used).toContain('jd'); // 借刀牌自身
    expect(used).toContain('k1'); // 官方:持械者「使用杀」=可观测的一次 cardUsed(回放渲染依赖)
  });

  it('JX-1 奸雄×追杀:追杀牌=造伤之牌,曹操奸雄从弃堆获得追杀牌(F058 行为变化正面钉)', async () => {
    // F058 官方语义推论(spec §三/B7):追杀是独立使用事件、伤害由追杀牌自身结算
    // → 奸雄「受到伤害后可获得对你造成伤害的牌」获得的是追杀牌本身(旧形态 auto-hit
    // 用原杀造伤,奸雄拿原杀)。effects.test.ts 旧钉「青龙追加杀入弃牌堆」目标曹操
    // 即因此过时(实现批翻转落账),本钉反向钉住新行为防回归(debug trace 亲采)。
    const { game } = mk('caocao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')]; // 只闪原杀,追杀命中
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(p2.hp).toBe(hp2 - 1); // 追杀命中(伤害事实成立)
    expect(p2.hand.some((c) => c.id === 'k2')).toBe(true); // 奸雄获得造伤之牌=追杀牌 k2
    expect((pile(game) as Card[]).some((c) => c.id === 'k2')).toBe(false); // 不再留弃堆
  });
});
