import { describe, it, expect } from 'vitest';
import type { Game } from '@sanguosha/engine';
import type { GamePrompt } from '@sanguosha/shared';
import { SocketResponseProvider } from './SocketResponseProvider.js';

/**
 * F045 限时操作倒计时进度条——红相:server wire 副本注入钉(spec §4 server 行)。
 *
 * 修法锚点:SocketResponseProvider.askForResponse 单点(在线/离线人类座位同走本类,
 * AI 座位进程内即时应答不进超时链)。wire 副本注入 `remainingMs`(B1 定案:相对量,
 * 弃绝对 epoch——client 锚定本地接收时刻,时钟偏移在数学上不可表达)。
 *
 * 钉五面(红相预期:现状 emit 原对象无 remainingMs,全部红):
 * ①缺省 timeout(30s)→ wire 副本 remainingMs === 30000(计时单点 `(timeout ?? 30)*1000`
 *   与 emit 同 tick 同源,精确相等可钉——任何异步间隙都会让 === 不可达);
 * ②显式 timeout 15/60 → 15000/60000 按值换算(出牌阶段窗 60/选牌窗族 15 真实站点);
 * ③pending.prompt 保持原对象引用且无 remainingMs(副本纯净,N3:进程内 AI 应答与
 *   引擎校验零触碰——若实现原地改写原对象,本钉翻红);
 * ④wire 副本其余字段原样透传 + 副本 ≠ 原对象(增广不触碰);
 * ⑤emit 目标 playerId 正确(emitPrompt 定向语义不变)。
 */

describe('F045:SocketResponseProvider wire 副本注入 remainingMs', () => {
  function makeProvider() {
    const emitted: Array<{ playerId: string; prompt: GamePrompt }> = [];
    const provider = new SocketResponseProvider((playerId, prompt) =>
      emitted.push({ playerId, prompt }),
    );
    const player = { id: 'p1', hand: [] } as any;
    const game = { getPlayer: () => player } as unknown as Game;
    return { provider, emitted, player, game };
  }

  /** pending.prompt 私有面直读(decline-prompt-semantics.test.ts 私有访问同款先例) */
  function peekPendingPrompt(provider: SocketResponseProvider): GamePrompt {
    const pending = (
      provider as unknown as { pending: Map<string, { prompt: GamePrompt }> }
    ).pending;
    return pending.get('p1')!.prompt;
  }

  /** 清计时器:窗应答收口,不挂 30s 尾巴(测试进程卫生) */
  async function settle(provider: SocketResponseProvider, promise: Promise<unknown>) {
    provider.handleResponse('p1', { type: 'pass' } as never);
    await expect(promise).resolves.toBeDefined();
  }

  it('缺省 timeout → wire 副本 remainingMs === 30000(缺省兜底 30s 与执法单点同源)', async () => {
    const { provider, emitted, player, game } = makeProvider();
    const prompt = { type: 'respondCard', message: '请打出 杀' } as GamePrompt;
    const promise = provider.askForResponse(prompt, player, game);
    expect(emitted).toHaveLength(1);
    expect(emitted[0].prompt.remainingMs).toBe(30000);
    await settle(provider, promise);
  });

  it('显式 timeout 15/60 → 按值换算 15000/60000(选牌窗族/出牌阶段窗真实站点)', async () => {
    for (const [timeout, expected] of [
      [15, 15000],
      [60, 60000],
    ] as const) {
      const { provider, emitted, player, game } = makeProvider();
      const prompt = { type: 'chooseFromRevealed', message: '选牌', timeout } as GamePrompt;
      const promise = provider.askForResponse(prompt, player, game);
      expect(emitted[0].prompt.remainingMs).toBe(expected);
      await settle(provider, promise);
    }
  });

  it('pending.prompt 保持原对象引用且无 remainingMs(副本纯净,N3——进程内消费零触碰)', async () => {
    const { provider, emitted, player, game } = makeProvider();
    const prompt = { type: 'playCard', message: '出牌阶段', timeout: 60 } as GamePrompt;
    const promise = provider.askForResponse(prompt, player, game);
    const pendingPrompt = peekPendingPrompt(provider);
    expect(pendingPrompt).toBe(prompt); // 原对象引用,非副本
    expect('remainingMs' in pendingPrompt).toBe(false); // 进程内面无注入字段
    expect(pendingPrompt.remainingMs).toBeUndefined();
    expect(emitted[0].prompt).not.toBe(prompt); // wire 面是独立副本
    await settle(provider, promise);
  });

  it('wire 副本其余字段原样透传(message/type/timeout/cardFilter 逐字段)', async () => {
    const { provider, emitted, player, game } = makeProvider();
    const prompt = {
      type: 'discard',
      message: '需要弃 2 张牌',
      minCards: 2,
      maxCards: 2,
      timeout: 30,
      cardFilter: { types: ['slash'] },
    } as GamePrompt;
    const promise = provider.askForResponse(prompt, player, game);
    const wire = emitted[0].prompt;
    expect(wire.type).toBe('discard');
    expect(wire.message).toBe('需要弃 2 张牌');
    expect(wire.minCards).toBe(2);
    expect(wire.maxCards).toBe(2);
    expect(wire.timeout).toBe(30);
    expect(wire.cardFilter).toEqual({ types: ['slash'] });
    await settle(provider, promise);
  });

  it('emit 目标 playerId 定向不变(在线 socketId 解析/离线 emitToHuman 同走本参)', async () => {
    const seen: string[] = [];
    const provider = new SocketResponseProvider((playerId) => seen.push(playerId));
    const player = { id: 'human_1', hand: [] } as any;
    const game = { getPlayer: () => player } as unknown as Game;
    const promise = provider.askForResponse(
      { type: 'chooseTarget', message: '选目标', timeout: 15 } as GamePrompt,
      player,
      game,
    );
    expect(seen).toEqual(['human_1']);
    provider.handleResponse('human_1', { type: 'pass' } as never);
    await expect(promise).resolves.toBeDefined();
  });
});
