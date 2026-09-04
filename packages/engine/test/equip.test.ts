import { describe, it, expect, beforeEach } from 'vitest';
import { Game, createStandardDeck } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeEquipCard(id: string, name: string, subType: string, range?: number): Card {
  return { id, name, suit: 'spade', number: 1, type: 'equip', subType, range };
}

/**
 * F001 §八 #8 收尾批:resolveEquip 装备替换语义直测。
 * 背景:§四 零断言清单指出 resolveEquip 此前仅经 fixture 间接经过(F004 AI 决策面
 * 价值门/时序),「同栏旧装→弃牌堆 + equipAfter 事件」无直接行为断言。行为本身
 * v2 对表 #4 已读码定案正确(CardEffectResolver.resolveEquip),本批补的是护栏非修缺陷。
 */
describe('CardEffectResolver.resolveEquip - 装备替换语义直测(F001 §八 #8)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('装备武器入槽:写入 weapon 槽 + 发出 equipAfter 事件(载荷四轴)', async () => {
    const p1 = game.getPlayer('p1')!;
    expect(p1.equipment.weapon).toBeUndefined();
    const weapon = makeEquipCard('eq_t1', '青龙偃月刀', 'weapon', 3);
    p1.hand.push(weapon);

    const result = await game.useCard('p1', 'eq_t1', []);

    expect(result.success).toBe(true);
    expect((result.result as { resolved: boolean }).resolved).toBe(true);
    expect(p1.equipment.weapon?.id).toBe('eq_t1');
    expect(p1.hand.some((c) => c.id === 'eq_t1')).toBe(false);

    // equipAfter 全仓此前零订阅者,事件契约(玩家/牌 id/牌名/槽位)由本测试钉住
    const evt = game.getEventBus().getHistory('equipAfter').find((e) => e.data.cardId === 'eq_t1');
    expect(evt).toBeDefined();
    expect(evt!.data).toMatchObject({ player: 'p1', cardId: 'eq_t1', cardName: '青龙偃月刀', slot: 'weapon' });
  });

  it('同槽唯一性替换:旧武器入弃牌堆,新武器接管槽位(官方替换语义)', async () => {
    const p1 = game.getPlayer('p1')!;
    const oldWeapon = makeEquipCard('eq_old', '诸葛连弩', 'weapon', 1);
    const newWeapon = makeEquipCard('eq_new', '青龙偃月刀', 'weapon', 3);

    p1.hand.push(oldWeapon);
    expect((await game.useCard('p1', 'eq_old', [])).success).toBe(true);
    expect(p1.equipment.weapon?.id).toBe('eq_old');

    p1.hand.push(newWeapon);
    expect((await game.useCard('p1', 'eq_new', [])).success).toBe(true);

    expect(p1.equipment.weapon?.id).toBe('eq_new');
    expect(game.getDiscardPile().some((c) => c.id === 'eq_old')).toBe(true);
    expect(game.getDiscardPile().some((c) => c.id === 'eq_new')).toBe(false);
  });

  it('非四槽位 subType:resolveEquip 拒绝,装备区不变(观察:该牌离手后三区不在,标准堆不可达)', async () => {
    const p1 = game.getPlayer('p1')!;
    const weird = makeEquipCard('eq_treasure', '未知宝物', 'treasure');
    p1.hand.push(weird);

    const result = await game.useCard('p1', 'eq_treasure', []);

    // canUseCard equip 分支只看 type 不看 subType(L378 default),故 useCard 回包 success
    expect(result.success).toBe(true);
    expect((result.result as { resolved: boolean }).resolved).toBe(false);
    expect(p1.equipment.weapon).toBeUndefined();
    expect(p1.equipment.armor).toBeUndefined();
    // 离手牌去向观察:getEquipSlot null → resolved:false,而 useCard 已 splice 手牌,
    // 无槽位写入亦无弃置——该牌游离于手牌/装备区/弃牌堆三区之外。标准堆装备牌
    // subType 全在四槽位内(下一测试结构护栏),此路径真实对局不可达,仅固化现状契约。
    expect(p1.hand.some((c) => c.id === 'eq_treasure')).toBe(false);
    expect(game.getDiscardPile().some((c) => c.id === 'eq_treasure')).toBe(false);
  });

  it('牌堆完整性护栏:标准堆装备牌 subType 全部落在四槽位内(封死上一测试观察路径)', () => {
    const deck = createStandardDeck();
    const equips = deck.filter((c) => c.type === 'equip');
    expect(equips.length).toBeGreaterThan(0);
    const VALID_SLOTS = ['weapon', 'armor', 'horsePlus', 'horseMinus'];
    for (const c of equips) {
      expect(VALID_SLOTS).toContain(c.subType);
    }
  });
});
