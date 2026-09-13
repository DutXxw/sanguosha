import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * F036 批4b 修单 OQ②:引擎 skillTriggered → game:skillTriggered 双通道上 wire。
 * 复审裁定(d7bad41 回执):人类玩家「当决斗」发动入口必须可达——client 记授权态
 * 的唯一数据源=skillTriggered 下行(judgeColor 轴),server 不 wire 则两模式零入口。
 * 本文件钉双轴 wire 事实(判定可见性 judge-visibility.test.ts 同构布景):引擎
 * emit('skillTriggered') → offline drainEvents / GameRoom emitToRoom 各含
 * game:skillTriggered,载荷公开面(判定过程本就全场可见,与 judgeAfter 同判)。
 * 引擎侧行为面(何时发/载荷形状)=f036-shuangxiong.test.ts AC-3(引擎单源不重复)。
 */

afterEach(() => {
  vi.useRealTimers();
});

describe('F036 批4b 修单:skillTriggered → game:skillTriggered 双通道上 wire', () => {
  it('offline 轴:引擎 skillTriggered → drain 含 game:skillTriggered(RED:当前零 wire)', async () => {
    vi.useFakeTimers();
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'],
      emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue,drainEvents 为唯一出口
      mode: 'kof',
    });
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配落定
    mode.drainEvents(); // 清开局积压,只断言本次 emit
    mode.getGame().getEventBus().emit('skillTriggered', {
      skillId: 'shuangxiong',
      skillName: '双雄',
      player: 'human_1',
      judgeCardId: 'wire_probe_card',
      judgeColor: 'red',
    });
    const ev = mode.drainEvents().find((e) => e.event === 'game:skillTriggered');
    expect(ev).toBeDefined(); // RED:当前白名单无 skillTriggered 注册
    const d = ev!.data as { skillId: string; player: string; judgeColor: string };
    expect(d.skillId).toBe('shuangxiong');
    expect(d.player).toBe('human_1');
    expect(d.judgeColor).toBe('red'); // client 授权态的唯一数据源
  });

  it('GameRoom 在线轴同构:skillTriggered → emitToRoom("game:skillTriggered")(RED)', async () => {
    vi.useFakeTimers();
    const toRoom: { event: string; data: unknown }[] = [];
    const room = new GameRoom(
      'room_f036_skilltrigger_wire',
      { mode: 'kof' },
      () => {},
      (event, data) => toRoom.push({ event, data }),
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = (room as unknown as { game: Game }).game;
    game.getEventBus().emit('skillTriggered', {
      skillId: 'shuangxiong',
      skillName: '双雄',
      player: 'player_0',
      judgeCardId: 'wire_probe_card',
      judgeColor: 'black',
    });
    const ev = toRoom.find((e) => e.event === 'game:skillTriggered');
    expect(ev).toBeDefined(); // RED:当前白名单无 skillTriggered 注册
    expect((ev!.data as { judgeColor: string }).judgeColor).toBe('black');
  });
});
