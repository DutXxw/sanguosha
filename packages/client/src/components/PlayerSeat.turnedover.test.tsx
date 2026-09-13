import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';

/**
 * F036 批4a:翻面(背面朝上)徽标渲染契约(renderToString,零 jsdom——项目测试文化,
 * PlayerSeat.badge.test.tsx 同范式)。钉三面:①翻面者渲染徽标;②未翻面/缺省不渲染
 * (向后兼容,旧 server 载荷零污染);③死亡者不渲染(死亡=武将牌重置,翻面随死亡解除,
 * engine killPlayer 已复位——前端防御钉)。CSS 本体在 game.css(sg-seat__badge--turnedover)。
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

describe('F036 批4a:PlayerSeat 翻面徽标', () => {
  it('背面朝上者:sg-seat__badge--turnedover 徽标渲染', () => {
    const html = render({ isTurnedOver: true });
    expect(html).toContain('sg-seat__badge--turnedover');
    expect(html).toContain('背面朝上');
  });

  it('未翻面/缺省 undefined:不渲染(旧载荷向后兼容)', () => {
    expect(render({ isTurnedOver: false })).not.toContain('sg-seat__badge--turnedover');
    expect(render({})).not.toContain('sg-seat__badge--turnedover');
  });

  it('死亡者不渲染(死亡=武将牌重置,翻面已随死亡解除——防御钉)', () => {
    const html = render({ isTurnedOver: true, isDead: true });
    expect(html).not.toContain('sg-seat__badge--turnedover');
  });
});
