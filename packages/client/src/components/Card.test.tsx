// 响应窗手牌门控 isCardAllowed——operator 实测:无懈询问窗手握无懈可击却全灰选不中
// 根因:filter types:['nullify'] 在 isCardAllowed 匹配链(card.type/card.name/英中别名)全不命中。
// 同族:'all' 通配(贯石斧强制命中/鬼才替换窗)无特判,任意手牌全灰。
import { describe, it, expect } from 'vitest';
import { isCardAllowed, cardTipOf } from './Card';
import type { Card as CardType } from '../socketClient';

const wuxie: CardType = { id: 'wx1', name: '无懈可击', suit: 'spade', number: 11, type: 'trick' };
const slash: CardType = { id: 's1', name: '杀', suit: 'spade', number: 7, type: 'basic' };
const peach: CardType = { id: 'p1', name: '桃', suit: 'heart', number: 3, type: 'basic' };

describe('isCardAllowed 响应窗手牌门控', () => {
  it('无懈询问窗(types:nullify):手牌无懈可击可选(实测修复目标)', () => {
    expect(isCardAllowed(wuxie, { types: ['nullify'] })).toBe(true);
  });

  it('杀/闪/桃英中别名映射不回归;非候选牌保持灰卡守卫', () => {
    expect(isCardAllowed(slash, { types: ['slash'] })).toBe(true);
    expect(isCardAllowed(peach, { types: ['peach'] })).toBe(true);
    expect(isCardAllowed(wuxie, { types: ['slash'] })).toBe(false);
  });

  it("'all' 通配:任意手牌可选(贯石斧/鬼才替换窗同族)", () => {
    expect(isCardAllowed(slash, { types: ['all'] })).toBe(true);
    expect(isCardAllowed(peach, { types: ['all'] })).toBe(true);
    expect(isCardAllowed(wuxie, { types: ['all'] })).toBe(true);
  });

  it('suits 轴独立生效(types 放行不吞花色过滤)', () => {
    expect(isCardAllowed(slash, { types: ['all'], suits: ['heart'] })).toBe(false);
    expect(isCardAllowed(peach, { types: ['all'], suits: ['heart'] })).toBe(true);
  });

  it('无 filter(出牌阶段):全部可选', () => {
    expect(isCardAllowed(wuxie, undefined)).toBe(true);
  });
});

// 批④(体验优化④):牌面悬停 tooltip——client CardType → engine 文案表的集成契约
describe('cardTipOf 悬停文案', () => {
  it('牌堆已知牌名返回 engine 官方文案(麒麟弓=双源核实语义)', () => {
    const qilin: CardType = { id: 'q1', name: '麒麟弓', suit: 'heart', number: 5, type: 'equip' };
    expect(cardTipOf(qilin)).toContain('弃置其装备区里的一张坐骑牌');
    expect(cardTipOf(slash)).toContain('攻击范围');
  });

  it('背面卡不渲染 tooltip(未知牌面)', () => {
    const back: CardType = { id: 'b1', name: 'card_back', suit: 'spade', number: 1, type: 'basic' };
    expect(cardTipOf(back)).toBeUndefined();
  });

  it('未知牌名容错回退 undefined(数据表遗漏时静默降级不崩)', () => {
    const ghost: CardType = { id: 'g1', name: '幽灵牌', suit: 'heart', number: 1, type: 'basic' };
    expect(cardTipOf(ghost)).toBeUndefined();
  });
});

// F019 批1(体验优化⑯):牌面图接线——Card 消费 CardArt 的集成契约
import { renderToString } from 'react-dom/server';
import React from 'react';
import { Card } from './Card';

describe('Card 牌面图接线(F019 批1)', () => {
  it('注册牌名(杀)渲染牌面 svg 图', () => {
    const html = renderToString(React.createElement(Card, { card: slash }));
    expect(html).toContain('<svg');
  });

  it('未注册牌名(幽灵牌=防御性降级)保持纯文字牌面,无空壳 DOM', () => {
    const ghost: CardType = { id: 'gh1', name: '幽灵牌', suit: 'heart', number: 9, type: 'basic' };
    const html = renderToString(React.createElement(Card, { card: ghost }));
    expect(html).not.toContain('<svg');
  });

  it('背面卡走 card_back 早退分支,零牌面图', () => {
    const html = renderToString(
      React.createElement(Card, { card: slash, isBack: true })
    );
    expect(html).not.toContain('<svg');
  });
});
