// F055:转化技装备素材适配——zones 轴主动使用通道补全(000244-①)。
// spec: docs/features/F055-transform-equip-material.md(实勘三层缺口后落档)。
// 旧码红因:①useCard 素材域硬编码手牌(Game.ts hand.find/hand.splice)——装备区素材
//          连定位都不可能;②qixi cost 无 zones 声明(authorizeTransform zones 缺省
//          ['hand'] 装备素材拒,F032 批3 已知收紧面);③下发面 deriveSkillTransformAxes
//          不产 zones 轴(送审边界申报项,本批收编)。
// 先例同构:素材双查=takeResponseCard(F039 批5a-2)/装备卸槽消耗=askForPeach(F032
// 批3 子块B)/zones 轴下发零污染=批4-UI TransformOption/义绝钩点① zone 感知=
// takeResponseCard L1301 同款(封手语义只锁手牌)。
// 红轮预期:红1(装备素材通道)/红2(义绝封手者装备素材)/红3(下发 zones 轴)=真红;
//          其余=护栏钉(旧码已绿,防实现回归)。
import { describe, it, expect } from 'vitest';
import { Game, HeroRegistry, deriveHeroTransformAxes } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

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

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

function makeGanningGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '甘宁', heroId: 'ganning', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) p.hand = [];
  game.getPlayer('p2')!.hand = [makeCard('v1', '无中生有', 'trick', 'immediate', 'heart', 7)];
  return game;
}

describe('F055:主动使用通道装备素材(奇袭黑装当过拆)', () => {
  it('红:装备区黑色武器当过河拆桥 → 成功+槽空+素材入堆+目标牌被拆+cardType=trick——旧码 useCard hand.find 失败拒', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    const eq1 = makeCard('eq1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p1.equipment.weapon = eq1;

    let recordedCardType: string | undefined;
    game.getEventBus().on('cardUsed', (e) => {
      if (e.data.cardId === 'eq1') recordedCardType = e.data.cardType;
    });

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true); // 旧码 false(素材域硬编码 hand,装备区 id 查无)
    expect(p1.equipment.weapon).toBeUndefined(); // 装备槽空(卸槽消耗)
    expect(discardHas(game, 'eq1')).toBe(true); // 素材入弃牌堆(恰离区一次)
    expect(discardHas(game, 'v1')).toBe(true); // 过拆生效:目标手牌被拆
    expect(recordedCardType).toBe('trick'); // 虚拟牌 type 按目标模板(F032 批3 纪律)
    expect(p1.hand).toHaveLength(0); // 手牌零扰动
  });

  it('钉(双查优先级):手牌黑牌+黑装并存,提交手牌 id 走原路——装备槽不动', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('eq1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p1.hand = [makeCard('b1', '杀', 'basic', undefined, 'club', 7)];

    const r = await game.useCard('p1', 'b1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true);
    expect(p1.hand).toHaveLength(0); // 手牌素材消耗
    expect(p1.equipment.weapon).toBeDefined(); // 装备零扰动(hand 优先同 takeResponseCard)
  });

  it('钉(AC-3 颜色轴):装备区红色牌当过拆拒——zones 过但 color 轴拒,零副作用', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('eq1', '方天画戟', 'equip', 'weapon', 'diamond', 1);

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(false);
    expect(p1.equipment.weapon).toBeDefined(); // 素材不动
    expect(discardHas(game, 'v1')).toBe(false); // 目标不动
  });

  it('钉(AC-4 默认 hand 技授权面):合成缺省 hand 技(色轴)红装备当杀拒——zones 缺省 hand-only(F056 supersession→N-F056-1)', async () => {
    // N-F056-1 修单(reviewer 判定书 000065):龙胆主体是名轴技,红装当杀先被逆轴
    // materialNames 拒,zones 刀未被观测(M4 实证=假绿陷阱);检测器主体改测试内
    // 合成技(playAs 杀+filter color=red,无 zones)——单轴逆集空,zones 成唯一闸门。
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
    const game = new Game({ players, mode: 'identity-5' }, registry);
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('eq1', '方天画戟', 'equip', 'weapon', 'diamond', 1);
    game.getPlayer('p5')!.hand = [makeCard('v1', '闪', 'basic', undefined, 'heart', 3)];

    const r = await game.useCard('p1', 'eq1', ['p5'], { asName: '杀' });

    expect(r.success).toBe(false); // zones 缺省 hand:授权拒(M4 放开即红=检测器活着)
    expect(p1.equipment.weapon).toBeDefined(); // 零副作用
    expect(game.getPlayer('p5')!.hand).toHaveLength(1); // 目标手牌不动
  });

  it('钉(AC-5a 义绝封手 zone 感知·守卫面):封手者手牌素材仍拒——钩点①收窄不得放开手牌', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('b1', '杀', 'basic', undefined, 'club', 7)];
    game.setExtraState('yijueHandLocked_p1', true);

    const r = await game.useCard('p1', 'b1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(false);
    expect(p1.hand).toHaveLength(1); // 封手语义:手牌零消耗
  });

  it('红(AC-5b 义绝封手 zone 感知·开放面):封手者装备区黑装当过拆可——封手只锁手牌,装备素材照常(旧码无条件 gate 连坐拒)', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('eq1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    game.setExtraState('yijueHandLocked_p1', true);

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true); // 旧码 false(查找+无条件 gate 双因)
    expect(p1.equipment.weapon).toBeUndefined();
    expect(discardHas(game, 'v1')).toBe(true);
  });
});

describe('F055:下发面 zones 轴(声明通道,零污染契约)', () => {
  it('红:奇袭 transformAxes 携带 zones:["hand","equip"]——旧码静态摘要无 zones 轴', () => {
    const axes = deriveHeroTransformAxes('ganning');
    expect(axes).toHaveLength(1);
    expect(axes[0].asName).toBe('过河拆桥');
    expect(axes[0].zones).toEqual(['hand', 'equip']); // 旧码 undefined(红)
    expect(axes[0].color).toBe('black');
  });

  it('钉(F054 AC-2 同源):界甘宁 axes 与标准甘宁深等——两 def 同步改不漂移', () => {
    expect(deriveHeroTransformAxes('jieganning')).toEqual(deriveHeroTransformAxes('ganning'));
  });

  it('钉(零污染):龙胆 axes 无 zones 键——缺省 hand 技下发面形状零漂移(武圣 F056 已挂 zones)', () => {
    // F056 supersession:武圣 zones 已落(正钉 f056 AC-5a),本钉守不扩散面
    for (const heroId of ['zhaoyun', 'jiezhaoyun']) {
      const axes = deriveHeroTransformAxes(heroId);
      expect(axes.length).toBeGreaterThan(0);
      for (const axis of axes) {
        expect('zones' in axis).toBe(false); // 多挂一字段即红(批4-UI 同款护栏)
      }
    }
  });
});
