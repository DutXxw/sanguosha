// F039 批5b-2:流离(大乔)——「当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】
// 转移给你攻击范围内的一名其他角色」(operator 000475 一手贴文)
// spec: docs/features/F039-flip-consumer-heroes.md 批5b
// 实现面:杀单目标结算头部显式驱动(CardEffectResolver.tryLiuliRedirect,据守同形态)。
// 窗链=确认(F034 AI 保守)→弃牌窗(v1 手牌域,兜底首张)→转移目标窗(候选集权威单点,
// 伪造/非法=转移跳过代价保留=V2-A)。钩点位=cardTargeted 前,最终目标一次 emit。
// 纪律:手牌开局全量钉(确定性)/once 监听先于触发(f039 家族三次教训)。
// 红轮预期:AC-1 声明(流离缺位)/AC-2 窗(缺位=无窗)/AC-3 全链/AC-4 越权候选 fail-closed
// /AC-9 兜底首张=真红;AC-5 空候选无窗/AC-6 空手无窗/AC-7 AI 保守=负向钉红相即绿(预期)。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number = 1): Card {
  return { id, name, suit, number, type };
}

interface LiuliScript {
  confirm?: 'accept' | 'decline';
  discardId?: string;
  bogusDiscard?: boolean;
  redirectTo?: string;
}

interface RecordedPrompt {
  playerId: string;
  type?: string;
  title?: string;
  liuliConfirm?: boolean;
}

function makeProvider(script: LiuliScript) {
  const prompts: RecordedPrompt[] = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isLiuliConfirm =
        prompt.type === 'optionalConfirm' &&
        (prompt.skillOptions ?? []).some((s) => s.skillId === 'liuli');
      prompts.push({ playerId: player.id, type: prompt.type, title: prompt.title, liuliConfirm: isLiuliConfirm });
      if (isLiuliConfirm) {
        if (script.confirm === 'accept') return { playerId: player.id, type: 'none' as const, skillId: 'liuli' };
        return { playerId: player.id, type: 'none' as const };
      }
      if (prompt.type === 'chooseFromRevealed' && prompt.title?.includes('流离')) {
        return {
          playerId: player.id,
          type: 'none' as const,
          chosenCardId: script.bogusDiscard ? 'nonexistent-card' : script.discardId,
        };
      }
      if (prompt.type === 'chooseTarget' && prompt.message?.includes('流离')) {
        return {
          playerId: player.id,
          type: 'none' as const,
          targetIds: script.redirectTo ? [script.redirectTo] : [],
        };
      }
      return { playerId: player.id, type: 'none' as const }; // 闪窗等一律不响应
    },
  };
  return { prompts, provider };
}

async function makeGame(script: LiuliScript, extraPlayers: PlayerConfig[] = []) {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    { id: 'p1', name: '大乔方', heroId: 'daqiao', faction: 'wu' },
    { id: 'p2', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
    ...extraPlayers,
  ];
  const game = new Game({ players, mode: 'identity-5' });
  const { prompts, provider } = makeProvider(script);
  game.setResponseProvider(provider);
  await game.start();
  // 手牌开局全量钉
  game.getPlayer('p0')!.hand = [makeCard('slash1', '杀', 'basic', 'spade', 7)];
  game.getPlayer('p1')!.hand = [makeCard('cost1', '闪', 'basic', 'heart', 3)];
  game.getPlayer('p2')!.hand = [];
  for (const p of extraPlayers) game.getPlayer(p.id)!.hand = [];
  return { game, prompts };
}

async function slashAt(game: Game, targetId: string): Promise<{ success: boolean }> {
  const events: Array<{ skillId?: string; from?: string; to?: string }> = [];
  game.getEventBus().on('skillTriggered', (e: { skillId?: string; redirectedSlashFrom?: string; redirectedSlashTo?: string }) => {
    if (e.skillId === 'liuli') events.push({ skillId: e.skillId, from: e.redirectedSlashFrom, to: e.redirectedSlashTo });
  });
  const r = await game.useCard('p0', 'slash1', [targetId]);
  return { success: r.success };
}

describe('F039 批5b-2 AC-1:流离声明形态(据守同构)', () => {
  it('daqiao 双技:国色+流离;流离零 trigger/零 effect/零 interaction(装配单分诊共存面)', () => {
    const hero = getHeroById('daqiao');
    expect(hero!.skills).toHaveLength(2);
    const liuli = hero!.skills.find((s) => s.id === 'liuli');
    expect(liuli).toBeDefined();
    expect(liuli!.name).toBe('流离');
    expect(liuli!.interaction).toBeUndefined();
    expect(liuli!.trigger).toBeUndefined();
    expect(liuli!.effect ?? []).toHaveLength(0);
  });
});

describe('F039 批5b-2 AC-2:确认窗两态(「你可以」F034 可选纪律)', () => {
  it('拒绝:无转移——杀原路结算在 p1(dodge 窗归 p1,伤害归 p1),零 skillTriggered', async () => {
    const { game, prompts } = await makeGame({ confirm: 'decline' });
    const p1 = game.getPlayer('p1')!;
    const hpBefore = p1.hp;
    await slashAt(game, 'p1');
    expect(prompts.some((x) => x.liuliConfirm && x.playerId === 'p1')).toBe(true); // 窗弹出
    expect(p1.hp).toBe(hpBefore - 1); // 原目标承伤
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'cost1')).toBe(false); // 未弃牌
  });

  it('发动全链:弃牌入堆+转移 p2(dodge/伤害归 p2,p1 无伤)+skillTriggered 事件', async () => {
    const { game, prompts } = await makeGame({ confirm: 'accept', discardId: 'cost1', redirectTo: 'p2' });
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const events: Array<{ to?: string }> = [];
    game.getEventBus().on('skillTriggered', (e) => {
      const d = e.data as { skillId?: string; redirectedSlashTo?: string };
      if (d.skillId === 'liuli') events.push({ to: d.redirectedSlashTo });
    });
    await game.useCard('p0', 'slash1', ['p1']);
    expect(events.some((e) => e.to === 'p2')).toBe(true);
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'cost1')).toBe(true); // 弃牌入堆
    expect(p1.hand).toHaveLength(0);
    expect(p1.hp).toBe(p1.maxHp); // 大乔无伤
    expect(p2.hp).toBe(p2.maxHp - 1); // 新目标承伤(未出闪)
    expect(prompts.filter((x) => x.liuliConfirm && x.playerId === 'p2')).toHaveLength(0); // 转移后不回钩
  });
});

describe('F039 批5b-2 AC-4:候选集权威单点+fail-closed', () => {
  it('范围外候选伪造应答=转移跳过且弃牌代价保留,杀原路结算在 p1(V2-A)', async () => {
    const { game } = await makeGame(
      { confirm: 'accept', discardId: 'cost1', redirectTo: 'p3' },
      [{ id: 'p3', name: '远方', heroId: 'caocao', faction: 'wei' }], // 4 人环:p1→p3 距离 2>1 射程
    );
    const p1 = game.getPlayer('p1')!;
    const p3 = game.getPlayer('p3')!;
    const events: unknown[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      const d = e.data as { skillId?: string };
      if (d.skillId === 'liuli') events.push(e);
    });
    await game.useCard('p0', 'slash1', ['p1']);
    expect(events).toHaveLength(0); // 无转移
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'cost1')).toBe(true); // 弃牌代价保留
    expect(p1.hp).toBe(p1.maxHp - 1); // 杀原路结算
    expect(p3.hp).toBe(p3.maxHp); // 范围外候选零伤
  });

  it('无合法候选(唯一候选位死亡)=零窗(确认窗不弹)', async () => {
    const { game, prompts } = await makeGame({ confirm: 'accept', redirectTo: 'p2' });
    game.getPlayer('p2')!.isDead = true; // 唯一其他角色死亡
    await game.useCard('p0', 'slash1', ['p1']);
    expect(prompts.some((x) => x.liuliConfirm)).toBe(false); // 无窗
    const p1 = game.getPlayer('p1')!;
    expect(p1.hand).toHaveLength(1); // 未弃牌
  });
});

describe('F039 批5b-2 AC-6/7:门禁与保守纪律(负向钉,红相预期绿)', () => {
  it('空手=无窗零副作用(杀原路)', async () => {
    const { game, prompts } = await makeGame({ confirm: 'accept', redirectTo: 'p2' });
    game.getPlayer('p1')!.hand = [];
    await game.useCard('p0', 'slash1', ['p1']);
    expect(prompts.some((x) => x.liuliConfirm)).toBe(false);
    const p1 = game.getPlayer('p1')!;
    expect(p1.hp).toBe(p1.maxHp - 1);
  });

  it('AI 三 provider 保守不发动(all-none 应答)=杀原路(F034)', async () => {
    const { game } = await makeGame({}); // 无脚本=全 none
    const p1 = game.getPlayer('p1')!;
    await game.useCard('p0', 'slash1', ['p1']);
    expect(p1.hp).toBe(p1.maxHp - 1); // 未转移,原目标承伤
    expect(p1.hand).toHaveLength(1); // 未弃牌
  });

  it('兜底首张:伪造 chosenCardId=弃第一张手牌(消耗语义,解围同款)', async () => {
    const { game } = await makeGame({ confirm: 'accept', bogusDiscard: true, redirectTo: 'p2' });
    await game.useCard('p0', 'slash1', ['p1']);
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'cost1')).toBe(true); // 首张(唯一)手牌被弃
    const p2 = game.getPlayer('p2')!;
    expect(p2.hp).toBe(p2.maxHp - 1); // 转移仍成立
  });
});
