// F019 批1(体验优化⑯):程序化武将纹章——注册表机制 + fallback 降级 + 卫生护栏。
// F003 自定义武将不在注册表 → fallback 节点(势力首字母/色块),布局不破零崩溃。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { HeroArt, HERO_ART } from './HeroArt';
import { STANDARD_HEROES } from '@sanguosha/engine';

const stripComments = (s: string) => s.replace(/<!-- -->/g, '');

describe('HeroArt 程序化武将纹章(F019 批1)', () => {
  it('刘备样本注册且渲染 svg', () => {
    expect(HERO_ART['liubei'], '样本 liubei 未注册').toBeTruthy();
    const html = renderToString(React.createElement(HeroArt, { heroId: 'liubei', fallback: '蜀' }));
    expect(html).toContain('<svg');
  });

  it('未注册武将渲染 fallback 节点(自定义武将/批2 前其余武将静默降级)', () => {
    const html = stripComments(
      renderToString(React.createElement(HeroArt, { heroId: 'custom_unknown', fallback: '群' }))
    );
    expect(html).not.toContain('<svg');
    expect(html).toContain('群');
  });

  it('注册表键 ⊆ STANDARD_HEROES id(反向卫生护栏:垃圾键即红)', () => {
    const ids = new Set(STANDARD_HEROES.map((h) => h.id));
    const junk = Object.keys(HERO_ART).filter((id) => !ids.has(id));
    expect(junk).toEqual([]);
  });

  it('主题化纪律:不含硬编码色值(fill=currentColor)', () => {
    const html = renderToString(React.createElement(HeroArt, { heroId: 'liubei', fallback: '' }));
    expect(html).not.toMatch(/fill="#/);
    expect(html).toContain('currentColor');
  });
});
