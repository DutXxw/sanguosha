import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';

/**
 * F034 server wire 护栏钉(节命「发动+选目标」复合窗,operator 实测「节命没法
 * 选择目标」修复):server 零改动——SocketResponseProvider.chooseTarget 分支
 * (F014 现成)透传 targetIds,engine 节命窗经既有 game:prompt 通道到达人类。
 * 本文件钉三条 wire 事实:①窗到达人类且携带 allowSelfTarget(新协议字段下行,
 * client 可点集扩依此)②respond+targetIds=[自己](官方「一名角色」含自己)→
 * 补齐结算 ③pass → 零摸牌。engine handler 行为面=f027-xunyu.test.ts(引擎
 * 单源不重复);布景=f014-leiji-target.test.ts 同款(引擎直驱防 AI 决策不确定性)。
 */

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade'): Card {
  return { id, name, suit, number: 1, type } as Card;
}

afterEach(() => {
  vi.useRealTimers();
});

function makeMode() {
  return new OfflineGameMode({
    humanPlayerId: 'human_1',
    humanName: '玩家',
    humanHeroId: 'xunyu', // F034:人类=荀彧(节命持有者,被打触发)
    humanLineup: ['xunyu', 'caocao', 'sunquan'],
    emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue(f014 同款夹具)
    mode: 'kof',
  });
}

/** 引擎直驱:ai_1 出杀打人类(人类 0 手牌无闪)→ 1 伤 → 节命窗挂起 */
function driveToJiemingPrompt(mode: OfflineGameMode): { game: Game; done: Promise<unknown> } {
  const game = mode.getGame();
  game.getPlayer('human_1')!.hand = []; // 无闪直吃 1 伤
  const slash = makeCard('f34_slash', '杀', 'basic', 'spade');
  game.getPlayer('ai_1')!.hand = [slash];
  const done = game.useCard('ai_1', slash.id, ['human_1']);
  return { game, done };
}

/** 有界收尾:后续弹窗全 pass(游戏后台回合的无关窗不进断言) */
async function settlePassing(mode: OfflineGameMode): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await vi.advanceTimersByTimeAsync(50);
    const prompts = mode.drainEvents().filter((e) => e.event === 'game:prompt');
    if (prompts.length === 0) return;
    for (const p of prompts) {
      void p;
      mode.handleHumanAction({ type: 'pass' });
    }
  }
}

describe('F034:节命询问窗上 wire(chooseTarget + allowSelfTarget)', () => {
  async function nextPrompt(mode: OfflineGameMode, type: string) {
    await vi.advanceTimersByTimeAsync(50);
    return mode
      .drainEvents()
      .find((e) => e.event === 'game:prompt' && (e.data as { type?: string }).type === type);
  }

  it('人类受 1 伤 → drain 含节命 chooseTarget 窗,allowSelfTarget 下行(钉 wire+新字段)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { done } = driveToJiemingPrompt(mode);

    // 闪询问窗先到(0 手牌也下发,fake timers 不走 30s 超时)——pass 不出闪直吃 1 伤
    expect(await nextPrompt(mode, 'respondCard')).toBeDefined();
    mode.handleHumanAction({ type: 'pass' });

    const ask = await nextPrompt(mode, 'chooseTarget');
    expect(ask).toBeDefined();
    const d = ask!.data as {
      minTargets?: number;
      maxTargets?: number;
      message?: string;
      allowSelfTarget?: boolean;
    };
    expect(d.message).toContain('节命');
    expect(d.minTargets).toBe(1);
    expect(d.maxTargets).toBe(1);
    expect(d.allowSelfTarget).toBe(true); // client 可点集扩依此字段(F034 协议轴)

    mode.handleHumanAction({ type: 'pass' });
    await settlePassing(mode);
    await done;
  });

  it('respond targetIds=[自己](官方含自己)→ 自己摸至 maxHp3(0→3)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { game, done } = driveToJiemingPrompt(mode);
    // 先 pass 闪窗(同上),伤害落定后节命窗才挂起
    await nextPrompt(mode, 'respondCard');
    mode.handleHumanAction({ type: 'pass' });
    await nextPrompt(mode, 'chooseTarget');

    expect(mode.handleHumanAction({ type: 'respond', targetIds: ['human_1'] })).toBe(true);
    await settlePassing(mode);
    await done;
    // 人类荀彧 maxHp3、被清空手 0 → X=min(3,5)=3 → 补 3(drawTo 非 drawN)
    expect(game.getPlayer('human_1')!.hand.length).toBe(3);
  });

  it('pass 放弃 → 零摸牌(官方「你可以」合法弃权,零副作用)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { game, done } = driveToJiemingPrompt(mode);
    // 先 pass 闪窗(同上),伤害落定后节命窗才挂起
    await nextPrompt(mode, 'respondCard');
    mode.handleHumanAction({ type: 'pass' });
    await nextPrompt(mode, 'chooseTarget');

    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await settlePassing(mode);
    await done;
    expect(game.getPlayer('human_1')!.hand.length).toBe(0);
  });
});
