import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ReplayScreen, formatReplayEvent } from './ReplayScreen';

/**
 * F022(spec AC-3):复盘页渲染契约(renderToString 零 jsdom——项目测试文化;
 * DebugPanel apiBase 注入同款纪律,renderToString 不跑 effect,列表加载为
 * 浏览器行为;本测钉静态壳+纯函数中文化面)。
 */

const NAME_MAP = new Map([
  ['h1', '玩家一'],
  ['ai_1', 'AI 1'],
]);

describe('F022:formatReplayEvent 事件中文化(纯函数)', () => {
  it('已知类型:phaseStart/drawAfter/damageAfter/summary 语义化', () => {
    expect(formatReplayEvent({ type: 'phaseStart', data: { phase: 'play', player: 'h1' } }, NAME_MAP)).toBe(
      '▶ 玩家一 进入出牌阶段',
    );
    expect(formatReplayEvent({ type: 'drawAfter', data: { player: 'ai_1', cards: [{}, {}, {}] } }, NAME_MAP)).toBe(
      '🎴 AI 1 摸 3 张',
    );
    expect(
      formatReplayEvent({ type: 'damageAfter', data: { source: 'h1', target: 'ai_1', amount: 2 } }, NAME_MAP),
    ).toBe('⚔️ 玩家一 → AI 1 造成 2 点伤害');
    expect(formatReplayEvent({ type: 'summary', data: { winner: 'h1', durationMs: 345000 } }, NAME_MAP)).toContain(
      '胜方:玩家一',
    );
  });

  it('未知类型:type 徽章+精简 data fallback(日志面信息不丢)', () => {
    const out = formatReplayEvent({ type: 'someNewEvent', data: { k: 1 } }, NAME_MAP);
    expect(out).toContain('[someNewEvent]');
    expect(out).toContain('"k":1');
  });

  it('缺 data/缺名字:id 兜底不炸(观测面降级纪律)', () => {
    expect(formatReplayEvent({ type: 'drawAfter', data: { player: 'ghost' } }, NAME_MAP)).toContain('ghost');
    expect(formatReplayEvent({ type: 'phaseStart' }, NAME_MAP)).toContain('▶');
  });
});

describe('F022:ReplayScreen 静态壳(renderToString)', () => {
  it('壳渲染:标题+返回按钮(加载态列表不出现——effect 不跑)', () => {
    const html = renderToString(<ReplayScreen apiBase="http://x" onBack={() => {}} />);
    expect(html).toContain('对局复盘');
    expect(html).toContain('返回大厅');
    expect(html).not.toContain('sg-replay__item');
  });
});
