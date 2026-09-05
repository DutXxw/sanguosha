import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';

/**
 * F012 批A(体验优化⑬,operator 2026-09-05 07:14 三点诉求①数量提示):
 * offline 数量提示零呈现缺口(侦察实锤:OfflineGameMode phaseStart L412-419
 * 仅做 req=0 autoEnd,req>0 不合成 discardPrompt——pass 被拒但玩家不知道
 * 要弃几张)。修法=judgeAfter 同构先例(L441-446「与 GameRoom 在线通道
 * 同构」注记在案):req>0 合成 discardPrompt{type:'discard',minCards=
 * maxCards=req} → emitToHuman('game:prompt')。B' 形态(管家 001762 裁定):
 * 提示语义裸 emit,不挂 askForResponse(offline case 'discard' 不经
 * provider 是两模式同构现状,挂窗=30s 超时假生命周期)。
 * 本文件钉 wire 面;client 消费(prompt 条文案+工具栏多选门禁)=组件契约
 * 测试+实机目验(零 jsdom 文化,F011 AC-5 校准同款)。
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
    humanHeroId: 'liubei',
    humanLineup: ['liubei', 'caocao', 'sunquan'],
    emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue(judge-visibility 同款夹具)
    mode: 'kof',
  });
}

describe('F012:offline 弃牌阶段数量提示上 wire(game:prompt B\' 形态)', () => {
  it('req>0:人类出牌阶段过牌进弃牌 → drain 含 discard 型 prompt(RED:当前零合成)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = mode.getGame();
    expect(game.getCurrentPlayer().id).toBe('human_1');

    // 夹具:人类塞到 6 张基本牌 → req=handCount-hp>0(6-4=2),牌面全基本牌
    // 免无懈窗假红(judge-visibility 同款确定性手段)
    const human = game.getPlayer('human_1')!;
    human.hand = [
      makeCard('f012_h1', '杀', 'basic'),
      makeCard('f012_h2', '闪', 'basic'),
      makeCard('f012_h3', '杀', 'basic', 'heart'),
      makeCard('f012_h4', '闪', 'basic', 'heart'),
      makeCard('f012_h5', '杀', 'basic', 'club'),
      makeCard('f012_h6', '闪', 'basic', 'club'),
    ];
    const req = game.getDiscardRequirement('human_1');
    expect(req).toBeGreaterThan(0);

    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await vi.advanceTimersByTimeAsync(300); // endPlayPhase 装配弃牌窗

    const promptEv = mode
      .drainEvents()
      .find((e) => e.event === 'game:prompt' && (e.data as { type?: string }).type === 'discard');
    expect(promptEv).toBeDefined(); // RED:phaseStart 白名单不合成 discardPrompt
    const d = promptEv!.data as { message: string; minCards: number; maxCards: number };
    expect(d.minCards).toBe(req);
    expect(d.maxCards).toBe(req);
    expect(d.message).toContain(String(req));
  });

  it('req=0:免弃自动移交(体验优化①),drain 零 discard prompt(防回归护栏)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const game = mode.getGame();

    // 夹具:人类钉 2 张(≤hp4)→ req=0
    const human = game.getPlayer('human_1')!;
    human.hand = [makeCard('f012_g1', '杀', 'basic'), makeCard('f012_g2', '闪', 'basic')];
    expect(game.getDiscardRequirement('human_1')).toBe(0);

    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await vi.advanceTimersByTimeAsync(1000); // req=0 autoEnd 移交 AI 回合(judge-visibility 同量)

    const discardPrompts = mode
      .drainEvents()
      .filter((e) => e.event === 'game:prompt' && (e.data as { type?: string }).type === 'discard');
    expect(discardPrompts).toHaveLength(0);
  });
});
