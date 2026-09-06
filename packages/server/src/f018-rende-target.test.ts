import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';

/**
 * F018 仁德选目标/选牌 server 面(operator 2026-09-06 实测「没法指定把牌给谁」):
 * 离线 REST useSkill 动作链(handleHumanAction → event.data 透传 → 引擎 giveCards
 * 显式 targetIds/cardIds 权威消费)全链钉——引擎单测(f018-rende-target.test.ts)钉
 * cost 校验轴,本文件钉 wire 透传面(透传通道系 operator bug④ 批所建,防漂移)。
 * 驱动方式:OfflineGameMode 直驱(F014 同款夹具)。
 */

function makeCard(id: string, name: string): Card {
  return { id, name, suit: 'spade', number: 1, type: 'basic' } as Card;
}

afterEach(() => {
  vi.useRealTimers();
});

function makeMode(): { mode: OfflineGameMode; game: Game } {
  const mode = new OfflineGameMode({
    humanPlayerId: 'human_1',
    humanName: '玩家',
    humanHeroId: 'liubei', // 仁德持有者
    humanLineup: ['liubei', 'caocao', 'sunquan'],
    emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue(F014 同款夹具)
    mode: 'kof',
  });
  return { mode, game: mode.getGame() };
}

describe('F018:离线 useSkill 仁德显式目标/牌集全链', () => {
  it('useSkill rende targetIds+cardIds:显式两张交付(非缺省单张回落)', async () => {
    vi.useFakeTimers();
    const { mode, game } = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);

    const human = game.getPlayer('human_1')!;
    human.hand = [makeCard('r_s1', '杀'), makeCard('r_s2', '闪'), makeCard('r_s3', '桃')];

    // kof=2 人局(唯一他者=ai_1);显式性由「给了哪两张」区分:缺省回落只会给
    // 前 min=1 张(r_s1),显式 cardIds 必须恰好交付 r_s2+r_s3
    const ok = mode.handleHumanAction({
      type: 'useSkill',
      skillId: 'rende',
      targetIds: ['ai_1'],
      cardIds: ['r_s2', 'r_s3'],
    });
    await vi.advanceTimersByTimeAsync(50);

    expect(ok).toBe(true);
    expect(human.hand.map((c) => c.id)).toEqual(['r_s1']);
    const ai1Ids = game.getPlayer('ai_1')!.hand.map((c) => c.id);
    expect(ai1Ids).toContain('r_s2');
    expect(ai1Ids).toContain('r_s3');
    expect(ai1Ids).not.toContain('r_s1');

    // game:actionResult 如实上报成功(operator bug④ 先例:不再假成功)
    const actionResult = mode
      .drainEvents()
      .find((e) => e.event === 'game:actionResult');
    expect((actionResult?.data as { success?: boolean } | undefined)?.success).toBe(true);
  });

  it('非法牌集(伪造 id):handleHumanAction 受理但引擎整体拒绝,actionResult success=false 零副作用', async () => {
    vi.useFakeTimers();
    const { mode, game } = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);

    const human = game.getPlayer('human_1')!;
    human.hand = [makeCard('r_t1', '杀')];
    const ai1Before = game.getPlayer('ai_1')!.hand.map((c) => c.id);

    mode.handleHumanAction({
      type: 'useSkill',
      skillId: 'rende',
      targetIds: ['ai_1'],
      cardIds: ['r_t1', 'ghost_id'],
    });
    await vi.advanceTimersByTimeAsync(50);

    expect(human.hand.map((c) => c.id)).toEqual(['r_t1']); // 零副作用(cost 未执行)
    expect(game.getPlayer('ai_1')!.hand.map((c) => c.id)).toEqual(ai1Before);
    const actionResult = mode
      .drainEvents()
      .find((e) => e.event === 'game:actionResult');
    expect((actionResult?.data as { success?: boolean } | undefined)?.success).toBe(false);
  });
});
