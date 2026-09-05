// 体验优化⑥:GameLog 渲染消费分类 tone(class 落 DOM)。
// 批 2(operator 2026-09-05 裁定:时间戳+分组折叠,不做长文省略):回合分组+
// 折叠缺省(历史收起/当前展开)+每条 HH:MM:SS 时间戳。
// 渲染断言用 react-dom/server(仓内纯逻辑测试文化);时间文本单表达式插值,
// 规避 F007 记档的 renderToString 插值伪影(`<!-- -->` 切断断言)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GameLog } from './GameLog';
import type { LogEntry } from '../logPresentation';

const e = (text: string, ts: number): LogEntry => ({ text, ts });
// 固定时刻 09:07:03(本地时区,与 formatLogTime 断言同源)
const TS = new Date(2026, 8, 5, 9, 7, 3).getTime();

describe('体验优化⑥:GameLog 分类着色渲染', () => {
  it('条目按 tone 落 class(damage 红/warn 橙)——round 行为批 2 组头,不再落 entry class', () => {
    const html = renderToString(
      <GameLog
        entries={[
          e('🔄 第 1 回合开始', TS),
          e('⚔️ 玩家A → 玩家B 造成 2 点伤害', TS),
          e('💚 玩家B 回复 1 点体力', TS),
          e('❌ 操作失败', TS),
        ]}
      />,
    );
    expect(html).toContain('sg-log__entry--damage');
    expect(html).toContain('sg-log__entry--heal');
    expect(html).toContain('sg-log__entry--warn');
    // 批 2:round 条目升格为组头(不再以 entry class 渲染)
    expect(html).toContain('sg-log__group-header');
    expect(html).not.toContain('sg-log__entry--round');
  });

  it('空日志仍显示「暂无日志」占位(原语义不回归)', () => {
    const html = renderToString(<GameLog entries={[]} />);
    expect(html).toContain('暂无日志');
  });
});

describe('体验优化⑥批2:时间戳+回合分组折叠渲染', () => {
  it('每条日志带 HH:MM:SS 时间戳;回合条目渲染为组头(label+组时间)', () => {
    const html = renderToString(
      <GameLog
        entries={[e('⚔️ A → B 造成 2 点伤害', TS), e('🔄 第 1 回合开始', TS)]}
      />,
    );
    expect(html).toContain('sg-log__time');
    expect(html).toContain('09:07:03');
    expect(html).toContain('sg-log__group-header');
    expect(html).toContain('🔄 第 1 回合开始');
  });

  it('折叠缺省契约:历史回合组体不渲染,最后(当前)回合组体渲染;组头恒渲染', () => {
    const html = renderToString(
      <GameLog
        entries={[
          e('🔗 已连接到房间 r1', TS),
          e('🔄 第 1 回合开始', TS),
          e('⚔️ 第 1 回合的伤害', TS),
          e('🔄 第 2 回合开始', TS),
          e('⚔️ 第 2 回合的伤害', TS),
        ]}
      />,
    );
    // 组头恒在(3 组:序章+第1回合+第2回合)
    expect(html).toContain('sg-log__group-header');
    // 当前(最后)组体可见
    expect(html).toContain('⚔️ 第 2 回合的伤害');
    // 历史组体收起(条目不进 DOM)
    expect(html).not.toContain('⚔️ 第 1 回合的伤害');
    expect(html).not.toContain('🔗 已连接到房间 r1');
    // 收起组带 collapsed class
    expect(html).toContain('sg-log__group--collapsed');
  });

  it('单组(未出回合锚点的开局阶段)整组展开——当前语境恒可见', () => {
    const html = renderToString(<GameLog entries={[e('🔗 已连接到房间 r1', TS)]} />);
    expect(html).toContain('🔗 已连接到房间 r1');
    expect(html).not.toContain('sg-log__group--collapsed');
  });
});
