import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';

/**
 * F032 批1(002428):技能目标 eligible 高亮渲染契约(renderToString,零 jsdom)。
 * 钉三面:①eligible 座位渲染 sg-seat--eligible 类(amber 呼吸光,
 * 区别于 selected 绿色 targeted);②未 eligible 座位零类;
 * ③eligible 与 targeted 并存时 targeted 优先类仍可辨(eligible 类不吞点击选中态)。
 * eligible 集合推导纯函数=isPlayerEligibleForTargetSpec(skillTargeting.test.ts)。
 */

const BASE = {
  id: 'p1',
  name: '对手',
  heroId: 'zhangfei',
  faction: 'wei',
  hp: 3,
  maxHp: 4,
  hand: [],
  handCount: 0,
  equip: [],
  judgeCards: [],
  isCurrentPlayer: false,
};

const render = (props: { eligible?: boolean; targeted?: boolean }): string =>
  renderToString(
    <PlayerSeat
      player={{ ...BASE } as never}
      isSelf={false}
      eligible={props.eligible}
      targeted={props.targeted}
    />,
  );

describe('F032:PlayerSeat 目标 eligible 高亮', () => {
  it('eligible 座位:sg-seat--eligible 类渲染', () => {
    expect(render({ eligible: true })).toContain('sg-seat--eligible');
  });

  it('未 eligible 座位:零 eligible 类', () => {
    expect(render({})).not.toContain('sg-seat--eligible');
    expect(render({ eligible: false })).not.toContain('sg-seat--eligible');
  });

  it('eligible+targeted 并存:两态类共存(targeted 选中态不被吞)', () => {
    const html = render({ eligible: true, targeted: true });
    expect(html).toContain('sg-seat--eligible');
    expect(html).toContain('sg-seat--targeted');
  });
});
