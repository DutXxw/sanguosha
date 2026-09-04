import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { Card, Player, PlayerConfig } from '../src/core/types.js';

/**
 * F007:1v1 三武将轮换制——engine 轮换核(批 1)
 * spec: docs/features/F007-1v1-rotation.md(2026-09-04 review 修单终版,OQ2 已按
 * 官方三-4 反转:己方回合阵亡→换将后回合终止直接进对方回合/对方回合阵亡→回合续)
 * 官方口径:爱奇艺三国杀OL规则页逐字(claim ledger #1-#7)
 * 红测试清单(spec §六 批 1):三阵全流程/三区清空/摸4/先手-1/3灭终局/
 * 自炸换将回合终止直接进对方回合/对方回合阵亡换将回合续
 */

function makeCard(
  id: string,
  name: string,
  type: 'basic' | 'trick' | 'equip',
  subType?: string,
  suit: 'spade' | 'heart' | 'club' | 'diamond' = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType } as any;
}

// 座位0=lord=先手(review 批 1 微决策裁定:先手=座位序第 1 位,v1)
const P0_LINEUP = ['liubei', 'caocao', 'sunquan'];
const P1_LINEUP = ['guanyu', 'zhangfei', 'zhaoyun'];

function rotationGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '先手', heroId: P0_LINEUP[0], faction: 'shu', lineup: P0_LINEUP },
    { id: 'p1', name: '后手', heroId: P1_LINEUP[0], faction: 'wei', lineup: P1_LINEUP },
  ];
  const game = new Game({ players, mode: '1v1' });
  // 确定性桩:不出桃(濒死必死)、不出无懈(判定必过)——引擎确定性基线(bingliang 同范式)
  game.setResponseProvider({
    askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
  });
  game.start();
  return game;
}

function pile(game: Game): { putBack(card: Card, onTop: boolean): void } {
  return (game as unknown as { cardPile: { putBack(card: Card, onTop: boolean): void } }).cardPile;
}

describe('F007 批1:engine 轮换核', () => {
  describe('构造与 lineup 状态', () => {
    it('lineup 有序保真:heroId=首发将,lineupIndex=0,体力=首发将 maxHp', () => {
      const game = rotationGame();
      const p0 = game.getPlayer('p0')!;
      expect(p0.lineup).toEqual(P0_LINEUP);
      expect(p0.lineupIndex).toBe(0);
      expect(p0.heroId).toBe('liubei');
      expect(p0.maxHp).toBe(4);
      expect(p0.hp).toBe(4);
      expect(p0.isDead).toBe(false);
    });

    it('先手平衡:首个回合摸牌-1(开局4张+摸1=5),后手满摸', () => {
      const game = rotationGame();
      expect(game.getPlayer('p0')!.hand.length).toBe(5); // 4起始+2-1(官方三-2)
      expect(game.getPlayer('p1')!.hand.length).toBe(4); // 4起始
    });
  });

  describe('阵亡处理与换将上场(官方三-3)', () => {
    it('阵亡→换将复活:heroId 推进/体力补满/isDead 复位/摸4/事件载荷', () => {
      const game = rotationGame();
      const events: Record<string, unknown>[] = [];
      game.getEventBus().on('heroReplaced', (e) => events.push({ ...e.data }));

      game.killPlayer('p1');
      const p1 = game.getPlayer('p1')!;
      expect(p1.isDead).toBe(false);
      expect(p1.heroId).toBe('zhangfei');
      expect(p1.lineupIndex).toBe(1);
      expect(p1.hp).toBe(4);
      expect(p1.maxHp).toBe(4);
      expect(p1.hand.length).toBe(4); // 旧将手牌已弃,摸4=新将全部手牌
      expect(game.getStatus()).toBe('running');
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        playerId: 'p1',
        prevHeroId: 'guanyu',
        newHeroId: 'zhangfei',
        remaining: 1,
      });
    });

    it('阵亡处理:三区(手牌/装备/判定)全部弃置入堆,新将三区干净', () => {
      const game = rotationGame();
      const p1 = game.getPlayer('p1')!;
      p1.hand = [makeCard('h1', '杀', 'basic')];
      p1.equipment.weapon = makeCard('eq1', '诸葛连弩', 'equip', 'weapon');
      p1.judgeCards = [makeCard('j1', '乐不思蜀', 'trick', 'delay')];
      const discardBefore = game.getDiscardPile().length;

      game.killPlayer('p1');

      const p1b = game.getPlayer('p1')!;
      expect(p1b.equipment).toEqual({});
      expect(p1b.judgeCards).toEqual([]);
      expect(p1b.hand.length).toBe(4);
      const discardedIds = game
        .getDiscardPile()
        .slice(discardBefore)
        .map((c) => c.id);
      expect(discardedIds).toContain('h1');
      expect(discardedIds).toContain('eq1');
      expect(discardedIds).toContain('j1');
    });
  });

  describe('胜负重定义(3 将全灭才 endGame)', () => {
    it('三阵全流程:两次换将不终局,第三次阵亡终局对方胜', () => {
      const game = rotationGame();
      game.killPlayer('p1');
      expect(game.getStatus()).toBe('running');
      expect(game.getPlayer('p1')!.heroId).toBe('zhangfei');
      game.killPlayer('p1');
      expect(game.getStatus()).toBe('running');
      expect(game.getPlayer('p1')!.heroId).toBe('zhaoyun');
      expect(game.getPlayer('p1')!.lineupIndex).toBe(2);
      game.killPlayer('p1'); // lineup 耗尽
      expect(game.getStatus()).toBe('finished');
      expect(game.getPlayer('p1')!.isDead).toBe(true);
      expect(game.getWinner()).toBe('lord'); // rebel(p1) 三灭 → lord(p0) 胜
    });
  });

  describe('回合流分支(官方三-4,OQ2 反转后口径)', () => {
    it('对方回合阵亡→换将后对方回合继续(三-4前半)', () => {
      const game = rotationGame();
      expect(game.getCurrentPlayer().id).toBe('p0'); // p0 先手回合中
      game.killPlayer('p1');
      expect(game.getCurrentPlayer().id).toBe('p0');
      expect(game.getState().currentTurnIndex).toBe(0);
      expect(game.getState().currentPhase).toBe('play');
      expect(game.isTurnTerminationPending()).toBe(false);
      expect(game.getStatus()).toBe('running');
    });

    it('己方回合自炸(闪电判定)→换将后当前回合终止直接进对方回合(三-4后半)', async () => {
      const game = rotationGame();
      // 判定必中:堆顶压♠5(♠2-9 命中面)
      pile(game).putBack(makeCard('judge-seed', '杀', 'basic', undefined, 'spade', 5), true);
      const p0 = game.getPlayer('p0')!;
      p0.hp = 2; // 闪电3伤必致死
      p0.judgeCards = [makeCard('lt1', '闪电', 'trick', 'delay')];
      // 真实流:回合装配判定环结算闪电(bingliang 直调 handleDelayedTricks 同范式,
      // 此处上探一层到 finishTurnSetup——回合终止消费点在装配层,必须真流覆盖)
      await (game as unknown as { finishTurnSetup(p: Player): Promise<void> }).finishTurnSetup(p0);

      const p0b = game.getPlayer('p0')!;
      expect(p0b.isDead).toBe(false);
      expect(p0b.heroId).toBe('caocao');
      expect(p0b.lineupIndex).toBe(1);
      expect(p0b.hp).toBe(4);
      expect(p0b.hand.length).toBe(4); // 摸4=全部补偿,不吃本回合剩余阶段
      expect(game.getState().currentTurnIndex).toBe(1); // 直接进对方回合
      expect(game.getState().currentPhase).toBe('play');
      expect(game.isTurnTerminationPending()).toBe(false); // 已被装配层消费
      expect(game.getStatus()).toBe('running');
    });

    it('己方回合阵亡(出牌阶段面)→换将信号置位待驱动层消费,回合移交即清不泄漏', () => {
      const game = rotationGame();
      game.killPlayer('p0'); // 当前回合角色自炸(如刚烈反噬),换将
      expect(game.getPlayer('p0')!.heroId).toBe('caocao');
      expect(game.isTurnTerminationPending()).toBe(true); // 信号待消费(batch 2/3 驱动层)
      game.nextTurn(); // 回合移交 → 信号清除(防跨回合泄漏误终止下一回合)
      expect(game.isTurnTerminationPending()).toBe(false);
      expect(game.getCurrentPlayer().id).toBe('p1');
      expect(game.getStatus()).toBe('running');
    });
  });

  describe('legacy 1v1 零回归(无 lineup)', () => {
    it('轮换面免奖惩:击杀替补前将不摸三张(阵亡≠出局,review 批2裁定)', () => {
      const game = rotationGame();
      const p0HandBefore = game.getPlayer('p0')!.hand.length; // 5(先手-1后)
      game.killPlayer('p1', 'p0'); // p0 击杀 p1 的当前将(身份=rebel,legacy 会+3)
      expect(game.getPlayer('p0')!.hand.length).toBe(p0HandBefore); // 无奖惩
      expect(game.getPlayer('p1')!.isDead).toBe(false); // 换将照常
      expect(game.getStatus()).toBe('running');
    });

    it('无 lineup:阵亡即终局、先手满摸2——轮换面不改动既有行为', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: 'A', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: 'B', heroId: 'guanyu', faction: 'wei' },
      ];
      const game = new Game({ players, mode: '1v1' });
      game.setResponseProvider({
        askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' }),
      });
      game.start();
      expect(game.getPlayer('p0')!.hand.length).toBe(6); // 4+2,先手-1不适用非轮换
      game.killPlayer('p0');
      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('rebel');
    });
  });
});
