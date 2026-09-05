/**
 * F014 雷击目标选择询问窗化——2026-09-05 红先绿后(spec docs/features/F014-leiji-target-choice.md)。
 * 根因(12ae3a1 定性,operator 12:48 续报「雷击无法选择目标」):
 *   triggerSkills 对被动技 fire-and-forget 全自动结算,官方「你可以令一名其他角色」
 *   的可选发动权+目标选择权双决策点被吃掉,applyCost chooseTarget 自动收集恒判
 *   座序第一活人。修复=askTarget 交互标记(F001 #9 interaction 结构化标记两例
 *   再抽象惯例)+结算点显式询问(noteDodgePlayed → triggerAskTargetSkills,
 *   askForJudgeReplace 同族)+自动链摘除(triggerSkills 分发点门禁)。
 * 本文件钉引擎面:自动结算消亡(AC-6)/询问窗形状与到达(AC-1)/选目标官方语义
 * (AC-3)/放弃零副作用(AC-2)/非法目标零副作用(AC-4)/三补发点覆盖(AC-5)。
 * server wire/provider 分支面=f014-leiji-target.test.ts;client 提交面=组件契约测试。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
}

interface AskRecord { playerId: string; prompt: GamePrompt }

/** 询问记录器:收集全部 askForResponse 调用,dodge 面板默认应答闪,chooseTarget 按 answerer 注入 */
function makeProvider(opts: {
  dodgeFor?: string;
  dodgeCard?: Card;
  targetAnswer?: (prompt: GamePrompt, playerId: string) => CardResponse | undefined;
}): { provider: ResponseProvider; asks: AskRecord[] } {
  const asks: AskRecord[] = [];
  const provider: ResponseProvider = {
    async askForResponse(prompt, player) {
      asks.push({ playerId: player.id, prompt: prompt as GamePrompt });
      const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
      if (filter?.types?.includes('dodge') && player.id === opts.dodgeFor && opts.dodgeCard) {
        return { playerId: player.id, type: 'dodge', card: opts.dodgeCard };
      }
      const answered = opts.targetAnswer?.(prompt as GamePrompt, player.id);
      if (answered) return answered;
      return { playerId: player.id, type: 'none' };
    },
  };
  return { provider, asks };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 牌堆顶播种(判定牌确定性)——operator-bugfix2 同范式 */
function seedPileTop(game: Game, card: Card): void {
  (game.getState().cardPile as unknown as Card[]).push(card);
}

/** 张角(p4)手塞一张闪,p5 出杀/万箭打 p4,返回询问记录器 */
function setupDodge(game: Game, dodgeId: string): { asks: AskRecord[] } {
  const dodge = makeCard(dodgeId, '闪', 'basic', undefined, 'heart', 5);
  game.getPlayer('p4')!.hand.push(dodge);
  const { provider, asks } = makeProvider({ dodgeFor: 'p4', dodgeCard: dodge });
  game.setResponseProvider(provider);
  return { asks };
}

describe('F014 雷击 askTarget 询问窗化(引擎面)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('AC-6+AC-1:张角打出闪响应杀 → 不再自动结算,chooseTarget 询问窗到达张角(形状 min=max=1/timeout30)', async () => {
    const { asks } = setupDodge(game, 'f14_d1');
    seedPileTop(game, makeCard('f14_j1', '杀', 'basic', undefined, 'spade', 5));
    const p1 = game.getPlayer('p1')!;
    const p1Before = p1.hp;

    const slash = makeCard('f14_s1', '杀', 'basic', undefined, 'spade', 7);
    game.getPlayer('p5')!.hand.push(slash);
    await game.useCard('p5', slash.id, ['p4']);

    // AC-6:自动收集消亡——旧行为=座序第一活人 p1 恒吃判定♠2雷伤,新行为零自动结算
    expect(p1.hp).toBe(p1Before);
    // AC-1:询问窗到达张角且形状正确(编组透传,askForJudgeReplace 同族)
    const leijiAsk = asks.find((a) => a.prompt.type === 'chooseTarget');
    expect(leijiAsk).toBeDefined();
    expect(leijiAsk!.playerId).toBe('p4');
    expect(leijiAsk!.prompt.minTargets).toBe(1);
    expect(leijiAsk!.prompt.maxTargets).toBe(1);
    expect(leijiAsk!.prompt.timeout).toBe(30);
    expect(leijiAsk!.prompt.message).toContain('雷击');
    // 放弃(默认 none)后零副作用:判定牌未被消耗(无判定发生)
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'f14_j1')).toBe(true);
  });

  it('AC-3:选目标出杀者 → 判定♠对其2雷伤,座序第一 p1 不再恒中(官方「令一名其他角色」选择权)', async () => {
    const dodge = makeCard('f14_d3', '闪', 'basic', undefined, 'heart', 5);
    game.getPlayer('p4')!.hand.push(dodge);
    const { provider } = makeProvider({
      dodgeFor: 'p4',
      dodgeCard: dodge,
      targetAnswer: (_prompt, playerId) =>
        playerId === 'p4' ? { playerId, type: 'none', targetIds: ['p5'] } : undefined,
    });
    game.setResponseProvider(provider);
    seedPileTop(game, makeCard('f14_j3', '杀', 'basic', undefined, 'spade', 5));
    const p1 = game.getPlayer('p1')!;
    const p5 = game.getPlayer('p5')!;
    const p1Before = p1.hp;
    const p5Before = p5.hp;

    const slash = makeCard('f14_s3', '杀', 'basic', undefined, 'spade', 7);
    game.getPlayer('p5')!.hand.push(slash);
    await game.useCard('p5', slash.id, ['p4']);

    // 玩家选 p5 → 判定♠ → p5 -2 thunder;p1(座序第一)不被误判(旧行为恒中面)
    expect(p5.hp).toBe(p5Before - 2);
    expect(p1.hp).toBe(p1Before);
    // 判定牌已消耗
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'f14_j3')).toBe(false);
  });

  it('AC-4:非法目标(自己 p4)→ 零副作用:无判定无伤害(引擎权威校验,provider 不可信)', async () => {
    const dodge = makeCard('f14_d4', '闪', 'basic', undefined, 'heart', 5);
    game.getPlayer('p4')!.hand.push(dodge);
    const { provider } = makeProvider({
      dodgeFor: 'p4',
      dodgeCard: dodge,
      targetAnswer: (_prompt, playerId) =>
        playerId === 'p4' ? { playerId, type: 'none', targetIds: ['p4'] } : undefined,
    });
    game.setResponseProvider(provider);
    seedPileTop(game, makeCard('f14_j4', '杀', 'basic', undefined, 'spade', 5));
    const p4 = game.getPlayer('p4')!;
    const p4Before = p4.hp;

    const slash = makeCard('f14_s4', '杀', 'basic', undefined, 'spade', 7);
    // 出杀者用 p2(曹操)——p5 是吕布(无双需两张闪),夹具须避开其第二闪强制面
    game.getPlayer('p2')!.hand.push(slash);
    await game.useCard('p2', slash.id, ['p4']);

    expect(p4.hp).toBe(p4Before); // 闪已出故本体无伤;自指目标被拒零雷伤
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'f14_j4')).toBe(true);
  });

  it('AC-5:万箭路径同触发(三补发点之二)+他人打出闪不触雷击窗(selfSource 语义在 hook 面)', async () => {
    const dodge = makeCard('f14_d5', '闪', 'basic', undefined, 'heart', 5);
    game.getPlayer('p4')!.hand.push(dodge);
    const { provider, asks } = makeProvider({
      dodgeFor: 'p4',
      dodgeCard: dodge,
      targetAnswer: (_prompt, playerId) =>
        playerId === 'p4' ? { playerId, type: 'none', targetIds: ['p1'] } : undefined,
    });
    game.setResponseProvider(provider);
    seedPileTop(game, makeCard('f14_j5', '杀', 'basic', undefined, 'spade', 6));
    const p1 = game.getPlayer('p1')!;
    const p1Before = p1.hp;

    const arrow = makeCard('f14_a5', '万箭齐发', 'trick', 'aoe', 'heart', 1);
    game.getPlayer('p5')!.hand.push(arrow);
    await game.useCard('p5', arrow.id, []);

    // p1 总伤=万箭本体1+雷击判定♠2(玩家选 p1)=3(旧自动行为同为 p1 但非玩家选择)
    expect(p1.hp).toBe(p1Before - 3);
    // 万箭全场仅张角(p4)出闪 → chooseTarget 窗恰一次(其余被打者出不了闪,零窗)
    expect(asks.filter((a) => a.prompt.type === 'chooseTarget')).toHaveLength(1);
  });

  it('AC-5:无双第二张闪同触发——吕布杀需两闪,每张闪=一次独立询问事实', async () => {
    // 三补发点之三:无双强制第二张闪(L588 分支)同经 noteDodgePlayed 收口——
    // 官方「每次打出闪均可发动」,两张闪=两次独立询问(旧自动链=两次座序第一 p1 恒中)
    const d1 = makeCard('f14_d7a', '闪', 'basic', undefined, 'heart', 5);
    const d2 = makeCard('f14_d7b', '闪', 'basic', undefined, 'diamond', 5);
    game.getPlayer('p4')!.hand.push(d1, d2);
    const asks: AskRecord[] = [];
    let leijiAsks = 0;
    game.setResponseProvider({
      async askForResponse(prompt, player) {
        asks.push({ playerId: player.id, prompt: prompt as GamePrompt });
        const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
        if (filter?.types?.includes('dodge') && player.id === 'p4') {
          // 按 id 精确出 d1/d2——开局随机手牌可能自带闪,按名 find 会摸到开局闪
          // (BACKLOG 在案「开局随机手牌」夹具坑族,断言随发牌种子抖动)
          const dodge = player.hand.find((c) => c.id === 'f14_d7a') ?? player.hand.find((c) => c.id === 'f14_d7b');
          return dodge ? { playerId: player.id, type: 'dodge', card: dodge } : { playerId: player.id, type: 'none' };
        }
        if ((prompt as GamePrompt).type === 'chooseTarget' && player.id === 'p4') {
          leijiAsks += 1;
          // 第一次发动选 p1,第二次放弃——两次独立决策(非一次窗管两张闪)
          return leijiAsks === 1
            ? { playerId: player.id, type: 'none', targetIds: ['p1'] }
            : { playerId: player.id, type: 'none', cancelled: true };
        }
        return { playerId: player.id, type: 'none' };
      },
    });
    seedPileTop(game, makeCard('f14_j7', '杀', 'basic', undefined, 'spade', 5));
    const p1 = game.getPlayer('p1')!;
    const p4 = game.getPlayer('p4')!;
    const p1Before = p1.hp;
    const p4Before = p4.hp;

    const slash = makeCard('f14_s7', '杀', 'basic', undefined, 'spade', 7);
    game.getPlayer('p5')!.hand.push(slash); // p5=吕布(无双)
    await game.useCard('p5', slash.id, ['p4']);

    // 两张闪各触发一次独立询问窗
    expect(asks.filter((a) => a.prompt.type === 'chooseTarget')).toHaveLength(2);
    // 两闪皆出 → 本体无伤;窗1 选 p1 → ♠2雷伤,窗2 放弃 → 无追加
    expect(p4.hp).toBe(p4Before);
    expect(p1.hp).toBe(p1Before - 2);
    // 塞入的两张闪均已消耗(不钉全手牌——开局随机手牌闪不在断言面)
    expect(p4.hand.some((c) => c.id === 'f14_d7a' || c.id === 'f14_d7b')).toBe(false);
  });

  it('selfSource 护栏:非张角打出闪 → 零 chooseTarget 窗(hook 面钉 selfSource)', async () => {
    const dodge = makeCard('f14_d6', '闪', 'basic', undefined, 'heart', 5);
    game.getPlayer('p1')!.hand.push(dodge);
    const { provider, asks } = makeProvider({ dodgeFor: 'p1', dodgeCard: dodge });
    game.setResponseProvider(provider);

    const slash = makeCard('f14_s6', '杀', 'basic', undefined, 'spade', 7);
    game.getPlayer('p5')!.hand.push(slash);
    await game.useCard('p5', slash.id, ['p1']);

    expect(asks.filter((a) => a.prompt.type === 'chooseTarget')).toHaveLength(0);
  });
});
