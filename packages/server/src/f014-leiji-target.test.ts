import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game, Player } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { SocketResponseProvider } from './SocketResponseProvider.js';

/**
 * F014 批A server 面(雷击 askTarget 询问窗化,spec docs/features/F014-leiji-target-choice.md):
 * ①offline wire 轴——人类张角打出闪 → game:prompt(chooseTarget) 到达人类;
 *   respond+targetIds → 雷击结算(判定♠→2雷伤);pass → 零副作用。
 * ②provider 分支轴——SocketResponseProvider.handleResponse 新增 chooseTarget
 *   分支(通用路径之前,chooseFromRevealed 同位先例):respond+targetIds 透传 /
 *   pass → cancelled。RED 缺口=分支缺失(targetIds 落通用路径误解析为 none)。
 * 驱动方式:引擎直驱 game.useCard(operator-bugfix2 同款)——AI 决策不确定性
 * (AI 会玩抽到的南蛮入侵而非钉牌的杀,探针实锤)不进夹具。
 * 引擎询问链/自动链摘除面=f014-leiji-ask.test.ts;client 提交面=组件契约测试。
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
    humanHeroId: 'zhangjiao', // F014:人类=张角(雷击持有者)
    humanLineup: ['zhangjiao', 'caocao', 'sunquan'],
    emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue(judge-visibility 同款夹具)
    mode: 'kof',
  });
}

/**
 * 引擎直驱到雷击询问窗:ai_1 出杀打人类 → 人类打出闪 → chooseTarget 窗挂着等应答。
 * 返回 useCard 落定 promise(调用方最后 await,含雷击判定链 endpoint drain)。
 * 注:AI 武将=剩余池价值 top(实测 lvbu)——无双第二闪窗会在雷击窗后出现,
 * 调用方补一次 pass 即可(闪已耗,零副作用;非吕布时该 pass 落空无害)。
 */
function driveToChooseTarget(mode: OfflineGameMode): { game: Game; done: Promise<unknown> } {
  const game = mode.getGame();
  game.getPlayer('human_1')!.hand = [makeCard('f14_dodge', '闪', 'basic', 'heart')];
  const slash = makeCard('f14_slash', '杀', 'basic', 'spade');
  game.getPlayer('ai_1')!.hand = [slash];
  // 判定牌顶播种 ♠ → 雷击 then.suit='spade' 命中(确定性)
  (game.getState().cardPile as unknown as Card[]).push(makeCard('f14_judge', '杀', 'basic', 'spade'));

  const done = game.useCard('ai_1', slash.id, ['human_1']);
  return { game, done };
}

describe('F014:offline 雷击询问窗上 wire(game:prompt chooseTarget)', () => {
  /** drain 中等待指定类型 prompt(逐步应答节拍:advance → drain → 断言/应答) */
  async function nextPrompt(mode: OfflineGameMode, type: string) {
    await vi.advanceTimersByTimeAsync(50);
    return mode
      .drainEvents()
      .find((e) => e.event === 'game:prompt' && (e.data as { type?: string }).type === type);
  }

  /**
   * 逐步应答所有弹出的询问窗直到断流(有界迭代防失控)。AC-5 语义:每张闪=一次
   * 独立雷击询问——无双第二闪应答后会再弹一扇 chooseTarget 窗,故循环收尾。
   * chooseAnswer:雷击窗统一应答形态('pass'=放弃 / 'ai'=选 ai_1)。
   */
  async function settlePrompts(mode: OfflineGameMode, chooseAnswer: 'pass' | 'ai'): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await vi.advanceTimersByTimeAsync(50);
      const prompts = mode.drainEvents().filter((e) => e.event === 'game:prompt');
      if (prompts.length === 0) return;
      for (const p of prompts) {
        const t = (p.data as { type?: string }).type;
        if (t === 'chooseTarget') {
          mode.handleHumanAction(
            chooseAnswer === 'pass' ? { type: 'pass' } : { type: 'respond', targetIds: ['ai_1'] },
          );
        } else {
          // respondCard(闪询问族)——手上有闪就出,没闪就放弃
          const dodge = mode.getGame().getPlayer('human_1')!.hand.find((c) => c.name === '闪');
          mode.handleHumanAction(dodge ? { type: 'playCard', cardId: dodge.id } : { type: 'pass' });
        }
      }
    }
  }

  it('人类张角打出闪 → drain 含 chooseTarget 窗(钉 wire 通路+形状)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { game, done } = driveToChooseTarget(mode);
    game.getPlayer('human_1')!.hand.push(makeCard('f14_dodge2', '闪', 'basic', 'heart'));

    expect(await nextPrompt(mode, 'respondCard')).toBeDefined(); // 闪询问窗
    expect(mode.handleHumanAction({ type: 'playCard', cardId: 'f14_dodge' })).toBe(true);

    const ask = await nextPrompt(mode, 'chooseTarget');
    expect(ask).toBeDefined();
    const d = ask!.data as { minTargets?: number; maxTargets?: number; message?: string };
    expect(d.minTargets).toBe(1);
    expect(d.maxTargets).toBe(1);
    expect(d.message).toContain('雷击');

    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true); // 放弃雷击
    await settlePrompts(mode, 'pass'); // 无双第二闪窗+其雷击窗(AC-5 独立事实)全部放弃
    await done;

    // 全程放弃 → 判定未发生,播种判定牌原封不动(零副作用)
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'f14_judge')).toBe(true);
  });

  it('respond+targetIds → 雷击结算:AI 判定♠吃2雷伤(RED:provider 无 chooseTarget 分支,targetIds 误解析 none)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { game, done } = driveToChooseTarget(mode);
    game.getPlayer('human_1')!.hand.push(makeCard('f14_dodge2', '闪', 'basic', 'heart'));
    const aiBefore = game.getPlayer('ai_1')!.hp;

    expect(await nextPrompt(mode, 'respondCard')).toBeDefined();
    expect(mode.handleHumanAction({ type: 'playCard', cardId: 'f14_dodge' })).toBe(true);

    expect(await nextPrompt(mode, 'chooseTarget')).toBeDefined();

    expect(mode.handleHumanAction({ type: 'respond', targetIds: ['ai_1'] })).toBe(true);
    await settlePrompts(mode, 'pass'); // 无双第二闪窗(照常出闪)+其雷击窗(放弃)
    await done;

    expect(game.getPlayer('ai_1')!.hp).toBe(aiBefore - 2); // RED:targetIds 被误解析 → 不发动 → 无伤
  });

  it('pass → 零副作用:不发动,双方 HP 不动(官方「你可以」放弃语义;第二闪照常出挡杀)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const { game, done } = driveToChooseTarget(mode);
    game.getPlayer('human_1')!.hand.push(makeCard('f14_dodge2', '闪', 'basic', 'heart'));
    const aiBefore = game.getPlayer('ai_1')!.hp;
    const humanBefore = game.getPlayer('human_1')!.hp;

    expect(await nextPrompt(mode, 'respondCard')).toBeDefined();
    expect(mode.handleHumanAction({ type: 'playCard', cardId: 'f14_dodge' })).toBe(true);

    expect(await nextPrompt(mode, 'chooseTarget')).toBeDefined();

    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true); // 放弃雷击
    await settlePrompts(mode, 'pass'); // 无双第二闪窗(照常出闪)+其雷击窗(放弃)
    await done;

    expect(game.getPlayer('ai_1')!.hp).toBe(aiBefore);
    expect(game.getPlayer('human_1')!.hp).toBe(humanBefore); // 两闪齐出,杀被完全挡下
  });
});

describe('F014:SocketResponseProvider chooseTarget 应答分支(通用路径前)', () => {
  function makeProvider() {
    const emitted: Array<{ playerId: string; prompt: unknown }> = [];
    const provider = new SocketResponseProvider((playerId, prompt) => emitted.push({ playerId, prompt }));
    return { provider, emitted };
  }

  it('respond+targetIds → CardResponse.targetIds 透传(RED:当前落通用路径误解析 none)', async () => {
    const { provider } = makeProvider();
    const stubPlayer = { id: 'p1' } as Player;
    const stubGame = {} as Game;
    let resolved: unknown;
    const pending = provider
      .askForResponse(
        { type: 'chooseTarget', message: '是否发动【雷击】?', minTargets: 1, maxTargets: 1, timeout: 30 },
        stubPlayer,
        stubGame,
      )
      .then((r) => {
        resolved = r;
      });
    provider.handleResponse('p1', { type: 'respond', targetIds: ['p2'] });
    await pending;
    expect(resolved).toEqual({ playerId: 'p1', type: 'none', targetIds: ['p2'] });
  });

  it('pass → cancelled 不发动(语义对齐 viewTopRearrange pass 先例)', async () => {
    const { provider } = makeProvider();
    const stubPlayer = { id: 'p1' } as Player;
    const stubGame = {} as Game;
    let resolved: unknown;
    const pending = provider
      .askForResponse(
        { type: 'chooseTarget', message: '是否发动【雷击】?', minTargets: 1, maxTargets: 1, timeout: 30 },
        stubPlayer,
        stubGame,
      )
      .then((r) => {
        resolved = r;
      });
    provider.handleResponse('p1', { type: 'pass' });
    await pending;
    expect(resolved).toEqual({ playerId: 'p1', type: 'none', cancelled: true });
  });
});
