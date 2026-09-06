import { describe, it, expect } from 'vitest';
import {
  enqueueDamage,
  emptyDamageAnimState,
  DAMAGE_ANIM_DURATION_MS,
} from './damageAnimation';

/**
 * F020:掉血动画指令纯函数(AC-1)。
 * 契约:单槽覆盖(F013 drawAnimation 同款)/缺 target 恒等返回(同引用=不重播)/
 * amount 缺省非法回落 1(受击反馈不因字段缺失丢失)/amount 钳制 1..5(视觉封顶)。
 */

describe('F020:enqueueDamage 掉血动画指令', () => {
  it('合法载荷:seq 递增 + playerId/amount 透传', () => {
    const s1 = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: 2 });
    expect(s1.current).toEqual({ seq: 1, playerId: 'p1', amount: 2 });
    const s2 = enqueueDamage(s1, { target: 'p2', amount: 1 });
    expect(s2.current?.seq).toBe(2);
    expect(s2.current?.playerId).toBe('p2');
  });

  it('缺 target(不可定位座位):恒等返回同一引用', () => {
    const st = emptyDamageAnimState();
    expect(enqueueDamage(st, {})).toBe(st);
    expect(enqueueDamage(st, { amount: 3 })).toBe(st);
  });

  it('单槽覆盖:后到优先(F011/F013 同语义)', () => {
    let st = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: 1 });
    st = enqueueDamage(st, { target: 'p2', amount: 2 });
    expect(st.current?.playerId).toBe('p2');
    expect(st.current?.seq).toBe(2);
  });

  it('amount 缺省/非法回落 1(反馈不丢,脉冲最低档)', () => {
    const a = enqueueDamage(emptyDamageAnimState(), { target: 'p1' });
    expect(a.current?.amount).toBe(1);
    const b = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: 0 });
    expect(b.current?.amount).toBe(1);
    const c = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: -2 });
    expect(c.current?.amount).toBe(1);
    const d = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: NaN });
    expect(d.current?.amount).toBe(1);
  });

  it('amount 钳制上限 5(视觉封顶防炸)', () => {
    const s = enqueueDamage(emptyDamageAnimState(), { target: 'p1', amount: 99 });
    expect(s.current?.amount).toBe(5);
  });

  it('DAMAGE_ANIM_DURATION_MS 与 CSS 时长同源留档(>0 供降级注释对照)', () => {
    expect(DAMAGE_ANIM_DURATION_MS).toBeGreaterThan(0);
  });
});
