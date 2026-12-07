// F054 修单-2(回审 000166):奋威窗 wire 契约钉(reviewer 探针 PR-S1/PR-S3 改写入库,
// F034 jieming-target/fanjian-suit-wire 同族)。server 协议面零源码改动(F049
// nullifyCtx 透传先例)——本钉守护的是「透传不被回归破坏」:
// - PR-S1:SocketResponseProvider 整体透传 candidateTargetIds/allowSelfTarget/
//   remainingMs,targetIds 回传(client 点选面收窄的唯一来源,丢字段=静默退回
//   「任何活体可点」,reviewer KN-B 刀实证);
// - PR-S3:skillTriggered 奋威载荷(trickName/skippedIds)上 wire(修单-1 client
//   formatter 的数据源);cardEffect fenwei 逐分支标记不上 wire(引擎内部结算面,
//   修单-1 账面已注明)。
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';
import { SocketResponseProvider } from './SocketResponseProvider.js';
import type { GamePrompt } from '@sanguosha/shared';

afterEach(() => {
  vi.useRealTimers();
});

describe('F054 修单-2:奋威窗 wire 契约钉', () => {
  it('PR-S1 SocketResponseProvider 整体透传 candidateTargetIds/allowSelfTarget/remainingMs + targetIds 回传', async () => {
    const seen: Array<{ pid: string; prompt: Record<string, unknown> }> = [];
    const p = new SocketResponseProvider((pid, prompt) => seen.push({ pid, prompt: prompt as unknown as Record<string, unknown> }));
    const player = { id: 'p2', name: '界甘宁', hand: [] } as never;
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: '是否发动【奋威】',
      minTargets: 1,
      maxTargets: 3,
      allowSelfTarget: true,
      candidateTargetIds: ['p1', 'p2', 'p3'],
      timeout: 30,
    };
    const rp = p.askForResponse(prompt, player, {} as never);
    expect(seen.length).toBe(1);
    expect(seen[0]!.prompt.candidateTargetIds).toEqual(['p1', 'p2', 'p3']);
    expect(seen[0]!.prompt.allowSelfTarget).toBe(true);
    expect(seen[0]!.prompt.remainingMs).toBe(30000);
    expect(p.handleResponse('p2', { type: 'respond', targetIds: ['p2', 'p3'] } as never)).toBe(true);
    const resp = await rp;
    expect(resp.type).toBe('none');
    expect(resp.targetIds).toEqual(['p2', 'p3']);
  });

  it('PR-S3 relay:skillTriggered 奋威载荷(trickName/skippedIds)上 wire;cardEffect fenwei 标记不上 wire', async () => {
    vi.useFakeTimers();
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      humanLineup: ['liubei', 'caocao', 'sunquan'],
      emitToHuman: () => {},
      mode: 'kof',
    });
    mode.start();
    await vi.advanceTimersByTimeAsync(100);
    mode.drainEvents();
    const bus = mode.getGame().getEventBus();
    bus.emit('skillTriggered', { skillId: 'fenwei', skillName: '奋威', player: 'p9', trickName: '南蛮入侵', skippedIds: ['p1', 'p2'] });
    bus.emit('cardEffect', { source: 'p0', target: 'p1', cardName: '南蛮入侵', negated: true, fenwei: true });
    const evs = mode.drainEvents();
    const st = evs.find((e) => e.event === 'game:skillTriggered');
    expect(st).toBeDefined();
    expect((st!.data as Record<string, unknown>).trickName).toBe('南蛮入侵');
    expect((st!.data as Record<string, unknown>).skippedIds).toEqual(['p1', 'p2']);
    expect(evs.some((e) => /cardEffect/i.test(e.event))).toBe(false); // 逐分支跳过标记不上 wire
  });

  it('PR-S4 GameRoom 在线 relay 同构:skillTriggered 奋威载荷(trickName/skippedIds)透传 emitToRoom', async () => {
    // nit(回审 000173):offline drain 通道 PR-S3 有钉,GameRoom relay 砍载荷后 server
    // 全量零红——纯透传低风险,但修单-1 client formatter 的在线模式数据源走本通道,
    // 补钉防 relay 层回归(f036-b4b-skilltrigger-wire.test.ts GameRoom 轴同款夹具)。
    vi.useFakeTimers();
    const toRoom: { event: string; data: unknown }[] = [];
    const room = new GameRoom(
      'room_f054_fenwei_relay',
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
    game.getEventBus().emit('skillTriggered', { skillId: 'fenwei', skillName: '奋威', player: 'p9', trickName: '南蛮入侵', skippedIds: ['p1', 'p2'] });
    const ev = toRoom.find((e) => e.event === 'game:skillTriggered');
    expect(ev).toBeDefined();
    const d = ev!.data as Record<string, unknown>;
    expect(d.trickName).toBe('南蛮入侵');
    expect(d.skippedIds).toEqual(['p1', 'p2']);
  });
});
