// F010 批3(藤甲) — M4 三轴红先绿后。
// 官方口径(spec M4,2026-09-05 四源原文复核;BWIKI 藤甲页牌面原文):
//   ①【南蛮入侵】【万箭齐发】和普通【杀】对你无效(属性杀不免疫——火杀/雷杀仍可指定);
//   ②当你受到火焰伤害时,此伤害+1(damage() 内防具轴——火攻 fire/火杀/传导 fire 全覆盖);
//   牌堆:藤甲 2 张 ♠2♣2(均黑,四源原文定案;立项误作"♣2♦2 一黑一红"已修正);
//   armor 槽唯一互斥由 resolveEquip 既有换装 discard 语义天然保证。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { createStandardDeck, getDeckStats } from '../src/cards/standardDeck.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
  subType?: string,
): Card {
  return { id, name, suit, number, type, subType };
}

const vineArmor = (id: string) => makeCard(id, '藤甲', 'equip', 'spade', 2, 'armor');
const slash = (id: string, subType?: string) => makeCard(id, '杀', 'basic', 'spade', 7, subType);
const bagua = (id: string) => makeCard(id, '八卦阵', 'equip', 'spade', 2, 'armor');
const nanman = (id: string) => makeCard(id, '南蛮入侵', 'trick', 'spade', 7, 'immediate');
const wanjan = (id: string) => makeCard(id, '万箭齐发', 'trick', 'heart', 1, 'immediate');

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

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

/** 全 none 桩(录 prompt):不出闪/杀,免疫轴靠引擎行为断言 */
function makeNoneProvider(): {
  provider: { askForResponse: (prompt: GamePrompt, player: Player) => Promise<{ playerId: string; type: string; card?: Card; chosenCardId?: string }> };
  prompts: Array<{ playerId: string; type: string; types?: string[] }>;
} {
  const prompts: Array<{ playerId: string; type: string; types?: string[] }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      prompts.push({ playerId: player.id, type: prompt.type, types: prompt.cardFilter?.types });
      if (prompt.type === 'chooseFromRevealed') {
        const first = prompt.cards?.[0];
        return { playerId: player.id, type: 'none', chosenCardId: first?.id };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
  return { provider, prompts };
}

describe('F010 批3 藤甲·牌堆(四源原文定案口径)', () => {
  it('藤甲 2 张 ♠2♣2(均黑)入堆,equip/armor 属性,stats 141(total,批4+14)/19(equip)', () => {
    const deck = createStandardDeck();
    const vines = deck.filter((c) => c.name === '藤甲');
    expect(vines.length).toBe(2);
    expect(vines.map((c) => `${c.suit}:${c.number}`).sort()).toEqual(['club:2', 'spade:2']);
    expect(vines.every((c) => c.type === 'equip' && c.subType === 'armor')).toBe(true);
    const stats = getDeckStats();
    expect(stats.total).toBe(141);
    expect((stats as { equip?: number }).equip).toBe(19); // 17 + 2
  });
});

describe('F010 批3 藤甲·穿戴轴(resolveEquip 既有语义)', () => {
  it('装备进 armor 槽;顶替八卦阵=旧防具入弃牌堆(armor 槽唯一互斥)', async () => {
    const game = makeStartedGame();
    setupHands(game, { p1: [bagua('bg1'), vineArmor('va1')] });
    await game.useCard('p1', 'bg1', []);
    expect(game.getPlayer('p1')!.equipment.armor?.id).toBe('bg1');
    await game.useCard('p1', 'va1', []);
    expect(game.getPlayer('p1')!.equipment.armor?.id).toBe('va1');
    expect(discardHas(game, 'bg1')).toBe(true);
  });
});

describe('F010 批3 藤甲·普杀免疫轴(属性杀不免疫)', () => {
  let game: Game;
  let p2: Player;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    p2 = game.getPlayer('p2')!;
    p2.equipment.armor = vineArmor('va1');
  });

  it('普通杀无效:零伤害零闪窗(牌照常打出消耗)', async () => {
    setupHands(game, { p1: [slash('s1')] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    const r = await game.useCard('p1', 's1', ['p2']);

    expect(r.success).toBe(true);
    expect(p2.hp).toBe(hp2); // 无效=零伤害
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(0); // 连闪窗都不进
    expect(discardHas(game, 's1')).toBe(true); // 杀被消耗(O1 管廊)
  });

  it('火杀不免疫:subType fire 杀正常结算,1 伤+藤甲火轴+1=2 伤', async () => {
    setupHands(game, { p1: [slash('fs1', 'fire')] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', 'fs1', ['p2']);

    expect(p2.hp).toBe(hp2 - 2); // 1 基础 + 1 藤甲火焰轴(element:'fire' 轴已预留生效)
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 属性杀仍进闪窗
  });
});

describe('F010 批3 藤甲·AOE 免疫轴(南蛮/万箭)', () => {
  let game: Game;
  let p2: Player;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    p2 = game.getPlayer('p2')!;
    p2.equipment.armor = vineArmor('va1');
  });

  it('南蛮入侵对藤甲者无效:不需出杀不吃伤;对照无甲者照常吃伤', async () => {
    setupHands(game, { p1: [nanman('nm1')] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;
    const p3 = game.getPlayer('p3')!;
    const hp3 = p3.hp;

    await game.useCard('p1', 'nm1', []);

    expect(p2.hp).toBe(hp2); // 免疫
    expect(p3.hp).toBe(hp3 - 1); // 对照吃伤
    expect(prompts.filter((x) => x.playerId === 'p2' && x.types?.includes('slash')).length).toBe(0);
    expect(prompts.filter((x) => x.playerId === 'p3' && x.types?.includes('slash')).length).toBe(1);
  });

  it('万箭齐发对藤甲者无效:不需出闪不吃伤', async () => {
    setupHands(game, { p1: [wanjan('wj1')] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;
    const p3 = game.getPlayer('p3')!;
    const hp3 = p3.hp;

    await game.useCard('p1', 'wj1', []);

    expect(p2.hp).toBe(hp2);
    expect(p3.hp).toBe(hp3 - 1);
    expect(prompts.filter((x) => x.playerId === 'p2' && x.types?.includes('dodge')).length).toBe(0);
    expect(prompts.filter((x) => x.playerId === 'p3' && x.types?.includes('dodge')).length).toBe(1);
  });
});

describe('F010 批3 藤甲·火焰伤害+1 轴(Game.damage 防具轴)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    game.getPlayer('p2')!.equipment.armor = vineArmor('va1');
  });

  it('fire 伤害+1:受 1 火伤实扣 2;normal 伤害不加', async () => {
    const p2 = game.getPlayer('p2')!;
    const hp2 = p2.hp;

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'fire' });
    expect(p2.hp).toBe(hp2 - 2);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });
    expect(p2.hp).toBe(hp2 - 3); // -2(火) -1(普通不加)
  });

  it('传导×藤甲:非藤甲起点 1 火伤传导到藤甲节点=2(逐节点防具独立生效)', async () => {
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!; // 无甲
    p2.isChained = true;
    p3.isChained = true;
    const hp2 = p2.hp;
    const hp3 = p3.hp;

    await game.damage({ source: 'p1', target: 'p3', amount: 1, element: 'fire' });

    expect(p3.hp).toBe(hp3 - 1); // 起点无甲 1
    expect(p2.hp).toBe(hp2 - 2); // 传导同额 1 + 节点藤甲轴 +1(官方:传导伤害对节点仍是一次"受到的火焰伤害")
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);
  });
});

// F010 批3 review 修复(管家 001696 B1/B2):青釭剑×藤甲交互——
// 官方口径(BWIKI/官方 FAQ 多源,管家 review 取证):青釭剑「使用【杀】指定目标后
// 无视其防具」→ ①普杀对藤甲有效(免疫不发动,正常闪窗);②藤甲+1 对青釭剑杀
// 不发动(火杀打藤甲 1 伤非 2);③传导伤害相对独立,不受青釭剑压制(传导节点
// 藤甲 +1 照常);④火攻/AOE 不受青釭剑影响(青釭剑只对【杀】生效)。
describe('F010 批3 修复:青釭剑×藤甲交互(ignores armor)', () => {
  let game: Game;

  const qinggang = (id: string) => makeCard(id, '青釭剑', 'equip', 'spade', 6, 'weapon');

  beforeEach(() => {
    game = makeStartedGame();
    setupHands(game, {});
    game.getPlayer('p1')!.equipment.weapon = qinggang('qg1');
  });

  it('B1:青釭剑普杀×藤甲=免疫不发动:进正常闪窗,未闪命中 1 伤', async () => {
    // 目标选 p5(华佗,无认领系技能;距离 p1=1)——曹操奸雄 damageAfter 自动认领
    // 主卡进手牌,会干扰"杀照常消耗"去向断言(批2 同款夹具教训)。
    const p5 = game.getPlayer('p5')!;
    p5.equipment.armor = vineArmor('va1');
    setupHands(game, { p1: [slash('s1')] });
    const { provider, prompts } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp5 = p5.hp;

    await game.useCard('p1', 's1', ['p5']);

    expect(p5.hp).toBe(hp5 - 1); // 无视免疫,正常命中 1 伤
    expect(prompts.filter((x) => x.types?.includes('dodge')).length).toBe(1); // 正常闪窗(免疫短路不进窗)
    expect(discardHas(game, 's1')).toBe(true); // 杀照常消耗(O1 管廊)
  });

  it('B2:青釭剑火杀×藤甲=藤甲火轴+1 不发动:1 伤(非 2)', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = vineArmor('va1');
    setupHands(game, { p1: [slash('fs1', 'fire')] });
    const { provider } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;

    await game.useCard('p1', 'fs1', ['p2']);

    expect(p2.hp).toBe(hp2 - 1); // 官方 FAQ:青釭剑无视防具,+1 效果不发动
  });

  it('B2 对照:青釭剑火杀×铁索传导,起点压制而传导藤甲节点+1 照常(传导=独立新结算)', async () => {
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p2.equipment.armor = vineArmor('va1');
    p5.equipment.armor = vineArmor('va2'); // 传导节点也穿藤甲
    p2.isChained = true;
    p5.isChained = true;
    setupHands(game, { p1: [slash('fs1', 'fire')] });
    const { provider } = makeNoneProvider();
    game.setResponseProvider(provider);
    const hp2 = p2.hp;
    const hp5 = p5.hp;

    await game.useCard('p1', 'fs1', ['p2']); // 打藤甲起点 p2(距离 1)

    expect(p2.hp).toBe(hp2 - 1); // 起点藤甲:+1 被青釭剑压制 → 1 伤
    expect(p5.hp).toBe(hp5 - 2); // 传导藤甲节点:derived 独立新结算,+1 照常 → 2 伤
  });
});
