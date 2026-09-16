import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PlayerSeat } from './PlayerSeat';
import {
  IdentityAnnotationMenu,
  IDENTITY_ANNO_OPTIONS,
  shouldShowAnnoEntry,
} from './identityAnnotation';

/**
 * F041:身份标注(renderToString,零 jsdom——项目测试文化,PlayerSeat.badge 同范式)。
 * 钉六面:
 * ①入口门纯函数 shouldShowAnnoEntry 四轴(身份局门禁/非自己/存活/真身不可见);
 * ②标注徽标呈现(猜·前缀,虚线样式类与官方实线徽标可区分——AC-1)+入口按钮;
 * ③真身替代(阵亡后官方 F015 徽标呈现、标注徽标不再渲染——AC-2 真身优先);
 * ④入口渲染门禁(KOF/自己/阵亡不渲染——AC-3 模式面);
 * ⑤菜单四面身份+清除+当前值高亮;
 * ⑥缺省零渲染(向后兼容,旧载荷/无回调零污染——F036 防御口径)。
 * stopPropagation 隔离座位 onClick(AC-4)为 DOM 事件面,jsdom 不可测——
 * 结构钉(入口独立元素)+代码审+operator 目验承担。
 */

const BASE = {
  id: 'p2',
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

const render = (
  playerOver: Record<string, unknown>,
  seatOver: Record<string, unknown> = {},
): string =>
  renderToString(
    <PlayerSeat
      player={{ ...BASE, ...playerOver } as never}
      isSelf={false}
      showIdentityLabels={true}
      annotation="反贼"
      onAnnotate={() => {}}
      {...seatOver}
    />,
  );

describe('F041:shouldShowAnnoEntry 入口门纯函数', () => {
  const p = (over: Record<string, unknown>) => ({
    isSelf: false,
    ...over,
  });

  it('身份局×存活他人×身份未真身可见 → true', () => {
    expect(shouldShowAnnoEntry(p({}), true)).toBe(true);
    expect(shouldShowAnnoEntry(p({ identity: 'unknown' }), true)).toBe(true);
  });

  it('非身份局(1v1/KOF 门禁关) → false', () => {
    expect(shouldShowAnnoEntry(p({}), false)).toBe(false);
    expect(shouldShowAnnoEntry(p({}), undefined)).toBe(false);
  });

  it('自己座位 / 阵亡者 → false', () => {
    expect(shouldShowAnnoEntry(p({ isSelf: true }), true)).toBe(false);
    expect(shouldShowAnnoEntry(p({ isDead: true, identity: 'rebel' }), true)).toBe(false);
  });

  it('存活主公(真身权威可见,蒙版三放行位) → false', () => {
    expect(shouldShowAnnoEntry(p({ identity: 'lord' }), true)).toBe(false);
  });
});

describe('F041:PlayerSeat 标注渲染', () => {
  it('标注者(存活):猜·X 徽标 + 标注入口按钮渲染', () => {
    const html = render({});
    expect(html).toContain('sg-seat__badge--anno');
    // 注:renderToString 在相邻文本节点间插 <!-- --> (HP 行同款 artifact),
    // 故前缀与标注值分段断言
    expect(html).toContain('猜·');
    expect(html).toContain('反贼');
    expect(html).toContain('sg-seat__anno-btn');
  });

  it('真身替代:阵亡后官方 F015 徽标呈现、标注徽标不再渲染(真身优先)', () => {
    const html = render({ isDead: true, identity: 'rebel' });
    expect(html).toContain('sg-seat__badge--identity');
    expect(html).not.toContain('sg-seat__badge--anno');
  });

  it('入口渲染门禁:KOF 门禁关/自己座位/阵亡者 不渲染入口', () => {
    expect(render({}, { showIdentityLabels: false })).not.toContain('sg-seat__anno-btn');
    expect(render({}, { isSelf: true })).not.toContain('sg-seat__anno-btn');
    expect(render({ isDead: true, identity: 'rebel' })).not.toContain('sg-seat__anno-btn');
  });

  it('缺省零渲染:无标注无回调 → 零 anno 族类(向后兼容)', () => {
    const html = renderToString(
      <PlayerSeat player={{ ...BASE } as never} isSelf={false} showIdentityLabels={true} />,
    );
    expect(html).not.toContain('sg-seat__badge--anno');
    expect(html).not.toContain('sg-seat__anno-btn');
  });
});

describe('F041:IdentityAnnotationMenu', () => {
  it('渲染四身份+清除,当前值高亮 active', () => {
    const html = renderToString(<IdentityAnnotationMenu value="反贼" onSelect={() => {}} />);
    for (const label of IDENTITY_ANNO_OPTIONS) {
      expect(html).toContain(label);
    }
    expect(html).toContain('清除');
    expect(html).toContain('sg-seat__anno-opt--active');
    expect((html.match(/sg-seat__anno-opt/g) ?? []).length).toBeGreaterThanOrEqual(
      IDENTITY_ANNO_OPTIONS.length + 1,
    );
  });
});
