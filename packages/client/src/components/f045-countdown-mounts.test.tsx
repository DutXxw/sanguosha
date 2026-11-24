import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GuanxingPanel } from './GuanxingPanel';
import { ChooseCardPanel } from './ChooseCardPanel';

/**
 * F045 红相:挂点三处 mount 层钉(spec §4 挂点行 + 管家红相补钉①)。
 *
 * B2 定案:窗型→bar 所有者单源矩阵,三挂点各自 `countdownBarSite(prompt)===本站点`
 * 才渲染——恰一条 bar 结构性保证。本文件把矩阵契约落到 mount 层(带 remainingMs 的
 * prompt → bar 在场;无 remainingMs → 零 bar,B4 gate 在组件挂点侧同样生效)。
 *
 * 管家钉①:GameBoard strip 直钉——默认条是 7/9 窗型的 bar 所有者,store-mock
 * renderToString(GameBoard.ring.test.tsx 同款)补 mount 层直钉(spec §4 原文只写
 * 「矩阵钉+strip 条件承接」,缺 GameBoard 挂点覆盖)。
 */

const guanxingPrompt = (overrides: Record<string, unknown>) =>
  ({
    type: 'viewTopRearrange',
    message: '观星',
    count: 2,
    cards: [
      { id: 'c1', name: '杀', suit: 'spade', number: 7 },
      { id: 'c2', name: '闪', suit: 'heart', number: 3 },
    ],
    ...overrides,
  }) as never;

describe('F045:GuanxingPanel 挂点(viewTopRearrange 归 guanxing 位)', () => {
  it('带 remainingMs 的观星窗 → bar 在场', () => {
    const html = renderToString(
      <GuanxingPanel
        prompt={guanxingPrompt({ remainingMs: 30000 })}
        onSubmit={() => {}}
        onSkip={() => {}}
      />,
    );
    expect(html).toContain('sg-countdown');
  });

  it('无 remainingMs(裸 emit 形状)→ 零 bar(B4 gate)', () => {
    const html = renderToString(
      <GuanxingPanel
        prompt={guanxingPrompt({ timeout: 30 })}
        onSubmit={() => {}}
        onSkip={() => {}}
      />,
    );
    expect(html).not.toContain('sg-countdown');
  });
});

describe('F045:ChooseCardPanel 挂点(chooseFromRevealed/chooseFromZone 归 choose-card 位)', () => {
  const prompt = (overrides: Record<string, unknown>) =>
    ({
      type: 'chooseFromRevealed',
      message: '五谷丰登:选择一张获得的牌',
      cards: [{ id: 'c1', name: '杀', suit: 'club', number: 5 }],
      ...overrides,
    }) as never;

  it('带 remainingMs → bar 在场', () => {
    const html = renderToString(
      <ChooseCardPanel prompt={prompt({ remainingMs: 15000 })} onChoose={() => {}} />,
    );
    expect(html).toContain('sg-countdown');
  });

  it('无 remainingMs → 零 bar(B4 gate)', () => {
    const html = renderToString(
      <ChooseCardPanel prompt={prompt({ timeout: 30 })} onChoose={() => {}} />,
    );
    expect(html).not.toContain('sg-countdown');
  });
});

/* GameBoard strip 直钉(管家钉①):store-mock 状态须先于 vi.mock 工厂引用声明
 * (vite-node 按源序执行,ring test 同款形状——工厂闭包读模块顶层 state)。 */
const boardState = {
  players: [
    { id: 'p0', name: 'AI', heroId: 'caocao', faction: 'wei', hp: 4, maxHp: 4, hand: [], handCount: 0, equip: [], judgeCards: [], isCurrentPlayer: false },
    { id: 'p1', name: '我', heroId: 'liubei', faction: 'shu', hp: 4, maxHp: 4, hand: [], handCount: 0, equip: [], judgeCards: [], isCurrentPlayer: true },
  ],
  phase: 'play',
  currentPlayerId: 'p1',
  myPlayerId: 'p1' as string | null,
  promptQueue: [] as unknown[],
  selectedCardId: null,
  selectedPlayerIds: [] as string[],
  materialCardIds: [] as string[],
  skillCostCardIds: [] as string[],
};

vi.mock('../gameStore', () => ({
  useGameStore: (selector: (s: typeof boardState) => unknown) => selector(boardState),
  maskOpponentHand: (players: typeof boardState.players) => players,
}));

vi.mock('../socketClient', () => ({}));

import { GameBoard } from './GameBoard';

describe('F045:GameBoard strip 直钉(管家钉①——默认条 7/9 窗型 mount 层覆盖)', () => {
  it('respondCard 窗(默认条所有者窗型)带 remainingMs → sg-prompt 条内 bar 在场', () => {
    boardState.promptQueue = [{ type: 'respondCard', message: '请打出 杀', remainingMs: 30000 }];
    const html = renderToString(<GameBoard />);
    expect(html).toContain('sg-prompt'); // 默认条在
    expect(html).toContain('sg-countdown'); // bar 随条在
    boardState.promptQueue = [];
  });

  it('同型窗无 remainingMs(裸 emit 形状)→ 默认条在场但零 bar(B4 gate mount 层)', () => {
    boardState.promptQueue = [{ type: 'respondCard', message: '请打出 杀', timeout: 30 }];
    const html = renderToString(<GameBoard />);
    expect(html).toContain('sg-prompt');
    expect(html).not.toContain('sg-countdown');
    boardState.promptQueue = [];
  });

  it('观星型窗(归属 guanxing 位)→ GameBoard 默认条不渲染(单源矩阵,双条防线)', () => {
    boardState.promptQueue = [guanxingPrompt({ remainingMs: 30000 })];
    const html = renderToString(<GameBoard />);
    expect(html).not.toContain('sg-prompt'); // 专用窗型默认条让位
    expect(html).not.toContain('sg-countdown'); // strip 位不挂 guanxing 窗
    boardState.promptQueue = [];
  });
});
