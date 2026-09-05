import { describe, it, expect, vi, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';

/**
 * 体验优化⑨:GameBoard 环形排布渲染契约(renderToString,零 jsdom——项目测试文化)。
 * 钉三面:①环形/平铺容器分支;②槽位 grid-area 真落到座位 style(接线 typo 防线——
 * 命名区域对不上时 CSS 静默 auto-placement,单席位叠一列,非测试可察觉);
 * ③self 座位语义类 sg-seat--self(操作位加宽挂点)。CSS 本体在 game.css,呈现面不在此测。
 */

const twoPlayerState = {
  players: [
    { id: 'p0', name: 'AI', heroId: 'caocao', faction: 'wei', hp: 4, maxHp: 4, hand: [], handCount: 0, equip: [], judgeCards: [], isCurrentPlayer: false },
    { id: 'p1', name: '我', heroId: 'liubei', faction: 'shu', hp: 4, maxHp: 4, hand: [], handCount: 0, equip: [], judgeCards: [], isCurrentPlayer: true },
  ],
  phase: 'draw',
  currentPlayerId: 'p1',
  myPlayerId: 'p1' as string | null,
  promptQueue: [],
  selectedCardId: null,
  selectedPlayerIds: [] as string[],
  materialCardIds: [] as string[],
  skillCostCardIds: [] as string[],
};

vi.mock('../gameStore', () => ({
  useGameStore: (selector: (s: typeof twoPlayerState) => unknown) => selector(twoPlayerState),
  maskOpponentHand: (players: typeof twoPlayerState.players) => players,
}));

vi.mock('../socketClient', () => ({}));

import { GameBoard } from './GameBoard';

describe('体验优化⑨:GameBoard 环形排布渲染契约', () => {
  it('2P(1v1/KOF):环形容器 + 对手 grid-area:topcenter(上下对面) + self 语义类', () => {
    const html = renderToString(<GameBoard />);
    expect(html).toContain('sg-board__ring');
    expect(html).toContain('grid-area:topcenter'); // 对手正上方
    expect(html).toContain('grid-area:self'); // self 底部操作位
    expect(html).toContain('sg-seat--self');
    expect(html).not.toContain('sg-board__grid'); // 分支互斥
  });

  it('回落面:myPlayerId 缺失 → 旧平铺网格,零 grid-area 内联(观战/未定位不猜布局)', () => {
    twoPlayerState.myPlayerId = null;
    try {
      const html = renderToString(<GameBoard />);
      expect(html).toContain('sg-board__grid');
      expect(html).not.toContain('grid-area:');
      expect(html).not.toContain('sg-board__ring');
    } finally {
      twoPlayerState.myPlayerId = 'p1'; // 还原,防用例间串扰
    }
  });
});
