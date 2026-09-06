import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';

/**
 * F020:座位受击层渲染契约(renderToString 零 jsdom,F015 badge.test 同范式)。
 * 钉三面:①hitFx 有→受击层渲染 + power 变量消费(AC-2);
 * ②无 hitFx→零渲染(常态零成本);
 * ③seq 变化→key 重挂(动画重播契约,断言 style 变量与新 seq)。
 * CSS 本体在 game.css(sg-seat__hit),呈现样式不在此测。
 */

const BASE = {
  id: 'p1',
  name: '对手',
  heroId: 'zhangfei',
  faction: 'wei',
  hp: 1,
  maxHp: 4,
  hand: [],
  handCount: 0,
  equip: [],
  judgeCards: [],
  isCurrentPlayer: false,
};

const render = (hitFx: { seq: number; amount: number } | null): string =>
  renderToString(
    <PlayerSeat player={{ ...BASE } as never} isSelf={false} hitFx={hitFx} />,
  );

describe('F020:PlayerSeat 受击层', () => {
  it('hitFx 有:sg-seat__hit 受击层 + --sg-hit-power 变量(AC-2)', () => {
    const html = render({ seq: 1, amount: 3 });
    expect(html).toContain('sg-seat__hit');
    expect(html).toContain('--sg-hit-power:3');
  });

  it('hitFx 无:零受击层渲染(常态零成本)', () => {
    const html = render(null);
    expect(html).not.toContain('sg-seat__hit');
  });

  it('新指令:style 变量反映新 amount(seq 变化时 React 以 key 重挂重播动画——key 不进 DOM,重播面由实现注释钉,此处钉变量正确性)', () => {
    const html = render({ seq: 7, amount: 2 });
    expect(html).toContain('--sg-hit-power:2');
    expect(html).toContain('sg-seat__hit');
  });

  it('aria-hidden 纯装饰(信息权威=HP 数字+日志,F009 原则)', () => {
    const html = render({ seq: 1, amount: 1 });
    expect(html).toContain('aria-hidden="true"');
  });
});
