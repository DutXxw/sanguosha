import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ReplayScreen, formatReplayEvent } from './ReplayScreen';

/**
 * F022(spec AC-3):复盘页渲染契约(renderToString 零 jsdom——项目测试文化;
 * DebugPanel apiBase 注入同款纪律,renderToString 不跑 effect,列表加载为
 * 浏览器行为;本测钉静态壳+纯函数中文化面)。
 *
 * F022 review(002060)退回修复:formatter 断言全部改为引擎真实载荷形状
 * (damageTaken/phaseStart 无 player/judgeAfter.judgeCard 对象)——对想象
 * 载荷书写测试正是上轮 P1 的成因,本文件载荷一律以 engine emit 真源为准。
 */

const NAME_MAP = new Map([
  ['h1', '玩家一'],
  ['ai_1', 'AI 1'],
]);

describe('F022:formatReplayEvent 事件中文化(纯函数,真实载荷形状)', () => {
  it('已知类型:phaseStart(无 player)/drawAfter/damageTaken/judgeCard/summary 语义化', () => {
    // 引擎真实载荷 PhaseMachine emit { phase }——无 player 字段
    expect(formatReplayEvent({ type: 'phaseStart', data: { phase: 'play' } }, NAME_MAP)).toBe(
      '▶ 进入出牌阶段',
    );
    expect(formatReplayEvent({ type: 'drawAfter', data: { player: 'ai_1', cards: [{}, {}, {}] } }, NAME_MAP)).toBe(
      '🎴 AI 1 摸 3 张',
    );
    // 引擎真实事件名 damageTaken(Game.emit),载荷 { source, target, amount }
    expect(
      formatReplayEvent({ type: 'damageTaken', data: { source: 'h1', target: 'ai_1', amount: 2 } }, NAME_MAP),
    ).toBe('⚔️ AI 1 受到 玩家一 造成的 2 点伤害');
    // 无来源伤害(闪电等):source 缺省不展示来源轴
    expect(
      formatReplayEvent({ type: 'damageTaken', data: { target: 'ai_1', amount: 1 } }, NAME_MAP),
    ).toBe('⚔️ AI 1 受到 1 点伤害');
    // judgeAfter 真实载荷 { owner, judgeCard(牌对象), success }
    expect(
      formatReplayEvent(
        { type: 'judgeAfter', data: { owner: 'h1', judgeCard: { id: 'c1', name: '闪电' }, success: false } },
        NAME_MAP,
      ),
    ).toBe('🎲 玩家一 判定【闪电】未生效');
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
    // 调试干预行(F017 落盘 {cmd,args,result})
    expect(formatReplayEvent({ type: 'debugAction', data: { cmd: 'dealTop', args: [] } }, NAME_MAP)).toContain('dealTop');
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
