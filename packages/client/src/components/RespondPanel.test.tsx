// 体验优化⑦(BACKLOG,operator 2026-09-04 指示):响应询问窗「跳过/取消」语义分离。
// 红因(旧码):respondCard 询问(出闪/出桃/无懈/对决出杀)无专门面板——全靠 GameToolbar
// 统一「跳过」按钮兼作放弃响应(语义混用:跳过=出牌阶段跳过 vs 放弃=不作答本次响应)。
// 渲染断言用 react-dom/server(仓内纯逻辑测试文化,同 LineupSelectOverlay.test.tsx)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { RespondPanel, formatNeededCards } from './RespondPanel';
import { GameToolbar } from './GameToolbar';
import type { GamePrompt } from '../socketClient';

function prompt(overrides: Partial<GamePrompt> = {}): GamePrompt {
  return {
    type: 'respondCard',
    message: '玩家A 被杀，是否使用闪？',
    cardFilter: { types: ['dodge'] },
    timeout: 30,
    ...overrides,
  } as GamePrompt;
}

function renderPanel(p: GamePrompt): string {
  return renderToString(<RespondPanel prompt={p} onGiveUp={() => {}} />).replace(/<!-- -->/g, '');
}

describe('体验优化⑦:响应询问窗 RespondPanel', () => {
  it('渲染询问话术 + 放弃响应按钮(与工具栏「跳过」语义分离)', () => {
    const html = renderPanel(prompt());
    expect(html).toContain('玩家A 被杀，是否使用闪？');
    expect(html).toContain('放弃响应'); // RED:当前无此按钮
  });

  it('cardFilter.types 映射需求牌名提示(dodge=闪/slash=杀/peach=桃/nullify=无懈可击)', () => {
    expect(formatNeededCards({ types: ['dodge'] })).toBe('闪');
    expect(formatNeededCards({ types: ['slash'] })).toBe('杀');
    expect(formatNeededCards({ types: ['peach'] })).toBe('桃');
    expect(formatNeededCards({ types: ['nullify'] })).toBe('无懈可击');
    const html = renderPanel(prompt({ cardFilter: { types: ['peach'] } }));
    expect(html).toContain('桃'); // RED:当前需求牌名不可见
  });

  it('无 cardFilter 时只渲染话术不渲染需求行(如话术已含牌名)', () => {
    const html = renderPanel(prompt({ message: '请响应', cardFilter: undefined }));
    expect(html).toContain('请响应');
    expect(html).not.toContain('需要');
  });

  it('F026 涅槃窗:skillOptions 渲染发动按钮(无选项零渲染=他人窗零变化)', () => {
    const nirvanaPrompt = prompt({
      message: '庞统 濒死，是否使用桃（可用【酒】代替）？',
      cardFilter: { types: ['peach', 'wine'] },
      skillOptions: [{ skillId: 'nirvana', skillName: '涅槃' }],
    });
    const html = renderToString(
      <RespondPanel prompt={nirvanaPrompt} onGiveUp={() => {}} onUseSkill={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('发动【涅槃】');

    // 无 onUseSkill 或无 skillOptions:不渲染技能按钮(他人窗/旧协议零变化)
    const plain = renderToString(
      <RespondPanel prompt={prompt()} onGiveUp={() => {}} onUseSkill={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(plain).not.toContain('发动【');
  });

  it('F036 批4b 双雄确认窗(optionalConfirm):通用壳渲染发动按钮+放弃专钮', () => {
    const confirmPrompt = prompt({
      type: 'optionalConfirm',
      message: '颜良文丑 是否发动【双雄】？（放弃则正常摸牌）',
      cardFilter: undefined,
      skillOptions: [{ skillId: 'shuangxiong', skillName: '双雄' }],
    });
    const html = renderToString(
      <RespondPanel prompt={confirmPrompt} onGiveUp={() => {}} onUseSkill={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('是否发动【双雄】'); // 话术可见
    expect(html).toContain('发动【双雄】'); // skillOptions 发动按钮(useSkill 通道)
    expect(html).toContain('放弃响应'); // 放弃专钮(pass 通道)
    expect(html).not.toContain('需要'); // 无 cardFilter 零需求行(确认窗非选牌窗)
  });
});

describe('体验优化⑦:GameToolbar 跳过/放弃分钮', () => {
  const baseProps = {
    modeLabel: '房间: r1',
    playerId: 'p1',
    canReady: false,
    canPlay: false,
    asCardMode: false,
    showSpear: false,
    canDiscard: false,
    skills: [],
    selectedSkill: '',
    costCount: 0,
    targetCount: 0,
    onReady: () => {},
    onPlayCard: () => {},
    onToggleAsCard: () => {},
    onToggleTransform: () => {},
    onDiscard: () => {},
    onSkillChange: () => {},
    onUseSkill: () => {},
    onPass: () => {},
    onExit: () => {},
  };

  it('响应窗活跃:跳过按钮禁用+提示指向响应面板(不再兼作取消)', () => {
    const html = renderToString(<GameToolbar {...baseProps} respondPromptActive />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>跳过/s); // RED:当前跳过恒可点
    expect(html).toContain('响应面板'); // 指引可见
  });

  it('响应窗不活跃:跳过按钮可点(出牌阶段跳过原语义)', () => {
    const html = renderToString(<GameToolbar {...baseProps} />).replace(/<!-- -->/g, '');
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>跳过/s);
  });
});
