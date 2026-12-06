// F014 批B:askTarget 选目标窗(雷击「你可以令一名其他角色进行判定」client 面)。
// 座位点选轴现成(GameBoard needsTarget + App handlePlayerSelect isChooseTarget),
// 本面板补提交面:确认(selectedCount===minTargets 门禁)+放弃(不发动)。
// 渲染断言用 react-dom/server(仓内零 jsdom 文化,RespondPanel.test 同款)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { SkillTargetPanel, skillTargetProgress } from './SkillTargetPanel';
import type { GamePrompt } from '../socketClient';

function prompt(overrides: Partial<GamePrompt> = {}): GamePrompt {
  return {
    type: 'chooseTarget',
    message: '张角 是否发动【雷击】？点击一名其他角色进行判定（放弃则不发动）',
    minTargets: 1,
    maxTargets: 1,
    timeout: 30,
    ...overrides,
  } as GamePrompt;
}

function renderPanel(p: GamePrompt, selectedCount = 0): string {
  return renderToString(
    <SkillTargetPanel prompt={p} selectedCount={selectedCount} onConfirm={() => {}} onGiveUp={() => {}} />,
  ).replace(/<!-- -->/g, '');
}

describe('F014:技能选目标窗 SkillTargetPanel', () => {
  it('渲染询问话术 + 确认发动/放弃双钮 + 选择进度(RED:当前 chooseTarget 窗无提交面)', () => {
    const html = renderPanel(prompt());
    expect(html).toContain('是否发动【雷击】');
    expect(html).toContain('确认发动'); // RED:当前零提交钮
    expect(html).toContain('放弃');
    expect(html).toContain('0/1');
  });

  it('确认钮 selectedCount<minTargets 时禁用,===minTargets 时可点(超选门禁与弃牌多选同语义)', () => {
    const locked = renderPanel(prompt(), 0);
    expect(locked).toMatch(/<button[^>]*disabled[^>]*>[^<]*确认发动/s); // RED:当前无此钮
    const ready = renderPanel(prompt(), 1);
    expect(ready).not.toMatch(/<button[^>]*disabled[^>]*>[^<]*确认发动/s);
  });

  it('skillTargetProgress 纯函数:X/N 进度文案契约', () => {
    expect(skillTargetProgress(0, 1)).toBe('已选目标 0/1 — 点击座位选择目标');
    expect(skillTargetProgress(1, 1)).toBe('已选目标 1/1');
    expect(skillTargetProgress(2, 2)).toBe('已选目标 2/2');
  });

  it('F054 修单 nit:区间窗(min<max)进度取 x/max——红:旧码取 need 显示「2/1」错位', () => {
    expect(skillTargetProgress(0, 1, 4)).toBe('已选目标 0/4 — 点击座位选择目标(至少 1 名)');
    expect(skillTargetProgress(2, 1, 4)).toBe('已选目标 2/4');
    expect(skillTargetProgress(4, 1, 4)).toBe('已选目标 4/4');
  });

  it('钉:2 参形态(存量 min===max 窗)文案零迁移(第三参缺省=need)', () => {
    expect(skillTargetProgress(0, 1, 1)).toBe('已选目标 0/1 — 点击座位选择目标');
    expect(skillTargetProgress(1, 1, 1)).toBe('已选目标 1/1');
  });
});
