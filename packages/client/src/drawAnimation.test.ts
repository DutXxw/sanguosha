import { describe, it, expect } from 'vitest';
import {
  emptyDrawAnimState,
  enqueueDraw,
  DRAW_ANIM_DURATION_MS,
  DRAW_ANIM_STAGGER_MS,
} from './drawAnimation';

/**
 * F013 批B:摸牌动画指令纯函数(spec AC-3/AC-4/OQ1)。
 * 单槽覆盖语义(F011 judgeAnimation 同族——摸牌事件粒度=每次 drawCards 调用
 * 一个事件,摸牌阶段 2 张=1 个 count=2 事件,短窗重叠罕见;后到优先=最新摸牌
 * 最相关,日志面信息保真不依赖动画层)。
 * 钉五面:①入队形状 ②单槽覆盖+seq 递增 ③缺 player 恒等(不可定位不可呈现)
 * ④count 非法恒等(防御纪律,F011 judgeCard 缺失同款) ⑤常量契约。
 */

describe('F013 批B:drawAnimation 纯函数', () => {
  it('emptyDrawAnimState:初始空槽 seq=1', () => {
    expect(emptyDrawAnimState()).toEqual({ nextSeq: 1, current: null });
  });

  it('入队形状:player/count 落指令,seq 取当前 nextSeq 且自增', () => {
    const s0 = emptyDrawAnimState();
    const s1 = enqueueDraw(s0, { player: 'p1', count: 2 });
    expect(s1.current).toEqual({ seq: 1, playerId: 'p1', count: 2 });
    expect(s1.nextSeq).toBe(2);
  });

  it('单槽覆盖:后到优先替换 current,seq 单调递增(OQ1 定案)', () => {
    let s = emptyDrawAnimState();
    s = enqueueDraw(s, { player: 'p1', count: 2 });
    s = enqueueDraw(s, { player: 'p2', count: 1 });
    expect(s.current).toEqual({ seq: 2, playerId: 'p2', count: 1 });
    expect(s.nextSeq).toBe(3);
  });

  it('缺 player 恒等返回(同引用,seq 不变——React key 不变不重播)', () => {
    const s0 = emptyDrawAnimState();
    expect(enqueueDraw(s0, { count: 2 })).toBe(s0);
    const s1 = enqueueDraw(s0, { player: 'p1', count: 1 });
    expect(enqueueDraw(s1, { count: 1 })).toBe(s1);
  });

  it('count 非法(缺省/0/负数/非有限数)恒等返回——防御纪律同 F011', () => {
    const s0 = emptyDrawAnimState();
    const s1 = enqueueDraw(s0, { player: 'p1', count: 1 });
    expect(enqueueDraw(s1, { player: 'p2' })).toBe(s1);
    expect(enqueueDraw(s1, { player: 'p2', count: 0 })).toBe(s1);
    expect(enqueueDraw(s1, { player: 'p2', count: -1 })).toBe(s1);
    expect(enqueueDraw(s1, { player: 'p2', count: Number.NaN })).toBe(s1);
  });

  it('常量契约:驻留 1200ms 覆盖常规最大错峰(4 张=450ms 起飞差+500ms 飞行+缓冲)', () => {
    expect(DRAW_ANIM_STAGGER_MS).toBe(150);
    expect(DRAW_ANIM_DURATION_MS).toBeGreaterThanOrEqual(3 * DRAW_ANIM_STAGGER_MS + 500);
  });
});
