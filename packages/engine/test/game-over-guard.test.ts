/**
 * operator 实测(2026-09-05 02:03,BACKLOG):「胜利后仍停留在游戏中,而且还能继续出牌」。
 * 终局动作守卫——引擎单点权威:status='finished' 后 useCard 一律拒绝
 * (对齐 playerDiscard 既有 `status !== 'running'` 门禁,V2-A 协议层不可信原则)。
 * client 胜利面板/输入禁用是体验面,本守卫是权威面——面板遮挡可绕过,引擎不可。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { PlayerConfig } from '../src/core/types.js';
import type { Card } from '../src/core/Card.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, type, suit, number } as Card;
}

function twoPlayerFinishedGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  game.killPlayer('p1'); // 1v1 面最短终局路径:反贼灭 → lord 胜
  expect(game.getStatus()).toBe('finished');
  expect(game.getWinner()).toBe('lord');
  return game;
}

describe('终局动作守卫(operator 实测:胜利后还能继续出牌)', () => {
  it('终局后 useCard 拒绝:success=false+手牌不动+零 cardUsed 事件(红:旧码无守卫可出)', async () => {
    const game = twoPlayerFinishedGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand.length = 0;
    p0.hand.push(makeCard('gog_tao', '桃', 'basic', 'heart', 3));
    // 造伤:让用桃在 canUseCard 层面合法(hp<maxHp),终局守卫成为唯一拒绝点——
    // 不造伤的话旧码也拒(假绿,第一版踩过)
    p0.hp = Math.max(1, p0.hp - 1);

    const used: unknown[] = [];
    game.getEventBus().on('cardUsed', (e) => used.push(e));

    const res = await game.useCard('p0', 'gog_tao', []);
    expect(res.success).toBe(false);
    expect(p0.hand.some((c) => c.id === 'gog_tao')).toBe(true); // 牌不离手
    expect(used).toHaveLength(0); // 零出牌事件
  });

  it('终局前同款出牌仍正常(守卫不误伤正常流)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    const p0 = game.getPlayer('p0')!;
    p0.hand.length = 0;
    p0.hand.push(makeCard('gog_tao2', '桃', 'basic', 'heart', 3));
    // 受伤才有合法用桃面(canUseCard 门禁),制造 1 点伤再出桃
    p0.hp = Math.max(1, p0.hp - 1);
    const res = await game.useCard('p0', 'gog_tao2', []);
    expect(res.success).toBe(true);
  });
});
