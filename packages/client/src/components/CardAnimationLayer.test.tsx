import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';

/**
 * F009 批1:出牌动画层渲染契约(renderToString,零 jsdom——项目测试文化)。
 * 钉五面:①空闲零 DOM 足迹(不占布局不挡交互);②指令呈现=容器类+牌名 data 属性
 * +出牌者武将名 registry 单源(resolvePlayerLabel);③装饰层无障碍语义
 * aria-hidden(信息走日志面,读屏不播报);④C1 起点偏移经 CSS 自定义属性透传
 * (拼写错会静默回落 var 默认值——契约钉属性名);⑤座位根节点 data-player-id
 * (getBoundingClientRect 选择子的挂点前提,OQ1 定案)。
 * CSS 本体在 screens.css,呈现面不在此测(⑨ 同款分工)。
 */
import { CardAnimationLayer } from './CardAnimationLayer';
import { emptyCardAnimState, enqueueCardUsed } from '../cardAnimation';
import { PlayerSeat } from './PlayerSeat';

const players = [
  { id: 'p0', heroId: 'caocao' },
  { id: 'p1', heroId: 'liubei' },
];

const seatPlayer = {
  id: 'p0',
  name: 'AI',
  heroId: 'caocao',
  faction: 'wei',
  hp: 4,
  maxHp: 4,
  hand: [],
  handCount: 0,
  equip: [],
  judgeCards: [],
  isCurrentPlayer: false,
};

describe('F009 批1:CardAnimationLayer 渲染契约', () => {
  it('空闲态渲染 null(零 DOM 足迹)', () => {
    const html = renderToString(<CardAnimationLayer anim={emptyCardAnimState()} players={players} />);
    expect(html).not.toContain('sg-card-anim');
  });

  it('播放态:容器+牌名 data 属性+出牌者武将名(registry 单源 caocao→曹操)', () => {
    const anim = enqueueCardUsed(emptyCardAnimState(), { source: 'p0', cardName: '杀' });
    const html = renderToString(<CardAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('sg-card-anim');
    expect(html).toContain('data-card-name=');
    expect(html).toContain('曹操');
    expect(html).toContain('aria-hidden'); // 装饰层语义:读屏不播报,信息不丢(日志面同源)
  });

  it('未知玩家回退原始 id(resolvePlayerLabel 降级语义,不抛)', () => {
    const anim = enqueueCardUsed(emptyCardAnimState(), { source: 'ghost', cardName: '桃' });
    const html = renderToString(<CardAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('ghost');
  });

  it('C1 起点偏移经 CSS 自定义属性透传(钉属性名);无 origin 不输出(就地淡入)', () => {
    const anim = enqueueCardUsed(emptyCardAnimState(), { source: 'p0', cardName: '杀' });
    const withOrigin = renderToString(
      <CardAnimationLayer anim={anim} players={players} origin={{ dx: -320, dy: 140 }} />,
    );
    expect(withOrigin).toContain('--sg-anim-from-x');
    expect(withOrigin).toContain('-320px');
    expect(withOrigin).toContain('--sg-anim-from-y');
    const noOrigin = renderToString(<CardAnimationLayer anim={anim} players={players} />);
    expect(noOrigin).not.toContain('--sg-anim-from-x');
  });

  it('C1 锚点前提:座位根节点携带 data-player-id(getBoundingClientRect 选择子挂点)', () => {
    const html = renderToString(<PlayerSeat player={seatPlayer} isSelf={false} />);
    expect(html).toContain('data-player-id="p0"');
  });
});
