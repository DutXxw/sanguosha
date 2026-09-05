// 体验优化⑥:GameLog 渲染消费分类 tone(class 落 DOM)。
// 渲染断言用 react-dom/server(仓内纯逻辑测试文化)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GameLog } from './GameLog';

describe('体验优化⑥:GameLog 分类着色渲染', () => {
  it('条目按 tone 落 class(damage 红/warn 橙/round 分隔条)', () => {
    const html = renderToString(
      <GameLog
        entries={[
          '🔄 第 1 回合开始',
          '⚔️ 玩家A → 玩家B 造成 2 点伤害',
          '💚 玩家B 回复 1 点体力',
          '❌ 操作失败',
        ]}
      />,
    );
    expect(html).toContain('sg-log__entry--round');
    expect(html).toContain('sg-log__entry--damage');
    expect(html).toContain('sg-log__entry--heal');
    expect(html).toContain('sg-log__entry--warn');
  });

  it('空日志仍显示「暂无日志」占位(原语义不回归)', () => {
    const html = renderToString(<GameLog entries={[]} />);
    expect(html).toContain('暂无日志');
  });
});
