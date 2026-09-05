import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * 判定可见性批(operator 2026-09-05 07:04 实测上报「好像没有判定阶段?判定牌没生效」):
 * 定性=引擎判定机械正常(判定系 274 用例当日亲跑全绿),真缺口=可观测性——
 * ①V2-D 装配化后 beginPlayerTurn 直接 jumpTo('play')/jumpTo('discard'),judge 相位
 *   从不进入,phaseStart('judge') 从不发射(Game.ts L149 注释自证);
 * ②performJudge 的 judgeAfter 事件在引擎 eventBus 上存在(Game.ts L896,载荷含
 *   owner/source/judgeCard[鬼才鬼道替换后最终牌面]/success),但 GameRoom 与
 *   OfflineGameMode 事件白名单均无注册→从不上 wire;
 * ③客户端 logPresentation 零判定格式化,乐不思蜀命中=直接跳到弃牌阶段无解释,
 *   闪电未中=moveLightningToNext 静默轮转。
 * → 判定全过程对操作者零呈现,operator 观察正确。
 * 修法=promptClosed 同族(服务端显式通知,客户端不可见引擎事实家族):judgeAfter
 * 双通道上 wire,客户端消费落日志。本文件钉 wire 面:引擎 judgeAfter →
 * game:judgeAfter(离线 poll 队列 + 在线 socket 广播)。客户端消费面=App 接线
 * (零 jsdom 文化,operator 目验覆盖)。
 */

function makeCard(
  id: string,
  name: string,
  type: 'basic' | 'trick' | 'equip',
  suit: 'spade' | 'heart' | 'club' | 'diamond' = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type } as any;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('判定可见性:引擎 judgeAfter → game:judgeAfter 双通道上 wire', () => {
  it('offline 轴:AI 判定区延时锦囊在其回合装配时结算 → drain 含 game:judgeAfter(RED:当前零通知)', async () => {
    vi.useFakeTimers();
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'], // AI=剩余池价值 top-3(同 prompt-timeout 夹具)
      emitToHuman: () => {}, // 构造函数覆写为内部 eventQueue,drainEvents 为唯一出口
      mode: 'kof',
    });
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    const game = mode.getGame();
    expect(game.getCurrentPlayer().id).toBe('human_1');

    // 夹具确定性:钉死双方手牌(开局随机手牌若含无懈可击,判定无懈窗
    // checkNullify(skipPlayerId=null) 会向持牌者挂询问窗等待应答,人类窗在
    // fake timers 下永不落定→装配卡在判定前,事件断流=夹具假红)。
    // 注意走 getPlayer() 活引用(getState().players 是 {...p} 浅克隆,改之无效)
    for (const id of ['human_1', 'ai_1']) {
      game.getPlayer(id)!.hand = [
        makeCard(`d_${id}_1`, '闪', 'basic'),
        makeCard(`d_${id}_2`, '闪', 'basic'),
      ];
    }

    // 给 AI 挂乐不思蜀(♥=判定不命中,AI 回合照常推进,断言不依赖判定结果)
    const ai = game.getPlayer('ai_1')!;
    ai.judgeCards.push(makeCard('j_le', '乐不思蜀', 'trick', 'heart', 6));

    // 人类压牌免弃 → 过 → AI 回合装配(finishTurnSetup 必然 performJudge)
    const human = game.getPlayer('human_1')!;
    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await vi.advanceTimersByTimeAsync(1000); // 弃牌 req=0 自动移交 → AI 回合装配(判定结算落定);1000ms 覆盖 500ms AI 节奏计时器,远低于 30s 无懈窗超时无失控面

    const judgeEv = mode.drainEvents().find((e) => e.event === 'game:judgeAfter');
    expect(judgeEv).toBeDefined(); // RED:当前白名单无 judgeAfter 注册
    const d = judgeEv!.data as { owner: string; source: string; judgeCard: Card };
    expect(d.owner).toBe('ai_1');
    expect(d.source).toBe('乐不思蜀');
    // 真抽牌堆顶(非夹具牌)——判定牌面单源引擎,花色随牌堆洗牌随机,钉形状不钉值
    expect(['spade', 'heart', 'club', 'diamond']).toContain(d.judgeCard.suit);
    expect(d.judgeCard.number).toBeDefined();
  });

  it('GameRoom 在线轴同构:judgeAfter → emitToRoom("game:judgeAfter")(RED:当前零通知)', async () => {
    vi.useFakeTimers();
    const toRoom: { event: string; data: unknown }[] = [];
    const room = new GameRoom(
      'room_judge_visibility',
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
    expect(game.getCurrentPlayer().id).toBe('player_0'); // s1 先手

    // 夹具确定性:钉死双方手牌(同 offline 轴——排除开局手牌随机含无懈的
    // 判定窗等待假红;getPlayer() 活引用,getState() 克隆改之无效)
    for (const id of ['player_0', 'player_1']) {
      game.getPlayer(id)!.hand = [
        makeCard(`d_${id}_1`, '闪', 'basic'),
        makeCard(`d_${id}_2`, '闪', 'basic'),
      ];
    }

    game.getPlayer('player_1')!.judgeCards.push(makeCard('j_le', '乐不思蜀', 'trick', 'heart', 6));

    const s1 = game.getPlayer('player_0')!;
    expect(room.handleAction('s1', { type: 'pass' } as never)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000); // 弃牌 req=0 自动移交 → s2 回合装配(判定结算);同 offline 轴 1000ms 冲刷

    const judgeEv = toRoom.find((e) => e.event === 'game:judgeAfter');
    expect(judgeEv).toBeDefined(); // RED:当前白名单无 judgeAfter 注册
    expect((judgeEv!.data as { owner: string }).owner).toBe('player_1');
  });
});
