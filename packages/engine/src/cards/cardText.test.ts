// 批④ tooltip:牌面文案数据源完整性护栏。
// 数据驱动纪律:牌堆新增牌而文案表漏写时,tooltip 静默降级为无提示——
// 本测试把"漏写"从静默缺陷变为红灯。文案仅为展示文本,不参与规则语义。
import { describe, it, expect } from 'vitest';
import { CARD_DESCRIPTIONS, getCardDescription } from './cardText.js';
import { createStandardDeck } from './standardDeck.js';

describe('cardText 牌面文案数据源', () => {
  it('牌堆全部唯一牌名都有文案条目(新牌忘写文案即红)', () => {
    const deck = createStandardDeck();
    const names = [...new Set(deck.map((c) => c.name))];
    const missing = names.filter((n) => !CARD_DESCRIPTIONS[n]);
    expect(missing).toEqual([]);
  });

  it('全部文案非空且无占位残缺', () => {
    for (const [name, text] of Object.entries(CARD_DESCRIPTIONS)) {
      expect(text.trim().length, `牌「${name}」文案为空`).toBeGreaterThan(4);
    }
  });

  it('麒麟弓文案=双源核实官方语义(729482e 教训前置:文案与引擎语义同源)', () => {
    const tip = getCardDescription('麒麟弓');
    expect(tip).toBeDefined();
    expect(tip).toContain('当你使用【杀】对目标角色造成伤害时');
    expect(tip).toContain('你可以弃置其装备区里的一张坐骑牌');
  });

  it('+1/-1 坐骑文案方向正确(绝影=受距离+1,赤兔=算他人-1)', () => {
    expect(getCardDescription('绝影')).toContain('其他角色计算与你的距离');
    expect(getCardDescription('赤兔')).toContain('你计算与其他角色的距离');
  });

  it('未知名回退 undefined(client 容错不渲染 tooltip)', () => {
    expect(getCardDescription('不存在的牌')).toBeUndefined();
  });
});
