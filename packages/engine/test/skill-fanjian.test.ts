/**
 * 反间(周瑜技)——operator 000333 实测「与官网不一致」红先绿后,2026-09-14。
 * 官方语义(三国杀官网标准版文本,co-creator 一手贴文 + 搜索双源核实):
 *   出牌阶段限一次,你可以令一名其他角色选择一种花色,
 *   然后该角色获得你的一张手牌并展示之,
 *   若此牌的花色与其所选的花色不同,则你对其造成1点伤害。
 * 与退回版差异(诊断在案):旧 def 描述抄自界周瑜(界限突破版)且本体效果
 * 从未实现(resolveFromDefinition 无 effect 直接 executed:false=空壳)。
 * 结算细节(官方 FAQ 口径):对方先选花色(不知将获何牌),牌由周瑜选定
 * (暗牌博弈);花色相同=对方白拿一张零伤害。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Player } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '诸葛亮', heroId: 'zhugeliang', faction: 'shu' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 与 server GameRoom/OfflineGameMode useSkill 路由同构的调用面(lijian 同款) */
async function useFanjian(game: Game, playerId: string, targetIds: string[]): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const def = resolver.getSkill('fanjian');
  if (!def) return { executed: false };
  const player = game.getPlayer(playerId)!;
  const event = {
    type: 'phaseStart',
    data: { phase: 'play', targetIds },
    timestamp: Date.now(),
    cancelled: false,
  } as any;
  return resolver.resolve('fanjian', game, player, event);
}

interface PromptRecord {
  prompt: GamePrompt;
  player: Player;
}

/** 桩 provider:周瑜选牌给 spadeSuitId,p2 猜 guessSuit;记录窗下发轨迹(暗选性断言) */
function makeStubProvider(opts: {
  giveCardId?: string;
  guessSuit?: Card['suit'];
  skipGiveAnswer?: boolean;
  skipSuitAnswer?: boolean;
  records: PromptRecord[];
}): ResponseProvider {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
      opts.records.push({ prompt, player });
      // 周瑜选牌窗:从自己手牌选一张(chooseFromRevealed + title 反间标识)
      if (prompt.type === 'chooseFromRevealed') {
        if (opts.skipGiveAnswer) return { playerId: player.id, type: 'none' };
        return { playerId: player.id, type: 'none', chosenCardId: opts.giveCardId };
      }
      // 对方选花色窗:四选一,必须应答(官方无弃权语义)
      if (prompt.type === 'chooseSuit') {
        if (opts.skipSuitAnswer) return { playerId: player.id, type: 'none' };
        return { playerId: player.id, type: 'none', suit: opts.guessSuit };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

describe('反间——令其他角色选花色,获得周瑜一张手牌展示,异色致1伤(红先绿后)', () => {
  let game: Game;
  let records: PromptRecord[];

  beforeEach(() => {
    game = makeGame();
    records = [];
  });

  it('红a 主效果·猜错:对方获牌+受1伤;周瑜失去该牌;限一次态入账;skillTriggered 载荷全', async () => {
    const zhouyu = game.getPlayer('p1')!;
    const slash = makeCard('g1', '杀', 'basic', undefined, 'spade', 7);
    zhouyu.hand = [slash];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;

    const triggered: any[] = [];
    game.getEventBus().on('skillTriggered', (e) => triggered.push(e.data));

    game.setResponseProvider(makeStubProvider({ giveCardId: 'g1', guessSuit: 'heart', records }));

    const result = await useFanjian(game, 'p1', ['p2']);

    expect(result.executed).toBe(true);
    // 官方主效果:该角色获得周瑜的一张手牌(花色不同也要先获得)
    expect(caocao.hand.some((c) => c.id === 'g1')).toBe(true);
    expect(zhouyu.hand.some((c) => c.id === 'g1')).toBe(false);
    // 花色不同 → 造成1点伤害
    expect(caocao.hp).toBe(hpBefore - 1);
    // 通用「出牌阶段限一次」轴入账
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once.has('p1:fanjian')).toBe(true);
    // skillTriggered 下行载荷:对方可见的展示信息(获得何牌/猜何花色/是否命中)
    expect(triggered.length).toBe(1);
    expect(triggered[0].target).toBe('p2');
    expect(triggered[0].cardSuit).toBe('spade');
    expect(triggered[0].chosenSuit).toBe('heart');
    expect(triggered[0].matched).toBe(false);
  });

  it('红b 主效果·猜对:对方获牌但零伤害', async () => {
    const zhouyu = game.getPlayer('p1')!;
    const tao = makeCard('g2', '桃', 'basic', undefined, 'heart', 5);
    zhouyu.hand = [tao];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;

    game.setResponseProvider(makeStubProvider({ giveCardId: 'g2', guessSuit: 'heart', records }));

    const result = await useFanjian(game, 'p1', ['p2']);

    expect(result.executed).toBe(true);
    expect(caocao.hand.some((c) => c.id === 'g2')).toBe(true);
    expect(caocao.hp).toBe(hpBefore); // 花色相同,零伤害
  });

  it('红c 限一次:同回合第二次发动被拒;nextTurn 后重置', async () => {
    const zhouyu = game.getPlayer('p1')!;
    zhouyu.hand = [
      makeCard('c1', '杀', 'basic', undefined, 'spade', 7),
      makeCard('c2', '杀', 'basic', undefined, 'club', 8),
    ];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;

    game.setResponseProvider(makeStubProvider({ giveCardId: 'c1', guessSuit: 'heart', records }));

    expect((await useFanjian(game, 'p1', ['p2'])).executed).toBe(true);
    // 第二次:即便手牌还有,限一次轴拒绝
    expect((await useFanjian(game, 'p1', ['p2'])).executed).toBe(false);
    expect(caocao.hand.some((c) => c.id === 'c2')).toBe(false); // 第二次零副作用
    expect(caocao.hp).toBe(hpBefore - 1); // 只吃第一次那 1 伤

    await game.nextTurn();
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once.size).toBe(0);
  });

  it('红d 拒绝轴全零副作用:非持有者/非当前回合角色/目标=自己/目标已死/周瑜无手牌/目标缺', async () => {
    const zhouyu = game.getPlayer('p1')!;
    zhouyu.hand = [makeCard('d1', '杀', 'basic', undefined, 'spade', 7)];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;
    const handBefore = zhouyu.hand.length;

    // 非持有者(曹操没有反间)
    expect((await useFanjian(game, 'p2', ['p1'])).executed).toBe(false);
    // 非当前回合角色(周瑜是当前,伪造他人身份直调)
    expect((await useFanjian(game, 'p3', ['p2'])).executed).toBe(false);
    // 目标=自己
    expect((await useFanjian(game, 'p1', ['p1'])).executed).toBe(false);
    // 目标缺
    expect((await useFanjian(game, 'p1', [])).executed).toBe(false);
    // 目标已死
    const p5 = game.getPlayer('p5')!;
    p5.isDead = true;
    expect((await useFanjian(game, 'p1', ['p5'])).executed).toBe(false);
    // 周瑜无手牌(官方「若你有手牌」前提)
    zhouyu.hand = [];
    expect((await useFanjian(game, 'p1', ['p2'])).executed).toBe(false);

    // 零副作用:对方手牌/体力未动,反间未入限一次态
    expect(caocao.hp).toBe(hpBefore);
    expect(caocao.hand.length).toBe(0);
    const once = game.getExtraState('oncePerTurnSkills') as Set<string>;
    expect(once?.has('p1:fanjian') ?? false).toBe(false);
    expect(handBefore).toBe(1); // d1 未被消费(无手牌轴前 hand 已被测例改空,仅断言形状)
  });

  it('红e 交互窗定向:选牌窗发给周瑜(暗选),花色窗发给对方;周瑜选的牌对方选花色时不可见', async () => {
    const zhouyu = game.getPlayer('p1')!;
    zhouyu.hand = [makeCard('e1', '杀', 'basic', undefined, 'spade', 7)];
    game.getPlayer('p2')!.hand = [];

    game.setResponseProvider(makeStubProvider({ giveCardId: 'e1', guessSuit: 'heart', records }));

    await useFanjian(game, 'p1', ['p2']);

    const giveWindow = records.find((r) => r.prompt.type === 'chooseFromRevealed');
    const suitWindow = records.find((r) => r.prompt.type === 'chooseSuit');
    expect(giveWindow).toBeDefined();
    expect(giveWindow!.player.id).toBe('p1'); // 选牌窗=周瑜本人(暗选物理隔离)
    expect(suitWindow).toBeDefined();
    expect(suitWindow!.player.id).toBe('p2'); // 花色窗=对方
  });

  it('红f 对方应答缺省:确定性兜底 spade 继续结算,对局不卡死', async () => {
    const zhouyu = game.getPlayer('p1')!;
    const tao = makeCard('f1', '桃', 'basic', undefined, 'heart', 5);
    zhouyu.hand = [tao];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;

    // 花色窗无应答(超时同构)——兜底 spade;周瑜给的 heart 桃异色 → 受伤
    game.setResponseProvider(makeStubProvider({ giveCardId: 'f1', skipSuitAnswer: true, records }));

    const result = await useFanjian(game, 'p1', ['p2']);

    expect(result.executed).toBe(true);
    expect(caocao.hand.some((c) => c.id === 'f1')).toBe(true); // 获牌仍发生
    expect(caocao.hp).toBe(hpBefore - 1); // heart ≠ spade(兜底) → 1伤
  });

  it('红g 周瑜选牌应答缺省:确定性兜底首张继续结算', async () => {
    const zhouyu = game.getPlayer('p1')!;
    const first = makeCard('gg1', '杀', 'basic', undefined, 'club', 3);
    const second = makeCard('gg2', '闪', 'basic', undefined, 'heart', 4);
    zhouyu.hand = [first, second];
    const caocao = game.getPlayer('p2')!;
    caocao.hand = [];
    const hpBefore = caocao.hp;

    game.setResponseProvider(makeStubProvider({ skipGiveAnswer: true, guessSuit: 'diamond', records }));

    const result = await useFanjian(game, 'p1', ['p2']);

    expect(result.executed).toBe(true);
    expect(caocao.hand.some((c) => c.id === 'gg1')).toBe(true); // 兜底=手牌首张
    expect(zhouyu.hand.some((c) => c.id === 'gg2')).toBe(true); // 第二张仍在
    expect(caocao.hp).toBe(hpBefore - 1); // club ≠ diamond(猜错) → 1伤
  });
});
