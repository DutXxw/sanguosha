// F043 批1:黄天交互模型重写——交牌人轴 + 手动通道 actor 轴
// spec: docs/features/F043-huangtian-give-model.md(gate seal 2026-09-27,六源零分歧)
// 官方口径:「主公技，其他群势力角色的出牌阶段限一次，该角色可以将一张【闪】或【闪电】交给你」
// (官方规则集3.0 gltjk seal;「其」vs「该角色」=版本措辞差零语义分歧)
// 语义五轴:①发动权=其他群势力角色 ②时机=其自己出牌阶段 ③选牌权=交牌人自选
//           ④交付=交牌人手牌→张角手牌 ⑤张角无否决窗
//
// 红相预期(实现前):AC-1 交牌人轴双钉/AC-2 giveCard 拒绝面/AC-4 actor once 键/
// AC-5+AC-6+定案8 actor 资格门 = 红(轴/函数缺失);canTrigger filter 面两钉+once
// 隔离钉 = 绿(放行侧防回归)。红先绿后纪律:每负向钉先红后绿。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import {
  checkActorAxisGate,
  findSkillOwner,
  ONCE_PER_TURN_KEY,
} from '../src/skills/SkillResolver.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'heart',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

const FACTIONS: Record<string, string> = {
  zhangjiao: 'qun',
  huatuo: 'qun',
  caocao: 'wei',
  sunquan: 'wu',
  guanyu: 'shu',
};

/** 身份局确定性:shuffleIdentities 缺省 false → seat0=lord(f042 夹具同源)。 */
function makeGame(mode: 'identity-5' | '1v1', heroIds: string[]): Game {
  const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
    id: `p${i}`,
    name: heroId,
    heroId,
    faction: FACTIONS[heroId] ?? 'qun',
  }));
  const game = new Game({ players, mode });
  game.start();
  return game;
}

/** 黄天 actor 形态 event(f042 huangtianFilterSatisfiable 同源扩展):
 * source/sourceFaction/target 三键=matchFilter 消费契约(SkillResolver:904-915),
 * 手动通道 actor 分支构造同形态(GameRoom/OfflineGameMode)。 */
const huangtianEvent = (source: string, target: string, cardIds: string[], faction = 'qun') => ({
  type: 'phaseStart' as const,
  data: { phase: 'play', source, sourceFaction: faction, target, cardIds },
  timestamp: Date.now(),
  cancelled: false,
});

// ---------------------------------------------------------------------------
// AC-1:交牌人轴落地(giveCard 整体重写,spec 定案3)
// ---------------------------------------------------------------------------

describe('F043 AC-1:黄天交牌人轴(giveCard 整体重写)', () => {
  it('主公张角+群势力交牌人:交牌人手牌-1,张角手牌+1 同牌,executed=true', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!; // 张角=lord
    const p1 = game.getPlayer('p1')!; // huatuo=群势力交牌人
    expect(p0.identity).toBe('lord');
    const shan = makeCard('ht_shan_1', '闪', 'basic');
    p1.hand = [shan];
    const before = p0.hand.length;

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_shan_1']),
    );

    expect(result.executed).toBe(true);
    expect(p1.hand.some((c) => c.id === 'ht_shan_1')).toBe(false); // 交牌人手牌消费
    expect(p0.hand.some((c) => c.id === 'ht_shan_1')).toBe(true); // 收牌人=技主张角
    expect(p0.hand.length).toBe(before + 1);
  });

  it('skillTriggered 事件含 giver/receiver 双轴', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_shan_2', '闪电', 'basic', 'spade', 1)];
    const seen: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e: unknown) =>
      seen.push(e as Record<string, unknown>),
    );

    const resolver = game.getSkillResolver();
    await resolver.resolve('huangtian', game, p0, huangtianEvent('p1', 'p0', ['ht_shan_2']));

    const evt = seen.find(
      (e) => (e.data as Record<string, unknown> | undefined)?.skillId === 'huangtian',
    );
    expect(evt).toBeDefined();
    const payload = evt!.data as Record<string, unknown>;
    expect(payload.giver).toBe('p1'); // 交牌人轴(F043 新增)
    expect(payload.player).toBe('p0'); // receiver=技主
  });
});

// ---------------------------------------------------------------------------
// AC-2:拒绝面(非法提交零副作用;spec 终审注记补张角已死+定案8 相位在资格门钉)
// ---------------------------------------------------------------------------

describe('F043 AC-2:黄天拒绝面(非法提交零副作用)', () => {
  it('canTrigger:非群势力交牌人禁(filter.sourceFaction)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const resolver = game.getSkillResolver();
    expect(
      resolver.canTrigger('huangtian', huangtianEvent('p2', 'p0', [], 'wei'), 'p0', game),
    ).toBe(false);
  });

  it('canTrigger:张角自己提交禁(filter.notSelf——发动权在其他角色)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const resolver = game.getSkillResolver();
    expect(
      resolver.canTrigger('huangtian', huangtianEvent('p0', 'p0', []), 'p0', game),
    ).toBe(false);
  });

  it('resolve:cardIds 不在交牌人手牌 → executed=false 零副作用', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_other_1', '杀', 'basic')];
    const p0Before = p0.hand.length;

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_ghost']),
    );

    expect(result.executed).toBe(false);
    expect(p1.hand.some((c) => c.id === 'ht_other_1')).toBe(true); // 交牌人手牌原封
    expect(p0.hand.length).toBe(p0Before); // 张角零获得
  });

  it('resolve:牌名不符(杀∉{闪,闪电}) → executed=false', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_sha_1', '杀', 'basic')];

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_sha_1']),
    );

    expect(result.executed).toBe(false);
    expect(p1.hand.some((c) => c.id === 'ht_sha_1')).toBe(true);
  });

  it('resolve:cardIds 数量≠1(官方「一张」) → executed=false', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_s1', '闪', 'basic'), makeCard('ht_s2', '闪', 'basic')];

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_s1', 'ht_s2']),
    );

    expect(result.executed).toBe(false);
    expect(p1.hand.length).toBe(2);
  });

  it('resolve:交牌人已死 → executed=false', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_s3', '闪', 'basic')];
    p1.isDead = true;

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_s3']),
    );

    expect(result.executed).toBe(false);
    expect(p0.hand.some((c) => c.id === 'ht_s3')).toBe(false);
  });

  it('resolve:张角已死(giver 出牌阶段中致死真实可达) → executed=false', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_s4', '闪', 'basic')];
    p0.isDead = true;

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_s4']),
    );

    expect(result.executed).toBe(false);
    expect(p1.hand.some((c) => c.id === 'ht_s4')).toBe(true); // 交牌人手牌原封
  });
});

// ---------------------------------------------------------------------------
// AC-4:限一次轴绑交牌人(spec 定案4——官方「每交牌人每出牌阶段一次」,
// 非「张角全局每回合一次」;oncePerTurnSkills 键家族扩展,nextTurn 重置粒度
// 对黄天恒等价:仅交牌人自己出牌阶段可达,键存活期=其本回合)
// ---------------------------------------------------------------------------

describe('F043 AC-4:限一次轴绑交牌人', () => {
  it('同交牌人 once 键占用后二次发动拒(executed=false)', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_s5', '闪', 'basic')];
    const seeded = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string> | undefined) ?? new Set();
    seeded.add('p1:huangtian');
    game.setExtraState(ONCE_PER_TURN_KEY, seeded);

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_s5']),
    );

    expect(result.executed).toBe(false);
    expect(p1.hand.some((c) => c.id === 'ht_s5')).toBe(true);
  });

  it('交牌人轴隔离:p2 占用不影响 p1 发动(每交牌人独立一次)', async () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ht_s6', '闪', 'basic')];
    const seeded = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string> | undefined) ?? new Set();
    seeded.add('p2:huangtian');
    game.setExtraState(ONCE_PER_TURN_KEY, seeded);
    const before = p0.hand.length;

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve(
      'huangtian',
      game,
      p0,
      huangtianEvent('p1', 'p0', ['ht_s6']),
    );

    expect(result.executed).toBe(true);
    expect(p0.hand.length).toBe(before + 1);
  });
});

// ---------------------------------------------------------------------------
// AC-5/AC-6/定案8:actor 资格统一门(engine 收口,防三通道漂移;fail-closed)
// ---------------------------------------------------------------------------

describe('F043 actor 资格统一门(fail-closed+相位断言+1v1 维持)', () => {
  it('AC-5:未声明 actor 轴的技(制衡) → no_actor_axis(V2-A 回归守护)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    const resolver = game.getSkillResolver();
    const def = resolver.getSkill('zhiheng')!;
    expect(checkActorAxisGate(game, def, 'p1')).toBe('no_actor_axis');
  });

  it('findSkillOwner:黄天技主=张角(p0)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    expect(findSkillOwner(game, 'huangtian')?.id).toBe('p0');
  });

  it('定案8:非出牌相位 → phase_gate(手动通道 phase 硬编码权威缺口顺手修)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    game.getPhaseMachine().jumpTo('draw');
    const resolver = game.getSkillResolver();
    const def = resolver.getSkill('huangtian')!;
    const owner = findSkillOwner(game, 'huangtian')!;
    expect(checkActorAxisGate(game, def, 'p1', owner)).toBe('phase_gate');
  });

  it('AC-6:1v1 维持现状死技(F042 批2 OQ-A gate 前) → mode_gate', () => {
    const game = makeGame('1v1', ['zhangjiao', 'huatuo']);
    game.getPhaseMachine().jumpTo('play');
    const resolver = game.getSkillResolver();
    const def = resolver.getSkill('huangtian')!;
    const owner = findSkillOwner(game, 'huangtian')!;
    expect(checkActorAxisGate(game, def, 'p1', owner)).toBe('mode_gate');
  });

  it('identity-5 主公张角+出牌相位 → 门放行(null)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu']);
    game.getPhaseMachine().jumpTo('play');
    const resolver = game.getSkillResolver();
    const def = resolver.getSkill('huangtian')!;
    const owner = findSkillOwner(game, 'huangtian')!;
    expect(checkActorAxisGate(game, def, 'p1', owner)).toBe(null);
  });
});
