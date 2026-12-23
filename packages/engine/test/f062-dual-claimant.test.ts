/**
 * F062 修单 N-F062-1(r11 探针主树移植,reviewer 宪宪_review 判定书 0001798049870688):
 * 界曹操入库(`23d0d4b`)激活 Game.claimDamageCard 单值 Map 哨兵——双曹操异 hero
 * 同局(GameRoom.ts:112 选将池=全 STANDARD_HEROES)时,同一张多目标牌(南蛮/万箭/
 * 铁索传导)打到两名奸雄持有者,后结算者 set() 覆盖先结算者 claim=抢牌。
 *
 * 官方一手(规则集 3.0 /tmp/sg-rules.txt,r11 亲读):
 *   L4179/L4998/L14281 多目标牌结算到曹操「发动奸雄获得此牌,此牌须继续对其余
 *     目标结算」=先结算者于 damageAfter 时点即时获得;
 *   L5019 「不在处理区里,不能发动奸雄」=牌已被前者拿走→后者不能获得;
 *   §5.25 L4461 选择权条款→界为后者时「获得牌」项不可执行,仅剩摸牌项。
 * 官方预期:先结算者保有此牌;界为后者时不开窗2、直接摸牌。
 *
 * 移植面(r11 A 组 4 例 + B 组 2 例;C/D 组预期绿不移植,探针树保留验收):
 * - A1/A2/A4 红→绿:双 claimant 三场景(南蛮双序+铁索×闪电),修法=先写优先
 *   + 界 handler 窗2 前 getDamageCardClaimant 可执行性检查;
 * - A3 对照绿不动:界先选摸牌→牌留处理区→标准后结算获得(无冲突路径);
 * - B1/B2 新增护栏(reviewer 旁录 P3:无牌伤害分支申报「跳窗2 直接摸牌」
 *   在 jiecaocao.test.ts T1-T4 零覆盖,随修单顺带移植,预期绿)。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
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

function stripAll(game: Game): void {
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
}

/** p1 刘备(主公) / p2,p4 = 两个曹操位 / p3 孙权 / p5 华佗 */
function makeDual(p2Hero: string, p4Hero: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: p2Hero, heroId: p2Hero, faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: p4Hero, heroId: p4Hero, faction: 'wei' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  stripAll(game);
  return game;
}

/** 界奸雄窗桩:win1=发动权,win2=二选一(确认=获得/放弃=摸牌)。其余窗一律 none。 */
function makeJieProvider(windows: string[], win1: boolean, win2: boolean) {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const sid = (prompt as unknown as { skillOptions?: { skillId?: string }[] }).skillOptions?.[0]
        ?.skillId;
      if (sid === 'jiejianxiong') {
        const isWin2 = prompt.message.includes('确认=获得');
        windows.push(isWin2 ? 'win2' : 'win1');
        const yes = isWin2 ? win2 : win1;
        return yes
          ? { playerId: player.id, type: 'none' as const, skillId: 'jiejianxiong' }
          : { playerId: player.id, type: 'none' as const };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
}

function trackDamageAfter(game: Game): string[] {
  const order: string[] = [];
  game.getEventBus().on('damageAfter', (e: { data?: { target: string } }) => {
    order.push(e.data?.target ?? '');
  });
  return order;
}

describe('F062 N-F062-1 双 claimant 同牌(界曹操入库激活单值 Map 哨兵)', () => {
  it('A1 [官方预期] 南蛮同打标准曹操(p2)+界曹操(p4),界窗2选获得——先结算者(标准)即时获得,界不得获得且不开窗2', async () => {
    const game = makeDual('caocao', 'jiecaocao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    const nm = makeCard('nf062_nm', '南蛮入侵', 'trick');
    p1.hand = [nm];
    const hp2 = p2.hp;
    const hp4 = p4.hp;
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, true, true) as never);
    const order = trackDamageAfter(game);

    await game.useCard('p1', 'nf062_nm', ['p2', 'p3', 'p4', 'p5']);

    // 前提:两人均受伤,标准先结算
    expect(p2.hp).toBe(hp2 - 1);
    expect(p4.hp).toBe(hp4 - 1);
    expect(order.filter((t) => t === 'p2' || t === 'p4')).toEqual(['p2', 'p4']);
    // 官方口径
    expect(p2.hand.some((c) => c.id === 'nf062_nm')).toBe(true); // 先结算者即时获得(L4179)
    expect(p4.hand.some((c) => c.id === 'nf062_nm')).toBe(false); // 牌已离处理区(L5019)
    expect(windows).toEqual(['win1']); // 获得项不可执行→不提供(§5.25),仅发动权窗→摸牌
    expect(p4.hand.length).toBe(1); // 界改为摸一张
  });

  it('A2 [官方预期] 反序:界曹操(p2)先结算选获得,标准曹操(p4)后结算——界确认获得须真获得', async () => {
    const game = makeDual('jiecaocao', 'caocao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    const nm = makeCard('nf062_nm2', '南蛮入侵', 'trick');
    p1.hand = [nm];
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, true, true) as never);
    const order = trackDamageAfter(game);

    await game.useCard('p1', 'nf062_nm2', ['p2', 'p3', 'p4', 'p5']);

    expect(order.filter((t) => t === 'p2' || t === 'p4')).toEqual(['p2', 'p4']);
    expect(windows).toEqual(['win1', 'win2']); // 界确认了「获得」
    expect(p2.hand.some((c) => c.id === 'nf062_nm2')).toBe(true); // 须真获得
    expect(p4.hand.some((c) => c.id === 'nf062_nm2')).toBe(false); // 后者不得获得
  });

  it('A3 [对照·预期绿] 界(p2)先结算选摸牌→牌留处理区→标准(p4)后结算获得', async () => {
    const game = makeDual('jiecaocao', 'caocao');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    const nm = makeCard('nf062_nm3', '南蛮入侵', 'trick');
    p1.hand = [nm];
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, true, false) as never);

    await game.useCard('p1', 'nf062_nm3', ['p2', 'p3', 'p4', 'p5']);

    expect(windows).toEqual(['win1', 'win2']);
    expect(p2.hand.some((c) => c.id === 'nf062_nm3')).toBe(false);
    expect(p2.hand.length).toBe(1); // 摸一张
    expect(p4.hand.some((c) => c.id === 'nf062_nm3')).toBe(true); // 标准奸雄获得
    expect(game.getDiscardPile().some((c) => c.id === 'nf062_nm3')).toBe(false);
  });

  it('A4 [官方预期] 铁索变体:闪电劈横置孙权(p1)→传导横置标准曹操(p2)→传导横置界曹操(p4)——标准先受传导即时获得,界不得获得', async () => {
    const cfg: PlayerConfig[] = (['sunquan', 'caocao', 'liubei', 'jiecaocao', 'zhangjiao'] as const).map(
      (heroId, i) => ({ id: `p${i + 1}`, name: heroId, heroId, faction: 'qun' }),
    );
    const game = new Game({ players: cfg, mode: 'identity-5' });
    game.start();
    stripAll(game);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    for (const p of [p1, p2, p4]) {
      p.hp = 4;
      p.isChained = true;
    }
    const lt = makeCard('nf062_lt', '闪电', 'trick', 'spade', 2);
    p1.judgeCards = [lt];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('nf062_jc', '杀', 'basic', 'spade', 7));
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, true, true) as never);
    const order = trackDamageAfter(game);

    await game.handleDelayedTricks();

    // 前提:三人各受 3 点雷伤,标准先于界受传导
    expect([p1.hp, p2.hp, p4.hp]).toEqual([1, 1, 1]);
    expect(order).toEqual(['p1', 'p2', 'p4']);
    // 官方口径
    expect(p2.hand.some((c) => c.id === 'nf062_lt')).toBe(true);
    expect(p4.hand.some((c) => c.id === 'nf062_lt')).toBe(false);
    expect(windows).toEqual(['win1']);
    expect(p4.hand.length).toBe(1);
  });
});

describe('F062 N-F062-1 无牌伤害分支(reviewer 旁录 P3 零覆盖补钉,预期绿)', () => {
  function makeSingle(): Game {
    const game = makeDual('jiecaocao', 'zhangjiao');
    // p4 张角与 p3 同将无碍,本组只用 p1→p2
    return game;
  }

  it('B1 [预期绿] cardId 缺失:窗1 确认→不开窗2→直接摸一张', async () => {
    const game = makeSingle();
    const p2 = game.getPlayer('p2')!;
    const hp = p2.hp;
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, true, true) as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

    expect(p2.hp).toBe(hp - 1);
    expect(windows).toEqual(['win1']);
    expect(p2.hand.length).toBe(1);
  });

  it('B2 [预期绿] cardId 缺失:窗1 放弃→零副作用', async () => {
    const game = makeSingle();
    const p2 = game.getPlayer('p2')!;
    const windows: string[] = [];
    game.setResponseProvider(makeJieProvider(windows, false, true) as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal' });

    expect(windows).toEqual(['win1']);
    expect(p2.hand.length).toBe(0);
  });
});
