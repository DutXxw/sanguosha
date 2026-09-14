// 反间·花色选择窗(client 渲染护栏钉,红先绿后 2026-09-14)。
// 官方语义:「选择一种花色」=必须动作——本窗四花色按钮即提交,无放弃钮
// (与 RespondPanel 弃权窗的本质差异);渲染断言用 react-dom/server
// (仓内纯逻辑测试文化,RespondPanel.test.tsx 同款)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { SuitSelectPanel, SUIT_OPTIONS } from './SuitSelectPanel';
import { formatSkillTriggeredLog } from '../logPresentation';
import type { GamePrompt } from '../socketClient';

function prompt(): GamePrompt {
  return {
    type: 'chooseSuit',
    message: '【反间】p2 请选择一种花色',
    timeout: 30,
  } as GamePrompt;
}

function renderPanel(): string {
  return renderToString(<SuitSelectPanel prompt={prompt()} onChoose={() => {}} />).replace(
    /<!-- -->/g,
    '',
  );
}

describe('反间:SuitSelectPanel 花色选择窗', () => {
  it('渲染四花色按钮(♠♥♣♦ + 中文名),无放弃钮(必须动作无弃权语义)', () => {
    const html = renderPanel();
    expect(html).toContain('黑桃');
    expect(html).toContain('红桃');
    expect(html).toContain('梅花');
    expect(html).toContain('方块');
    expect(html).toContain('♠');
    expect(html).toContain('♥');
    expect(html).toContain('♣');
    expect(html).toContain('♦');
    expect(html).toContain(prompt().message);
    expect(html).not.toContain('放弃'); // 无弃权语义的窗面表达
  });

  it('SUIT_OPTIONS 值域=引擎花色白名单(四值对齐,防 UI 与引擎值域漂移)', () => {
    expect(SUIT_OPTIONS.map((o) => o.value).sort()).toEqual(['club', 'diamond', 'heart', 'spade']);
  });

  it('formatter:反间 skillTriggered 展示全载荷(牌名/花色/猜花色/是否受伤)', () => {
    const players = [
      { id: 'p1', heroId: 'zhouyu' },
      { id: 'p2', heroId: 'caocao' },
    ] as any;
    const hit = formatSkillTriggeredLog(players, {
      skillId: 'fanjian',
      skillName: '反间',
      player: 'p1',
      target: 'p2',
      cardName: '杀',
      cardSuit: 'spade',
      chosenSuit: 'heart',
      matched: false,
    });
    expect(hit).toContain('周瑜');
    expect(hit).toContain('曹操');
    expect(hit).toContain('杀(黑桃)');
    expect(hit).toContain('红桃');
    expect(hit).toContain('受到1点伤害');

    const miss = formatSkillTriggeredLog(players, {
      skillId: 'fanjian',
      skillName: '反间',
      player: 'p1',
      target: 'p2',
      cardName: '桃',
      cardSuit: 'heart',
      chosenSuit: 'heart',
      matched: true,
    });
    expect(miss).toContain('花色相同');
    expect(miss).toContain('未受伤害');
  });

  it('formatter:非反间技能回退通用文案(零回归)', () => {
    const players = [{ id: 'p1', heroId: 'sunquan' }] as any;
    expect(formatSkillTriggeredLog(players, { skillId: 'zhiheng', skillName: '制衡', player: 'p1' })).toBe(
      '⚔️ 孙权 发动【制衡】',
    );
  });
});
