import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById, STANDARD_HEROES } from '../src/heroes/standardHeroes.js';
import type { ResponseProvider, CardResponse } from '../src/effects/ResponseManager.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

/**
 * F027:荀彧——驱虎(限一次拼点)+ 节命(受伤令一名角色摸至X张)+ 拼点机制(债5)。
 *
 * 官方口径(sanguosha.cn hero-detail-35 + x.sanguosha.com hero/36 双源一手亲读,
 * reviewer 独立复核全中,spec claim ledger 在案):
 * - 驱虎:「出牌阶段限一次，你可以与一名体力值大于你的角色拼点。若你赢，该角色
 *   对其攻击范围内你选择的一名角色造成1点伤害；若你没赢，该角色对你造成1点伤害。」
 * - 节命:「当你受到1点伤害后，你可以令一名角色将手牌摸至X张（X为其体力上限且
 *   最多为5）。」——「摸至」=补齐语义(drawTo),非「摸X张」;源2「每当」逐点触发。
 * - 拼点(规则集口径,F026 spec 非目标预留):双方各选1手牌揭示,点数大者赢;
 *   点数相同=发起方没赢;拼点牌双双置入弃牌堆。
 *
 * 红先绿后分立红测(闭月家族+F026 双教训:全绿证不了穷举):
 * AC-1 拼点机制 5 用例:①大者赢 ②平局=没赢(边界) ③拼点牌入弃堆 ④0手牌拒 ⑤窗协议
 * AC-2 驱虎 5 用例:①限一次 ②目标门负面 ③赢面 source 断言 ④没赢自伤 ⑤拼点牌落账
 * AC-3 节命 6 用例:①摸至差值 ②≥X 零副作用 ③min(maxHp,5) 上限(maxHp≥6 夹具,
 *   reviewer 随批 note❶) ④目标含自己 ⑤每当逐点 ⑥非伤害不触发
 * AC-4 注册 + AC-5 AI 三 provider 拼点应答/驱虎发动门
 */

function makeCard(id: string, name: string, suit: Card['suit'], number: number, type: Card['type'] = 'trick', subType?: string): Card {
  return { id, name, suit, number, type, ...(subType ? { subType } : {}) } as unknown as Card;
}

interface GameOpts {
  /** 按座位序覆盖英雄(缺省全无名将防触发噪声) */
  heroes?: Array<{ id: string } | undefined>;
}

function makeGame(opts: GameOpts = {}): Game {
  // heroes=按座位序的覆盖表(缺省/undefined 位补无名将),恒 5 人(identity-5 要求)
  const ids = Array.from({ length: 5 }, (_, i) => opts.heroes?.[i]);
  const names = ['甲', '乙', '丙', '丁', '戊'];
  const players: PlayerConfig[] = ids.map((h, i) => ({
    id: `p${i + 1}`,
    name: names[i],
    heroId: h?.id ?? 'caocao',
    faction: 'wei',
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  // 归一主公+1 血加成(identity-5 seat0=lord 恒定,p1 maxHp+1 会干扰驱虎 hp 目标门
  // 与节命 X=min(maxHp,5) 断言)——按英雄定义还原
  const lord = game.getPlayer('p1')!;
  const lordDef = getHeroById(lord.heroId);
  if (lordDef) {
    lord.maxHp = lordDef.maxHp;
    lord.hp = lord.maxHp;
  }
  return game;
}

function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

/** 直接驱动 useSkill 通道(server GameRoom useSkill 同构) */
async function useSkill(
  game: Game,
  playerId: string,
  skillId: string,
  data: { targetIds?: string[]; cardIds?: string[] } = {},
): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const event = {
    type: 'phaseStart' as const,
    data: { phase: 'play', ...data },
    timestamp: Date.now(),
    cancelled: false,
  };
  return resolver.resolve(skillId, game, game.getPlayer(playerId)!, event);
}

/** 脚本化 provider:按 (playerId, prompt) 决策,缺省 Auto 兜底;记录所有窗供协议断言 */
function scriptedProvider(
  decide: (playerId: string, prompt: GamePrompt) => CardResponse | undefined,
): { provider: ResponseProvider; prompts: Array<{ playerId: string; prompt: GamePrompt }> } {
  const prompts: Array<{ playerId: string; prompt: GamePrompt }> = [];
  const fallback = new AutoResponseProvider();
  const provider: ResponseProvider = {
    async askForResponse(prompt: GamePrompt, player: import('../src/core/types.js').Player, game: Game) {
      prompts.push({ playerId: player.id, prompt });
      const decided = decide(player.id, prompt);
      if (decided) return decided;
      return fallback.askForResponse(prompt, player, game);
    },
  };
  return { provider, prompts };
}

/** 事件历史快照(节命逐点计数/伤害 source 断言面) */
function eventHistory(game: Game, type: string): Array<Record<string, unknown>> {
  return (game.getEventBus().getHistory?.() ?? [])
    .filter((e: { type: string }) => e.type === type)
    .map((e: { data?: Record<string, unknown> }) => e.data ?? {});
}

// ─────────────────────────── AC-4 注册面(先绿基线) ───────────────────────────

describe('F027 AC-4 荀彧注册', () => {
  it('标准池 22→23 将,xunyu 双技 DSL 全量', () => {
    expect(STANDARD_HEROES.length).toBe(27); // F039 批5c 曹丕入池 26→27
    const xunyu = getHeroById('xunyu');
    expect(xunyu).toBeDefined();
    expect(xunyu!.faction).toBe('wei');
    expect(xunyu!.maxHp).toBe(3);
    expect(xunyu!.gender).toBe('male');
    const skillIds = xunyu!.skills.map((s) => s.id);
    expect(skillIds).toContain('quihu');
    expect(skillIds).toContain('jieming');
    const quihu = xunyu!.skills.find((s) => s.id === 'quihu')!;
    expect(quihu.type).toBe('active');
    expect(quihu.trigger).toBe('phaseStart:play');
    // F021 限一次声明式轴
    expect(quihu.limitOncePerTurn).toBe(true);
    const jieming = xunyu!.skills.find((s) => s.id === 'jieming')!;
    expect(jieming.type).toBe('passive');
    expect(jieming.trigger).toBe('damageAfter');
  });
});

// ─────────────────────────── AC-1 拼点机制 ───────────────────────────

describe('F027 AC-1 拼点机制(债5)', () => {
  it('①双方各选1手牌揭示,点数大者赢(发起方大)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 3)]);
    const result = await game.pindian('p1', 'p2');
    expect(result).not.toBeNull();
    expect(result!.initiatorWins).toBe(true);
  });

  it('②点数相同=发起方没赢(边界红测:bug 藏处恰在边界)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 7)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 7)]);
    const result = await game.pindian('p1', 'p2');
    expect(result!.initiatorWins).toBe(false);
  });

  it('③拼点牌双双置入弃牌堆,不回手牌', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 9)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 4)]);
    await game.pindian('p1', 'p2');
    expect(game.getPlayer('p1')!.hand.length).toBe(0);
    expect(game.getPlayer('p2')!.hand.length).toBe(0);
    const ids = eventHistory(game, 'discardAfter')
      .flatMap((d) => (d.cards as Array<{ id: string }>) ?? [])
      .map((c) => c.id);
    expect(ids).toContain('c1');
    expect(ids).toContain('c2');
  });

  it('④0 手牌角色不可被发起(前提门红测)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 9)]);
    setHand(game, 'p2', []);
    expect(await game.pindian('p1', 'p2')).toBeNull();
    // 发起方自己 0 手牌同样拒
    setHand(game, 'p1', []);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 4)]);
    expect(await game.pindian('p1', 'p2')).toBeNull();
  });

  it('⑤串行双选窗协议:title=拼点,发起方窗先于目标窗,应答非己方手牌被权威拒', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 3), makeCard('c3', '桃', 'diamond', 5)]);
    const scripted = scriptedProvider((pid, prompt) => {
      if (prompt.title !== '拼点') return undefined;
      // 双方都点第一张(p1 只有一张;p2 应答 c2)——伪造跨窗应答他人在下例
      const pick = pid === 'p1' ? 'c1' : 'c2';
      return { playerId: pid, type: 'respondCard' as const, card: game.getPlayer(pid)!.hand.find((c) => c.id === pick) };
    });
    game.setResponseProvider(scripted.provider);
    const result = await game.pindian('p1', 'p2');
    expect(result!.initiatorWins).toBe(true);
    // 窗序:p1(发起方)→p2(目标),各恰一次,title 结构化标识
    expect(scripted.prompts.map((x) => x.playerId)).toEqual(['p1', 'p2']);
    expect(scripted.prompts[0].prompt.title).toBe('拼点');
    expect(scripted.prompts[1].prompt.title).toBe('拼点');
  });
});

// ─────────────────────────── AC-2 驱虎 ───────────────────────────

describe('F027 AC-2 驱虎(限一次拼点技)', () => {
  it('①出牌阶段限一次:同回合二次发动拒绝', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13), makeCard('c1b', '杀', 'spade', 12)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 3)]);
    const r1 = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r1.executed).toBe(true);
    const r2 = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r2.executed).toBe(false);
  });

  it('②目标门=体力值大于荀彧(hp≤自己不可选,负面红测)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p3', [makeCard('c3', '闪', 'heart', 3)]);
    // p3 压到与 p1 同血量(hp≤自己)——不可被发起(主公归一后 p1=xunyu hp3)
    game.getPlayer('p3')!.hp = 3;
    const r = await useSkill(game, 'p1', 'quihu', { targetIds: ['p3'] });
    expect(r.executed).toBe(false);
    // p1 手牌未被消耗(零部分执行)
    expect(game.getPlayer('p1')!.hand.length).toBe(1);
  });

  it('③赢面:该角色对其攻击范围内荀彧所选角色造成1点伤害,damage source=该角色非荀彧', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    // p1 hp3;目标 p2 hp4(体力值大于)——拼点 p1 大
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 3)]);
    const scripted = scriptedProvider((pid, prompt) => {
      if (prompt.type === 'respondCard' && prompt.title === '拼点') {
        const pick = pid === 'p1' ? 'c1' : 'c2';
        return { playerId: pid, type: 'respondCard' as const, card: game.getPlayer(pid)!.hand.find((c) => c.id === pick) };
      }
      if (prompt.type === 'chooseTarget') {
        // 荀彧选 p2 攻击范围内的 p3 吃伤害
        return { playerId: pid, type: 'chooseTarget' as const, targetIds: ['p3'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    const hp3Before = game.getPlayer('p3')!.hp;
    const r = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r.executed).toBe(true);
    // p3 掉 1 血,且伤害 source=p2(拼点对手)非 p1(荀彧)——节命触发轴的关键语义
    expect(game.getPlayer('p3')!.hp).toBe(hp3Before - 1);
    const dmg = eventHistory(game, 'damageAfter').filter((d) => d.target === 'p3');
    expect(dmg.length).toBe(1);
    expect(dmg[0].source).toBe('p2');
    expect(dmg[0].source).not.toBe('p1');
  });

  it('④没赢(平局):该角色对荀彧造成1点伤害', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 7)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 7)]);
    const scripted = scriptedProvider((pid, prompt) => {
      if (prompt.type === 'respondCard' && prompt.title === '拼点') {
        const pick = pid === 'p1' ? 'c1' : 'c2';
        return { playerId: pid, type: 'respondCard' as const, card: game.getPlayer(pid)!.hand.find((c) => c.id === pick) };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    const hp1Before = game.getPlayer('p1')!.hp;
    const r = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r.executed).toBe(true);
    expect(game.getPlayer('p1')!.hp).toBe(hp1Before - 1);
    const dmg = eventHistory(game, 'damageAfter').filter((d) => d.target === 'p1');
    expect(dmg.length).toBe(1);
    expect(dmg[0].source).toBe('p2');
  });

  it('⑤驱虎拼点牌双入弃牌堆回归(拼点机制复用一致性)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p2', [makeCard('c2', '闪', 'heart', 3)]);
    const scripted = scriptedProvider((pid, prompt) => {
      if (prompt.type === 'respondCard' && prompt.title === '拼点') {
        const pick = pid === 'p1' ? 'c1' : 'c2';
        return { playerId: pid, type: 'respondCard' as const, card: game.getPlayer(pid)!.hand.find((c) => c.id === pick) };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    const ids = eventHistory(game, 'discardAfter')
      .flatMap((d) => (d.cards as Array<{ id: string }>) ?? [])
      .map((c) => c.id);
    expect(ids).toContain('c1');
    expect(ids).toContain('c2');
  });

  it('⑥目标 0 手牌不可发起(拼点前提经驱虎目标门)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('c1', '杀', 'spade', 13)]);
    setHand(game, 'p2', []);
    const r = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r.executed).toBe(false);
    expect(game.getPlayer('p1')!.hand.length).toBe(1);
  });
});

// ─────────────────────────── AC-3 节命 ───────────────────────────

/** 对 p1 造成 amount 点伤害(驱动 damage() 真链) */
async function hurt(game: Game, targetId: string, amount: number): Promise<void> {
  await game.damage({ source: 'p5', target: targetId, amount, element: 'normal' });
}

/**
 * F034 修复(operator 2026-09-13 实测「节命没法选择目标」):v1 裁定「自动必发+
 * 目标=手牌最少者」偏离官方口径「你可以令一名角色」(可选发动+玩家自由选目标,
 * 含自己)——本组改窗应答驱动:每点伤害弹「发动+选目标」复合窗(chooseTarget,
 * 雷击 askForSkillTarget 族同型)。红先绿后:窗存在性/自由选目标/放弃/死人id/
 * 逐点决策 五用例对 v1 旧码确定性红;旧语义(摸至差值/≥X 零摸/min(maxHp,5)/
 * 含自己/heal 不触发)迁移为窗应答驱动回归钉。
 */
describe('F034 AC-3 节命(受伤后可选发动+自由选目标窗)', () => {
  it('①窗存在性:受伤后弹「发动节命+选目标」chooseTarget 窗恰1次,文案含节命', async () => {
    const game = makeGame({ heroes: [undefined, undefined, { id: 'xunyu' }] });
    const scripted = scriptedProvider(() => ({ playerId: 'p3', type: 'none', cancelled: true }));
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p3', 1);
    const windows = scripted.prompts.filter((x) => x.prompt.type === 'chooseTarget' && x.playerId === 'p3');
    expect(windows.length).toBe(1); // 旧码零窗(自动结算)即红
    expect(windows[0].prompt.message).toContain('节命');
    expect(windows[0].prompt.minTargets).toBe(1);
    expect(windows[0].prompt.maxTargets).toBe(1);
  });

  it('②自由选目标:应答选 p2(非手牌最少者)→ p2 摸至X,自动策略旧目标 p5 零变化', async () => {
    const game = makeGame({ heroes: [undefined, undefined, { id: 'xunyu' }] });
    // p5 手 0=全场最少(v1 自动策略必选它);p2 手 1=应答目标(maxHp4→X=4,补 3)——
    // 应答目标≠自动策略目标才有判别力(初版布景 p2 恰最少,两码同途,红相漏判)
    setHand(game, 'p1', [makeCard('a1', '杀', 'spade', 1), makeCard('a2', '闪', 'heart', 2), makeCard('a3', '桃', 'diamond', 3)]);
    setHand(game, 'p2', [makeCard('b1', '杀', 'spade', 1)]);
    setHand(game, 'p5', []);
    const p5Before = game.getPlayer('p5')!.hand.length;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p3', type: 'chooseTarget', targetIds: ['p2'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p3', 1);
    expect(game.getPlayer('p2')!.hand.length).toBe(4); // 摸至 X=4(补 3)——若仍走自动策略=摸 p5 即红
    expect(game.getPlayer('p5')!.hand.length).toBe(p5Before); // 旧自动目标零变化
    const triggers = eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming');
    expect(triggers.length).toBe(1);
    expect(triggers[0].targetIds).toEqual(['p2']);
  });

  it('③放弃不发动:应答 cancelled → 全场手牌零变化+零 skillTriggered(官方「你可以」)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', []);
    const before = game.getPlayer('p1')!.hand.length;
    const scripted = scriptedProvider(() => ({ playerId: 'p1', type: 'none', cancelled: true }));
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(before); // 旧码自动摸 3 即红
    expect(eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming').length).toBe(0);
  });

  it('④死人/不存在 id 零副作用(V2-A provider 不可信):应答 p9 → 零摸零触发', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', []);
    const before = game.getPlayer('p1')!.hand.length;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p1', type: 'chooseTarget', targetIds: ['p9'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(before);
    expect(eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming').length).toBe(0);
  });

  it('⑤逐点窗+逐点决策:amount=2 → 窗恰2次,第一点发动第二点放弃 → skillTriggered 恰1', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', []);
    setHand(game, 'p2', [makeCard('i1', '杀', 'spade', 1)]);
    let asked = 0;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        asked++;
        return asked === 1
          ? { playerId: 'p1', type: 'chooseTarget', targetIds: ['p2'] } // 第一点:摸 p2 至 4
          : { playerId: 'p1', type: 'none', cancelled: true }; // 第二点:放弃
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 2);
    expect(asked).toBe(2); // 「每当」逐点窗(旧码零窗即红)
    expect(game.getPlayer('p2')!.hand.length).toBe(4);
    const triggers = eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming');
    expect(triggers.length).toBe(1);
  });

  it('⑥摸至X差值(迁移钉,原AC-3①):应答选 p1(手3/maxHp4)→ 摸1至4,非摸X张', async () => {
    const game = makeGame({ heroes: [undefined, undefined, { id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('a1', '杀', 'spade', 1), makeCard('a2', '闪', 'heart', 2), makeCard('a3', '桃', 'diamond', 3)]);
    const p1Before = game.getPlayer('p1')!.hand.length;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p3', type: 'chooseTarget', targetIds: ['p1'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p3', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(p1Before + 1); // 差值语义:drawTo 非 drawN
  });

  it('⑦手牌已≥X 零摸但发动留痕(迁移钉,原AC-3②)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', Array.from({ length: 5 }, (_, i) => makeCard(`f${i}`, '杀', 'spade', i + 1)));
    const before = game.getPlayer('p1')!.hand.length;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p1', type: 'chooseTarget', targetIds: ['p1'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(before);
    expect(eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming').length).toBe(1);
  });

  it('⑧X=min(maxHp,5) 上限钉(迁移钉,原AC-3③):合成 maxHp6→摸至5', async () => {
    const game = makeGame({ heroes: [undefined, { id: 'xunyu' }] });
    game.getPlayer('p1')!.maxHp = 6;
    setHand(game, 'p1', [makeCard('g1', '杀', 'spade', 1), makeCard('g2', '闪', 'heart', 2)]);
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p2', type: 'chooseTarget', targetIds: ['p1'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p2', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(5); // min(6,5)=5,写成 maxHp 即红
  });

  it('⑨目标含持有者自己(迁移钉,原AC-3④):窗应答自己被接受', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', []);
    setHand(game, 'p2', [makeCard('h1', '杀', 'spade', 1)]);
    const before = game.getPlayer('p1')!.hand.length;
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p1', type: 'chooseTarget', targetIds: ['p1'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 1);
    expect(game.getPlayer('p1')!.hand.length).toBe(before + 3);
  });

  it('⑩受伤结算之外不触发(负面,原AC-3⑥:回血不触发)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('j1', '杀', 'spade', 1)]);
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p1', type: 'chooseTarget', targetIds: ['p2'] };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p1', 1);
    const handAfterHurt = game.getPlayer('p2')!.hand.length;
    expect(handAfterHurt).toBe(4); // 那次伤害发动并结算(p2 摸至 maxHp4)
    game.heal({ source: 'p1', target: 'p1', amount: 1 });
    expect(game.getPlayer('p2')!.hand.length).toBe(handAfterHurt); // heal 零摸牌
    const triggers = eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming');
    expect(triggers.length).toBe(1); // 仅那次伤害,heal 零触发
  });
});

// ─────────────── F034 顺手池:chooseTarget 窗应答严格计数(雷击族 length===count 对齐) ───────────────
// reviewer F034 复审 note(非阻断):节命窗取 targetIds?.[0](≥1 宽松)vs 雷击族
// triggerAskTargetSkills 严格 length===count(Game L438)。provider 不可信(V2-A):
// 多应答属越权应答形态,同族 fail-closed——节命=本点不发动,驱虎赢面=无伤害落定。

describe('F034 顺手池:chooseTarget 窗应答严格计数', () => {
  it('节命窗多应答 targetIds=[p2,p3] → 本点不发动,零摸零触发(宽松取[0]即红)', async () => {
    const game = makeGame({ heroes: [undefined, undefined, { id: 'xunyu' }] });
    setHand(game, 'p2', [makeCard('n1', '杀', 'spade', 1)]);
    const scripted = scriptedProvider((_pid, prompt) => {
      if (prompt.type === 'chooseTarget' && prompt.message.includes('节命')) {
        return { playerId: 'p3', type: 'chooseTarget', targetIds: ['p2', 'p3'] }; // 越权多应答
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    await hurt(game, 'p3', 1);
    expect(game.getPlayer('p2')!.hand.length).toBe(1); // 旧码取[0]摸 p2 至 4 即红
    expect(eventHistory(game, 'skillTriggered').filter((e) => e.skillId === 'jieming').length).toBe(0);
  });

  it('驱虎赢面窗多应答 targetIds=[p3,p9] → 无伤害落定(宽松取[0]即红)', async () => {
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    setHand(game, 'p1', [makeCard('o1', '杀', 'spade', 13)]);
    setHand(game, 'p2', [makeCard('o2', '闪', 'heart', 3)]);
    const scripted = scriptedProvider((pid, prompt) => {
      if (prompt.type === 'respondCard' && prompt.title === '拼点') {
        const pick = pid === 'p1' ? 'o1' : 'o2';
        return { playerId: pid, type: 'respondCard' as const, card: game.getPlayer(pid)!.hand.find((c) => c.id === pick) };
      }
      if (prompt.type === 'chooseTarget') {
        return { playerId: pid, type: 'chooseTarget' as const, targetIds: ['p3', 'p9'] }; // 越权多应答
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    const hp3Before = game.getPlayer('p3')!.hp;
    const r = await useSkill(game, 'p1', 'quihu', { targetIds: ['p2'] });
    expect(r.executed).toBe(true); // 拼点赢面成立,仅选目标应答越权
    expect(game.getPlayer('p3')!.hp).toBe(hp3Before); // 旧码取[0]落伤 p3 即红
    expect(eventHistory(game, 'damageAfter').filter((d) => d.target === 'p3').length).toBe(0);
  });
});

// ─────────────────────────── AC-5 AI 面 ───────────────────────────

describe('F027 AC-5 AI 面', () => {
  it('拼点窗应答:选最大点数手牌(三 provider 一致性——Auto 亲验)', async () => {
    const game = makeGame();
    const player = game.getPlayer('p2')!;
    player.hand = [makeCard('k1', '杀', 'spade', 3), makeCard('k2', '闪', 'heart', 13), makeCard('k3', '桃', 'diamond', 8)];
    const provider = new AutoResponseProvider();
    const prompt: GamePrompt = { type: 'respondCard', message: '拼点:选一张手牌', title: '拼点' };
    const response = await provider.askForResponse(prompt, player, game);
    expect(response.type).toBe('respondCard');
    expect(response.card?.id).toBe('k2');
  });

  it('AIDecisionEngine 驱虎发动门:有手牌+存在体力>自己目标才发动;无手牌不发动', async () => {
    const { AIDecisionEngine } = await import('../src/ai/AIDecisionEngine.js');
    const game = makeGame({ heroes: [{ id: 'xunyu' }] });
    const p1 = game.getPlayer('p1')!;
    const engine = new AIDecisionEngine(game);
    // 无手牌 → 不发动驱虎
    setHand(game, 'p1', []);
    const action = engine.decidePlayPhase(p1);
    expect(!(action.type === 'useSkill' && action.skillId === 'quihu')).toBe(true);
    // 有手牌(满血桃=tryPlayCard 不可出,落到技能决策)+ p2 hp>p1 → 发动
    setHand(game, 'p1', [makeCard('m1', '桃', 'diamond', 5)]);
    setHand(game, 'p2', [makeCard('m2', '闪', 'heart', 3)]);
    game.getPlayer('p2')!.hp = game.getPlayer('p2')!.maxHp;
    const action2 = engine.decidePlayPhase(p1);
    expect(action2.type).toBe('useSkill');
    expect(action2.skillId).toBe('quihu');
    expect(action2.targetIds?.length).toBe(1);
    const target = game.getPlayer(action2.targetIds![0])!;
    expect(target.hp).toBeGreaterThan(p1.hp);
    expect(target.hand.length).toBeGreaterThan(0);
  });
});
