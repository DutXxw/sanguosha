import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * F013 批A:摸牌 wire 脱敏(server emit 单层改形,spec docs/features/F013-draw-animation.md)。
 *
 * 现状(侦察实证):两通道 game:draw 载荷原样透传引擎 drawAfter {player, cards}——
 * ①在线 GameRoom L596 emitToRoom 广播完整牌面给房间全员=身份局作弊向量
 *   (F010 收官修掉的 game:state 身份全量下发同族第二处);
 * ②offline OfflineGameMode L449 无条件 emitToHuman——AI 摸牌完整牌面同样到达
 *   人类 client(单机危害低但同形,对称关闭);
 * ③载荷无 count,client formatDrawLog 读 d.count ?? 1 → 摸牌日志恒显「1 张」。
 *
 * 修法:server emit 单层 {player, cards} → {player, count: cards.length}。
 * 引擎 drawAfter 的 cards 字段不动(引擎内部技能消费不经 server emit 面)。
 * 本文件钉 wire 面:形状(count===真实张数)+泄漏护栏(载荷不含 cards 字段),
 * offline/online 双轴。客户端消费面=formatDrawLog 零改动(count 真值到达即修
 * 恒 1 bug)+批B 动画入队(接线保真=review 亲验+实机目验,001753 校准口径)。
 *
 * 触发面用开局装配(每人开局 drawCards(4) → drawAfter 事件)——零驱动成本,
 * 且天然覆盖「人类与非人类玩家都在广播面」的泄漏语境。
 */

afterEach(() => {
  vi.useRealTimers();
});

describe('F013 批A:game:draw 载荷脱敏 {player, cards} → {player, count}', () => {
  it('offline 轴:开局装配 drawAfter → drain 含 game:draw 且 count=4、不含 cards 字段(RED:当前原样透传 cards 无 count)', async () => {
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
    await vi.advanceTimersByTimeAsync(100); // 开局装配(每人摸 4)

    const drawEvs = mode.drainEvents().filter((e) => e.event === 'game:draw');
    expect(drawEvs.length).toBeGreaterThan(0); // 开局发牌必经 drawCards → drawAfter

    // 形状+护栏:每个摸牌事件载荷={player, count},不含 cards 字段(泄漏面关闭)。
    // count 断言钉引擎已知摸牌事实,不钉具体事件序:开局发牌恒 drawCards(id,4)
    // (Game.ts L247/251);夹具 KOF 轮换制首回合摸 1(drawPhaseCount 首回合口径)。
    let dealEvents = 0;
    for (const ev of drawEvs) {
      const d = ev.data as { player?: string; count?: number; cards?: unknown };
      expect(typeof d.player).toBe('string');
      expect(typeof d.count).toBe('number');
      expect(d.count!).toBeGreaterThanOrEqual(1);
      expect('cards' in d).toBe(false); // RED:当前载荷原样含 cards——泄漏护栏
      if (d.count === 4) dealEvents += 1;
      if (d.count === 1) {
        expect(d.player).toBe('human_1'); // 主公首回合摸牌阶段(KOF 首回合摸 1)
      }
    }
    expect(dealEvents).toBe(2); // 两玩家开局发牌各 4 张
  });

  it('online 轴同构:GameRoom drawAfter → emitToRoom("game:draw") 载荷 {player,count:4} 不含 cards(RED:当前 emitToRoom 原样广播)', async () => {
    vi.useFakeTimers();
    const toRoom: { event: string; data: unknown }[] = [];
    const room = new GameRoom(
      'room_f013_draw_sanitize',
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
    expect(game.getCurrentPlayer().id).toBe('player_0');

    const drawEvs = toRoom.filter((e) => e.event === 'game:draw');
    expect(drawEvs.length).toBeGreaterThan(0);
    for (const ev of drawEvs) {
      const d = ev.data as { player?: string; count?: number; cards?: unknown };
      expect(typeof d.player).toBe('string');
      expect(typeof d.count).toBe('number');
      expect(d.count!).toBeGreaterThanOrEqual(1);
      expect('cards' in d).toBe(false); // RED:emitToRoom 原样广播 cards——身份局作弊向量
    }
    // 开局发牌事件(count=4)覆盖房间全员——广播面语义(不再只发摸牌者本人)
    const dealt = drawEvs.filter((e) => (e.data as { count?: number }).count === 4);
    expect(dealt.length).toBe(2); // s1+s2 开局各 4 张
  });
});
