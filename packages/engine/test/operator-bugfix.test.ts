/**
 * operator 实测 4 连 bug 回归面(engine 侧)——2026-08-29 红先绿后。
 * bug③ 弃牌时机:回合内(非弃牌阶段)可主动弃牌 → playerDiscard 引擎权威门禁
 * bug④ 制衡多选:cost 弃牌无视玩家选择、max??min 塌缩恒 1 → cardIds 显式选牌通道
 * (bug① 装备栏字段断层在 server 测试覆盖;bug② 南蛮引擎链路实机复验本就全通,无码可修)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game, SELF_TARGET_FORBIDDEN } from '../src/index.js';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1, range?: number): Card {
  return { id, name, suit, number, type, subType, range };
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

describe('operator bug③ 玩家主动弃牌门禁 playerDiscard', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('出牌阶段主动弃牌零副作用返回空数组(协议面不可在回合内弃牌)', () => {
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('play');
    const p1 = game.getPlayer('p1')!;
    const before = p1.hand.length;
    expect(before).toBeGreaterThan(0);

    const discarded = game.playerDiscard('p1', [p1.hand[0].id]);

    expect(discarded).toEqual([]);
    expect(p1.hand.length).toBe(before);
  });

  it('弃牌阶段当前回合角色可主动弃指定牌', () => {
    game.endPlayPhase();
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');
    const p1 = game.getPlayer('p1')!;
    const before = p1.hand.length;
    const targetId = p1.hand[0].id;

    const discarded = game.playerDiscard('p1', [targetId]);

    expect(discarded.map((c) => c.id)).toEqual([targetId]);
    expect(p1.hand.length).toBe(before - 1);
  });

  it('弃牌阶段非当前回合角色被拒', () => {
    game.endPlayPhase();
    const p2 = game.getPlayer('p2')!;
    const before = p2.hand.length;

    expect(game.playerDiscard('p2', [p2.hand[0].id])).toEqual([]);
    expect(p2.hand.length).toBe(before);
  });

  // F012 批A(OQ3 引擎单点,管家 001762 更优解):超选权威拒绝——
  // operator 诉求③「不能选中比需要弃的数量多的牌」的引擎侧防线;
  // 返回 [] 走两模式 case 'discard' 既有 failed 路径,server 零新增。
  it('F012:弃牌阶段超选(cardIds>req)全拒零副作用,恰好/低于 req 正常弃', () => {
    game.endPlayPhase();
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('discard');
    const p1 = game.getPlayer('p1')!;
    // 夹具:塞 2 张凑超载,保证 req>=2(开局手牌数随模式,动态断言不钉死)
    p1.hand.push(makeCard('f012_x1', '杀', 'basic'), makeCard('f012_x2', '闪', 'basic'));
    const req = game.getDiscardRequirement('p1');
    expect(req).toBeGreaterThanOrEqual(2);
    const before = p1.hand.length;

    // 超选 req+1 张 → 全拒零副作用(RED:当前超选会被全弃)
    const overIds = p1.hand.slice(0, req + 1).map((c) => c.id);
    expect(game.playerDiscard('p1', overIds)).toEqual([]);
    expect(p1.hand.length).toBe(before);

    // 恰好 req 张 → 成功弃 req 张
    const exactIds = p1.hand.slice(0, req).map((c) => c.id);
    expect(game.playerDiscard('p1', exactIds)).toHaveLength(req);
    expect(p1.hand.length).toBe(before - req);
  });
});

describe('operator bug④ 制衡显式选牌通道', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  /** 播种在 makeGame 同步段之后(开局摸牌先于测试体执行);追加唯一 id 种子牌避开开局手牌碰撞 */
  function seedSunquanHand(g: Game): void {
    const p3 = g.getPlayer('p3')!;
    p3.hand.push(
      makeCard('zh_a', '杀', 'basic'),
      makeCard('zh_b', '闪', 'basic'),
      makeCard('zh_c', '桃', 'basic'),
      makeCard('zh_d', '杀', 'basic'),
    );
  }

  it('指定 cardIds:精确弃所选 2 张并等量摸 2 张', async () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['zh_a', 'zh_c'] },
      timestamp: Date.now(),
      cancelled: false,
    };

    // 2026-09-05 闭月批:canTrigger 恢复 trigger 匹配语义(门禁在 Game.triggerSkills
    // 分发点,手动通道前置校验不受影响),原前置断言还原
    expect(resolver.canTrigger('zhiheng', event)).toBe(true);
    const result = await resolver.resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    expect(p3.hand.some((c) => c.id === 'zh_a')).toBe(false);
    expect(p3.hand.some((c) => c.id === 'zh_c')).toBe(false);
    expect(p3.hand.some((c) => c.id === 'zh_b')).toBe(true);
    expect(p3.hand.length).toBe(before); // 弃 2 摸 2 净变化 0
  });

  it('空 cardIds 不发动零副作用(客户端未选牌不得静默弃第一张)', async () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: [] },
      timestamp: Date.now(),
      cancelled: false,
    };

    expect((await resolver.resolve('zhiheng', game, p3, event)).executed).toBe(false);
    expect(p3.hand.length).toBe(before);
  });

  it('cardIds 含不在手牌的伪造 id 整体拒绝零副作用(provider 不可信,不允许部分弃)', async () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['zh_a', 'fake_id'] },
      timestamp: Date.now(),
      cancelled: false,
    };

    expect((await resolver.resolve('zhiheng', game, p3, event)).executed).toBe(false);
    expect(p3.hand.length).toBe(before);
    expect(p3.hand.some((c) => c.id === 'zh_a')).toBe(true);
  });

  it('缺省 cardIds(AI/内部路径)回落旧行为:自动弃 1 摸 1(兼容不破)', async () => {
    seedSunquanHand(game);
    const p3 = game.getPlayer('p3')!;
    const before = p3.hand.length;
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    expect(event.data.discardedCount).toBe(1);
    expect(p3.hand.length).toBe(before); // 弃 1 摸 1
  });
});

describe('operator bug⑤ 单目标牌自指校验(决斗可对自己使用, 2026-08-29 红先绿后)', () => {
  // 官方规则:杀/决斗/过河拆桥/顺手牵羊/借刀杀人/闪电/乐不思蜀 均只能对其他角色使用。
  // 根因:canUseCard 各分支目标校验均不含"目标≠使用者"轴,单点收口修复。
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  const canUse = (p: string, card: Card, targetIds: string[]) => {
    const player = game.getPlayer(p)!;
    const targets = targetIds.map((id) => game.getPlayer(id)!);
    return game.getCardEffectResolver().canUseCard(player, card, targets);
  };

  it('红a 决斗对自己被拒,对他人放行(co-creator 实测项)', () => {
    const duel = makeCard('duel_1', '决斗', 'trick', 'immediate');
    expect(canUse('p1', duel, ['p1'])).toBe(false);
    expect(canUse('p1', duel, ['p2'])).toBe(true);
  });

  it('红b 杀/顺手牵羊/过河拆桥对自己被拒(同族缺口一并收口)', () => {
    const slash = makeCard('slash_1', '杀', 'basic');
    const snatch = makeCard('snatch_1', '顺手牵羊', 'trick', 'immediate');
    const ditch = makeCard('ditch_1', '过河拆桥', 'trick', 'immediate');
    expect(canUse('p1', slash, ['p1'])).toBe(false);
    expect(canUse('p1', slash, ['p2'])).toBe(true); // 射程内他人仍放行
    expect(canUse('p1', snatch, ['p1'])).toBe(false);
    expect(canUse('p1', ditch, ['p1'])).toBe(false);
  });

  it('红c-P2 闪电自挂放行(官方唯一合法路径)+挂他人被拒(P2 补丁收口);乐不思蜀自指仍被拒', () => {
    const lightning = makeCard('light_1', '闪电', 'trick', 'delay');
    const indulgence = makeCard('indul_1', '乐不思蜀', 'trick', 'delay');
    expect(canUse('p1', lightning, ['p1'])).toBe(true); // 官方"置于你的判定区"
    expect(canUse('p1', lightning, ['p2'])).toBe(false); // P2:可瞄准敌人的雷伤核弹偏差收口
    expect(canUse('p1', indulgence, ['p1'])).toBe(false);
    expect(canUse('p1', indulgence, ['p2'])).toBe(true);
  });

  it('红d 借刀杀人对自己被拒(自己有武器也不行);单目标协议已废弃(operator 6连改官方双目标)', () => {
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('weapon_1', '诸葛连弩', 'equip', 'weapon');
    const p2 = game.getPlayer('p2')!;
    p2.equipment.weapon = makeCard('weapon_2', '青釭剑', 'equip', 'weapon');
    const borrow = makeCard('borrow_1', '借刀杀人', 'trick', 'immediate');
    expect(canUse('p1', borrow, ['p1'])).toBe(false);
    expect(canUse('p1', borrow, ['p1', 'p2'])).toBe(false); // 使用者不得为目标(官方"其他角色"×2)
    expect(canUse('p1', borrow, ['p2'])).toBe(false); // 旧单目标协议废弃——目标数轴变更留痕
  });

  it('红f 丙·UI镜像:名单跨包导出(单源)且收编兵粮寸断;闪电反轴不入名单', () => {
    // 丙(Packet):client 出牌目标轴镜像同一名单——先钉"名单可被 client 消费"
    // (engine index 再导出)。收编兵粮寸断 = review 复核点名的风格分叉统一
    // (六牌名单 vs 兵粮 case 内自校验 → 单源一处)。闪电是反轴(官方唯一合法
    // 目标=自己),永不该进"禁自指"名单,负断言防未来误收。
    expect(SELF_TARGET_FORBIDDEN.has('兵粮寸断')).toBe(true);
    for (const name of ['杀', '决斗', '过河拆桥', '顺手牵羊', '借刀杀人', '乐不思蜀']) {
      expect(SELF_TARGET_FORBIDDEN.has(name), `${name} 应在名单`).toBe(true);
    }
    expect(SELF_TARGET_FORBIDDEN.has('闪电'), '闪电反轴不入名单').toBe(false);
  });

  it('红e useCard 端到端:对自己用决斗 success:false 且零副作用(不掉血)', async () => {
    const p1 = game.getPlayer('p1')!;
    const duel = makeCard('duel_e2e', '决斗', 'trick', 'immediate');
    p1.hand.push(duel);
    const hpBefore = p1.hp;
    const handBefore = p1.hand.length;

    const result = await game.useCard('p1', 'duel_e2e', ['p1']);

    expect(result.success).toBe(false);
    expect(p1.hp).toBe(hpBefore);
    expect(p1.hand.length).toBe(handBefore); // 牌留在手里,未进弃牌堆
  });
});

describe('operator 6连: 五谷选牌窗/借刀双目标/拆牵选区窗/制衡装备弃置/AI八卦阵 (2026-08-29 红先绿后)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  const seedPile = (...cards: Card[]) => {
    (game.getState().cardPile as unknown as Card[]).push(...cards);
  };

  it('红① 五谷: chooseFromRevealed 结构化选牌窗(带牌面 payload),使用者选中牌真实入手,无应答确定性兜底', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand.push(makeCard('wg1', '五谷丰登', 'trick'));
    seedPile(
      makeCard('r1', '桃', 'basic', undefined, 'heart', 5),
      makeCard('r2', '无懈可击', 'trick', undefined, 'spade', 5),
      makeCard('r3', '杀', 'basic', undefined, 'spade', 6),
      makeCard('r4', '闪', 'basic', undefined, 'heart', 6),
      makeCard('r5', '闪电', 'trick', 'delay', 'spade', 7),
    );
    const prompts: Array<{ type: string; playerId: string; cardsLen: number }> = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const p = prompt as unknown as { type: string; cards?: unknown[] };
        prompts.push({ type: p.type, playerId: player.id, cardsLen: p.cards?.length ?? 0 });
        if (player.id === 'p1') return { playerId: player.id, type: 'none', chosenCardId: 'r3' };
        return { playerId: player.id, type: 'none' }; // 其余人不选 → 确定性兜底
      },
    });

    const result = await game.useCard('p1', 'wg1', []);

    expect(result.success).toBe(true);
    // 结构化选牌窗:每名存活玩家一窗,携带亮出牌面(payload 非手牌,旧 respondCard 语义不可选)
    const wgPrompts = prompts.filter((p) => p.type === 'chooseFromRevealed');
    expect(wgPrompts.length).toBe(5);
    expect(wgPrompts[0].cardsLen).toBe(5);
    expect(wgPrompts[1].cardsLen).toBe(4); // 使用者已取走一张
    // 使用者选中牌入手(旧码:respondCard 只查手牌 → 无法应答 → 随机兜底)
    expect(p1.hand.some((c) => c.id === 'r3')).toBe(true);
    // 无应答者确定性兜底(官方必选,不得随机化):取剩余亮出集首张
    //(播种从尾 pop,revealed 首张=r5;p1 已取 r3 → 兜底序列 r5,r4,r2,r1)
    expect(p2.hand.some((c) => c.id === 'r5')).toBe(true);
  });

  it('红③ 借刀: 双目标协议 canUseCard(持械者+射程内被杀者),合法/非法三轴', () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    const p5 = game.getPlayer('p5')!;
    const jiedao = makeCard('jdx', '借刀杀人', 'trick');
    // 合法:p2 持械 + p3 在 p2 射程内(相邻=1)
    p2.equipment.weapon = makeCard('wp1', '诸葛连弩', 'equip', 'weapon');
    expect(game.getCardEffectResolver().canUseCard(p1, jiedao, [p2, p3])).toBe(true);
    // 非法:持械者无武器
    p2.equipment.weapon = undefined as never;
    expect(game.getCardEffectResolver().canUseCard(p1, jiedao, [p2, p3])).toBe(false);
    // 非法:被杀者不在持械者射程(p2→p5 距离远)
    p2.equipment.weapon = makeCard('wp2', '青釭剑', 'equip', 'weapon');
    expect(game.getCardEffectResolver().canUseCard(p1, jiedao, [p2, p5])).toBe(false);
    // 旧单目标协议废弃
    expect(game.getCardEffectResolver().canUseCard(p1, jiedao, [p2])).toBe(false);
  });

  it('红③ 借刀: 端到端——持械者无杀则武器被使用者收走', async () => {
    // F051 夹具密闭化(F046/F050 gotcha② 同款纪律):随机发牌给任一 AI 带入无懈
    // +F049/F050 反制开闸会把借刀整卡 cancelled(武器不转移,偶发红)——清全场
    // 手牌归零随机依赖,断言面零改写
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.equipment.weapon = makeCard('wp1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = []; // 无杀
    p1.hand.push(makeCard('jd1', '借刀杀人', 'trick'));

    const result = await game.useCard('p1', 'jd1', ['p2', 'p3']);

    expect(result.success).toBe(true);
    expect(p1.hand.some((c) => c.id === 'wp1')).toBe(true); // 武器被收
    expect(p2.equipment.weapon).toBeUndefined();
    expect(p3.hp).toBe(p3.maxHp); // 无杀未发起杀
  });

  it('红③ 借刀: 端到端——持械者出杀,被杀者掉血', async () => {
    // F051 同款密闭化(无懈反制随机依赖归零)
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.equipment.weapon = makeCard('wp1', '诸葛连弩', 'equip', 'weapon');
    const slash = makeCard('sha_p2', '杀', 'basic');
    p2.hand = [slash];
    p1.hand.push(makeCard('jd1', '借刀杀人', 'trick'));
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
        if (player.id === 'p2' && filter?.types?.includes('slash')) {
          return { playerId: player.id, type: 'slash', card: slash };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    const result = await game.useCard('p1', 'jd1', ['p2', 'p3']);

    expect(result.success).toBe(true);
    expect(p3.hp).toBe(p3.maxHp - 1); // 被杀者无闪掉血
    expect(p2.equipment.weapon?.id).toBe('wp1'); // 出了杀,武器保留
  });

  it('红② 过拆: chooseFromZone 选区窗下发(带可见牌 payload),选中具体装备被拆', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.weapon = makeCard('wp1', '诸葛连弩', 'equip', 'weapon');
    p2.hand = [makeCard('h1', '杀', 'basic'), makeCard('h2', '闪', 'basic')];
    p1.hand.push(makeCard('gc1', '过河拆桥', 'trick'));
    const prompts: Array<{ type: string; playerId: string; cardsLen: number; allowHand: boolean }> = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const p = prompt as unknown as { type: string; cards?: unknown[]; allowHandPick?: boolean };
        prompts.push({ type: p.type, playerId: player.id, cardsLen: p.cards?.length ?? 0, allowHand: !!p.allowHandPick });
        if (player.id === 'p1') return { playerId: player.id, type: 'none', chosenCardId: 'wp1' };
        return { playerId: player.id, type: 'none' };
      },
    });

    const result = await game.useCard('p1', 'gc1', ['p2']);

    expect(result.success).toBe(true);
    // 选区窗发给使用者(非随机暗选),payload=可见牌(装备/判定区)+可随机手牌选项
    const zonePrompts = prompts.filter((p) => p.type === 'chooseFromZone');
    expect(zonePrompts.length).toBe(1);
    expect(zonePrompts[0].playerId).toBe('p1');
    expect(zonePrompts[0].cardsLen).toBe(1); // 可见牌=装备区 1 张(手牌不可见)
    expect(zonePrompts[0].allowHand).toBe(true); // p2 有手牌 → 随机手牌选项可用
    // 选中具体牌生效(旧码随机暗选,指定选中无从谈起)
    expect(p2.equipment.weapon).toBeUndefined();
    const discarded = game.getState().discardPile as unknown as Card[];
    expect(discarded.some((c) => c.id === 'wp1')).toBe(true);
  });

  it('红②-P1(review): 目标只有手牌(visible=0)选区窗照发+哨兵应答生效——通道不留 UI 死角', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hand = [makeCard('h1', '杀', 'basic'), makeCard('h2', '闪', 'basic')]; // 无装备无判定 → visible=[]
    p1.hand.push(makeCard('gc1', '过河拆桥', 'trick'));
    const zonePrompts: Array<{ playerId: string; cardsLen: number; allowHand: boolean }> = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        const p = prompt as unknown as { type: string; cards?: unknown[]; allowHandPick?: boolean };
        if (p.type === 'chooseFromZone') {
          zonePrompts.push({ playerId: player.id, cardsLen: p.cards?.length ?? 0, allowHand: !!p.allowHandPick });
          return { playerId: player.id, type: 'none', chosenCardId: HAND_RANDOM_PICK };
        }
        return { playerId: player.id, type: 'none' };
      },
    });

    const result = await game.useCard('p1', 'gc1', ['p2']);

    expect(result.success).toBe(true);
    // 窗照发:visible=0 也必须下发(这是客户端渲染空态+"随机手牌"按钮的通道前提;
    // review P1:此场景曾因面板 cards.length===0 早退无 UI → 恒 30s 超时)
    expect(zonePrompts.length).toBe(1);
    expect(zonePrompts[0].playerId).toBe('p1');
    expect(zonePrompts[0].cardsLen).toBe(0);
    expect(zonePrompts[0].allowHand).toBe(true);
    // 哨兵应答生效:两张手牌随机拆一(隐藏信息官方随机),剩 1 张
    expect(p2.hand.length).toBe(1);
    const discarded = game.getState().discardPile as unknown as Card[];
    expect(discarded.some((c) => c.id === 'h1') || discarded.some((c) => c.id === 'h2')).toBe(true);
  });

  it('红②-P3a(review): 显式点名隐藏手牌被引擎权威校验拒绝(只认可见区)→ 全区间随机回落', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hand = [makeCard('h1', '杀', 'basic'), makeCard('h2', '闪', 'basic')];
    p2.judgeCards.push(makeCard('js1', '乐不思蜀', 'trick', 'delay'));
    // removable 全集顺序=[h1,h2,js1](hand 在前);random 桩 0.9 → floor(0.9*3)=2 → 判定区牌
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    p1.hand.push(makeCard('gc1', '过河拆桥', 'trick'));
    try {
      game.setResponseProvider({
        askForResponse: async (prompt, player) => {
          const p = prompt as unknown as { type?: string };
          if (player.id === 'p1' && p.type === 'chooseFromZone') {
            // 恶意载荷:点名不可见手牌 h1(官方协议手牌只能走哨兵随机)
            return { playerId: player.id, type: 'none', chosenCardId: 'h1' };
          }
          return { playerId: player.id, type: 'none' };
        },
      });

      const result = await game.useCard('p1', 'gc1', ['p2']);

      expect(result.success).toBe(true);
      // 收紧生效:h1 点名被拒 → 回落全区间随机(桩落 judge 牌);收紧前 hit 命中 → h1 被确定性拆走
      expect(p2.hand.some((c) => c.id === 'h1')).toBe(true);
      expect(p2.judgeCards.some((c) => c.id === 'js1')).toBe(false);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('红② 制衡: cost cardIds 含装备区牌被接受(弃手牌+装备各1,摸2)', async () => {
    const p3 = game.getPlayer('p3')!; // 孙权
    p3.hand = [makeCard('zh_a', '杀', 'basic')];
    p3.equipment.weapon = makeCard('wp_eq', '青釭剑', 'equip', 'weapon');
    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play', cardIds: ['zh_a', 'wp_eq'] },
      timestamp: Date.now(),
      cancelled: false,
    };

    const result = await resolver.resolve('zhiheng', game, p3, event);

    expect(result.executed).toBe(true);
    expect(p3.hand.some((c) => c.id === 'zh_a')).toBe(false);
    expect(p3.equipment.weapon).toBeUndefined();
    expect(p3.hand.length).toBe(2); // 弃 2 摸 2
  });

  it('绿④ AI 八卦阵: 出牌阶段会装备(探针固化,回归守卫)', async () => {
    const { AIDecisionEngine } = await import('../src/ai/AIDecisionEngine.js');
    const engine = new AIDecisionEngine(game);
    const p = game.getCurrentPlayer()!;
    p.hand = [makeCard('bg1', '八卦阵', 'equip', 'armor')];
    const action = engine.decidePlayPhase(p);
    expect(action.type).toBe('playCard');
    if (action.type === 'playCard' && action.cardId) {
      await game.useCard(p.id, action.cardId, action.targetIds ?? []);
    }
    expect(p.equipment.armor?.name).toBe('八卦阵');
  });

  it('绿④ AI 八卦阵: 装备后被杀判定生效(红桃判定视同出闪,零伤害)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('bg2', '八卦阵', 'equip', 'armor');
    p2.hand = [];
    p1.hand = [makeCard('sha1', '杀', 'basic')];
    seedPile(makeCard('jc1', '杀', 'basic', undefined, 'heart', 5)); // 红桃 → 八卦阵生效
    const hpBefore = p2.hp;

    await game.useCard('p1', 'sha1', ['p2']);

    expect(p2.hp).toBe(hpBefore);
  });
});
