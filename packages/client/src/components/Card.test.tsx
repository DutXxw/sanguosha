// 响应窗手牌门控 isCardAllowed——operator 实测:无懈询问窗手握无懈可击却全灰选不中
// 根因:filter types:['nullify'] 在 isCardAllowed 匹配链(card.type/card.name/英中别名)全不命中。
// 同族:'all' 通配(贯石斧强制命中/鬼才替换窗)无特判,任意手牌全灰。
import { describe, it, expect } from 'vitest';
import { isCardAllowed, isCardHighlightOf, cardTipOf } from './Card';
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

  // F028 前哨(operator 2026-09-08 002292 实测「没有属性杀?」): 属性杀可观测性适配。
  // 根因=引擎牌堆/结算全绿但显示面按 name 查表,火杀/雷杀与普通杀视觉零差。
  // 契约:subType fire/thunder → tooltip 分派「火杀/雷杀」条目(属性伤害语义可见)。
  it('属性杀 tooltip 按 subType 分派:fire → 火杀文案(含火焰伤害)', () => {
    const fireSlash: CardType = { id: 'fs1', name: '杀', suit: 'heart', number: 7, type: 'basic', subType: 'fire' };
    expect(cardTipOf(fireSlash)).toContain('火焰伤害');
  });

  it('属性杀 tooltip 按 subType 分派:thunder → 雷杀文案(含雷电伤害)', () => {
    const thunderSlash: CardType = { id: 'ts1', name: '杀', suit: 'spade', number: 5, type: 'basic', subType: 'thunder' };
    expect(cardTipOf(thunderSlash)).toContain('雷电伤害');
  });

  it('普通杀(无 subType)tooltip 不受扰,仍走泛用杀文案', () => {
    expect(cardTipOf(slash)).toContain('攻击范围');
    expect(cardTipOf(slash)).not.toContain('火焰');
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

// F032 批1(002428「把当前可选项高亮」):响应窗正向高亮——既有 isCardAllowed
// 灰显(负向过滤)之上补合格牌绿光(正向引导),双态并存。
describe('isCardHighlightOf 响应窗正向高亮', () => {
  it('filter 命中牌:高亮(需求闪时手牌闪亮绿光)', () => {
    const dodge: CardType = { id: 'd1', name: '闪', suit: 'heart', number: 2, type: 'basic' };
    expect(isCardHighlightOf(dodge, { types: ['dodge'] })).toBe(true);
  });

  it('filter 不命中牌:不高亮(仍走灰显)', () => {
    expect(isCardHighlightOf(slash, { types: ['dodge'] })).toBe(false);
  });

  it('无 filter(出牌阶段):不高亮——正向高亮仅响应窗语境,不泛化污染', () => {
    expect(isCardHighlightOf(slash, undefined)).toBe(false);
  });
});

describe('Card 响应窗 eligible 绿光类渲染', () => {
  it('filter 命中:sg-card--eligible 类在渲染面;灰显类不在', () => {
    const dodge: CardType = { id: 'd2', name: '闪', suit: 'heart', number: 2, type: 'basic' };
    const html = renderToString(
      React.createElement(Card, { card: dodge, filterCard: { types: ['dodge'] } }),
    );
    expect(html).toContain('sg-card--eligible');
    expect(html).not.toContain('sg-card--disabled');
  });

  it('filter 不命中:灰显类在,绿光类不在', () => {
    const html = renderToString(
      React.createElement(Card, { card: slash, filterCard: { types: ['dodge'] } }),
    );
    expect(html).toContain('sg-card--disabled');
    expect(html).not.toContain('sg-card--eligible');
  });
});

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

// F028 前哨(002292 属性杀可观测性): 牌面名显示属性前缀——官方牌名即火【杀】/雷【杀】,
// 引擎规则面保持 name='杀'(杀限计数不受扰),显示层单点映射。
describe('Card 属性杀牌面名显示', () => {
  it('fire 杀牌面显示「火杀」(与普通杀视觉可分)', () => {
    const fireSlash: CardType = { id: 'fs2', name: '杀', suit: 'heart', number: 7, type: 'basic', subType: 'fire' };
    const html = renderToString(React.createElement(Card, { card: fireSlash }));
    expect(html).toContain('火杀');
  });

  it('thunder 杀牌面显示「雷杀」', () => {
    const thunderSlash: CardType = { id: 'ts2', name: '杀', suit: 'spade', number: 5, type: 'basic', subType: 'thunder' };
    const html = renderToString(React.createElement(Card, { card: thunderSlash }));
    expect(html).toContain('雷杀');
  });

  it('普通杀牌面名不显示属性前缀', () => {
    const html = renderToString(React.createElement(Card, { card: slash }));
    expect(html).not.toContain('火杀');
    expect(html).not.toContain('雷杀');
  });
});
