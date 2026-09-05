import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { PlayerConfig } from '../src/core/types.js';

/**
 * F015:身份局阵亡亮身份——engine 侧 dieAfter 载荷附 identity(红先绿后)。
 * spec: docs/features/F015-identity-reveal-on-death.md §What-1。
 * 主张:killPlayer 为唯一死亡出口(L702 isDead 唯一设置点),dieAfter 载荷附真实
 * identity=官方唯一合法泄漏点(阵亡即亮身份牌);双通道 game:playerDied 原样透传
 * 零接线;KOF/1v1 换将阵亡同样附载(数据完整性),呈现门禁在 client 层(AC-5)。
 */

const stub = (game: Game) =>
  game.setResponseProvider({
    askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
  });

/** identity-5 五人局,座位序身份表:p0=lord p1=loyalist p2/p3=rebel p4=spy */
function identity5Game(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
    { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '反贼', heroId: 'guanyu', faction: 'wu' },
    { id: 'p3', name: '反贼', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '内奸', heroId: 'zhangfei', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  stub(game);
  game.start();
  return game;
}

/** kof 双人局(1v1 身份表:seat0=lord seat1=rebel),换将阵亡同走 dieAfter(F007) */
function kofGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '先手', heroId: 'liubei', faction: 'shu', lineup: ['liubei', 'caocao', 'sunquan'] },
    { id: 'p1', name: '后手', heroId: 'guanyu', faction: 'wei', lineup: ['guanyu', 'zhangfei', 'zhaoyun'] },
  ];
  const game = new Game({ players, mode: 'kof' });
  stub(game);
  game.start();
  return game;
}

describe('F015:dieAfter 载荷附 identity', () => {
  it('AC-1:identity-5 反贼阵亡 → dieAfter 载荷含真实 identity', () => {
    const game = identity5Game();
    const events: Array<Record<string, unknown>> = [];
    game.getEventBus().on('dieAfter', (e) => events.push(e.data));
    game.killPlayer('p2', 'p0');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ player: 'p2', killer: 'p0', identity: 'rebel' });
    expect(game.getStatus()).toBe('running'); // 反贼未灭尽,局未终
  });

  it('AC-1:各身份均附真实值(loyalist/spy/rebel/lord 全面),lord 无 killer 字段值 undefined', () => {
    const game = identity5Game();
    const events: Array<Record<string, unknown>> = [];
    game.getEventBus().on('dieAfter', (e) => events.push(e.data));
    // 击杀顺序避开终局:loyalist→spy→rebel→lord(主公死=终局,压轴)
    game.killPlayer('p1', 'p4');
    game.killPlayer('p4', 'p0');
    game.killPlayer('p3', 'p0');
    game.killPlayer('p0');
    expect(events.map((e) => e.identity)).toEqual(['loyalist', 'spy', 'rebel', 'lord']);
    expect(events[3].killer).toBeUndefined();
  });

  it('AC-5 数据完整性面:kof 换将阵亡同附 identity(呈现门禁在 client 层)', () => {
    const game = kofGame();
    const events: Array<Record<string, unknown>> = [];
    game.getEventBus().on('dieAfter', (e) => events.push(e.data));
    game.killPlayer('p1', 'p0'); // 换将阵亡(非玩家出局)
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ player: 'p1', killer: 'p0', identity: 'rebel' });
    expect(game.getStatus()).toBe('running'); // lineup 未耗尽,换将续局
    expect(game.getPlayer('p1')!.isDead).toBe(false); // F007 换将复活语义不因附载漂移
  });
});
