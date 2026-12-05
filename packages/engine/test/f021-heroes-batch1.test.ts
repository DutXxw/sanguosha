import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { STANDARD_HEROES, getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

/**
 * F021 武将扩展第一批:黄盖(苦肉)/孙尚香(结姻)/吕蒙(克己)。
 *
 * 选将原则见 spec(docs/features/F021-hero-expansion-batch1.md):
 * 零/最小引擎增量优先——苦肉/结姻零增量(discardCards cost + damage/heal
 * targetFrom:'self' F018 轴 + chooseTarget gender/injured 双先例),
 * 克己小增量(通用 active 限一次轴 limitOncePerTurn + slashPlayedThisTurn
 * 打出记录,克己判定收口 getDiscardRequirement 单一真相源)。
 *
 * 孙尚香批1 只含结姻(枭姬待装备失去事件面,spec 机制债 #3,显式 scope 非
 * 隐性缩水)。
 */

function makeCard(id: string, name: string, suit: Card['suit'] = 'spade'): Card {
  return { id, name, suit, number: 1, type: 'basic' };
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '黄盖', heroId: 'huanggai', faction: 'wu' },
    { id: 'p2', name: '孙尚香', heroId: 'sunshangxiang', faction: 'wu' },
    { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    { id: 'p4', name: '曹操', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'kof' });
  game.start();
  return game;
}

/** 手牌置换(开局随机牌清场,断言确定性) */
function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

/** 服务端 useSkill 同构直驱(phaseStart:play 匹配 canTrigger) */
async function castSkill(
  game: Game,
  skillId: string,
  playerId: string,
  payload: { targetIds?: string[]; cardIds?: string[] } = {},
): Promise<boolean> {
  const resolver = game.getSkillResolver();
  const event = {
    type: 'phaseStart' as const,
    data: { phase: 'play', targetIds: payload.targetIds, cardIds: payload.cardIds },
    timestamp: Date.now(),
    cancelled: false,
  };
  if (!resolver.canTrigger(skillId, event)) return false;
  const result = await resolver.resolve(skillId, game, game.getPlayer(playerId)!, event);
  return result.executed;
}

describe('F021 AC-1:三将注册面', () => {
  it('标准池 18→21,新将 id 全局唯一(F026 批2 庞统入池后 22,护栏按自注转正)', () => {
    expect(STANDARD_HEROES.length).toBe(30); // F053 界大乔入池 29→30
    const ids = STANDARD_HEROES.map((h) => h.id);
    expect(new Set(ids).size).toBe(30); // F039 批5c 曹丕入池 26→27
  });

  it('黄盖:吴 4血 男,苦肉技能', () => {
    const h = getHeroById('huanggai');
    expect(h).toBeDefined();
    expect(h!.name).toBe('黄盖');
    expect(h!.faction).toBe('wu');
    expect(h!.maxHp).toBe(4);
    expect(h!.gender).toBe('male');
    const kuru = h!.skills.find((s) => s.id === 'kuru');
    expect(kuru).toBeDefined();
    expect(kuru!.limitOncePerTurn).toBe(true);
  });

  it('孙尚香:吴 3血 女,批1 只含结姻(枭姬待二期,spec 显式 scope)', () => {
    const h = getHeroById('sunshangxiang');
    expect(h).toBeDefined();
    expect(h!.name).toBe('孙尚香');
    expect(h!.faction).toBe('wu');
    expect(h!.maxHp).toBe(3);
    expect(h!.gender).toBe('female');
    expect(h!.skills.some((s) => s.id === 'jieyin')).toBe(true);
    // F026 批1:枭姬已随装备失去事件面(equipLost)落地——原「缺失即红」护栏
    // 按本断言自注「二期加回时同步更新」转正为存在性护栏(f026-xiaoji.test.ts
    // 钉官方口径 description+分立路径触发面)
    expect(h!.skills.some((s) => s.id === 'xiaoji')).toBe(true);
  });

  it('吕蒙:吴 4血 男,克己锁定技', () => {
    const h = getHeroById('lvmeng');
    expect(h).toBeDefined();
    expect(h!.name).toBe('吕蒙');
    expect(h!.faction).toBe('wu');
    expect(h!.maxHp).toBe(4);
    const keji = h!.skills.find((s) => s.id === 'keji');
    expect(keji).toBeDefined();
    expect(keji!.type).toBe('locked');
  });
});

describe('F021 AC-2:苦肉(失去1点体力,然后摸两张牌,出牌阶段限一次)', () => {
  // review 002047 退回 P1-1 重写:官方标准版=失血换摸牌,无弃牌 cost。
  // 旧实现「弃一张牌+失去1点体力」零收益废技,spec+实现一致地错(立项未做官方双源核实)。
  it('正常发动:失1血+摸两张(官方口径,无弃牌 cost)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('k_c1', '闪'), makeCard('k_c2', '桃')]);
    const p1 = game.getPlayer('p1')!;
    const hpBefore = p1.hp;
    const handBefore = p1.hand.length;

    const ok = await castSkill(game, 'kuru', 'p1', {});

    expect(ok).toBe(true);
    expect(p1.hp).toBe(hpBefore - 1); // 失去1点体力(targetFrom self,不误指他人)
    expect(p1.hand.length).toBe(handBefore + 2); // 然后摸两张牌
    // 原手牌保留(官方无弃牌 cost——发动不以弃牌为代价)
    expect(p1.hand.map((c) => c.id)).toEqual(expect.arrayContaining(['k_c1', 'k_c2']));
  });

  it('出牌阶段限一次:同回合第二次发动拒绝', async () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!;
    const hpBefore = p1.hp;

    expect(await castSkill(game, 'kuru', 'p1', {})).toBe(true);

    const handMid = p1.hand.map((c) => c.id);
    expect(await castSkill(game, 'kuru', 'p1', {})).toBe(false);
    expect(p1.hand.map((c) => c.id)).toEqual(handMid); // 拒绝零副作用
    expect(p1.hp).toBe(hpBefore - 1); // 不再扣血
  });

  it('1血苦肉:进入濒死链(官方允许自尽,求桃窗触发)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('k_c1', '闪')]); // 清随机手牌:无桃可自救,钉濒死停留 0 血
    const p1 = game.getPlayer('p1')!;
    game.debugSetHp('p1', 1);

    const ok = await castSkill(game, 'kuru', 'p1', {});

    expect(ok).toBe(true);
    expect(p1.hp).toBe(0); // 濒死(非直接死亡——v1 无求桃 provider 自动结算则停留 0 血,
    // 濒死链行为由既有 dying 轴覆盖,本断言钉"自损不受 hp>=1 钳制")
    // 效果环顺序注记(诚实账):damage 走 trackPendingChain,drawCards 同步先入——
    // v1 实际「先摸后伤落定」;濒死致死则不摸的严格顺序属 dying 轴收口,spec 二期记
    expect(p1.hand.map((c) => c.id)).toEqual(expect.arrayContaining(['k_c1']));
    expect(p1.hand.length).toBe(3); // 摸两张(1 闪+2 摸)
  });
});

describe('F021 AC-3:结姻(弃两张手牌,与一名已受伤男性角色各回复1点体力,限一次)', () => {
  function setupJieyin(): Game {
    const game = makeGame();
    // p2 孙尚香(女)主视角;目标 p4 曹操(男)先受伤
    setHand(game, 'p2', [makeCard('j_c1', '闪'), makeCard('j_c2', '桃'), makeCard('j_c3', '杀')]);
    const p4 = game.getPlayer('p4')!;
    game.debugSetHp('p4', p4.maxHp - 1); // 受伤男性
    return game;
  }

  it('正常发动:双方各回1血+恰弃两张', async () => {
    const game = setupJieyin();
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    game.debugSetHp('p2', p2.maxHp - 1); // 孙尚香自己也受伤(官方"各回复"语义双面)
    const p2HpBefore = p2.hp;
    const p4HpBefore = p4.hp;

    const ok = await castSkill(game, 'jieyin', 'p2', {
      targetIds: ['p4'],
      cardIds: ['j_c1', 'j_c2'],
    });

    expect(ok).toBe(true);
    expect(p2.hand.map((c) => c.id)).toEqual(['j_c3']); // 恰弃两张
    expect(p2.hp).toBe(p2HpBefore + 1); // 自己回1(targetFrom self 双 heal 之一)
    expect(p4.hp).toBe(p4HpBefore + 1); // 目标回1
    expect(game.getDiscardPile().map((c) => c.id)).toEqual(expect.arrayContaining(['j_c1', 'j_c2']));
  });

  it('目标校验:女性角色拒绝(provider 不可信,候选集校验同 F018 门)', async () => {
    const game = setupJieyin();
    // p1 黄盖是男;构造女性受伤目标——p2 是自己,加一个女性对手不存在于 kof 布景,
    // 用"目标=自己"替代自指拒绝断言(官方"一名男性角色"不含自己,自指必拒)
    const p2 = game.getPlayer('p2')!;

    const ok = await castSkill(game, 'jieyin', 'p2', {
      targetIds: ['p2'],
      cardIds: ['j_c1', 'j_c2'],
    });

    expect(ok).toBe(false);
    expect(p2.hand).toHaveLength(3); // 零副作用
  });

  it('目标校验:满血男性拒绝(injured 条件门)', async () => {
    const game = setupJieyin();
    const p4 = game.getPlayer('p4')!;
    game.debugSetHp('p4', p4.maxHp); // 回满
    const p2 = game.getPlayer('p2')!;

    const ok = await castSkill(game, 'jieyin', 'p2', {
      targetIds: ['p4'],
      cardIds: ['j_c1', 'j_c2'],
    });

    expect(ok).toBe(false);
    expect(p2.hand).toHaveLength(3);
    expect(p4.hp).toBe(p4.maxHp);
  });

  it('牌数校验:只给一张拒绝(min=2 官方「两张手牌」)', async () => {
    const game = setupJieyin();
    const p2 = game.getPlayer('p2')!;

    const ok = await castSkill(game, 'jieyin', 'p2', {
      targetIds: ['p4'],
      cardIds: ['j_c1'],
    });

    expect(ok).toBe(false);
    expect(p2.hand).toHaveLength(3);
  });

  it('出牌阶段限一次:同回合第二次拒绝', async () => {
    const game = setupJieyin();
    const p2 = game.getPlayer('p2')!;
    game.debugSetHp('p2', p2.maxHp - 2); // 两次都够受伤空间
    const p4 = game.getPlayer('p4')!;
    game.debugSetHp('p4', p4.maxHp - 2);

    expect(await castSkill(game, 'jieyin', 'p2', { targetIds: ['p4'], cardIds: ['j_c1', 'j_c2'] })).toBe(true);
    expect(await castSkill(game, 'jieyin', 'p2', { targetIds: ['p4'], cardIds: ['j_c3'] })).toBe(false);
  });
});

describe('F021 AC-4:克己(锁定技,未使用或打出杀则跳过弃牌阶段)', () => {
  it('未使用/打出杀:弃牌需求为 0(手牌超血上限也不弃)', () => {
    const game = makeGame();
    const p3 = game.getPlayer('p3')!;
    setHand(game, 'p3', Array.from({ length: 6 }, (_, i) => makeCard(`ke_c${i}`, '闪')));
    // 6 手牌 4 血=超 2 张,克己成立时不弃
    expect(game.getDiscardRequirement('p3')).toBe(0);
  });

  it('本回合使用过杀:克己失效,正常弃牌需求恢复', async () => {
    const game = makeGame();
    const p3 = game.getPlayer('p3')!;
    setHand(game, 'p3', [...Array.from({ length: 6 }, (_, i) => makeCard(`ke_c${i}`, '闪')), makeCard('ke_slash', '杀')]);
    // 模拟本回合使用杀(per-player 键,与 resolveSlash 单点同源:谁使用记谁)
    game.setExtraState('slashUsedThisTurn_p3', 1);
    expect(game.getDiscardRequirement('p3')).toBe(p3.hand.length - p3.hp);
  });

  it('本回合打出过杀(决斗响应):克己同样失效(slashPlayedThisTurn 轴)', async () => {
    const game = makeGame();
    const p3 = game.getPlayer('p3')!;
    setHand(game, 'p3', Array.from({ length: 6 }, (_, i) => makeCard(`ke_c${i}`, '闪')));
    game.setExtraState('slashPlayedThisTurn_p3', 1);
    expect(game.getDiscardRequirement('p3')).toBe(p3.hand.length - p3.hp);
  });

  it('归属轴(review P1-2 红测试):吕蒙回合内决斗对方打出杀,克己仍跳弃牌', async () => {
    // 退回实锤场景:旧全局键下,p4 在吕蒙(p3)回合发起的决斗中打出杀 → 全局
    // slashPlayedThisTurn=1 → 吕蒙克己被误阻断被迫弃牌。per-player 化后
    // takeResponseCard 按响应者(p4)记账,吕蒙(p3)计数不受污染。
    const game = makeGame();
    const p3 = game.getPlayer('p3')!;
    setHand(game, 'p3', Array.from({ length: 6 }, (_, i) => makeCard(`ke_c${i}`, '闪')));
    setHand(game, 'p4', [makeCard('at_slash', '杀')]);

    const played = await game.takeResponseCard('p4', 'at_slash', { types: ['slash'] });
    expect(played).toBeDefined(); // p4 真打出(权威消费通过)
    expect(game.getExtraState('slashPlayedThisTurn_p4')).toBe(1); // 记在打出者名下
    expect(game.getDiscardRequirement('p3')).toBe(0); // 吕蒙克己不受污染,仍跳弃牌
  });

  it('回合边界清理:nextTurn 后双轴 per-player 键全体清零', () => {
    const game = makeGame();
    game.setExtraState('slashUsedThisTurn_p1', 1);
    game.setExtraState('slashPlayedThisTurn_p3', 2);
    game.nextTurn();
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(0);
    expect(game.getExtraState('slashPlayedThisTurn_p3')).toBe(0);
  });

  it('仅吕蒙生效:其他武将超牌照常弃(锁定技持有权)', () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!; // 黄盖,无克己
    setHand(game, 'p1', Array.from({ length: 6 }, (_, i) => makeCard(`kg_c${i}`, '闪')));
    expect(game.getDiscardRequirement('p1')).toBe(p1.hand.length - p1.hp);
  });
});
