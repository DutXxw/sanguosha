import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import type { PlayerConfig } from '../src/core/types.js';

/**
 * F001 Phase 4: 端到端集成测试
 * 验证完整对局闭环——从 game.start() 到 endGame() 的全流程。
 * 使用 AutoResponseProvider（默认）让 AI 自动响应。
 */

describe('F001 Phase 4: 端到端集成测试', () => {
  describe('5人身份局完整对局', () => {
    it('游戏启动后状态为 running', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      expect(game.getStatus()).toBe('running');
      expect(game.getState().players.length).toBe(5);
    });

    it('5人局身份分配正确（1主公+1忠臣+2反贼+1内奸）', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const state = game.getState();
      const identities = state.players.map((p) => p.identity);
      const counts = identities.reduce((acc, id) => {
        acc[id] = (acc[id] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      expect(counts.lord).toBe(1);
      expect(counts.loyalist).toBe(1);
      expect(counts.rebel).toBe(2);
      expect(counts.spy).toBe(1);
    });

    it('5人局主公初始 HP +1', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const lord = game.getPlayersByIdentity('lord')[0];
      // 刘备 maxHp=4，主公+1=5
      expect(lord.maxHp).toBe(5);
      expect(lord.hp).toBe(5);
    });

    it('5人局所有玩家初始摸4张牌（主公额外摸2张回合牌）', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const state = game.getState();
      const lord = game.getPlayersByIdentity('lord')[0];
      const lordPlayer = state.players.find((p) => p.id === lord.id)!;
      // 主公：4初始 + 2回合摸牌 = 6（beginPlayerTurn 给当前玩家摸2）
      expect(lordPlayer.hand.length).toBe(6);
      // 非主公玩家：4初始
      for (const player of state.players) {
        if (player.id === lord.id) continue;
        expect(player.hand.length).toBe(4);
      }
    });
  });

  describe('胜负判定端到端', () => {
    it('主公死亡且反贼存活时反贼胜', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const lord = game.getPlayersByIdentity('lord')[0];
      game.killPlayer(lord.id);

      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('rebel');
    });

    it('反贼和内奸全灭时主公方胜', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const rebels = game.getPlayersByIdentity('rebel');
      const spies = game.getPlayersByIdentity('spy');

      for (const rebel of rebels) game.killPlayer(rebel.id);
      for (const spy of spies) game.killPlayer(spy.id);

      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('lord');
    });

    it('主公死且内奸存活（反贼忠臣全灭）时内奸胜', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const rebels = game.getPlayersByIdentity('rebel');
      const loyalists = game.getPlayersByIdentity('loyalist');
      const lord = game.getPlayersByIdentity('lord')[0];

      // 先杀反贼和忠臣
      for (const rebel of rebels) game.killPlayer(rebel.id);
      for (const loyalist of loyalists) game.killPlayer(loyalist.id);

      // 此时内奸还活着，主公也活着，游戏不应结束
      expect(game.getStatus()).toBe('running');

      // 再杀主公，内奸独活 → 内奸胜
      game.killPlayer(lord.id);

      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('spy');
    });
  });

  describe('1v1 模式完整对局', () => {
    it('1v1 主公死亡时反贼胜', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      ];
      const game = new Game({ players, mode: '1v1' });
      game.start();

      const lord = game.getPlayersByIdentity('lord')[0];
      game.killPlayer(lord.id);

      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('rebel');
    });

    it('1v1 反贼死亡时主公胜', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      ];
      const game = new Game({ players, mode: '1v1' });
      game.start();

      const rebels = game.getPlayersByIdentity('rebel');
      game.killPlayer(rebels[0].id);

      expect(game.getStatus()).toBe('finished');
      expect(game.getWinner()).toBe('lord');
    });

    it('1v1 主公不加额外 HP', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      ];
      const game = new Game({ players, mode: '1v1' });
      game.start();

      const lord = game.getPlayersByIdentity('lord')[0];
      // 刘备 maxHp=4，1v1 不加血
      expect(lord.maxHp).toBe(4);
      expect(lord.hp).toBe(4);
    });
  });

  describe('8人身份局完整对局', () => {
    it('8人局身份分配正确（1主公+2忠臣+4反贼+1内奸）', () => {
      const heroIds = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'];
      const factions = ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'];
      const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
        id: `p${i}`,
        name: `玩家${i}`,
        heroId,
        faction: factions[i] as any,
      }));

      const game = new Game({ players, mode: 'identity-8' });
      game.start();

      const state = game.getState();
      expect(state.players.length).toBe(8);

      const counts = state.players.reduce((acc, p) => {
        acc[p.identity] = (acc[p.identity] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      expect(counts.lord).toBe(1);
      expect(counts.loyalist).toBe(2);
      expect(counts.rebel).toBe(4);
      expect(counts.spy).toBe(1);
    });

    it('8人局主公加 1 HP', () => {
      const heroIds = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'];
      const factions = ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'];
      const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
        id: `p${i}`,
        name: `玩家${i}`,
        heroId,
        faction: factions[i] as any,
      }));

      const game = new Game({ players, mode: 'identity-8' });
      game.start();

      const lord = game.getPlayersByIdentity('lord')[0];
      expect(lord.maxHp).toBe(5); // 刘备 4 + 1
      expect(lord.hp).toBe(5);
    });

    it('8人局所有玩家初始摸4张牌（主公额外摸2张回合牌）', () => {
      const heroIds = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu', 'zhangfei', 'zhaoyun'];
      const factions = ['shu', 'wei', 'wu', 'qun', 'qun', 'shu', 'shu', 'shu'];
      const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
        id: `p${i}`,
        name: `玩家${i}`,
        heroId,
        faction: factions[i] as any,
      }));

      const game = new Game({ players, mode: 'identity-8' });
      game.start();

      const state = game.getState();
      const lord = game.getPlayersByIdentity('lord')[0];
      const lordPlayer = state.players.find((p) => p.id === lord.id)!;
      // 主公：4初始 + 2回合摸牌 = 6
      expect(lordPlayer.hand.length).toBe(6);
      for (const player of state.players) {
        if (player.id === lord.id) continue;
        expect(player.hand.length).toBe(4);
      }
    });
  });

  describe('回合推进', () => {
    it('nextTurn 推进到下一个存活玩家', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const currentPlayerBefore = game.getCurrentPlayer();
      // 需要完整走完出牌+弃牌阶段才能推进回合
      game.endPlayPhase();
      game.endDiscardPhase();
      const currentPlayerAfter = game.getCurrentPlayer();

      expect(currentPlayerAfter.id).not.toBe(currentPlayerBefore.id);
    });

    it('死亡玩家在回合推进时被跳过', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      // 杀掉 p1
      const p1 = game.getPlayer('p1')!;
      game.killPlayer(p1.id);

      // 当前玩家是 p0（主公），结束回合应该跳过 p1 到 p2
      const currentBefore = game.getCurrentPlayer();
      expect(currentBefore.id).toBe('p0');

      // 完整走完出牌+弃牌阶段才能推进回合
      game.endPlayPhase();
      game.endDiscardPhase();
      const currentAfter = game.getCurrentPlayer();
      expect(currentAfter.id).toBe('p2'); // 跳过死亡的 p1
    });
  });

  describe('游戏状态一致性', () => {
    it('getState 返回完整快照', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const state = game.getState();
      expect(state.players).toBeDefined();
      expect(state.currentTurnIndex).toBeDefined();
      expect(state.currentPhase).toBeDefined();
      expect(state.cardPile).toBeDefined();
      expect(state.discardPile).toBeDefined();
      expect(state.roundNumber).toBe(1);
      expect(state.extraState).toBeDefined();
    });

    it('牌堆总数 = 108（标准版）', () => {
      const players: PlayerConfig[] = [
        { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p3', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
        { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      game.start();

      const state = game.getState();
      // 5人各摸4张 = 20张在手上，剩余在牌堆
      const totalCards = state.cardPile.length + state.discardPile.length + state.players.reduce((sum, p) => sum + p.hand.length, 0);
      expect(totalCards).toBe(141); // 标准108 + 军争兵粮×3 + 酒×5 + 火攻×3 + 铁索×6 + 藤甲×2 + 火杀×5 + 雷杀×9(F010批4)
    });
  });
});
