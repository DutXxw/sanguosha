// F032 批4:响应窗装备素材链——zones 轴随 transformOptions 下行。
// spec: docs/features/F032-card-highlight.md 批4-UI 装备提交链段(砚砚 OQ① 裁批4)。
// 旧码红因:deriveTransformOptions 不下发 zones——client 无从知道「急救的装备区素材
// 合法」,装备选牌 affordance 无数据源(批2a 000092 同源哲学:无轴不下发,宁缺勿错,
// 不做客户端硬编码技能名猜面)。
// 零污染契约:zones 仅在含 'equip' 时下发——缺省 hand 技(龙胆/武圣)形状零变化,
// f032-b2 AC-5 的 toEqual 精确形状测试即零污染护栏(多挂一字段即红)。
// server 侧 marshal 扩宽与 client 装备选牌消费同一字段(三端同源,f032-b4 两姊妹文件)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { PlayerConfig } from '../src/core/types.js';

function makeGame(heroSeats: Array<{ id: string; heroId: string }>): Game {
  const factionOf = (heroId: string): PlayerConfig['faction'] =>
    heroId === 'caocao' ? 'wei' : heroId === 'sunquan' ? 'wu' : heroId === 'huatuo' ? 'qun' : 'shu';
  const players: PlayerConfig[] = heroSeats.map((s, i) => ({
    id: s.id,
    name: s.heroId,
    heroId: s.heroId,
    faction: factionOf(s.heroId),
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

describe('F032 批4:deriveTransformOptions zones 轴(装备素材授权信息下行)', () => {
  it('红:急救持有者桃窗(回合外) → zones:["hand","equip"] 随选项下发——旧码无此字段', () => {
    // 华佗坐 p5:开局当前行动者=主公座位0(p1),急救 outOfTurn 轴放行
    const game = makeGame([
      { id: 'p1', heroId: 'zhaoyun' },
      { id: 'p2', heroId: 'caocao' },
      { id: 'p3', heroId: 'guanyu' },
      { id: 'p4', heroId: 'sunquan' },
      { id: 'p5', heroId: 'huatuo' },
    ]);
    const options = game.deriveTransformOptions('p5', { types: ['peach'] });
    expect(options).toEqual([
      { skillId: 'jijiu', skillName: '急救', asName: '桃', color: 'red', zones: ['hand', 'equip'] },
    ]); // 旧码缺 zones(红因:client 无从开装备选牌)
  });

  it('钉(零污染):缺省 hand 技(龙胆)不挂 zones 字段——下发面与授权面缺省语义同构', () => {
    const game = makeGame([
      { id: 'p1', heroId: 'zhaoyun' },
      { id: 'p2', heroId: 'caocao' },
      { id: 'p3', heroId: 'guanyu' },
      { id: 'p4', heroId: 'sunquan' },
      { id: 'p5', heroId: 'huatuo' },
    ]);
    const options = game.deriveTransformOptions('p1', { types: ['dodge'] });
    expect(options).toHaveLength(1);
    expect('zones' in options[0]).toBe(false); // 缺省 ['hand'] 不下发(client 缺字段=hand 同判)
  });

  it('钉(outOfTurn 语境轴独立于 zones 轴):急救持有者自家回合不因 zones 下发而复活', () => {
    // 华佗坐主公位(座位0=当前行动者):outOfTurn 拦截优先,急救整体不下发
    const game = makeGame([
      { id: 'p1', heroId: 'huatuo' },
      { id: 'p2', heroId: 'caocao' },
      { id: 'p3', heroId: 'guanyu' },
      { id: 'p4', heroId: 'sunquan' },
      { id: 'p5', heroId: 'zhaoyun' },
    ]);
    expect(game.deriveTransformOptions('p1', { types: ['peach'] })).toEqual([]);
  });
});
