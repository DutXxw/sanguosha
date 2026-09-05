// F010 批2(火攻) — M2 全链红先绿后。
// 官方口径(spec 多源交叉 2026-09-05,F010-junzheng-deck-expansion.md M2):
//   出牌阶段对任一有手牌的其他角色使用(无距离轴) → 目标展示一张手牌(必须展示)
//   → 使用者可弃一张同花色手牌 → 目标受 1 点火焰伤害(element:'fire');
//   不弃/无同花色 → 无事发生,主卡牌照常打出;无手牌目标不可被火攻。
//   牌堆:火攻 3 张 ♥2 ♥3 ♦Q(均红,2026-09-05 四源原文复核——BWIKI API/cv667905/cv22299704/gltjk 规则集;立项摘要层口径 ♥2♥12♦12 有误,批2 数据已同步修正)。
//   窗1=结构化选牌窗(chooseFromRevealed 通道复用+title 区分语义,候选=目标手牌视图);
//   窗2=respondCard types:['all']+suits 轴(client 据 suits 置灰,引擎 takeResponseCard
//   两轴权威校验——伪造/异花色=未弃牌,零伤害不误耗真牌,V2-F 原则)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, AutoResponseProvider, OfflineAIProvider } from '../src/index.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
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

const fireAttack = (id: string) => makeCard(id, '火攻', 'trick', 'spade', 2);

/** 火攻双窗桩 provider:prompts 录制面供窗形状断言;showChoice/discardCardId 可编程 */
function makeFireAttackProvider(opts: {
  showChoice?: string;      // 目标展示窗回的 chosenCardId(undefined=引擎兜底首张)
  discardCardId?: string;   // 使用者弃牌窗回的牌 id(undefined=放弃弃牌)
  nullifyResponderIds?: string[]; // 持无懈且愿出者(无懈窗用)
} = {}): {
  provider: {
    askForResponse: (
      prompt: GamePrompt,
      player: Player,
    ) => Promise<{ playerId: string; type: string; card?: Card; chosenCardId?: string }>;
  };
  prompts: Array<{
    playerId: string;
    type: string;
    types?: string[];
    suits?: string[];
    cardsCount?: number;
    title?: string;
  }>;
} {
  const prompts: Array<{
    playerId: string;
    type: string;
    types?: string[];
    suits?: string[];
    cardsCount?: number;
    title?: string;
  }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      prompts.push({
        playerId: player.id,
        type: prompt.type,
        types: prompt.cardFilter?.types,
        suits: prompt.cardFilter?.suits,
        cardsCount: prompt.cards?.length,
        title: (prompt as { title?: string }).title,
      });
      if (prompt.type === 'chooseFromRevealed') {
        return { playerId: player.id, type: 'none', chosenCardId: opts.showChoice };
      }
      if (prompt.type === 'respondCard' && prompt.cardFilter?.suits?.length) {
        const card = opts.discardCardId
          ? player.hand.find((c) => c.id === opts.discardCardId)
          : undefined;
        return card
          ? { playerId: player.id, type: 'none', card }
          : { playerId: player.id, type: 'none' };
      }
      if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('nullify')) {
        if (opts.nullifyResponderIds?.includes(player.id)) {
          const nz = player.hand.find((c) => c.name === '无懈可击');
          if (nz) return { playerId: player.id, type: 'nullify', card: nz };
        }
        return { playerId: player.id, type: 'none' };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
  return { provider, prompts };
}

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

/** 清空全员手牌防随机起手干扰,再摆定 p1(使用者)/p2(目标)手牌 */
function setupHands(game: Game, p1Hand: Card[], p2Hand: Card[]): void {
  for (const p of game.getAlivePlayers()) p.hand = [];
  game.getPlayer('p1')!.hand = p1Hand;
  game.getPlayer('p2')!.hand = p2Hand;
}

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

describe('F010 批2 火攻·牌堆(2026-09-05 四源原文复核口径)', () => {
  it('火攻 3 张 ♥2 ♥3 ♦Q 入堆,stats 141(total,AC-6 随批4+14推进)/48(trick)/74(basic)', () => {
    const deck = createStandardDeck();
    const fas = deck.filter((c) => c.name === '火攻');
    expect(fas.length).toBe(3);
    expect(fas.map((c) => `${c.suit}:${c.number}`).sort()).toEqual([
      'diamond:12',
      'heart:2',
      'heart:3',
    ]);
    const stats = getDeckStats();
    expect(stats.total).toBe(141);
    expect(stats.trick).toBe(48);
    expect(stats.basic).toBe(74);
  });
});

describe('F010 批2 火攻·合法性轴(canUseCard)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('无手牌目标被拒(官方"有手牌的其他角色"),牌不离手', async () => {
    setupHands(game, [fireAttack('fa1')], []);
    const r = await game.useCard('p1', 'fa1', ['p2']);
    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'fa1')).toBe(true);
  });

  it('自指被拒(官方"其他角色",SELF_TARGET_FORBIDDEN 单源)', async () => {
    setupHands(game, [fireAttack('fa1')], [makeCard('t1', '杀', 'basic', 'heart', 5)]);
    const r = await game.useCard('p1', 'fa1', ['p1']);
    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'fa1')).toBe(true);
  });

  it('无距离轴:隔座目标(p1→p4 距离2)合法可用', async () => {
    // p4 为目标须有手牌(官方"有手牌的其他角色");弃牌窗放弃→零伤害但出牌成功
    setupHands(game, [fireAttack('fa1')], []);
    game.getPlayer('p4')!.hand = [makeCard('t4', '闪', 'basic', 'club', 5)];
    const { provider } = makeFireAttackProvider({});
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p4')!.hp;
    const r = await game.useCard('p1', 'fa1', ['p4']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p4')!.hp).toBe(hpBefore);
  });

  it('多目标被拒(单目标锦囊)', async () => {
    setupHands(
      game,
      [fireAttack('fa1')],
      [makeCard('t1', '杀', 'basic', 'heart', 5), makeCard('t2', '闪', 'basic', 'diamond', 5)],
    );
    game.getPlayer('p3')!.hand = [makeCard('t3', '闪', 'basic', 'club', 5)];
    const r = await game.useCard('p1', 'fa1', ['p2', 'p3']);
    expect(r.success).toBe(false);
  });
});

describe('F010 批2 火攻·全链语义(展示→同花弃→火焰伤害)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('全链命中:展示♥→弃♥→1点火焰伤害(element fire),弃牌与主卡入弃牌堆,展示牌不离手', async () => {
    // 目标取 p3(孙权,无奸雄类伤害牌认领)——p2 曹操的奸雄会在 damageAfter 登记主卡
    // 认领(fa1 经 discardToPile 认领轴直入其手牌),那是奸雄技能轴的正确行为,
    // 不该混进火攻主卡守恒断言(该交互归奸雄自己的测试管)。
    const shownHeart = makeCard('s_h', '杀', 'basic', 'heart', 7);
    setupHands(game, [fireAttack('fa1'), makeCard('d_h', '闪', 'basic', 'heart', 3)], []);
    game.getPlayer('p3')!.hand = [shownHeart];
    const { provider } = makeFireAttackProvider({ showChoice: 's_h', discardCardId: 'd_h' });
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p3')!.hp;

    const r = await game.useCard('p1', 'fa1', ['p3']);

    expect(r.success).toBe(true);
    const result = r.result as { damageDealt: Array<{ amount: number; element: string }> };
    expect(result.damageDealt.length).toBe(1);
    expect(result.damageDealt[0].amount).toBe(1);
    expect(result.damageDealt[0].element).toBe('fire');
    expect(game.getPlayer('p3')!.hp).toBe(hpBefore - 1);
    // 主卡+被弃同花色牌入弃牌堆
    expect(discardHas(game, 'fa1')).toBe(true);
    expect(discardHas(game, 'd_h')).toBe(true);
    // 展示≠弃置:目标手牌原封不动
    expect(game.getPlayer('p3')!.hand.some((c) => c.id === 's_h')).toBe(true);
  });

  it('展示选择权威:引擎以 chosenCardId 定案——展示♠时弃♥被花色门拒(零伤害)', async () => {
    const spadeCard = makeCard('s_s', '杀', 'basic', 'spade', 7);
    const heartAlt = makeCard('s_h', '闪', 'basic', 'heart', 7);
    setupHands(
      game,
      [fireAttack('fa1'), makeCard('d_h', '闪', 'basic', 'heart', 3)],
      [spadeCard, heartAlt],
    );
    // 目标展示♠,使用者却回♥弃牌——花色不匹配,引擎权威拒绝
    const { provider } = makeFireAttackProvider({ showChoice: 's_s', discardCardId: 'd_h' });
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p1', 'fa1', ['p2']);

    expect(r.success).toBe(true);
    const result = r.result as { damageDealt: unknown[] };
    expect(result.damageDealt.length).toBe(0);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore);
    // 异花色弃牌不误耗(V2-F:权威门失败=零副作用)
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'd_h')).toBe(true);
  });

  it('使用者不弃(官方"可以"的否定面):零伤害,主卡仍入弃牌堆', async () => {
    setupHands(
      game,
      [fireAttack('fa1'), makeCard('d_h', '闪', 'basic', 'heart', 3)],
      [makeCard('s_h', '杀', 'basic', 'heart', 7)],
    );
    const { provider } = makeFireAttackProvider({ showChoice: 's_h', discardCardId: undefined });
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p1', 'fa1', ['p2']);

    expect(r.success).toBe(true);
    const result = r.result as { damageDealt: unknown[] };
    expect(result.damageDealt.length).toBe(0);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore);
    expect(discardHas(game, 'fa1')).toBe(true);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'd_h')).toBe(true);
  });

  it('窗形状:窗1=chooseFromRevealed(候选=目标手牌数,title 标注火攻);窗2=respondCard(all+同花色轴)', async () => {
    setupHands(
      game,
      [fireAttack('fa1'), makeCard('d_h', '闪', 'basic', 'heart', 3)],
      [makeCard('s_h', '杀', 'basic', 'heart', 7)],
    );
    const { provider, prompts } = makeFireAttackProvider({ showChoice: 's_h', discardCardId: 'd_h' });
    game.setResponseProvider(provider);

    await game.useCard('p1', 'fa1', ['p2']);

    const showWin = prompts.find((p) => p.type === 'chooseFromRevealed');
    expect(showWin?.playerId).toBe('p2');
    expect(showWin?.cardsCount).toBe(1);
    expect(showWin?.title).toContain('火攻');
    const discardWin = prompts.find((p) => p.type === 'respondCard' && p.suits?.length);
    expect(discardWin?.playerId).toBe('p1');
    expect(discardWin?.types).toEqual(['all']);
    expect(discardWin?.suits).toEqual(['heart']);
  });

  it('展示窗兜底:目标 provider 未选(缺省)→引擎权威兜底首张,链不断', async () => {
    const first = makeCard('s_1', '杀', 'basic', 'club', 7);
    setupHands(
      game,
      [fireAttack('fa1'), makeCard('d_c', '闪', 'basic', 'club', 3)],
      [first, makeCard('s_2', '闪', 'basic', 'heart', 7)],
    );
    const { provider } = makeFireAttackProvider({ showChoice: undefined, discardCardId: 'd_c' });
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p1', 'fa1', ['p2']);

    expect(r.success).toBe(true);
    // 兜底首张=club,使用者弃 club 同花 → 命中(若兜底错张这里会红)
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore - 1);
  });

  it('无懈可击抵消:双窗全不发生,零伤害,主卡仍入弃牌堆(打出即消耗)', async () => {
    setupHands(
      game,
      [fireAttack('fa1'), makeCard('d_h', '闪', 'basic', 'heart', 3)],
      [makeCard('s_h', '杀', 'basic', 'heart', 7)],
    );
    const p3 = game.getPlayer('p3')!;
    p3.hand = [makeCard('nz1', '无懈可击', 'trick', 'club', 12)];
    const { provider, prompts } = makeFireAttackProvider({
      showChoice: 's_h',
      discardCardId: 'd_h',
      nullifyResponderIds: ['p3'],
    });
    game.setResponseProvider(provider);
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p1', 'fa1', ['p2']);

    expect(r.success).toBe(true);
    const result = r.result as { damageDealt: unknown[]; cancelled: boolean };
    expect(result.cancelled).toBe(true);
    expect(result.damageDealt.length).toBe(0);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore);
    expect(prompts.find((p) => p.type === 'chooseFromRevealed')).toBeUndefined();
    expect(discardHas(game, 'fa1')).toBe(true);
  });
});

describe('F010 批2 火攻·AI 双轴(三通道)', () => {
  it('AutoResponseProvider 弃牌轴:有同花色手牌即弃(types all+suits 窗)', async () => {
    const provider = new AutoResponseProvider();
    const player = {
      id: 'p1',
      hand: [
        makeCard('c1', '闪', 'basic', 'club', 3),
        makeCard('h1', '杀', 'basic', 'heart', 5),
      ],
    } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: '火攻弃牌窗',
      cardFilter: { types: ['all'], suits: ['heart'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.card?.id).toBe('h1');
  });

  it('AutoResponseProvider 弃牌轴:无同花色 → none(官方"无同花色无事发生")', async () => {
    const provider = new AutoResponseProvider();
    const player = { id: 'p1', hand: [makeCard('c1', '闪', 'basic', 'club', 3)] } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: '火攻弃牌窗',
      cardFilter: { types: ['all'], suits: ['heart'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.type).toBe('none');
    expect(r.card).toBeUndefined();
  });

  it('AutoResponseProvider 无 suits 轴的既有窗不误触(回归守卫:贯石斧/鬼才 all 窗)', async () => {
    const provider = new AutoResponseProvider();
    const player = { id: 'p1', hand: [makeCard('c1', '闪', 'basic', 'club', 3)] } as unknown as Player;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: '贯石斧强制命中',
      cardFilter: { types: ['all'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, {} as Game);
    expect(r.type).toBe('none');
  });

  it('OfflineAIProvider 弃牌轴:同花色即弃(离线通道同策略)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'liubei', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const provider = new OfflineAIProvider(game);
    const player = game.getPlayer('p0')!;
    player.hand = [
      makeCard('c1', '闪', 'basic', 'club', 3),
      makeCard('d1', '闪', 'basic', 'diamond', 8),
    ];
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: '火攻弃牌窗',
      cardFilter: { types: ['all'], suits: ['diamond'] },
      timeout: 30,
    };
    const r = await provider.askForResponse(prompt, player, game);
    expect(r.card?.id).toBe('d1');
  });
});
