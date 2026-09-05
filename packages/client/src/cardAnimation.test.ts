import { describe, it, expect } from 'vitest';
import {
  CARD_ANIM_CONFIG,
  cardAnimDuration,
  emptyCardAnimState,
  enqueueCardUsed,
  finishCurrentCardAnim,
  measureSeatCenterOffset,
} from './cardAnimation';

/**
 * F009 批1 spec AC-3/AC-4:出牌事件流 → 动画指令队列纯函数。
 * 钉四规则:①入队(空闲即刻起播/播放中串行 pending);②过期丢弃(同源同名去重 +
 * 积压上限丢最旧——日志面信息保真不依赖动画层,spec Risk 表在案);
 * ③推进(出队拉下一张,空则清);④节播时长(OQ2:空闲完整驻留/积压紧缩)。
 */
describe('F009 批1:cardAnimation 指令队列纯函数', () => {
  it('空闲态入队:带牌名事件即刻成为 current(立即起播,不入 pending)', () => {
    const s1 = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    expect(s1.current).toEqual({ seq: 1, cardName: '杀', sourcePlayerId: 'p1' });
    expect(s1.queue).toHaveLength(0);
  });

  it('播放中入队:串行入 pending 队列(AC-3 不叠影)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '闪' });
    expect(s.current?.cardName).toBe('杀');
    expect(s.queue).toEqual([{ seq: 2, cardName: '闪', sourcePlayerId: 'p2' }]);
  });

  it('无牌名事件恒等返回(不可呈现不入队,seq 不推进)', () => {
    const s0 = emptyCardAnimState();
    expect(enqueueCardUsed(s0, { source: 'p1' })).toBe(s0);
  });

  it('过期丢弃①:队列中同(源+牌名)待播去重(视觉重复无增益,恒等返回)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '桃' });
    const before = s;
    s = enqueueCardUsed(s, { source: 'p2', cardName: '桃' });
    expect(s).toBe(before);
  });

  it('过期丢弃②:积压超 maxQueue 丢最旧(新事件保留,不积压)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '闪' });
    s = enqueueCardUsed(s, { source: 'p3', cardName: '桃' });
    s = enqueueCardUsed(s, { source: 'p4', cardName: '无懈可击' }); // 第 4 张,队列上限 2
    expect(s.queue.map((q) => q.cardName)).toEqual(['桃', '无懈可击']);
  });

  it('finishCurrent:出队拉下一张;队列空则清空 current(串行推进闭环)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '闪' });
    s = finishCurrentCardAnim(s);
    expect(s.current?.cardName).toBe('闪');
    expect(s.queue).toHaveLength(0);
    s = finishCurrentCardAnim(s);
    expect(s.current).toBeNull();
  });

  it('节播时长(OQ2):队列空闲走完整驻留 cardDurationMs;有积压走紧缩 gapMs', () => {
    const idle = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    expect(cardAnimDuration(idle)).toBe(CARD_ANIM_CONFIG.cardDurationMs);
    const busy = enqueueCardUsed(idle, { source: 'p2', cardName: '闪' });
    expect(cardAnimDuration(busy)).toBe(CARD_ANIM_CONFIG.gapMs);
  });

  it('measureSeatCenterOffset:SSR/无 DOM 环境守卫返回 null(渲染契约零 jsdom 前提)', () => {
    // node 测试环境无 document → 必须走守卫分支返回 null,不得抛错
    expect(measureSeatCenterOffset('p1')).toBeNull();
  });
});
