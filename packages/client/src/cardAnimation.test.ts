import { describe, it, expect } from 'vitest';
import {
  CARD_ANIM_CONFIG,
  cardAnimDuration,
  emptyCardAnimState,
  enqueueCardUsed,
  finishCurrentCardAnim,
  measureArrowTargets,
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
    // 批2 起指令携带 targetIds(无目标事件 → [],C3 箭头分支输入)
    expect(s1.current).toEqual({ seq: 1, cardName: '杀', sourcePlayerId: 'p1', targetIds: [] });
    expect(s1.queue).toHaveLength(0);
  });

  it('播放中入队:串行入 pending 队列(AC-3 不叠影)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '闪' });
    expect(s.current?.cardName).toBe('杀');
    expect(s.queue).toEqual([{ seq: 2, cardName: '闪', sourcePlayerId: 'p2', targetIds: [] }]);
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

/**
 * F009 批2 spec C3/AC-2:箭头指令与终点几何。
 * 钉三规则:①指令携带 targetIds(wire 双通道一致含该字段——spec 通道事实修正案);
 * ②SkillResolver 濒死桃路径形状显式处理(无 targetIds → [],单数 target 非
 * 出牌主路径不产箭头,spec L28 例外注);③过期去重键保持(源+牌名)不变。
 */
describe('F009 批2:箭头指令(C3/AC-2)', () => {
  it('入队携带 targetIds(多目标多箭头,AC-2 前提)', () => {
    const s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀', targetIds: ['p2', 'p3'] });
    expect(s.current?.targetIds).toEqual(['p2', 'p3']);
  });

  it('SkillResolver 濒死桃形状显式处理:payload 无 targetIds → 指令空数组(不炸,不产箭头)', () => {
    const s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '桃' });
    expect(s.current?.targetIds).toEqual([]);
  });

  it('过期丢弃①键仍为(源+牌名):同源同名异目标待播去重恒等返回(视觉重复无增益)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '杀' });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '桃', targetIds: ['p0'] });
    const before = s;
    s = enqueueCardUsed(s, { source: 'p2', cardName: '桃', targetIds: ['p3'] });
    expect(s).toBe(before);
  });

  it('推进出队保真:targetIds 随指令流转(串行到哪张播哪张的箭头)', () => {
    let s = enqueueCardUsed(emptyCardAnimState(), { source: 'p1', cardName: '南蛮入侵', targetIds: ['p2', 'p3'] });
    s = enqueueCardUsed(s, { source: 'p2', cardName: '杀', targetIds: ['p1'] });
    s = finishCurrentCardAnim(s);
    expect(s.current).toMatchObject({ cardName: '杀', targetIds: ['p1'] });
  });

  it('measureArrowTargets:SSR/无 DOM 环境守卫返回 [](渲染契约零 jsdom 前提)', () => {
    expect(measureArrowTargets(['p1', 'p2'])).toEqual([]);
  });
});
