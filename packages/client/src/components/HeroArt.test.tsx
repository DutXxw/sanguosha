// F019(体验优化⑯):程序化武将纹章——注册表机制 + 双向完整性护栏 + fallback 降级。
// STANDARD_HEROES id 集 = HERO_ART 键集(新将漏配纹章→正向红;垃圾键→反向红)。
// F003 自定义武将不在注册表 → fallback 节点(势力首字母/色块),布局不破零崩溃。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { HeroArt, HERO_ART } from './HeroArt';
import { STANDARD_HEROES } from '@sanguosha/engine';

const stripComments = (s: string) => s.replace(/<!-- -->/g, '');

describe('HeroArt 程序化武将纹章(F019 批2 全量)', () => {
  it('STANDARD_HEROES 全部武将都有纹章(正向完整性护栏:新将漏配即红)', () => {
    const missing = STANDARD_HEROES.filter((h) => !HERO_ART[h.id]).map((h) => h.id);
    expect(missing).toEqual([]);
  });

  it('注册表键 ⊆ STANDARD_HEROES id(反向卫生护栏:垃圾键即红)', () => {
    const ids = new Set(STANDARD_HEROES.map((h) => h.id));
    const junk = Object.keys(HERO_ART).filter((id) => !ids.has(id));
    expect(junk).toEqual([]);
  });

  it('四势力代表武将逐个渲染 svg(刘关张诸葛/曹操/孙权/张角)', () => {
    for (const heroId of ['liubei', 'guanyu', 'caocao', 'sunquan', 'zhangjiao', 'diaochan']) {
      const html = renderToString(React.createElement(HeroArt, { heroId, fallback: '?' }));
      expect(html, `「${heroId}」未渲染 svg`).toContain('<svg');
    }
  });

  it('未注册武将渲染 fallback 节点(F003 自定义武将降级面)', () => {
    const html = stripComments(
      renderToString(React.createElement(HeroArt, { heroId: 'custom_unknown', fallback: '群' }))
    );
    expect(html).not.toContain('<svg');
    expect(html).toContain('群');
  });

  it('主题化纪律:不含硬编码色值(fill=currentColor)', () => {
    for (const heroId of ['liubei', 'zhouyu', 'huatuo']) {
      const html = renderToString(React.createElement(HeroArt, { heroId, fallback: '' }));
      expect(html).not.toMatch(/fill="#/);
      expect(html).not.toMatch(/stroke="#/);
      expect(html).toContain('currentColor');
    }
  });
});
