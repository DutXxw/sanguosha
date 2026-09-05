import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { GameEvent } from '../src/events/EventBus.js';

/** F017 调试模式批1(spec §AC-1/2/3):指定发牌 / 调血量 / debugAction 事件流 */
function makeGame(): Game {
  return new Game({
    players: [
      { id: 'p1', name: '玩家1', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '玩家2', heroId: 'caocao', faction: 'wei' },
    ],
    mode: '1v1',
  });
}

function collectDebugEvents(game: Game): GameEvent[] {
  const events: GameEvent[] = [];
  game.getEventBus().on('debugAction', (ev) => events.push(ev));
  return events;
}

describe('F017 debugDealTop 指定发牌(AC-1)', () => {
  it('drawPile 牌源:cardIds 顺序压顶,后续 drawCards 依次摸到(单点管线复用)', () => {
    const game = makeGame();
    const pile = game.getState().cardPile;
    // 取公开摸牌堆里前两张(牌源=drawPile),断言按序摸到
    const [a, b] = [pile[0].id, pile[1].id];

    const result = game.debugDealTop([a, b]);
    expect(result).toEqual({ ok: [a, b], missing: [] });

    const drawn = game.drawCards('p1', 2);
    expect(drawn.map((c) => c.id)).toEqual([a, b]);
  });

  it('discardPile 牌源:弃牌堆中的牌可压顶;missing 牌如实返回零副作用', () => {
    const game = makeGame();

    // 走合法引擎路径制造弃牌堆牌源:摸 1 → 弃 1
    const [drawn] = game.drawCards('p1', 1);
    game.discardCards('p1', [drawn.id]);
    expect(game.getState().discardPile.some((c) => c.id === drawn.id)).toBe(true);

    const result = game.debugDealTop([drawn.id, 'nonexistent_card']);
    expect(result.ok).toEqual([drawn.id]);
    expect(result.missing).toEqual(['nonexistent_card']);

    const redrawn = game.drawCards('p2', 1);
    expect(redrawn.map((c) => c.id)).toEqual([drawn.id]);
  });

  it('开局发牌走同一管线——dealTop 后 start() 首轮发牌吃到指定牌', () => {
    const game = makeGame();
    const pile = game.getState().cardPile;
    const [a, b] = [pile[0].id, pile[1].id];

    game.debugDealTop([a, b]);
    // 发牌在 start() 同步段(core.test.ts 先例:不 await 即可断言)——
    // lord=players[0] 先发 4 张,前两张依序吃指定面
    void game.start();
    const hand = game.getPlayer('p1')!.hand.map((c) => c.id);
    expect(hand.slice(0, 2)).toEqual([a, b]);
  });
});

describe('F017 debugSetHp 调血量(AC-2)', () => {
  it('钳制 0..maxHp;不走伤害/回复事件链(无濒死无技能触发)', () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!;
    expect(p1.hp).toBe(p1.maxHp); // 初始满血

    const events: GameEvent[] = [];
    game.getEventBus().on('damageTaken', () => events.push({ type: 'damageTaken' } as GameEvent));
    game.getEventBus().on('dieAfter', () => events.push({ type: 'dieAfter' } as GameEvent));
    game.getEventBus().on('healAfter', () => events.push({ type: 'healAfter' } as GameEvent));

    expect(game.debugSetHp('p1', 1)).toBe(1);
    expect(game.getPlayer('p1')!.hp).toBe(1);

    // 钳制面:负数→0,超 maxHp→maxHp,小数→取整
    expect(game.debugSetHp('p1', -5)).toBe(0);
    expect(game.debugSetHp('p1', p1.maxHp + 99)).toBe(p1.maxHp);
    expect(game.debugSetHp('p1', 2.7)).toBe(3);

    // 上帝干预语义:0 血不触发濒死链,全程零 damage/heal/die 事件
    expect(events).toHaveLength(0);
    expect(game.getPlayer('p1')!.isDead).toBe(false);
  });

  it('玩家不存在返回 null', () => {
    const game = makeGame();
    expect(game.debugSetHp('ghost', 3)).toBeNull();
  });
});

describe('F017 debugAction 事件流(AC-3)', () => {
  it('两个 debug API 均落 debugAction(cmd/args/result 全量)', () => {
    const game = makeGame();
    const events = collectDebugEvents(game);
    const target = game.getState().cardPile[0].id;

    game.debugDealTop([target]);
    game.debugSetHp('p2', 1);

    expect(events).toHaveLength(2);
    expect(events[0].data.cmd).toBe('dealTop');
    expect(events[0].data.args).toEqual({ cardIds: [target] });
    expect(events[0].data.result).toEqual({ ok: [target], missing: [] });
    expect(events[1].data.cmd).toBe('setHp');
    expect(events[1].data.args).toEqual({ playerId: 'p2', hp: 1 });
    expect(events[1].data.result).toEqual({ applied: 1 });
  });
});
