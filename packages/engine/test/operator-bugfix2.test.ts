/**
 * operator 实测上报·四案回归面 #2(engine 侧)——2026-09-05 红先绿后。
 * 张角② 雷击:「雷击好像也触发不了」——根因:打出闪响应杀/万箭的两条路径
 *   (takeResponseCard 校验成功后)只发 cardEffect,不发带 cardName:'闪' 的
 *   cardResolved 事件,雷击 trigger(cardResolved+cardName:'闪')永不匹配;
 *   且 filter 缺 holder 过滤轴——修复事件面的同时补 selfSource 轴
 *   (官方「当你使用或打出闪」= 仅张角本人打出闪触发)。
 * 张角① 鬼道:「改判好像没法用装备改判」——根因:performJudge 替换窗三处
 *   (前置守卫/轴1 校验/扣牌)全部限死 candidate.hand,装备区黑装备零候选。
 *   官方鬼道=「打出一张黑色牌」(含装备区);鬼才官方=手牌,不受影响(zones 默认)。
 * 华佗② 青囊:「不应该能对满血目标使用」——根因:chooseTarget effect 无视玩家
 *   显式提交的 targetIds(自动按座序选受伤者),client/引擎双零校验。
 *   修复=玩家显式目标权威预校验(活+filter 轴)+injured 镜像+allowSelf 自救轴
 *   (官方青囊「一名已受伤角色」含自己)。
 * 华佗① 青囊选中无高亮:client 侧根因(青囊无 spec → handlePlayerSelect 早退,
 *   selectedPlayerIds 永远空),修复在 client 仓,不在本文件。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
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

/** 牌堆顶播种(判定牌确定性)——judge-nullify.test 同范式 */
function seedPileTop(game: Game, card: Card): void {
  (game.getState().cardPile as unknown as Card[]).push(card);
}

describe('张角② 雷击触发(打出闪事件面)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('张角打出闪响应杀 → 雷击询问窗到达(触发事实),不发动则零自动结算(F014 AC-6 语义)', async () => {
    const p4 = game.getPlayer('p4')!;
    const p1 = game.getPlayer('p1')!;
    const dodge = makeCard('zj_dodge', '闪', 'basic', undefined, 'heart', 5);
    p4.hand.push(dodge);
    const p4Before = p4.hand.length;
    const p1Before = p1.hp;
    // 判定牌顶播种 ♠(若误自动结算会被消耗)
    seedPileTop(game, makeCard('zj_judge', '杀', 'basic', undefined, 'spade', 5));

    // p5(张角下家相邻)杀 p4;p4 打出闪响应;雷击窗默认放弃(none)
    const slash = makeCard('zj_slash', '杀', 'basic', undefined, 'spade', 7);
    game.getPlayer('p5')!.hand.push(slash);
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
        if (player.id === 'p4' && filter?.types?.includes('dodge')) {
          return { playerId: player.id, type: 'dodge', card: dodge };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.useCard('p5', slash.id, ['p4']);

    // 闪已消耗(雷击触发的前置事实——F014 后此事实驱动询问窗,见 f014-leiji-ask.test)
    expect(p4.hand.length).toBe(p4Before - 1);
    // F014:放弃雷击 → 零自动结算(旧自动行为=座序第一 p1 恒吃判定♠2雷伤,已消亡)
    expect(p1.hp).toBe(p1Before);
    expect((game.getState().cardPile as unknown as Card[]).some((c) => c.id === 'zj_judge')).toBe(true);
  });

  it('张角打出闪响应万箭齐发 → 触发事实成立,不发动则仅万箭本体伤(F014 AC-6 语义)', async () => {
    const p4 = game.getPlayer('p4')!;
    const p1 = game.getPlayer('p1')!;
    const dodge = makeCard('zj_dodge2', '闪', 'basic', undefined, 'heart', 6);
    p4.hand.push(dodge);
    const p1Before = p1.hp;
    seedPileTop(game, makeCard('zj_judge2', '杀', 'basic', undefined, 'spade', 6));

    const arrow = makeCard('zj_arrow', '万箭齐发', 'trick', 'aoe', 'heart', 1);
    game.getPlayer('p5')!.hand.push(arrow);
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
        if (player.id === 'p4' && filter?.types?.includes('dodge')) {
          return { playerId: player.id, type: 'dodge', card: dodge };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    await game.useCard('p5', arrow.id, []);

    // p1 仅万箭本体1(旧=1+雷击判定♠2=3,自动结算已消亡 F014)
    expect(p1.hp).toBe(p1Before - 1);
  });

  it('canTrigger selfSource 语义:仅张角本人打出闪触发(官方「当你」)', () => {
    const resolver = game.getSkillResolver();
    const zj = 'p4';
    const mkEvent = (source: string) => ({
      type: 'cardResolved' as const,
      data: { cardName: '闪', source },
      timestamp: Date.now(),
      cancelled: false,
    });
    // 本人打出 → 触发
    expect(resolver.canTrigger('leiji', mkEvent(zj), zj)).toBe(true);
    // 他人打出 → 不触发(selfSource 轴,修复新增语义)
    expect(resolver.canTrigger('leiji', mkEvent('p1'), zj)).toBe(false);
  });
});

describe('张角① 鬼道装备改判(zones 轴:官方「黑色牌」含装备区)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('张角打出装备区黑装备替换判定牌:装备卸下入堆,判定牌被替换', async () => {
    const p4 = game.getPlayer('p4')!;
    p4.hand = []; // 排除手牌干扰:唯一黑牌在装备区
    const blackWeapon = makeCard('gd_w', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p4.equipment.weapon = blackWeapon;
    seedPileTop(game, makeCard('gd_seed', '杀', 'basic', undefined, 'heart', 3));
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        const msg = (_prompt as unknown as { message?: string }).message;
        if (player.id === 'p4' && msg?.includes('鬼道')) {
          return { playerId: player.id, type: 'slash' as const, card: blackWeapon };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    const r = await game.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: (c) => c.suit === 'heart' });

    // RED:替换窗三处(守卫/轴1/扣牌)限死手牌 → 装备区候选不可达,判定牌不变
    expect(r.judgeCard?.id).toBe('gd_w');
    expect(game.getDiscardPile().some((c) => c.id === 'gd_seed')).toBe(true); // 原判定牌入堆
    expect(game.getPlayer('p4')!.equipment.weapon).toBeUndefined(); // 装备卸下(discardCards 三区)
  });

  it('鬼才防波及护栏:司马懿手牌仅红牌时黑装备不可替换(zones 默认=手牌,官方鬼才限手牌)', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.hand = [makeCard('gc_red', '闪', 'basic', undefined, 'heart', 5)];
    p2.equipment.weapon = makeCard('gc_w', '青釭剑', 'equip', 'weapon', 'spade', 6);
    seedPileTop(game, makeCard('gc_seed', '杀', 'basic', undefined, 'heart', 3));
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => {
        const msg = (_prompt as unknown as { message?: string }).message;
        if (player.id === 'p2' && msg?.includes('鬼才')) {
          return { playerId: player.id, type: 'slash' as const, card: game.getPlayer('p2')!.equipment.weapon! };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    const r = await game.performJudge({ ownerId: 'p5', source: '闪电', settleSuccess: (c) => c.suit === 'heart' });

    // 绿色护栏(非红驱动):修复 zones 轴不得扩到鬼才——装备替换被拒,判定不变、装备不卸
    expect(r.judgeCard?.id).toBe('gc_seed');
    expect(game.getPlayer('p2')!.equipment.weapon?.id).toBe('gc_w');
    expect(game.getPlayer('p2')!.hand.length).toBe(1);
  });
});

describe('华佗①附 急救红装当桃(官方「红色牌」含装备区,zones 轴同批)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('急救:空手牌+装备区红装可发动,装备卸下、濒死者回1血', async () => {
    const p5 = game.getPlayer('p5')!;
    p5.hand = [];
    p5.equipment.armor = makeCard('jj_a', '八卦阵', 'equip', 'armor', 'heart', 2);
    const dying = game.getPlayer('p2')!;
    dying.hp = 0; // 濒死目标(playAs dyingPlayer=hp<=0)

    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardUsed' as const,
      data: { cardName: '桃', needPlay: true, outOfTurn: true },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('jijiu', game, p5, event);

    // RED:playCard cost 只扫手牌 → 空手牌时 candidates 空 → executed false
    expect(result.executed).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(1);
    expect(p5.equipment.armor).toBeUndefined();
  });
});

describe('华佗② 青囊目标校验(玩家显式目标权威+allowSelf 自救)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('玩家显式满血目标 → 技能整体拒绝零副作用(手牌不被弃)', async () => {
    const p5 = game.getPlayer('p5')!;
    const before = p5.hand.length;
    expect(before).toBeGreaterThan(0);
    const full = game.getPlayer('p2')!;
    expect(full.hp).toBe(full.maxHp); // 满血前置

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p2'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('qingnang', game, p5, event);

    // RED:chooseTarget effect 无视玩家提交值按座序自动选(还覆盖 targetIds)
    expect(result.executed).toBe(false);
    expect(p5.hand.length).toBe(before); // 零副作用:官方「弃牌+选目标」整体动作
  });

  it('玩家显式受伤目标 → 使用玩家目标(非座序自动选)', async () => {
    const p5 = game.getPlayer('p5')!;
    const p3 = game.getPlayer('p3')!;
    const p2 = game.getPlayer('p2')!;
    p2.hp = p2.maxHp - 1; // p2 座序在 p3 前:自动选会落 p2
    p3.hp = p3.maxHp - 2; // 玩家显式选 p3

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p3'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('qingnang', game, p5, event);

    expect(result.executed).toBe(true);
    // 玩家目标 p3 被治(青囊 heal 1:掉2回1);RED 相=自动选落 p2(座序首位受伤者)
    expect(p3.hp).toBe(p3.maxHp - 1);
    expect(p2.hp).toBe(p2.maxHp - 1); // p2 不被误治
  });

  it('allowSelf:受伤华佗可青囊自救(官方「一名已受伤角色」含自己)', async () => {
    const p5 = game.getPlayer('p5')!;
    p5.hp = p5.maxHp - 1;

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p5'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('qingnang', game, p5, event);

    // RED:chooseTarget 通用路径无条件排除自己
    expect(result.executed).toBe(true);
    expect(p5.hp).toBe(p5.maxHp);
  });

  it('满血自救被拒:allowSelf 不豁免 injured 轴', async () => {
    const p5 = game.getPlayer('p5')!;
    expect(p5.hp).toBe(p5.maxHp); // 满血

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', targetIds: ['p5'] },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('qingnang', game, p5, event);

    expect(result.executed).toBe(false);
  });

  it('无显式目标(AI 自动链):座序首个受伤者被治(既有语义保持)', async () => {
    const p5 = game.getPlayer('p5')!;
    const p2 = game.getPlayer('p2')!;
    p2.hp = p2.maxHp - 1;

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    const result = await resolver.resolve('qingnang', game, p5, event);

    expect(result.executed).toBe(true);
    expect(p2.hp).toBe(p2.maxHp);
  });
});
