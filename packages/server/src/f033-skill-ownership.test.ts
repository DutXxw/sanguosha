import { describe, it, expect, vi } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * F033 服务端权威:useSkill 路由归属门——2026-09-12 红先绿后。
 *
 * 立案(砚砚批2a 复审 OQ①,commit f2f69d6):OfflineGameMode.handleHumanAction
 * useSkill 分支(L288)/GameRoom 在线同构分支(L359)把 action.skillId 直通
 * resolver.resolve——只查全局注册表不验持有权,恶意客户端可 invoke 他人
 * active 技(刘备发动孙权制衡:弃你一张牌摸一张)=服务端权威缺口。
 *
 * 分层裁定(与砚砚立案锚点「恶意客户端」一致):不可信输入的唯一入口是
 * server 动作路由——引擎 resolve 是内部可信调用面(triggerSkills 自动链/
 * AI provider/ResponseManager 窗内技/DSL 原语单元测试全部以持有者或
 * 测试态注册身份调用,引擎门会误拒 F003 动态注册测试技,首轮实现已验证)。
 * 故门收 server 边界双通道,消费引擎导出的 playerOwnsSkill 单一真相源
 * (hero.skills ∪ addedSkills 动态轴);离间轴0 handler 自查保留为纵深
 * 防御(幂等),V2-A 从「逐 handler 自查」演进为「路由统一收口」。
 */

describe('F033 离线轴:恶意 invoke 他人技能拒绝', () => {
  function makeMode() {
    return new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'],
      emitToHuman: () => {},
      mode: 'kof',
    });
  }

  it('刘备 invoke 孙权制衡 → 拒绝且零副作用(RED:当前受理并真执行)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = (mode as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('human_1'); // human 先手
    const human = game.getPlayer('human_1')!;
    expect(human.hand.length).toBeGreaterThan(0);
    const firstCardId = human.hand[0].id;

    // 当前武将=刘备(第一将),zhiheng 属孙权——恶意持有权
    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'zhiheng', cardIds: [firstCardId] } as never);
    expect(accepted).toBe(false);

    await vi.advanceTimersByTimeAsync(50); // resolve 异步链落定
    // 零副作用钉:被制衡弃的牌原样在手(cost 未发生)
    expect(human.hand.some((c) => c.id === firstCardId)).toBe(true);
  });

  it('自技正常发动不受门误伤(仁德受理,防过度收窄)', async () => {
    vi.useFakeTimers();
    const mode = makeMode();
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    const game = (mode as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('human_1');
    const human = game.getPlayer('human_1')!;
    const aiId = game.getPlayersByIdentity('rebel')[0].id;

    // rende 属刘备本人——门必须放行(受理面绿证)
    const ok = mode.handleHumanAction({ type: 'useSkill', skillId: 'rende', cardIds: [human.hand[0].id], targetIds: [aiId] } as never);
    expect(ok).toBe(true);
  });
});

describe('F033 在线轴同构(双通道家规)', () => {
  function setupRoom() {
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f033_ownership',
      { mode: 'kof' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    return { room, toPlayer };
  }

  it('s1(刘备) invoke 制衡 → 拒绝且零副作用(RED:当前受理)', async () => {
    vi.useFakeTimers();
    const { room } = setupRoom();
    await vi.advanceTimersByTimeAsync(100);
    const game = (room as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('player_0');
    const human = game.getPlayer('player_0')!;
    expect(human.hand.length).toBeGreaterThan(0);
    const firstCardId = human.hand[0].id;

    const accepted = room.handleAction('s1', { type: 'useSkill', skillId: 'zhiheng', cardIds: [firstCardId] } as never);
    expect(accepted).toBe(false);

    await vi.advanceTimersByTimeAsync(50);
    expect(human.hand.some((c) => c.id === firstCardId)).toBe(true);
  });
});
