// F019 批1(体验优化⑯):程序化牌面图——注册表机制 + 卫生护栏。
// 纪律照 cardText.test.ts 先例:注册表紧邻渲染组件,数据驱动,未命中静默降级。
// 批1 只做反向护栏(垃圾键即红);全量完整性护栏(牌堆唯一牌名 ⊆ CARD_ART)随批2 全量铺开落地,
// 避免中间态长红(35 名只注册 2 个的过渡期)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { CardArt, CARD_ART } from './CardArt';
import { createStandardDeck } from '@sanguosha/engine';

const stripComments = (s: string) => s.replace(/<!-- -->/g, '');

describe('CardArt 程序化牌面图(F019 批1)', () => {
  it('杀/诸葛连弩样本注册且渲染 svg', () => {
    for (const name of ['杀', '诸葛连弩']) {
      expect(CARD_ART[name], `样本「${name}」未注册`).toBeTruthy();
      const html = renderToString(React.createElement(CardArt, { name }));
      expect(html).toContain('<svg');
    }
  });

  it('未注册牌名渲染 null(无空壳 DOM,布局不破,批2 前其余牌静默降级)', () => {
    const html = renderToString(React.createElement(CardArt, { name: '不存在的牌' }));
    expect(stripComments(html)).toBe('');
  });

  it('注册表键 ⊆ 牌堆唯一牌名(反向卫生护栏:垃圾键即红)', () => {
    const deck = new Set(createStandardDeck().map((c) => c.name));
    const junk = Object.keys(CARD_ART).filter((n) => !deck.has(n));
    expect(junk).toEqual([]);
  });

  it('主题化纪律:不含硬编码色值(fill=currentColor,势力/主题色由消费方 CSS 控制)', () => {
    const html = renderToString(React.createElement(CardArt, { name: '杀' }));
    expect(html).not.toMatch(/fill="#/);
    expect(html).toContain('currentColor');
  });
});
