// F030:playerStateView 离线/在线双通道单源投影契约(红先绿后)
// 主检测器=gender 轴透传:App 两处内联 map 双漏该轴曾致离间选男性也误报
// 「目标须为男性」(002419 operator 实测,类型轴 gameStore 早有声明)。
// 单源化后新增 wire 轴必须在此补契约,双通道自动继承,防白名单再漂移。
import { describe, expect, it } from 'vitest';
import { toPlayerState, toPlayerStates } from './playerStateView';
import type { Card } from './socketClient';

function cardOf(id: string): Card {
  return { id, suit: 'spade', number: 7, name: '杀', type: 'basic' };
}

describe('playerStateView:离线/在线双通道单源投影', () => {
  it('F030 主检测器:gender 轴透传(skillSpec.gender 前置镜像的数据源)', () => {
    expect(toPlayerState({ id: 'p2', gender: 'male' }, 'p1').gender).toBe('male');
  });

  it('gender 缺省 undefined 不炸(自定义武将/旧载荷兼容)', () => {
    expect(toPlayerState({ id: 'p2' }, 'p1').gender).toBeUndefined();
  });

  it('在线双字段:id 回落 p.id || p.playerId', () => {
    expect(toPlayerState({ playerId: 'p3' }, 'p3').id).toBe('p3');
    expect(toPlayerState({ id: 'p1', playerId: 'p3' }, 'p1').id).toBe('p1');
  });

  it('isCurrentPlayer 对齐 currentPlayerId(离线 p.id/在线双字段统一语义)', () => {
    expect(toPlayerState({ id: 'p1' }, 'p1').isCurrentPlayer).toBe(true);
    expect(toPlayerState({ id: 'p2' }, 'p1').isCurrentPlayer).toBe(false);
  });

  it('F036 批4a 契约钉:isTurnedOver 透传(背面朝上标记数据源)', () => {
    expect(toPlayerState({ id: 'p1', isTurnedOver: true }, 'p1').isTurnedOver).toBe(true);
    expect(toPlayerState({ id: 'p1', isTurnedOver: false }, 'p1').isTurnedOver).toBe(false);
  });

  it('F036 批4a 兼容钉:isTurnedOver 缺省 false(旧载荷/离线 REST 零污染)', () => {
    expect(toPlayerState({ id: 'p2' }, 'p1').isTurnedOver).toBe(false);
  });

  it('F030 回归钉:isChained/isDead/identity 白名单缺省面不漂移', () => {
    const p = toPlayerState({ id: 'p1', isChained: true, isDead: true, identity: 'rebel' }, 'p1');
    expect(p.isChained).toBe(true);
    expect(p.isDead).toBe(true);
    expect(p.identity).toBe('rebel');
    const q = toPlayerState({ id: 'p2' }, 'p1');
    expect(q.isChained).toBe(false);
    expect(q.isDead).toBe(false);
    expect(q.identity).toBeUndefined();
  });

  it('计数/集合轴:handCount=hand 长度,hand/equip/judgeCards 缺省 [](在线 equip undefined 同样安全)', () => {
    const p = toPlayerState({ id: 'p1', hand: [cardOf('c1')] }, 'p1');
    expect(p.handCount).toBe(1);
    expect(p.hand).toHaveLength(1);
    expect(p.equip).toEqual([]);
    expect(p.judgeCards).toEqual([]);
  });

  it('基础轴透传:name/heroId/faction/hp/maxHp', () => {
    const p = toPlayerState(
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu', hp: 3, maxHp: 4 },
      'p1',
    );
    expect(p.name).toBe('刘备');
    expect(p.heroId).toBe('liubei');
    expect(p.faction).toBe('shu');
    expect(p.hp).toBe(3);
    expect(p.maxHp).toBe(4);
  });

  it('toPlayerStates 批量映射保序', () => {
    const list = toPlayerStates([{ id: 'p1' }, { id: 'p2' }], 'p2');
    expect(list.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(list[1].isCurrentPlayer).toBe(true);
  });
});

describe('F032 批6:playableCardIds wire 轴透传(白名单唯一真相源)', () => {
  it('红:viewer 自身可出性集合透传——旧白名单缺该轴(置灰 affordance 无数据源)', () => {
    expect(
      toPlayerState({ id: 'p1', playableCardIds: ['c1', 'c2'] }, 'p1').playableCardIds,
    ).toEqual(['c1', 'c2']);
  });

  it('钉(向后兼容):旧载荷无该字段 → undefined(client 缺字段=零置灰)', () => {
    expect(toPlayerState({ id: 'p2' }, 'p1').playableCardIds).toBeUndefined();
  });
});
