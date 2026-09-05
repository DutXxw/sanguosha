// F017 批1(spec §AC-5):调试面板渲染面——visible 门禁(在线/菜单零渲染)、
// 缺省收起、展开态全量信息。渲染断言用 react-dom/server(仓内测试文化)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { DebugPanel, DebugPanelBody } from './DebugPanel';
import type { DebugQueryResult } from './DebugPanel';

const QUERY: DebugQueryResult = {
  roundNumber: 2,
  currentPhase: 'play',
  players: [
    { id: 'p1', name: '测试玩家', heroId: 'liubei', hp: 3, maxHp: 4, isDead: false, hand: [] },
    { id: 'ai_1', name: 'AI 1', heroId: 'caocao', hp: 0, maxHp: 4, isDead: true, hand: [] },
  ],
  drawPileSize: 60,
  drawPileTop: [{ id: 'c1', name: '杀' }],
  discardPileSize: 12,
  discardPileTop: [{ id: 'c2', name: '桃' }],
};

describe('F017:DebugPanel visible 门禁(AC-5 在线/菜单零代码路径)', () => {
  it('visible=false 渲染零输出', () => {
    const html = renderToString(
      <DebugPanel visible={false} myPlayerId="p1" onFeedback={() => {}} />,
    );
    expect(html).toBe('');
  });

  it('visible=true 缺省收起——仅 toggle 按钮,无查询区', () => {
    const html = renderToString(
      <DebugPanel visible myPlayerId="p1" onFeedback={() => {}} />,
    );
    expect(html).toContain('sg-debug__toggle');
    expect(html).toContain('调试面板');
    expect(html).not.toContain('sg-debug__body');
  });
});

describe('F017:DebugPanelBody 展开态全量信息', () => {
  it('无 query 时仅命令行按钮,应用指定发牌禁用(零已选)', () => {
    const html = renderToString(
      <DebugPanelBody query={null} picked={[]} busy={false} onQuery={() => {}} onApply={() => {}} onTogglePick={() => {}} onChangeHp={() => {}} />,
    );
    expect(html).toContain('查询状态');
    expect(html).toContain('disabled');
    expect(html).not.toContain('sg-debug__player');
  });

  it('有 query 全量渲染:状态行/血量行(含阵亡)/牌堆顶与弃牌堆顶选牌', () => {
    // 插值伪影处理(GameLog.test 记档):剥离 renderToString 的 <!-- --> 注释再断言
    const html = renderToString(
      <DebugPanelBody query={QUERY} picked={['c1']} busy={false} onQuery={() => {}} onApply={() => {}} onTogglePick={() => {}} onChangeHp={() => {}} />,
    ).replace(/<!-- -->/g, '');
    // 状态行
    expect(html).toContain('第 2 回合');
    expect(html).toContain('play');
    // 血量行:hp/maxHp + 阵亡标记;确定性干预文案在案
    expect(html).toContain('测试玩家(3/4)');
    expect(html).toContain('AI 1(0/4)');
    expect(html).toContain('💀');
    expect(html).toContain('确定性干预');
    // 选牌面:两张牌chip;已选 c1 落 picked class;应用按钮带计数
    expect(html).toContain('sg-debug__card--picked');
    expect(html).toContain('杀');
    expect(html).toContain('桃');
    expect(html).toContain('应用指定发牌(1)');
  });
});
