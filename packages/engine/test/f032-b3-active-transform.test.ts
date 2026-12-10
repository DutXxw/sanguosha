// F032 批3:出牌阶段交互式转化技(prepareAsPlay 双授权源并联)
// spec: docs/features/F032-batch3-active-transform.md(已放行,砚砚 spec 复审三 OQ 已裁)
// 旧码红因:prepareAsPlay 白名单 asName==='杀' ∧ 丈八蛇矛装备门(CardEffectResolver.ts:310-319)
//          ——无蛇矛技能转化(asName≠'杀' 或 单素材)一律 null → useCard {success:false}。
//          声明式通道批2a fail-close 后,龙胆「闪当杀」/武圣「红牌当杀」/奇袭「黑牌当过拆」
//          的官方「使用」轴全无入口(operator 点名五案最后一案)。
// claim: C1 龙胆使用轴(闪当杀)/C2 武圣同族/C3 奇袭纯使用轴(过拆 trick,虚拟牌 type 必须
//        'trick' 否则不无懈窗——CardEffectResolver.ts:178 按 type 判)/C4 蛇矛双素材保留现状/
//        C5 虚拟牌语义(name/type/subType 按目标牌库模板,suit/number/id 继承素材)。
// 红轮预期:AC-1/AC-2(×2)/AC-5 记账/deriveHeroTransformAxes(×4)=真红;
//          AC-3/AC-4(×2)/AC-5 自指射程/AC-6/AC-7=护栏钉(旧码已绿,防双源并联回归)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, HeroRegistry, deriveHeroTransformAxes } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 1,
  range?: number,
): Card {
  return { id, name, suit, number, type, subType, range };
}

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

interface RecordedPrompt {
  playerId: string;
  title?: string;
  types?: string[];
  transformOptions?: unknown;
}

/** 录制型桩 provider:按名册应答(支持 asName 转化应答),prompt 全量录制(f032-b2 同款) */
function makeRecordingProvider(responders: Record<string, { card: Card; asName?: string } | 'none'>) {
  const prompts: RecordedPrompt[] = [];
  const provider = {
    askForResponse: async (prompt: import('../src/core/types.js').GamePrompt, player: import('../src/core/types.js').Player) => {
      prompts.push({
        playerId: player.id,
        title: prompt.title,
        types: prompt.cardFilter?.types,
        transformOptions: prompt.transformOptions,
      });
      if (prompt.title === '拼点') {
        const best = player.hand[0];
        if (best) return { playerId: player.id, type: 'respondCard' as const, card: best };
      }
      const spec = responders[player.id];
      if (spec && spec !== 'none') {
        const responseType = prompt.cardFilter?.types?.includes('dodge')
          ? ('dodge' as const)
          : prompt.cardFilter?.types?.includes('slash')
            ? ('slash' as const)
            : ('peach' as const);
        if (player.hand.some((c) => c.id === spec.card.id) || player.equipment.armor?.id === spec.card.id) {
          return {
            playerId: player.id,
            type: responseType,
            card: spec.card,
            ...(spec.asName ? { asName: spec.asName } : {}),
          };
        }
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { provider, prompts };
}

/** 除指定玩家外清空其余人手牌(防随机起手牌干扰应答链/过拆目标) */
function clearHandsExcept(game: Game, keepIds: string[]): void {
  for (const p of game.getAlivePlayers()) {
    if (!keepIds.includes(p.id)) p.hand = [];
  }
}

describe('F032 批3:AC-1 龙胆使用轴(闪当杀主动出牌)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
    game.getPlayer('p1')!.hand = [makeCard('d1', '闪', 'basic', undefined, 'diamond', 5)];
  });

  it('红:赵云出牌阶段闪当杀 → 结算为杀(p5 掉血)+素材离手入堆+克己记账单点——旧码蛇矛门拒', async () => {
    const p1 = game.getPlayer('p1')!;
    const p5 = game.getPlayer('p5')!; // 目标=p5 华佗(邻座无受伤害被动):曹操奸雄会拿走虚拟杀主卡(蛇矛测试先例同款坑)
    const hpBefore = p5.hp;

    const r = await game.useCard('p1', 'd1', ['p5'], { asName: '杀' });

    expect(r.success).toBe(true); // 旧码 false(红因:prepareAsPlay 白名单+蛇矛门双拒)
    expect(p5.hp).toBe(hpBefore - 1); // 按杀结算
    expect(p1.hand).toHaveLength(0); // 素材离手
    expect(discardHas(game, 'd1')).toBe(true); // 入弃牌堆
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(1); // 克己记账:转化杀=使用杀(F021 同源单点)
  });

  it('红:转化杀消耗次数轴——同回合真杀再出被限(每回合限一次按 effective 名义牌)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.hand = [
      makeCard('d1', '闪', 'basic', undefined, 'diamond', 5),
      makeCard('z1', '杀', 'basic', undefined, 'club', 7),
    ];
    await game.useCard('p1', 'd1', ['p5'], { asName: '杀' });
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBe(1); // 旧码 0(转化不可用)

    const p5 = game.getPlayer('p5')!;
    p5.hand = [];
    const r2 = await game.useCard('p1', 'z1', ['p5']);

    expect(r2.success).toBe(false); // 真杀本回合已被转化杀消耗限额
  });
});

describe('F032 批3:AC-2 武圣/奇袭同族(C2/C3)', () => {
  it('红:武圣红牌当杀 → 结算为杀——旧码蛇矛门拒(武圣无蛇矛)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
    game.getPlayer('p1')!.hand = [makeCard('r1', '闪', 'basic', undefined, 'heart', 3)];

    const hpBefore = game.getPlayer('p5')!.hp;
    const r = await game.useCard('p1', 'r1', ['p5'], { asName: '杀' });

    expect(r.success).toBe(true);
    expect(game.getPlayer('p5')!.hp).toBe(hpBefore - 1);
  });

  it('红:奇袭黑牌当过河拆桥 → 过拆生效(目标牌被拆)+cardUsed cardType=trick(虚拟牌 type 按目标模板——旧码白名单拒且硬编码 basic 不开无懈窗)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '甘宁', heroId: 'ganning', faction: 'wu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1', 'p2']);
    game.getPlayer('p1')!.hand = [makeCard('b1', '杀', 'basic', undefined, 'club', 7)];
    const victim = makeCard('v1', '无中生有', 'trick', 'immediate', 'heart', 7);
    game.getPlayer('p2')!.hand = [victim];

    // 单发监听必须先于触发注册(批2 教训):钉虚拟牌 type 按目标牌库模板
    let recordedCardType: string | undefined;
    game.getEventBus().on('cardUsed', (e) => {
      if (e.data.cardId === 'b1') recordedCardType = e.data.cardType;
    });

    const r = await game.useCard('p1', 'b1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true); // 旧码 false(白名单仅'杀')
    expect(discardHas(game, 'v1')).toBe(true); // 过拆生效:目标手牌被拆
    expect(recordedCardType).toBe('trick'); // 旧码缺失(不可用);type 修正前='basic'(不无懈窗偏差)
  });
});

describe('F032 批3:AC-3/AC-5/AC-6/AC-7 授权轴护栏钉(旧码绿,防双源并联回归)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('钉 AC-3(负面):龙胆逆名轴——桃当杀授权不成立 → 拒绝零副作用', async () => {
    game.getPlayer('p1')!.hand = [makeCard('t1', '桃', 'basic', undefined, 'heart', 5)];

    const r = await game.useCard('p1', 't1', ['p2'], { asName: '杀' });

    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(1); // 真牌不误耗
  });

  it('钉 AC-5(负面):转化杀自指门——effective 杀目标不得含自己', async () => {
    game.getPlayer('p1')!.hand = [makeCard('d1', '闪', 'basic', undefined, 'diamond', 5)];

    const r = await game.useCard('p1', 'd1', ['p1'], { asName: '杀' });

    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });

  it('钉 AC-5(负面):转化杀射程轴——p1→p3 距离 2 > 杀射程 1', async () => {
    game.getPlayer('p1')!.hand = [makeCard('d1', '闪', 'basic', undefined, 'diamond', 5)];

    const r = await game.useCard('p1', 'd1', ['p3'], { asName: '杀' });

    expect(r.success).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });

  it('钉 AC-6(负面):无转化技玩家伪造 asName → fail-closed 零副作用(C3 禁泛化)', async () => {
    game.getPlayer('p2')!.hand = [makeCard('d2', '闪', 'basic', undefined, 'diamond', 5)];

    const r = await game.useCard('p2', 'd2', ['p1'], { asName: '杀' });

    expect(r.success).toBe(false);
    expect(game.getPlayer('p2')!.hand).toHaveLength(1);
  });

  it('钉 AC-7(负面):急救 outOfTurn 轴主动语境拦截——华佗(当前回合)红牌当桃主动提交拒', async () => {
    // 华佗 p5 非当前回合——换独立局让华佗坐首位(=开局回合玩家)排除回合外放行
    const players: PlayerConfig[] = [
      { id: 'p1', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p5', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    ];
    const own = new Game({ players, mode: 'identity-5' });
    own.start();
    clearHandsExcept(own, ['p1']);
    const hua = own.getPlayer('p1')!;
    hua.hp -= 1; // 受伤排除桃的满血门干扰——拒绝必须来自 outOfTurn 轴
    hua.hand = [makeCard('r1', '闪', 'basic', undefined, 'heart', 3)];

    const r = await own.useCard('p1', 'r1', [], { asName: '桃' });

    expect(r.success).toBe(false);
    expect(hua.hand).toHaveLength(1); // 真牌不误耗
  });
});

describe('F032 批3:AC-4 蛇矛双源回归(C4 装备授权零迁移)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('钉(正面):持蛇矛两牌当杀照旧——双源并联后装备授权分支零迁移', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('zb1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12, 3);
    p1.hand = [
      makeCard('d1', '闪', 'basic', undefined, 'diamond', 5),
      makeCard('t1', '桃', 'basic', undefined, 'heart', 4),
    ];
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p1', 'd1', ['p2'], { asName: '杀', extraMaterialIds: ['t1'] });

    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore - 1);
    expect(p1.hand).toHaveLength(0); // 主卡+素材全消耗
  });

  it('钉(负面):无蛇矛带 extras → 拒绝零副作用(装备门在技能流之外独立成立)', async () => {
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = undefined;
    p1.hand = [
      makeCard('d1', '闪', 'basic', undefined, 'diamond', 5),
      makeCard('t1', '桃', 'basic', undefined, 'heart', 4),
    ];

    const r = await game.useCard('p1', 'd1', ['p2'], { asName: '杀', extraMaterialIds: ['t1'] });

    expect(r.success).toBe(false);
    expect(p1.hand).toHaveLength(2);
  });
});

describe('F032 批3:deriveHeroTransformAxes(HeroInfo 下发面静态推导,授权单点同源)', () => {
  it('红:龙胆双轴 materialNames 互逆(当杀素材限闪/当闪素材限杀)', () => {
    const axes = deriveHeroTransformAxes('zhaoyun');
    expect(axes).toContainEqual({ asName: '杀', materialNames: ['闪'] });
    expect(axes).toContainEqual({ asName: '闪', materialNames: ['杀'] });
  });

  it('红:武圣单轴 color=red 无 materialNames(逆集空零污染)+zones(F056 装备素材轴)', () => {
    const axes = deriveHeroTransformAxes('guanyu');
    // F056:zones 随轴下发(同奇袭 F055 形状扩容先例);逆集空=无 materialNames
    expect(axes).toEqual([{ asName: '杀', color: 'red', zones: ['hand', 'equip'] }]);
  });

  it('红:奇袭旧 DSL 形态回退 cardName(asNames 缺省)→ 过拆轴 + color=black', () => {
    const axes = deriveHeroTransformAxes('ganning');
    // F055:zones 轴随轴下发(cost.zones 真源,000244-① 装备素材开闸)——形状扩容
    expect(axes).toEqual([{ asName: '过河拆桥', color: 'black', zones: ['hand', 'equip'] }]);
  });

  it('红:急救 outOfTurn 轴随选项下发(client 据回合语境过滤 affordance)', () => {
    const axes = deriveHeroTransformAxes('huatuo');
    // F055:zones 轴随轴下发(急救 cost zones=['hand','equip'] 本就有声明,旧静态摘要不透出)
    expect(axes).toEqual([{ asName: '桃', color: 'red', zones: ['hand', 'equip'], outOfTurn: true }]);
  });
});

// F032 批3 子块B(spec OQ1):zones 装备素材轴——官方「红色牌」口径含装备区
// (急救红装当桃,张角①同批注释在案)。授权面 zones 精确轴(按素材实际所在区判定,
// 旧码只看 zones 声明含 hand=装备素材全放行)+askForPeach 消费分叉(卸槽入堆,
// 恰离区一次不双耗,R1)。真名桃/酒路径 hand 命中不受影响。
describe('F032 批3 子块B:zones 装备素材轴(AC-8)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p5', 'p2']);
  });

  it('红:authorizeTransform 红装当桃授权成立(急救 zones=[hand,equip],素材在装备区)', () => {
    const hua = game.getPlayer('p5')!;
    const redArmor = makeCard('eq1', '八卦阵', 'equip', 'armor', 'heart', 2);
    hua.equipment.armor = redArmor;
    // authorizeTransform(批3 public 化)授权面直测:素材区由调用方声明(不猜位置)——
    // 装备素材传 'equip' → zones 含 equip 成立
    const virtual = game.authorizeTransform(hua, redArmor, '桃', 'equip');
    expect(virtual).toBeDefined();
    expect(virtual!.name).toBe('桃'); // C5 虚拟牌
    expect(hua.equipment.armor).toBe(redArmor); // 授权面无副作用(卸槽在消费面)
  });

  it('红(负面):zones 精确轴——合成缺省 hand 技(色轴)红装当杀授权拒——旧码 zones 判定只看声明含 hand,装备素材全放行(收紧检测器)', () => {
    // N-F056-1 修单(reviewer 判定书 000065):原主体龙胆是名轴技,红装当杀先被逆
    // 轴 materialNames 拒,zones 刀根本没被观测(M4 实证:缺省 zones 放开为含 equip
    // → 35/35 全绿=假绿陷阱)。现池已无「缺省 hand+色轴」真英雄 → 检测器主体改
    // 测试内合成技(playAs 杀+filter color=red,无 zones),zones 刀成为唯一闸门。
    const registry = new HeroRegistry();
    registry.register({
      id: 'synthhand',
      name: '合成缺省手牌技',
      faction: 'wei',
      maxHp: 4,
      gender: 'male',
      skills: [
        {
          id: 'synthhandplay',
          name: '合成转化',
          description: 'N-F056-1 检测器靶:playAs 杀+色轴 red,无 zones(缺省 hand)',
          type: 'active',
          cost: [{ type: 'playCard', filter: { color: 'red' } }],
          effect: [{ type: 'playAs', cardName: '杀', asNames: ['杀'] }],
        },
      ],
    });
    const players: PlayerConfig[] = [
      { id: 'p1', name: '合成缺省手牌技', heroId: 'synthhand', faction: 'wei' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const g = new Game({ players, mode: 'identity-5' }, registry);
    g.start();
    const synth = g.getPlayer('p1')!;
    const redHorse = makeCard('eq2', '赤兔', 'equip', 'horseMinus', 'heart', 5);
    synth.equipment.horseMinus = redHorse;
    const virtual = g.authorizeTransform(synth, redHorse, '杀', 'equip');
    expect(virtual).toBeUndefined(); // zones 缺省 hand:装备素材拒(M4 放开即红=检测器活着)
    // 对照:同素材手牌轴授权成立——拒因确证是 zones 刀而非色/名轴
    expect(g.authorizeTransform(synth, redHorse, '杀', 'hand')).toBeDefined();
  });

  it('红:华佗(回合外)红装当桃救濒死他人 → 救人+卸槽+入堆恰一次——旧码消费面 hand 门挡(死亡)', async () => {
    const hua = game.getPlayer('p5')!;
    const redArmor = makeCard('eq3', '藤甲', 'equip', 'armor', 'heart', 2);
    hua.equipment.armor = redArmor;
    hua.hand = [];
    const dying = game.getPlayer('p2')!;
    dying.hp = 1;
    const { provider } = makeRecordingProvider({ p5: { card: redArmor, asName: '桃' } });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(dying.isDead).toBe(false); // 旧码红因:hand 门拒 → 死亡流
    expect(dying.hp).toBe(1);
    expect(hua.equipment.armor).toBeUndefined(); // 卸槽
    expect(discardHas(game, 'eq3')).toBe(true); // 入堆(恰一次,不双耗——堆内无第二张 eq3)
    expect((game.getState().discardPile as Card[]).filter((c) => c.id === 'eq3')).toHaveLength(1);
  });

  it('钉(负面 baseline 绿):黑装当桃 → 拒(颜色轴对装备素材同效)→ 死亡流', async () => {
    const hua = game.getPlayer('p5')!;
    const blackArmor = makeCard('eq4', '藤甲', 'equip', 'armor', 'spade', 2);
    hua.equipment.armor = blackArmor;
    hua.hand = [];
    const dying = game.getPlayer('p2')!;
    dying.hp = 1;
    const { provider } = makeRecordingProvider({ p5: { card: blackArmor, asName: '桃' } });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(dying.isDead).toBe(true);
    expect(hua.equipment.armor).toBe(blackArmor); // 素材不误耗(不卸槽)
  });
});
