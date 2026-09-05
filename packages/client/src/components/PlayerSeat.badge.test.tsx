import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';

/**
 * F015:阵亡亮身份徽标渲染契约(renderToString,零 jsdom——项目测试文化)。
 * 钉四面:①身份局死亡者亮徽标(身份词,ID means identity 门禁开);
 * ②AC-5 mode 门禁(KOF/1v1 showIdentityLabels=false 死亡者亦不呈现);
 * ③存活者无徽标(即便 identity 字段带真实值——isDead 双条件);
 * ④防作弊防御面(identity=unknown/缺失不渲染裸值——在线投影未放开位兜底)。
 * CSS 本体在 game.css(sg-seat__badge--identity),呈现样式不在此测。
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

const render = (playerOver: Record<string, unknown>, showIdentityLabels = true): string =>
  renderToString(
    <PlayerSeat
      player={{ ...BASE, ...playerOver } as never}
      isSelf={false}
      showIdentityLabels={showIdentityLabels}
    />,
  );

describe('F015:PlayerSeat 阵亡亮身份徽标', () => {
  it('身份局死亡者:sg-seat__badge--identity 徽标 + 身份词渲染', () => {
    const html = render({ isDead: true, identity: 'rebel' });
    expect(html).toContain('sg-seat__badge--identity');
    expect(html).toContain('反贼');
  });

  it('四身份词齐:lord/loyalist/spy 真实值各现其词', () => {
    expect(render({ isDead: true, identity: 'lord' })).toContain('主公');
    expect(render({ isDead: true, identity: 'loyalist' })).toContain('忠臣');
    expect(render({ isDead: true, identity: 'spy' })).toContain('内奸');
  });

  it('AC-5 门禁:showIdentityLabels=false(KOF/1v1) 死亡者不呈现身份', () => {
    const html = render({ isDead: true, identity: 'rebel' }, false);
    expect(html).not.toContain('sg-seat__badge--identity');
    expect(html).not.toContain('反贼');
  });

  it('存活者无徽标(即便 identity 带真实值——isDead 事实双条件)', () => {
    const html = render({ isDead: false, identity: 'rebel' });
    expect(html).not.toContain('sg-seat__badge--identity');
  });

  it('防作弊防御:identity=unknown / 缺失(旧 server 兼容面)不渲染裸值', () => {
    expect(render({ isDead: true, identity: 'unknown' })).not.toContain('sg-seat__badge--identity');
    expect(render({ isDead: true })).not.toContain('sg-seat__badge--identity');
  });
});
