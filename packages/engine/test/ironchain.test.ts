// F010 批3(铁索连环) — M3 横置/重置+属性伤害传导红先绿后。
// 官方口径(spec M3,2026-09-05 四源原文复核;BWIKI 铁索页官方传导定义原文):
//   ①出牌阶段选 1-2 名角色(可含自己)→ 横置/重置切换(Player.isChained toggle);
//   ②传导:连环状态角色受到属性伤害(fire/thunder)后,逆时针(座次)依次向其他
//     横置角色传递同来源同渠道同属性同额伤害并全体重置;
//   ③逐节点走完整 damage 链(含濒死挂点——管家 001655 观察+BWIKI 官方原文佐证);
//   ④derived 单次广播防递归(A-B-C 环不二次传导,spec Risk 表定案);
//   ⑤普通伤害不传导;
//   ⑥传导 hook 挂 Game.damage() 内——闪电 thunder(V2-D 正规链)/火攻 fire 天然覆盖;
//   牌堆:铁索 6 张 ♠J♠Q♣10♣J♣Q♣K(均黑,四源原文定案)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, AutoResponseProvider } from '../src/index.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

const ironChain = (id: string) => makeCard(id, '铁索连环', 'trick', 'spade', 11);
const slash = (id: string) => makeCard(id, '杀', 'basic');

function makeStartedGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setupHands(game: Game, hands: Record<string, Card[]>): void {
  for (const p of game.getAlivePlayers()) p.hand = [];
  for (const [pid, cards] of Object.entries(hands)) {
    game.getPlayer(pid)!.hand = cards;
  }
}

/** 濒死自救桩:p3 手里有桃时濒死窗回桃(确定性,不用 AutoProvider 内部策略) */
function makePeachProvider(peachOwner: string): {
  provider: { askForResponse: (prompt: GamePrompt, player: Player) => Promise<{ playerId: string; type: string; card?: Card }> };
} {
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      if (prompt.cardFilter?.types?.includes('peach') && player.id === peachOwner) {
        const peach = player.hand.find((c) => c.name === '桃');
        if (peach) return { playerId: player.id, type: 'peach', card: peach };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
  return { provider };
}

describe('F010 批3 铁索·牌堆(四源原文定案口径)', () => {
  it('铁索 6 张 ♠J♠Q♣10♣J♣Q♣K(均黑)入堆,stats 127(total)/48(trick)/60(basic)', () => {
    const deck = createStandardDeck();
    const chains = deck.filter((c) => c.name === '铁索连环');
    expect(chains.length).toBe(6);
    expect(chains.every((c) => c.suit === 'spade' || c.suit === 'club')).toBe(true);
    expect(chains.map((c) => `${c.suit}:${c.number}`).sort()).toEqual([
      'club:10',
      'club:11',
      'club:12',
      'club:13',
      'spade:11',
      'spade:12',
    ]);
    const stats = getDeckStats();
    expect(stats.total).toBe(141); // 127 + 火杀5 + 雷杀9(批4 +14)
    expect(stats.trick).toBe(48); // 42 + 6
    expect(stats.basic).toBe(74); // 60 + 14
  });
});

describe('F010 批3 铁索·合法性轴(canUseCard)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('单目标可用(官方 1-2 名角色)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', ['p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.isChained).toBe(true);
  });

  it('双目标可用且可含自己(官方"可含自己",不进 SELF_TARGET_FORBIDDEN)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', ['p1', 'p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p1')!.isChained).toBe(true);
    expect(game.getPlayer('p2')!.isChained).toBe(true);
  });

  it('三目标被拒(官方上限 2)', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', ['p2', 'p3', 'p4']);
    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'ic1')).toBe(true);
  });

  it('零目标被拒', async () => {
    setupHands(game, { p1: [ironChain('ic1')] });
    const r = await game.useCard('p1', 'ic1', []);
    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'ic1')).toBe(true);
  });

  it('重置:对已横置角色再挂=解除切换(官方"已横置的武将牌会被重置")', async () => {
    setupHands(game, { p1: [ironChain('ic1'), ironChain('ic2')] });
    await game.useCard('p1', 'ic1', ['p2']);
    expect(game.getPlayer('p2')!.isChained).toBe(true);
    await game.useCard('p1', 'ic2', ['p2']);
    expect(game.getPlayer('p2')!.isChained).toBe(false);
  });
});

describe('F010 批3 铁索·属性伤害传导轴(Game.damage hook)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
  });

  it('fire 传导:p2/p3 横置,p2 受 1 火伤 → p3 同额传导 + 全体解除', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'fire' });

    expect(p2.hp).toBe(hp2 - 1);
    expect(p3.hp).toBe(hp3 - 1);
    expect(p2.isChained).toBe(false); // 结算后全体重置
    expect(p3.isChained).toBe(false);
    // 未横置者零波及
    expect(game.getPlayer('p4')!.hp).toBe(game.getPlayer('p4')!.maxHp);
  });

  it('thunder 传导:同属性轴(闪电 V2-D 正规链同 hook 覆盖)', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.damage({ target: 'p2', amount: 3, element: 'thunder' }); // 闪电劈 3 雷伤口径

    expect(p2.hp).toBe(hp2 - 3);
    expect(p3.hp).toBe(hp3 - 3); // 同额传导
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);
  });

  it('普通伤害不传导:normal 1 伤后 p3 无伤且状态保持', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

    expect(p2.hp).toBe(hp2 - 1);
    expect(p3.hp).toBe(hp3); // 不传导
    expect(p2.isChained).toBe(true); // 连环状态保持(非属性伤害不解除)
    expect(p3.isChained).toBe(true);
  });

  it('防递归:A-B 双横置受 fire → 各受 1 次,derived 不二次传导', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.damage({ target: 'p2', amount: 1, element: 'fire' });

    // 二次传导会让 p2 再吃 derived p3 的传导(环)——各 -1 即单次广播
    expect(p2.hp).toBe(hp2 - 1);
    expect(p3.hp).toBe(hp3 - 1);
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);
  });

  it('三人链:p2/p3/p4 全横置,p2 受 fire 1 → p3/p4 各传导 1 → 全体解除', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    const p4 = game.getPlayer('p4')!;
    p2.isChained = true;
    p3.isChained = true;
    p4.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;
    const hp4 = p4.hp;

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'fire' });

    expect(p2.hp).toBe(hp2 - 1);
    expect(p3.hp).toBe(hp3 - 1);
    expect(p4.hp).toBe(hp4 - 1);
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);
    expect(p4.isChained).toBe(false);
  });

  it('逐节点完整 damage 链:传导中节点濒死先响应桃再继续(管家 001655 观察轴)', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.isChained = true;
    p3.isChained = true;
    p3.hp = 1; // 传导到 p3 时濒死
    p3.hand = [makeCard('peach1', '桃', 'basic', 'heart', 5)];
    const { provider } = makePeachProvider('p3');
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'fire' });

    expect(p3.isDead).toBe(false); // 桃自救成功
    expect(p3.hp).toBe(1); // 濒死救回 1 点
    expect(p3.isChained).toBe(false); // 救活后仍完成解除(传导链不因濒死中断)
    expect(p2.isChained).toBe(false);
  });

  it('仅起点横置(无其他横置者)→ 无传导对象但起点解除', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.isChained = true;
    const hp2 = p2.hp;

    await game.damage({ target: 'p2', amount: 1, element: 'fire' });

    expect(p2.hp).toBe(hp2 - 1);
    expect(p2.isChained).toBe(false);
    expect(game.getPlayer('p3')!.hp).toBe(game.getPlayer('p3')!.maxHp);
  });

  it('卡牌链路:铁索传导经 resolve 主卡入弃牌堆(O1 管廊)+火攻 fire 自动触发传导', async () => {
    // 火攻链路端到端:批2 的 element:'fire' 伤害在批3 hook 下自动获得传导语义
    setupHands(game, {
      p1: [ironChain('ic1'), makeCard('fa1', '火攻', 'trick', 'heart', 2), makeCard('d1', '闪', 'basic', 'heart', 5)],
      p2: [makeCard('t1', '闪', 'basic', 'heart', 5)], // 展示窗必出 heart
    });
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    // p2 横置后火攻 p2;p3 横置共享传导
    p2.isChained = true;
    p3.isChained = true;
    const hp3 = p3.hp;

    const provider = {
      askForResponse: async (prompt: GamePrompt, player: Player) => {
        if (prompt.type === 'chooseFromRevealed') {
          return { playerId: player.id, type: 'none', chosenCardId: 't1' };
        }
        if (prompt.type === 'respondCard' && prompt.cardFilter?.suits?.length) {
          const card = player.hand.find((c) => c.suit === prompt.cardFilter!.suits![0]);
          return card ? { playerId: player.id, type: 'none', card } : { playerId: player.id, type: 'none' };
        }
        return { playerId: player.id, type: 'none' };
      },
    };
    game.setResponseProvider(provider);

    const r = await game.useCard('p1', 'fa1', ['p2']);
    expect(r.success).toBe(true);
    // p2 受火攻 1 火伤 → p3 传导 1(p2 非藤甲无 +1)
    expect(p3.hp).toBe(hp3 - 1);
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);
  });
});

describe('F010 批3 铁索·AI 决策面', () => {
  it('AI 横置敌人:findBestTargets 只选敌人(v1 保守:不横自己/队友)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    // 不 start(手动 identity 范式,ai.test.ts 同款)
    game.getPlayer('p0')!.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';
    const engine = new AIDecisionEngine(game);
    const targets = engine.decideIronChainTargets(game.getPlayer('p0')!);
    expect(targets.length).toBeGreaterThanOrEqual(1);
    expect(targets.length).toBeLessThanOrEqual(2);
    expect(targets.every((t) => t.id === 'p1')).toBe(true); // 只横敌人
  });
});
