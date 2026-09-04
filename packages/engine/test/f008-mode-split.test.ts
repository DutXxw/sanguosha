import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { PlayerConfig } from '../src/core/types.js';

/**
 * F008 批1:mode 语义重整——engine 面矩阵(红先绿后)。
 * spec: docs/features/F008-mode-split-kof.md §二 mode 语义矩阵。
 * 核心主张:'kof' 与 '1v1' 同待遇(1v1 身份表/主公不加血/两方胜负共用判定);
 * 轮换行为由 lineup 驱动(isRotationActive mode 无关),身份系不受扰。
 * F007 轮换核本体见 f007-rotation.test.ts;server 接线面见 server/src/f008-mode-split.test.ts。
 */

const P0_LINEUP = ['liubei', 'caocao', 'sunquan'];
const P1_LINEUP = ['guanyu', 'zhangfei', 'zhaoyun'];

function kofGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '先手', heroId: P0_LINEUP[0], faction: 'shu', lineup: P0_LINEUP },
    { id: 'p1', name: '后手', heroId: P1_LINEUP[0], faction: 'wei', lineup: P1_LINEUP },
  ];
  const game = new Game({ players, mode: 'kof' });
  // 确定性桩:不出桃(濒死必死)、不出无懈(判定必过)——f007-rotation 同范式
  game.setResponseProvider({
    askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
  });
  game.start();
  return game;
}

describe('F008 批1:engine mode 矩阵', () => {
  it("'kof' 同待遇 '1v1':1v1 身份表(主公/反贼)+ 主公不加血", () => {
    const game = kofGame();
    expect(game.getPlayer('p0')!.identity).toBe('lord');
    expect(game.getPlayer('p1')!.identity).toBe('rebel');
    // liubei maxHp=4——identity-5 主公会 +1;kof 与 1v1 同待遇不加血
    expect(game.getPlayer('p0')!.maxHp).toBe(4);
    expect(game.getPlayer('p0')!.hp).toBe(4);
  });

  it("'kof' 轮换激活(先手-1)+ 3灭才终局(lineup 耗尽 endGame,复活保 isDead=false)", () => {
    const game = kofGame();
    expect(game.getPlayer('p0')!.hand.length).toBe(5); // 4起始+2-1(先手-1,轮换激活)
    game.killPlayer('p1');
    expect(game.getStatus()).toBe('running');
    expect(game.getPlayer('p1')!.isDead).toBe(false);
    expect(game.getPlayer('p1')!.heroId).toBe('zhangfei');
    game.killPlayer('p1');
    expect(game.getStatus()).toBe('running');
    expect(game.getPlayer('p1')!.heroId).toBe('zhaoyun');
    game.killPlayer('p1'); // lineup 耗尽
    expect(game.getStatus()).toBe('finished');
    expect(game.getPlayer('p1')!.isDead).toBe(true);
    expect(game.getWinner()).toBe('lord'); // rebel(p1) 三灭 → lord(p0) 胜
  });

  it('身份系不受扰:identity-5 主公仍 +1 血(守卫)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '反贼', heroId: 'guanyu', faction: 'wu' },
      { id: 'p3', name: '反贼', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '内奸', heroId: 'zhangfei', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.setResponseProvider({
      askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
    });
    game.start();
    expect(game.getPlayer('p0')!.maxHp).toBe(5); // 4+1,身份系不随拆分漂移
  });
});
