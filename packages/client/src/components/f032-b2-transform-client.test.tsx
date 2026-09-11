// F032 批2:转化素材可视态(AC-8)——transformOptions 素材 affordance「当X」批注+
// sg-card--transform 高亮类+点击路径 asName 分发。spec: docs/features/F032-card-highlight.md。
// 旧码红因:素材牌(如闪窗中的杀)被 isCardAllowed 灰显且 onClick 禁用——转化通道在
// GUI 完全不可达;响应窗无 transformOptions 字段(协议未扩),无 affordance 数据源。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { Card, isCardAllowed, transformOptionOf } from './Card';
import { RespondPanel } from './RespondPanel';
import type { Card as CardType, GamePrompt } from '../socketClient';

const slash: CardType = { id: 's1', name: '杀', suit: 'club', number: 7, type: 'basic' };
const fireSlash: CardType = { id: 'fs1', name: '杀', suit: 'heart', number: 7, type: 'basic', subType: 'fire' };
const dodge: CardType = { id: 'd1', name: '闪', suit: 'heart', number: 2, type: 'basic' };
const blackDodge: CardType = { id: 'bd1', name: '闪', suit: 'spade', number: 2, type: 'basic' };

const LONGDAN_TRANSFORM = [{ skillId: 'longdan', skillName: '龙胆', asName: '闪' }];

function dodgePrompt(transformOptions?: unknown): GamePrompt {
  return {
    type: 'respondCard',
    message: 'test',
    cardFilter: { types: ['dodge'] },
    ...(transformOptions ? { transformOptions: transformOptions as GamePrompt['transformOptions'] } : {}),
  } as GamePrompt;
}

describe('transformOptionOf 转化素材判定(F032 批2 纯函数)', () => {
  it('红:闪窗中杀牌匹配龙胆转化轴 → 返回选项(asName:闪)——旧码函数不存在', () => {
    const opt = transformOptionOf(slash, dodgePrompt(LONGDAN_TRANSFORM));
    expect(opt).toEqual({ skillId: 'longdan', skillName: '龙胆', asName: '闪' });
  });

  it('钉(真名走原路):闪窗中真闪不匹配转化轴(asName 仅素材路径携带)', () => {
    expect(transformOptionOf(dodge, dodgePrompt(LONGDAN_TRANSFORM))).toBeUndefined();
  });

  it('钉(零污染):无 transformOptions 的窗恒 undefined(出牌阶段/无技能玩家)', () => {
    expect(transformOptionOf(slash, dodgePrompt(undefined))).toBeUndefined();
    expect(transformOptionOf(slash, undefined)).toBeUndefined();
  });

  it('钉(颜色轴,bug 藏处):武圣 red 轴对黑牌返回 undefined', () => {
    const opt = transformOptionOf(
      blackDodge,
      dodgePrompt([{ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red' }]),
    );
    expect(opt).toBeUndefined();
  });

  it('红:武圣 red 轴对红牌(决斗窗红闪当杀)匹配——旧码函数不存在', () => {
    const opt = transformOptionOf(
      dodge,
      {
        cardFilter: { types: ['slash'] },
        transformOptions: [{ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red' }],
      },
    );
    expect(opt).toEqual({ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red' });
  });

  it('钉:属性杀素材同样可转化(fire 杀当闪,C5 虚拟牌 subType 由引擎置空)', () => {
    expect(transformOptionOf(fireSlash, dodgePrompt(LONGDAN_TRANSFORM))).toBeDefined();
  });

  it('钉:isCardAllowed 真名轴零扰动(既有灰显契约不被转化判定改写)', () => {
    expect(isCardAllowed(slash, { types: ['dodge'] })).toBe(false);
    expect(isCardAllowed(dodge, { types: ['dodge'] })).toBe(true);
  });
});

describe('Card 转化素材 affordance 渲染(AC-8)', () => {
  it('红:transformHint 挂「当闪」批注+sg-card--transform 类,不再灰显禁点——旧码素材牌全灰不可点', () => {
    const html = renderToString(
      React.createElement(Card, {
        card: slash,
        filterCard: { types: ['dodge'] },
        transformHint: '当闪',
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('当闪'); // 旧码无批注(红)
    expect(html).toContain('sg-card--transform'); // 旧码无类(红)
    expect(html).not.toContain('sg-card--disabled'); // 可点(旧码灰显禁用,红)
  });

  it('钉:无 transformHint 的灰显契约零扰动(非素材牌仍灰显禁点)', () => {
    const html = renderToString(
      React.createElement(Card, { card: slash, filterCard: { types: ['dodge'] } }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--disabled');
    expect(html).not.toContain('sg-card--transform');
    expect(html).not.toContain('当闪');
  });

  it('钉:真名牌 greenlight 双态不受扰(批1 eligible 类仍独立于转化态)', () => {
    const html = renderToString(
      React.createElement(Card, { card: dodge, filterCard: { types: ['dodge'] } }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--eligible');
    expect(html).not.toContain('sg-card--transform');
  });
});

describe('RespondPanel 转化提示行(AC-8)', () => {
  it('红:transformOptions 渲染「龙胆:可将手牌当【闪】使用或打出」提示——旧码无此提示', () => {
    const html = renderToString(
      <RespondPanel prompt={dodgePrompt(LONGDAN_TRANSFORM)} onGiveUp={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('龙胆'); // 旧码零渲染(红)
    expect(html).toContain('当【闪】');
  });

  it('钉(零污染):无 transformOptions 不渲染转化提示行', () => {
    const html = renderToString(
      <RespondPanel prompt={dodgePrompt(undefined)} onGiveUp={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('当【');
  });
});
