// F019(体验优化⑯):程序化牌面图——注册表机制 + 双向完整性护栏。
// 纪律照 cardText.test.ts 先例:牌堆唯一牌名 = CARD_ART 键集
// (新牌漏配图→正向红;注册表垃圾键→反向红)。批2 全量铺开后双向钉死。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { CardArt, CARD_ART } from './CardArt';
import { createStandardDeck } from '@sanguosha/engine';

const stripComments = (s: string) => s.replace(/<!-- -->/g, '');

describe('CardArt 程序化牌面图(F019 批2 全量)', () => {
  it('牌堆全部唯一牌名都有图(正向完整性护栏:新牌漏配图即红)', () => {
    const deck = new Set(createStandardDeck().map((c) => c.name));
    const missing = [...deck].filter((n) => !CARD_ART[n]);
    expect(missing).toEqual([]);
  });

  it('注册表键 ⊆ 牌堆唯一牌名(反向卫生护栏:垃圾键即红)', () => {
    const deck = new Set(createStandardDeck().map((c) => c.name));
    const junk = Object.keys(CARD_ART).filter((n) => !deck.has(n));
    expect(junk).toEqual([]);
  });

  it('全部注册牌名逐个渲染为 svg(注册表无死键)', () => {
    for (const [name, Glyph] of Object.entries(CARD_ART)) {
      expect(Glyph, `「${name}」注册值为空`).toBeTruthy();
    }
    for (const name of ['杀', '闪', '无懈可击', '诸葛连弩', '八卦阵', '赤兔', '乐不思蜀']) {
      const html = renderToString(React.createElement(CardArt, { name }));
      expect(html, `「${name}」未渲染 svg`).toContain('<svg');
    }
  });

  it('未注册牌名渲染 null(防御性降级:custom 扩展布局不破)', () => {
    const html = renderToString(React.createElement(CardArt, { name: '不存在的牌' }));
    expect(stripComments(html)).toBe('');
  });

  it('主题化纪律:不含硬编码色值(fill=currentColor,颜色由消费方 CSS 控制)', () => {
    for (const name of ['杀', '诸葛连弩', '火攻']) {
      const html = renderToString(React.createElement(CardArt, { name }));
      expect(html).not.toMatch(/fill="#/);
      expect(html).not.toMatch(/stroke="#/);
      expect(html).toContain('currentColor');
    }
  });

  it('观察②(管家 001975)已清:外层 aria-hidden 足够,svg 无冗余可达性属性', () => {
    const html = renderToString(React.createElement(CardArt, { name: '杀' }));
    expect(html).not.toContain('aria-label');
    expect(html).not.toContain('role=');
    expect(html).toContain('aria-hidden');
  });
});
