import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';

/**
 * F040:阵亡武将牌面置灰(renderToString,零 jsdom——项目测试文化,
 * PlayerSeat.turnedover.test.tsx 同范式)。钉三面:
 * ①阵亡者渲染 sg-seat--dead 状态类(CSS 本体在 game.css:灰化锚
 *   .sg-seat__identity + header 外区块,.sg-seat__status 权威面结构性豁免);
 * ②存活/缺省 undefined 不渲染该类(旧载荷向后兼容,零渲染变化——AC-3);
 * ③阵亡者 F015 身份徽标仍渲染——灰化不吞信息权威面(AC-2 结构性:status
 *   块不在灰化范围,类与徽标共存即钉)。CSS 呈现本体不在 jsdom 测(无布局引擎)。
 */

const BASE = {
  id: 'p1',
  name: '对手',
  heroId: 'zhangfei',
  faction: 'wei',
  hp: 4,
  maxHp: 4,
  hand: [],
  handCount: 0,
  equip: [],
  judgeCards: [],
  isCurrentPlayer: false,
};

const render = (playerOver: Record<string, unknown>): string =>
  renderToString(
    <PlayerSeat player={{ ...BASE, ...playerOver } as never} isSelf={false} showIdentityLabels={true} />,
  );

describe('F040:PlayerSeat 阵亡置灰', () => {
  it('阵亡者:sg-seat--dead 状态类渲染', () => {
    const html = render({ isDead: true });
    expect(html).toContain('sg-seat--dead');
  });

  it('存活/缺省 undefined:不渲染该类(旧载荷向后兼容,零渲染变化)', () => {
    expect(render({ isDead: false })).not.toContain('sg-seat--dead');
    expect(render({})).not.toContain('sg-seat--dead');
  });

  it('阵亡者 F015 身份徽标仍渲染——灰化不吞信息权威面(AC-2 同框共存钉)', () => {
    const html = render({ isDead: true, identity: 'rebel' });
    expect(html).toContain('sg-seat--dead');
    expect(html).toContain('sg-seat__badge--identity');
  });
});
