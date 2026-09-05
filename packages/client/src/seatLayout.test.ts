import { describe, it, expect } from 'vitest';
import { resolveSeatSlots, RING_SLOT_AREAS } from './seatLayout';

/**
 * 体验优化⑨:玩家排布环形化(operator 2026-09-05 02:23 诉求:
 * 「参考原版三国杀,玩家坐一圈;1v1/KOF 双人局上下对面坐」)。
 * 客户端测试文化:交互逻辑收纯函数,组件纯展示。
 *
 * 布局语义:
 * - self 恒锚定底部中央(原版操作位);对手按官方逆时针行动顺序铺环形槽位(下家在右手侧起);
 * - 2P:self 底 + 对手 topcenter = 上下对面(operator 点名场景);
 * - 引擎 players 数组即座位/行动顺序,旋转对齐 self 后依序占槽=保留行动顺序;
 * - 回落面:myPlayerId 缺失/不在局内、1 人局、>8 人局 → 返回空数组,调用方维持旧平铺网格。
 */

const P = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));

describe('体验优化⑨:环形座位排布纯逻辑', () => {
  it('2P:上下对面——self 底部,对手正上方;self 非首位时旋转对齐', () => {
    // RED:函数不存在
    expect(resolveSeatSlots(P(2), 'p1')).toEqual([
      { playerId: 'p1', slot: 'self' },
      { playerId: 'p0', slot: 'topcenter' },
    ]);
    // 对称面:self=p0 时对手仍在上
    expect(resolveSeatSlots(P(2), 'p0')).toEqual([
      { playerId: 'p0', slot: 'self' },
      { playerId: 'p1', slot: 'topcenter' },
    ]);
  });

  it('5P 身份局:对手按逆时针行动顺序占槽(下家在右手侧),行动顺序保留', () => {
    // self=p2:行动顺序 p2→p3→p4→p0→p1,旋转后依序 = self/右/右上/左上/左
    expect(resolveSeatSlots(P(5), 'p2')).toEqual([
      { playerId: 'p2', slot: 'self' },
      { playerId: 'p3', slot: 'midright' },
      { playerId: 'p4', slot: 'topright' },
      { playerId: 'p0', slot: 'topleft' },
      { playerId: 'p1', slot: 'midleft' },
    ]);
  });

  it('8P 身份局:满环形——底侧两翼(右下/左下)启用,槽位零重复且全员覆盖', () => {
    const slots = resolveSeatSlots(P(8), 'p5');
    expect(slots[0]).toEqual({ playerId: 'p5', slot: 'self' });
    expect(slots).toHaveLength(8);
    const opponentSlots = slots.slice(1).map((s) => s.slot);
    expect(new Set(opponentSlots).size).toBe(7); // 零重复
    expect(opponentSlots).toEqual([
      'bottomright',
      'midright',
      'topright',
      'topcenter',
      'topleft',
      'midleft',
      'bottomleft',
    ]); // 逆时针:下家(p6)在右手侧
    expect(new Set(slots.map((s) => s.playerId))).toEqual(new Set(P(8).map((p) => p.id))); // 全员覆盖
  });

  it('3/4/6/7 人局:环形槽位表齐备(三角/十字/六边形态)', () => {
    expect(resolveSeatSlots(P(3), 'p0').map((s) => s.slot)).toEqual([
      'self',
      'topright',
      'topleft',
    ]);
    expect(resolveSeatSlots(P(4), 'p0').map((s) => s.slot)).toEqual([
      'self',
      'midright',
      'topcenter',
      'midleft',
    ]);
    expect(resolveSeatSlots(P(6), 'p0').map((s) => s.slot)).toEqual([
      'self',
      'midright',
      'topright',
      'topcenter',
      'topleft',
      'midleft',
    ]);
    expect(resolveSeatSlots(P(7), 'p0').map((s) => s.slot)).toEqual([
      'self',
      'midright',
      'topright',
      'topcenter',
      'topleft',
      'midleft',
      'bottomleft',
    ]);
  });

  it('回落面:myPlayerId 缺失/不在局内、1 人局、>8 人局 → 空数组(调用方维持旧平铺网格)', () => {
    expect(resolveSeatSlots(P(5), null)).toEqual([]);
    expect(resolveSeatSlots(P(5), undefined)).toEqual([]);
    expect(resolveSeatSlots(P(5), 'ghost')).toEqual([]); // 不在局内
    expect(resolveSeatSlots(P(1), 'p0')).toEqual([]); // 1 人局无环形语义
    expect(resolveSeatSlots(P(9), 'p0')).toEqual([]); // 超出槽位表,显式回落不猜
  });

  it('RING_SLOT_AREAS:槽位名与 CSS grid-template-areas 命名区域一一对应(接线契约,防 CSS 漂移)', () => {
    expect(RING_SLOT_AREAS).toEqual([
      'topcenter',
      'topright',
      'topleft',
      'midright',
      'midleft',
      'bottomright',
      'bottomleft',
      'self',
    ]);
  });
});
