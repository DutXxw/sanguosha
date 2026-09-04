import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { LineupSelectOverlay } from './LineupSelectOverlay';
import type { HeroInfo } from '../types';

/**
 * F007 批4:1v1 有序编队选将 UI(官方二-3 固定顺序制)。
 * 渲染契约断言用 react-dom/server(仓内纯逻辑测试文化,零新依赖):
 * 候选全集渲染 / 出场位槽 / 未选满禁用确认 / 选满可用 / 已选位次标记。
 * 交互逻辑在 lineupUi 纯函数(lineupUi.test.ts),组件纯展示。
 */

const hero = (id: string, name: string): HeroInfo => ({
  id,
  name,
  faction: 'shu',
  maxHp: 4,
  skills: [{ id: `${id}-s1`, name: '技能', description: '', type: 'active' }],
});

const HEROES = [hero('h1', '甲'), hero('h2', '乙'), hero('h3', '丙'), hero('h4', '丁')];
const CHOICES = ['h1', 'h2', 'h3', 'h4'];

function renderOverlay(lineup: string[]): string {
  const html = renderToString(
    <LineupSelectOverlay
      heroChoices={CHOICES}
      heroes={HEROES}
      lineup={lineup}
      onToggle={() => {}}
      onConfirm={() => {}}
    />,
  );
  // renderToString 在文本与插值边界插入 <!-- --> 注释伪影(第<!-- -->1<!-- -->位),
  // 剥离后按真实渲染文本断言
  return html.replace(/<!-- -->/g, '');
}

describe('F007 批4:1v1 有序编队选将 UI', () => {
  it('渲染选将窗:候选全集 + 出场位槽 + 确认按钮', () => {
    const html = renderOverlay([]);
    for (const name of ['甲', '乙', '丙', '丁']) {
      expect(html).toContain(name);
    }
    expect(html).toContain('出场'); // 顺序语义可见(官方二-3)
    expect(html).toContain('确认编队');
  });

  it('未选满 3:确认按钮禁用(disabled)', () => {
    expect(renderOverlay([])).toMatch(/disabled/);
    expect(renderOverlay(['h1', 'h2'])).toMatch(/disabled/);
  });

  it('选满 3:确认按钮可用(无 disabled)', () => {
    expect(renderOverlay(['h1', 'h2', 'h3'])).not.toMatch(/disabled/);
  });

  it('已选卡标记出场位次(第N位),槽位显名', () => {
    const html = renderOverlay(['h2', 'h1']);
    expect(html).toContain('第1位');
    expect(html).toContain('第2位');
    expect(html).toContain('第3位:待选'); // 空槽显式
  });
});
