import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

/**
 * F018 仁德选目标/选牌修复(operator 2026-09-06 实测上报「使用仁德的时候没法指定把牌给谁」)。
 *
 * 旧 giveCards cost 五层缺陷(红测试逐层钉):
 * ①目标硬取 allies[0]——event.data.targetIds 完全没读(主诉根因);
 * ②牌恒 splice(0,1)——恒给手牌第一张恒 1 张,event.data.cardIds 没读,官方「任意数量」不成立;
 * ③候选=findAllies 身份过滤——官方「交给一名其他角色」,1v1/KOF 盟友恒空=技能整个不可用;
 * ④conditional 回血无 once 门——累计≥2 后每次发动都 heal(官方「首次达到两张」);
 * ⑤givenCards 计数从不随回合清零——上回合累计污染下回合回血判定。
 *
 * 显式通道权威校验(provider 不可信 V2-A 原则):非法牌集/目标整体拒绝零副作用;
 * 缺省回落(无显式)=座序第一其他角色+前 min 张——AI/内部路径零迁移。
 */

function makeCard(id: string, name: string): Card {
  return { id, name, suit: 'spade', number: 1, type: 'basic' };
}

function makeGame(): Game {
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

/** 刘备手牌置换为指定三张(开局随机牌清场,断言确定性);identity-5 座序身份:
 *  p1=lord p2=loyalist p3=rebel p4=rebel p5=spy——旧 findAllies 下 p1 盟友=[p2] */
function setupHands(game: Game): void {
  const p1 = game.getPlayer('p1')!;
  p1.hand = [makeCard('r_c1', '杀'), makeCard('r_c2', '闪'), makeCard('r_c3', '桃')];
}

/** 服务端 useSkill 同构事件(canTrigger: phaseStart:play 匹配)+resolve 直驱 */
async function castRende(
  game: Game,
  payload: { targetIds?: string[]; cardIds?: string[] },
): Promise<boolean> {
  const resolver = game.getSkillResolver();
  const event = {
    type: 'phaseStart' as const,
    data: { phase: 'play', targetIds: payload.targetIds, cardIds: payload.cardIds },
    timestamp: Date.now(),
    cancelled: false,
  };
  if (!resolver.canTrigger('rende', event)) return false;
  const result = await resolver.resolve('rende', game, game.getPlayer('p1')!, event);
  return result.executed;
}

describe('F018:仁德显式目标+显式牌集(玩家选择权)', () => {
  it('显式 targetIds+cardIds:按指定数量交给指定目标(非座序首位),自按牌集减少', async () => {
    const game = makeGame();
    setupHands(game);
    const p2Before = game.getPlayer('p2')!.hand.map((c) => c.id);

    const ok = await castRende(game, { targetIds: ['p3'], cardIds: ['r_c2', 'r_c3'] });

    expect(ok).toBe(true);
    const p1 = game.getPlayer('p1')!;
    const p3 = game.getPlayer('p3')!;
    expect(p1.hand.map((c) => c.id)).toEqual(['r_c1']); // 恰减少显式两张
    expect(p3.hand.map((c) => c.id)).toContain('r_c2');
    expect(p3.hand.map((c) => c.id)).toContain('r_c3');
    // 旧行为回归钉:牌没落座序首位盟友 p2 手里(旧实现 allies[0]=p2 静默收错牌)
    expect(game.getPlayer('p2')!.hand.map((c) => c.id)).toEqual(p2Before);
  });

  it('缺省回落(AI/内部路径零迁移):无显式时给座序第一其他角色+前 min 张', async () => {
    const game = makeGame();
    setupHands(game);

    const ok = await castRende(game, {});

    expect(ok).toBe(true);
    expect(game.getPlayer('p1')!.hand).toHaveLength(2);
    expect(game.getPlayer('p2')!.hand.map((c) => c.id)).toContain('r_c1'); // candidates[0]=p2
    // 仅 min=1 张(旧行为一致)
    expect(game.getPlayer('p3')!.hand.map((c) => c.id)).not.toContain('r_c2');
  });

  it('显式牌集权威校验:含非手牌 id 整体拒绝零副作用', async () => {
    const game = makeGame();
    setupHands(game);
    const p1Before = game.getPlayer('p1')!.hand.map((c) => c.id);
    const p2Before = game.getPlayer('p2')!.hand.map((c) => c.id);

    const ok = await castRende(game, { targetIds: ['p3'], cardIds: ['r_c1', 'ghost_id'] });

    expect(ok).toBe(false);
    expect(game.getPlayer('p1')!.hand.map((c) => c.id)).toEqual(p1Before);
    expect(game.getPlayer('p2')!.hand.map((c) => c.id)).toEqual(p2Before);
  });

  it('显式目标权威校验:自指/未知/多目标拒绝零副作用', async () => {
    const game = makeGame();
    setupHands(game);
    const p1Before = game.getPlayer('p1')!.hand.map((c) => c.id);

    expect(await castRende(game, { targetIds: ['p1'], cardIds: ['r_c1'] })).toBe(false);
    expect(await castRende(game, { targetIds: ['nobody'], cardIds: ['r_c1'] })).toBe(false);
    expect(await castRende(game, { targetIds: ['p2', 'p3'], cardIds: ['r_c1'] })).toBe(false);
    expect(game.getPlayer('p1')!.hand.map((c) => c.id)).toEqual(p1Before);
  });

  it('官方「一名其他角色」:身份局可交敌方(反贼),不再限身份盟友——1v1/KOF 同轴解锁', async () => {
    const game = makeGame();
    setupHands(game);

    // p4=rebel(敌方)——旧 findAllies 过滤下 allies 不含 p4,castRende 不可达
    const ok = await castRende(game, { targetIds: ['p4'], cardIds: ['r_c1'] });

    expect(ok).toBe(true);
    expect(game.getPlayer('p4')!.hand.map((c) => c.id)).toContain('r_c1');
  });
});

describe('F018:回血 once 门+计数回合清零', () => {
  it('每回合首次累计≥2 回血1,同回合再次发动不再回血(官方「首次达到两张」)', async () => {
    const game = makeGame();
    setupHands(game);
    game.debugSetHp('p1', 2); // 受伤 2/4,回血可观测

    await castRende(game, { targetIds: ['p3'], cardIds: ['r_c1', 'r_c2'] }); // 累计2 → 回血
    expect(game.getPlayer('p1')!.hp).toBe(3);

    // 同回合再给 1 张(累计3≥2)——once 门生效,不再回血
    game.getPlayer('p1')!.hand = [makeCard('r_c4', '闪')];
    await castRende(game, { targetIds: ['p3'], cardIds: ['r_c4'] });
    expect(game.getPlayer('p1')!.hp).toBe(3);
  });

  it('givenCards 计数随回合边界清零——下回合首张不再误判「首次达到两张」', async () => {
    const game = makeGame();
    setupHands(game);

    await castRende(game, { targetIds: ['p3'], cardIds: ['r_c1'] }); // 本回合累计=1
    const r = game.nextTurn();
    if (r) await r;

    expect(game.getExtraState('givenCards_p1')).toBe(0);
  });
});
