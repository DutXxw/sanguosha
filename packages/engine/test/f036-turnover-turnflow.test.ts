import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

/**
 * F036 批4a:翻面回合流债2 收口——engine 回合流消费面
 * spec: docs/features/F036-hero-pool-batch4.md 批4a(2026-09-13 宪宪_review 放行回执:
 * 拦截位裁定=beginPlayerTurn 头部——turnsBegun 自增之后、观星/相位分诊之前,
 * 「跳过后 turnsBegun 仍+1」钉死;设计注① turnsBegun 序矛盾)
 * 官方口径(源3 BWIKI 翻面概念页,留观②已销案):「武将牌已经背面朝上的角色于
 * 其回合开始前翻回正面,然后跳过该回合。」
 * 红测清单:AC-1 跳回合全相位负面钉 / AC-2 回合计数不漂移 / AC-4 turnOver 回环 e2e
 */

function makeCard(id: string, name: string, type: Card['type'], subType?: string): Card {
  return { id, name, suit: 'spade', number: 1, type, subType } as Card;
}

// 2 人 1v1:无 lineup(轮换不激活,摸牌恒 2 张,手牌数全程可算);p0=座位0 先手
function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '先手', heroId: 'liubei', faction: 'shu' },
    { id: 'p1', name: '后手', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: '1v1' });
  // 确定性桩:不出桃/无懈(引擎确定性基线,f007/bingliang 同范式)
  game.setResponseProvider({
    askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
  });
  game.start();
  return game;
}

describe('F036 批4a:翻面回合流收口', () => {
  it('AC-1:背面朝上角色回合开始翻回正面+跳过全相位(零相位事件/零摸牌/延时锦囊留存/续下家)', async () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!;
    p1.isTurnedOver = true;
    p1.judgeCards.push(makeCard('delay1', '乐不思蜀', 'trick', 'delay'));
    const handBefore = p1.hand.length;

    const phaseEvents: string[] = [];
    game.getEventBus().on('phaseStart', (e) =>
      phaseEvents.push(`${String(e.data.player)}:${String(e.data.phase)}`),
    );

    game.endPlayPhase();
    await game.endDiscardPhase();

    expect(p1.isTurnedOver).toBe(false); // 官方「回合开始前翻回正面」
    // 状态下行源钉:getState 投影(Player 全量 spread)随翻正即时可见——AC-3 wire 双通道的数据源面
    expect(game.getState().players.find((p) => p.id === 'p1')!.isTurnedOver).toBe(false);
    expect(p1.hand.length).toBe(handBefore); // 跳过=零摸牌
    expect(p1.judgeCards).toHaveLength(1); // 判定区留存(不结算不弃置)
    expect(game.getCurrentPlayer().id).toBe('p0'); // 跳过后续下家(2人局回到p0)
    // 负面钉:p1 名下官方四真实相位(判定/摸牌/出牌/弃牌)零发生——精确等值
    // ['p1:prepare'](prepare=引擎回合开始路标,结构上先于 beginPlayerTurn 拦截位,
    // 零技能消费者;跳过回合=官方「回合发生但无阶段」的标记面)
    expect(phaseEvents.filter((e) => e.startsWith('p1:'))).toEqual(['p1:prepare']);
  });

  it('AC-2a:跳过回合仍占计数位(turnsBegun 自增不缺位)+turnSkipped 事件', async () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!;
    p1.isTurnedOver = true;

    const skipped: Record<string, unknown>[] = [];
    game.getEventBus().on('turnSkipped', (e) => skipped.push({ ...e.data }));

    const turns = game as unknown as { turnsBegun: number };
    game.endPlayPhase();
    await game.endDiscardPhase();

    // 组成:开局p0(1) + p1跳过(2,reviewer 设计注①:回合发生语义自增) + 续p0(3)
    expect(turns.turnsBegun).toBe(3);
    expect(skipped).toEqual([{ player: 'p1', flippedBack: true }]);
    expect(p1.isTurnedOver).toBe(false);
  });

  it('AC-2b:翻面跳过仍占回合位——主公座位环 round++ 恰一次不漂移', async () => {
    const game = makeGame();
    const p0 = game.getPlayer('p0')!; // 座位0=主公位
    p0.isTurnedOver = true;

    // p0 交棒 → p1 真实回合(round 保持 1)
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getCurrentPlayer().id).toBe('p1');
    expect(game.getState().roundNumber).toBe(1);

    // p1 交棒 → 环回主公座位:round 1→2 恰一次(跳过不减不加),主公翻正后跳过续 p1
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getState().roundNumber).toBe(2);
    expect(p0.isTurnedOver).toBe(false);
    expect(game.getCurrentPlayer().id).toBe('p1');
  });

  it('AC-4:turnOver 声明式回环 e2e——翻转可见→下回合跳过→再下回合恢复', async () => {
    const game = makeGame();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;

    // trigger 选 debugAction(回合流永不发出)防 phaseStart:play 自动触发污染真实回合;
    // 效果由 resolver.resolve 手动驱动(声明式通道与 skills.test.ts turnOver 同款)
    game.getSkillResolver().register({
      id: 'test_turnover_f036',
      name: '翻面',
      description: 'test',
      type: 'active',
      trigger: 'debugAction',
      effect: [{ type: 'turnOver' }],
    });

    const skillEvents: Record<string, unknown>[] = [];
    game.getEventBus().on('skillTriggered', (e) => skillEvents.push({ ...e.data }));

    // ① 声明式效果立即翻转(targetIds=['p1'])+ skillTriggered turnedOver 态可见
    game.getSkillResolver().resolve('test_turnover_f036', game, p0, {
      type: 'debugAction',
      data: { targetIds: ['p1'] },
      timestamp: Date.now(),
      cancelled: false,
    });
    expect(p1.isTurnedOver).toBe(true);
    expect(skillEvents).toEqual([
      expect.objectContaining({
        skillId: 'test_turnover_f036',
        player: 'p0',
        target: 'p1',
        turnedOver: true,
      }),
    ]);

    // ② p0 交棒 → p1 回合跳过(翻正+零摸牌+回合回到 p0)
    const p1HandMid = p1.hand.length;
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(p1.isTurnedOver).toBe(false);
    expect(game.getCurrentPlayer().id).toBe('p0');
    expect(p1.hand.length).toBe(p1HandMid);

    // ③ p0 再交棒 → p1 真实回合恢复(正常摸牌装配,满摸 2)
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getCurrentPlayer().id).toBe('p1');
    expect(p1.hand.length).toBe(p1HandMid + 2);
  });
});
