// F029 批2a(operator 002428 ①「回合内对应语境高亮可当杀/闪打出的手牌」):
// HandArea 出牌阶段转化语境批注——transformableHints(cardId→asName,App 层
// playPhaseTransformHints 聚合下行)驱动「当X」批注,复用响应窗同一视觉语言
// (sg-card--transform,语义同源=此牌可当X)。响应窗路径(transformOptions 通道
// F032 批2/批4)零扰动,双源并存时响应窗优先(门控互斥的防御性钉)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { HandArea } from './HandArea';
import type { Card as CardType, GamePrompt } from '../socketClient';

const dodge: CardType = { id: 'd1', name: '闪', suit: 'heart', number: 2, type: 'basic' };
const slash: CardType = { id: 's1', name: '杀', suit: 'spade', number: 7, type: 'basic' };

const LONGDAN_RESPOND = [{ skillId: 'longdan', skillName: '龙胆', asName: '闪' }];

function respondDodgePrompt(): GamePrompt {
  return {
    type: 'respondCard',
    message: 'test',
    cardFilter: { types: ['dodge'] },
    transformOptions: LONGDAN_RESPOND,
  } as GamePrompt;
}

describe('HandArea 出牌阶段转化语境批注(F029 批2a)', () => {
  it('红:transformableHints 命中牌挂「当杀」批注+sg-card--transform 类——旧码 prop 不存在', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [dodge],
        transformableHints: { d1: '杀' },
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--transform');
    expect(html).toContain('当杀');
  });

  it('钉(零污染):无 transformableHints——无 transform 批注类', () => {
    const html = renderToString(
      React.createElement(HandArea, { cards: [dodge] }),
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('sg-card--transform');
  });

  it('钉(响应窗零扰动):响应窗龙胆通道——杀素材批注「当闪」照旧,真闪走绿光非 transform', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [dodge, slash],
        currentPrompt: respondDodgePrompt(),
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('当闪'); // 素材杀批注(既有批2 通道)
    expect(html).toContain('sg-card--eligible'); // 真闪绿光(既有批1 通道)
  });

  it('钉(优先级防御):双源同牌——响应窗批注优先,出牌阶段 hint 不覆盖', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [slash],
        transformableHints: { s1: '闪' },
        currentPrompt: respondDodgePrompt(),
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('当闪');
    expect(html).not.toContain('当杀');
  });
});

describe('HandArea 出牌阶段可出性置灰(F032 批6)', () => {
  it('红:unplayableCardIds 命中牌挂 sg-card--unplayable——旧码 prop 不存在', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [dodge],
        unplayableCardIds: ['d1'],
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--unplayable');
  });

  it('钉(零污染):无 unplayableCardIds——无置灰类(旧 server 载荷向后兼容)', () => {
    const html = renderToString(
      React.createElement(HandArea, { cards: [dodge] }),
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('sg-card--unplayable');
  });

  it('钉(正交并存):置灰与「当X」批注同牌并存——闪不可直出但可当杀,两 advisory 面语义独立', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [dodge],
        unplayableCardIds: ['d1'],
        transformableHints: { d1: '杀' },
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--unplayable');
    expect(html).toContain('sg-card--transform');
    expect(html).toContain('当杀');
  });

  it('钉(可点击性保留):置灰=advisory affordance 非 disabled——不挂 sg-card--disabled', () => {
    const html = renderToString(
      React.createElement(HandArea, {
        cards: [dodge],
        unplayableCardIds: ['d1'],
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('sg-card--disabled');
  });
});
