/**
 * F056:转化技 zones 轴官方同族普查——武圣/国色装备素材适配
 * spec: docs/features/F056-transform-zones-official-census.md
 *
 * 背景:F055(000244-①)只适配了奇袭;operator 原话「有些英雄的技能可以使用装备牌
 * (比如甘宁…)」=类例授权。本批把官方文同文式「X牌」无区域限定的同族技一次适配:
 * 武圣(标准+界)/国色(标准)zones ['hand','equip']——管线(F055 授权单点/useCard
 * 通道/下发面/client zone 轴)零新代码,纯 DSL 声明。
 *
 * 官方裁定 provenance(spec §二 F218 台账):
 * - 武圣:官方 FAQ 多源一致(官网/fandom/FAQ 打印版/爱奇艺)——装备区红色牌可武圣,
 *   例外「同时用到当前装备的红色装备效果时不可转」=引擎卸槽先序天然强制
 *   (素材先离区后结算,装备效果在结算时点已不在场,AC-1 钉的形态证据)。
 * - 国色:百度百科 FAQ 明示「大乔可以将自己面前的方片装备牌当【乐不思蜀】使用」
 *   +官网文本「一张方片牌」无区域限定。
 * - 龙胆(名轴惰性)/鬼才(官方明示手牌)/界国色(operator 000051 裁定 hand-only,
 *   f053-jieguose 边f 钉在场)=不动面(AC-3)。
 *
 * 红相 4(红1/红2/红3/红4)=旧码 zones 缺省 hand 授权拒的实证;钉(AC-3/AC-5)=
 * 不扩散面+下发面形状护栏。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, HeroRegistry, getHeroById, deriveHeroTransformAxes } from '../src/index.js';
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

function makeGame(heroIds: string[]): Game {
  const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
    id: `p${i + 1}`,
    name: `玩家${i + 1}`,
    heroId,
    faction: 'wei',
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function equipTo(game: Game, playerId: string, card: Card, slot: 'weapon' | 'horseMinus' = 'weapon'): void {
  (game.getPlayer(playerId)!.equipment as Record<string, Card | undefined>)[slot] = card;
}

function discardIds(game: Game): string[] {
  return game.getState().discardPile.map((c: Card) => c.id);
}

describe('F056 AC-1:武圣装备素材(标准+界)', () => {
  it('红(AC-1a):标准关羽装备区红装(麒麟弓♥)当杀——使用面授权通+卸槽+入堆恰 1+结算', async () => {
    // 目标=孙权(座次相邻,无奸雄类技)+清空手牌:排除随机闪避与奸雄吸杀两非确定性
    //(p2=曹操时奸雄会把造成伤害的杀收进手牌,弃堆空——夹具教训入档)
    const game = makeGame(['guanyu', 'sunquan', 'caocao', 'zhangfei', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    equipTo(game, 'p1', makeCard('eq1', '麒麟弓', 'equip', 'weapon', 'heart', 5));
    game.getPlayer('p2')!.hand = [];
    const hpBefore = game.getPlayer('p2')!.hp;

    // FAQ 例外形态:素材先卸槽后结算——麒麟弓效果(弃目标马)在结算时点已不在场,
    // 「同时用到装备效果」不可达(本用例的卸槽+入堆断言即形态证据)
    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '杀' });

    expect(r.success).toBe(true); // 旧码红:zones 缺省 hand 授权拒
    expect(p1.equipment.weapon).toBeUndefined(); // 卸槽
    expect(discardIds(game).filter((id) => id === 'eq1')).toHaveLength(1); // 素材入堆恰 1(B1 中央单点)
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore - 1); // 无闪,杀结算掉血
  });

  it('红(AC-1b):界关羽红装当杀——同轴同判(修改器零干扰)', async () => {
    const game = makeGame(['jieguanyu', 'sunquan', 'caocao', 'zhangfei', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    equipTo(game, 'p1', makeCard('eq1', '麒麟弓', 'equip', 'weapon', 'heart', 5));
    game.getPlayer('p2')!.hand = [];

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '杀' });

    expect(r.success).toBe(true); // 旧码红:同标准版
    expect(p1.equipment.weapon).toBeUndefined();
    expect(discardIds(game).filter((id) => id === 'eq1')).toHaveLength(1);
    // 注:♦装转♦杀(suit 素材继承 C5)自然吃 diamondSlashUnlimitedRange 修改器
    //(spec OQ3 记档)——本用例用♥装,该组合成由 f052 既有钉在 ♥/♦ 轴分立守护
  });

  it('红(AC-1c):响应窗(决斗/南蛮家族)红装打出当杀——「使用或打出」双语境打出面', async () => {
    const game = makeGame(['guanyu', 'caocao', 'sunquan', 'zhangfei', 'huatuo']);
    equipTo(game, 'p1', makeCard('eq1', '麒麟弓', 'equip', 'weapon', 'heart', 5));

    // 具名请求窗 types:['slash'](L1751 决斗窗原样 filter),asName 转化通道
    const consumed = await game.takeResponseCard('p1', 'eq1', { types: ['slash'] }, '杀');

    expect(consumed?.name).toBe('杀'); // 旧码红:zones 缺省 hand,takeResponseCard transform 拒
    expect(consumed?.suit).toBe('heart'); // C5 suit 继承素材
    expect(game.getPlayer('p1')!.equipment.weapon).toBeUndefined();
    expect(discardIds(game).filter((id) => id === 'eq1')).toHaveLength(1); // 打出轴:函数内弃原素材恰 1 条
  });
});

describe('F056 AC-2:国色装备素材(标准大乔)', () => {
  it('红(AC-2):大乔装备区♦牌当乐不思蜀——FAQ 明示「面前的方片装备牌」', async () => {
    const game = makeGame(['daqiao', 'caocao', 'sunquan', 'zhangfei', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    equipTo(game, 'p1', makeCard('eq1', '方天画戟', 'equip', 'weapon', 'diamond', 12), 'weapon');

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '乐不思蜀' });

    expect(r.success).toBe(true); // 旧码红:zones 缺省 hand 授权拒
    expect(p1.equipment.weapon).toBeUndefined(); // 卸槽
    expect(game.getPlayer('p2')!.judgeCards.map((c) => c.id)).toEqual(['eq1']); // 延时锦囊入目标判定区(非弃堆)
  });
});

describe('F056 AC-3:不扩散面(缺省 hand 技边界)', () => {
  it('钉(AC-3a):合成缺省 hand 技(色轴)装备素材仍拒——zones 缺省 hand-only(N-F056-1 检测器)', async () => {
    // N-F056-1 修单(reviewer 判定书 000065):原主体龙胆是名轴技,红装当杀先被逆轴
    // materialNames 拒,zones 刀未被观测(M4 实证=假绿陷阱);检测器主体改测试内合成
    // 技(playAs 杀+filter color=red,无 zones)。龙胆行为面由 AC-5b 形状钉+名轴族钉
    // 覆盖;本钉专守「缺省 hand 拒装备素材」的 zones 刀。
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
    p1.equipment.weapon = makeCard('eq1', '方天画戟', 'equip', 'weapon', 'diamond', 12);

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '杀' });

    expect(r.success).toBe(false); // zones 缺省 hand:授权拒(M4 放开即红=检测器活着)
    expect(p1.equipment.weapon?.id).toBe('eq1'); // 零副作用
  });
});

describe('F056 AC-5:下发面 zones 轴(声明通道)', () => {
  it('红(AC-5a):武圣(标准+界)axes 挂 zones:["hand","equip"]——装备区批注信息源', () => {
    expect(getHeroById('guanyu')).toBeDefined();
    const std = deriveHeroTransformAxes('guanyu');
    expect(std).toHaveLength(1);
    expect(std[0].asName).toBe('杀');
    expect(std[0].zones).toEqual(['hand', 'equip']); // 旧码红:zones 缺省不挂
    const jie = deriveHeroTransformAxes('jieguanyu');
    expect(jie).toHaveLength(1);
    expect(jie[0].zones).toEqual(['hand', 'equip']);
  });

  it('钉(AC-5b):龙胆 axes 无 zones 键——不扩散面下发形状零漂移(F055 零污染钉同款)', () => {
    for (const heroId of ['zhaoyun', 'jiezhaoyun']) {
      const axes = deriveHeroTransformAxes(heroId);
      expect(axes.length).toBeGreaterThan(0);
      for (const axis of axes) {
        expect('zones' in axis).toBe(false);
      }
    }
  });
});
