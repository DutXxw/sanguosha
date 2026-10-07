import { describe, it, expect } from 'vitest';
import { STANDARD_HEROES } from '../src/heroes/standardHeroes.js';

/**
 * F044 知悉1(砚砚 v2 终审知悉):可复算技能普查脚本——object 边界逐对象
 * 配对(遍历 STANDARD_HEROES.skills 结构化字段),分布数字以本文件输出为
 * 真相源。历史教训:spec v1 首版脚本用 700 字符文本窗口配对,混入 hero id
 * 块致「×28/35 项」失真(reviewer 抓出);本脚本+snapshot 是终局形态——
 * 新增武将时 snapshot diff 即普查更新,review 可见。
 */

interface Pairing {
  hero: string;
  skill: string;
  type: string;
  trigger: string;
  interaction: string;
}

const PAIRING: Pairing[] = STANDARD_HEROES.flatMap((h) =>
  h.skills.map((s) => ({
    hero: h.id,
    skill: s.id,
    type: s.type,
    trigger: s.trigger ?? '(none)',
    interaction: s.interaction?.type ?? '(none)',
  })),
);

function distribution(): Record<string, number> {
  const dist: Record<string, number> = {};
  for (const p of PAIRING) {
    const key = `${p.type}|${p.trigger}`;
    dist[key] = (dist[key] ?? 0) + 1;
  }
  return dist;
}

describe('F044 技能普查(object 边界配对 ground truth)', () => {
  it('全量配对表 snapshot(英雄×技×type×trigger×interaction)', () => {
    expect(PAIRING).toMatchSnapshot();
  });

  it('type×trigger 分布 snapshot', () => {
    expect(distribution()).toMatchSnapshot();
  });

  it('总数自洽恒等式:配对数 = 逐英雄 skills 数之和', () => {
    const sum = STANDARD_HEROES.reduce((acc, h) => acc + h.skills.length, 0);
    expect(PAIRING.length).toBe(sum);
  });
});
