import { describe, it, expect, vi } from 'vitest';
import type { Socket as ClientSocket } from 'socket.io-client';
import { GameRoom } from './GameRoom.js';
import { toRoomSummary } from './roomList.js';
import { startServer, type ServerHandle } from './index.js';
import { connectClient, waitFor, httpJson } from './integration.helpers.js';
import type { AddressInfo } from 'net';

/**
 * F023 观战批1(spec §AC):GameRoom 单元(计数/蒙版投影/惰性)+ 真 socket E2E
 * (挂载/拒不存在房/实况跟随/生命周期/RoomSummary 字段)。
 * 安全边界:观战投影=蒙版第三视角(全场手牌背面/身份仅主公阵亡可见)——
 * 开天眼观战=多人局作弊面破口,spec §安全边界 1。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f023-spectate';
vi.setConfig({ testTimeout: 20_000 });

const SEAT_HEROES = ['liubei', 'caocao', 'sunquan', 'guanyu', 'zhangfei'];
const HERO_POOL = [...SEAT_HEROES, 'zhaoyun', 'huanggai', 'sunshangxiang', 'lvmeng'];

/** identity-5 直驱房间:5 人各选各座武将+全 ready → 开局(座位序=加入序,lord=player_0) */
function setupIdentity5Room() {
  const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
  const emitToRoom = vi.fn();
  const room = new GameRoom(
    'room_f023_unit',
    { mode: 'identity-5' },
    (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
    emitToRoom,
  );
  for (let i = 0; i < 5; i++) {
    room.addPlayer(`s${i}`, `P${i}`);
    const player = (room as unknown as { players: { socketId: string; heroChoices: string[] }[] }).players
      .find((p) => p.socketId === `s${i}`);
    if (player) player.heroChoices = [...HERO_POOL];
    room.selectHero(`s${i}`, SEAT_HEROES[i]);
  }
  return { room, toPlayer, emitToRoom };
}

describe('F023 GameRoom 单元:观战集+蒙版投影+惰性', () => {
  it('AC-5 计数与广播:addSpectator/removeSpectator 发 room:spectatorJoined/Left 含计数', () => {
    const { room, emitToRoom } = setupIdentity5Room();
    room.addSpectator('watch1', '路人');
    room.addSpectator('watch2', '路人乙');
    expect(room.getSpectatorCount()).toBe(2);
    const joined = emitToRoom.mock.calls.filter((c) => c[0] === 'room:spectatorJoined');
    expect(joined).toHaveLength(2);
    expect(joined[1][1]).toEqual({ spectatorCount: 2, name: '路人乙' });

    room.removeSpectator('watch1');
    expect(room.getSpectatorCount()).toBe(1);
    const left = emitToRoom.mock.calls.filter((c) => c[0] === 'room:spectatorLeft');
    expect(left[0][1]).toEqual({ spectatorCount: 1 });
    expect(room.getSpectatorCount()).toBe(1); // watch2 仍在
  });

  it('AC-2 蒙版投影:观战者全场手牌背面+身份仅主公可见;玩家投影不受扰(自见手牌)', async () => {
    vi.useFakeTimers();
    const { room, toPlayer } = setupIdentity5Room();
    for (let i = 0; i < 5; i++) room.setReady(`s${i}`, true);
    await vi.advanceTimersByTimeAsync(100); // 开局装配
    expect(room.hasStarted()).toBe(true);

    room.addSpectator('watch1', '路人');
    toPlayer.length = 0;
    room.debugSyncState(); // 唯一投影出口触发(观战投影并入 broadcastGameState)

    const watchStates = toPlayer.filter((e) => e.socketId === 'watch1' && e.event === 'game:state');
    expect(watchStates).toHaveLength(1);
    const sView = watchStates[0].data as unknown as {
      players: { id: string; identity: string; hand: { name: string }[] }[];
    };
    // 全场手牌背面
    for (const p of sView.players) {
      expect(p.hand.length).toBeGreaterThan(0);
      for (const c of p.hand) expect(c.name).toBe('card_back');
    }
    // 身份仅主公可见(seat0=lord),其余 unknown
    expect(sView.players[0].identity).toBe('lord');
    expect(sView.players.slice(1).map((p) => p.identity)).toEqual([
      'unknown', 'unknown', 'unknown', 'unknown',
    ]);

    // 玩家投影不受扰:player_0 自见手牌实名+自见身份
    const p0States = toPlayer.filter((e) => e.socketId === 's0' && e.event === 'game:state');
    expect(p0States).toHaveLength(1);
    const p0View = p0States[0].data as unknown as {
      players: { id: string; identity: string; hand: { name: string }[] }[];
    };
    const p0self = p0View.players.find((p) => p.id === 'player_0');
    expect(p0self?.identity).toBe('lord');
    expect(p0self?.hand.some((c) => c.name !== 'card_back')).toBe(true);
    vi.useRealTimers();
  });

  it('退回-P1 牌序天眼收口:玩家/观战投影顶层 cardPile 蒙为数量(旧实现透传明序数组必红)', async () => {
    vi.useFakeTimers();
    const { room, toPlayer } = setupIdentity5Room();
    for (let i = 0; i < 5; i++) room.setReady(`s${i}`, true);
    await vi.advanceTimersByTimeAsync(100);
    expect(room.hasStarted()).toBe(true);

    room.addSpectator('watch1', '路人');
    toPlayer.length = 0;
    room.debugSyncState();

    // 顶层 cardPile 检测器:蒙版断言只看 players 内字段,顶层透传(摸牌堆全量明序)
    // 曾是盲区——旧实现此处 Array.isArray(cardPile)===true 必红
    const watchStates = toPlayer.filter((e) => e.socketId === 'watch1' && e.event === 'game:state');
    const sView = watchStates[0].data as unknown as { cardPile: unknown };
    expect(Array.isArray(sView.cardPile)).toBe(false);
    expect(typeof sView.cardPile).toBe('number'); // 蒙为数量:可推知的公开信息
    expect(sView.cardPile as number).toBeGreaterThan(0);

    // 玩家投影同款透传=既有 latent 天眼(F006 起),同方法成本≈0 一并收口
    const p0States = toPlayer.filter((e) => e.socketId === 's0' && e.event === 'game:state');
    const p0View = p0States[0].data as unknown as { cardPile: unknown };
    expect(Array.isArray(p0View.cardPile)).toBe(false);
    expect(typeof p0View.cardPile).toBe('number');
    vi.useRealTimers();
  });

  it('AC-4 惰性:观战者 socketId 发动作/选将/ready 全部 no-op', async () => {
    vi.useFakeTimers();
    const { room } = setupIdentity5Room();
    for (let i = 0; i < 5; i++) room.setReady(`s${i}`, true);
    await vi.advanceTimersByTimeAsync(100);
    expect(room.hasStarted()).toBe(true);
    const game = (room as unknown as { game: { getState: () => { players: { hp: number }[] } } | null }).game!;

    room.addSpectator('watch1', '路人');
    const hpBefore = game.getState().players.map((p) => p.hp);
    const seatsBefore = room.getPlayers().length;

    expect(room.handleAction('watch1', { type: 'pass' } as never)).toBe(false);
    expect(room.handleAction('watch1', { type: 'playCard', cardId: 'x' } as never)).toBe(false);
    room.selectHero('watch1', 'caocao');
    room.setReady('watch1', true);
    room.selectLineup('watch1', ['liubei', 'caocao', 'sunquan']);

    expect(room.getPlayers().length).toBe(seatsBefore); // 无增员
    expect(game.getState().players.map((p) => p.hp)).toEqual(hpBefore); // 状态零扰动
    expect(room.getPlayers().some((p) => p.socketId === 'watch1')).toBe(false); // 未入座
    vi.useRealTimers();
  });

  it('AC-5 RoomSummary 带 spectatorCount', () => {
    const { room } = setupIdentity5Room();
    room.addSpectator('watch1', '路人');
    expect(toRoomSummary(room).spectatorCount).toBe(1);
  });
});

// ==================== 真 socket E2E ====================

async function listen(handle: ServerHandle): Promise<number> {
  await new Promise<void>((resolve) => {
    if (handle.httpServer.listening) return resolve();
    handle.httpServer.once('listening', () => resolve());
  });
  return (handle.httpServer.address() as AddressInfo).port;
}

async function setup1v1(url: string, clients: ClientSocket[]): Promise<string> {
  const matchedPs = clients.map((c) => waitFor(c, 'match:matched'));
  clients.forEach((c) => c.emit('match:join', { name: 'E2E', mode: '1v1' }));
  const roomId = (await matchedPs[0]).roomId;
  const joinedPs = clients.map((c) => waitFor(c, 'room:joined'));
  const choicePs = clients.map((c) => waitFor(c, 'room:heroChoices'));
  clients.forEach((c) => c.emit('room:join', { roomId, name: 'E2E' }));
  await Promise.all(joinedPs);
  const choices = await Promise.all(choicePs);
  choices.forEach((hc, i) => {
    clients[i].emit('room:selectHero', { heroId: (hc.heroChoices as string[])[0] });
  });
  const startPs = clients.map((c) => waitFor(c, 'game:start'));
  clients.forEach((c) => c.emit('room:ready', {}));
  await Promise.all(startPs);
  return roomId;
}

// node:http 通道(integration.helpers httpJson 单源):listen 随机端口撞本机动态池
// (1024-15000)内 WHATWG 封禁端口(6665-6669 等 19 个)时 fetch(undici) 直接 reject
// 'bad port' 而 socket.io(Node http 栈)全程无感——间歇红根因,通道与被测 transport
// 同栈根治(rev3 预审 4 跑 2 红/基线 5 跑全绿取证在案)
async function fetchRooms(port: number): Promise<{ rooms: { roomId: string; playerCount: number; spectatorCount: number }[] }> {
  return (await httpJson(port, '/api/rooms')).json as {
    rooms: { roomId: string; playerCount: number; spectatorCount: number }[];
  };
}

/** 轮询直至条件成立(断线卸载是异步事件,轮询窗口 2s) */
async function pollUntil(cond: () => Promise<boolean>, tries = 20): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return true;
    await new Promise((res) => setTimeout(res, 100));
  }
  return false;
}

describe('F023 E2E:观战挂载/实况跟随/生命周期', () => {
  it('AC-1/2/3/5:不存在房拒→挂载收蒙版态→setHp 实况跟随→断线计数回落→列表字段', async () => {
    const clients: ClientSocket[] = [];
    try {
      const handle = startServer({ port: 0, debug: true });
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      try {
        // AC-1 拒不存在房(不造房)
        const watcher = await connectClient(url, clients);
        const failP = waitFor(watcher, 'room:spectateFailed');
        watcher.emit('room:spectate', { roomId: 'no_such_room_f023', name: '路人' });
        expect((await failP).reason).toBeTruthy();
        expect((await fetchRooms(port)).rooms).toHaveLength(0); // 幽灵房未被观战请求 materialize

        // 挂载真实房(stateP/watchP 先于 emit 注册——观战即时投影竞态防线)
        const p1 = await connectClient(url, clients);
        const p2 = await connectClient(url, clients);
        const roomId = await setup1v1(url, [p1, p2]);
        const stateP = waitFor(watcher, 'game:state');
        const watchP = waitFor(watcher, 'room:spectated');
        watcher.emit('room:spectate', { roomId, name: '路人' });
        expect((await watchP).roomId).toBe(roomId);

        // AC-2 观战者收到蒙版投影(开局中挂载=即时视图)
        const s0 = (await stateP) as unknown as { players: { hand: { name: string }[] }[] };
        for (const p of s0.players) {
          expect(p.hand.length).toBeGreaterThan(0);
          for (const c of p.hand) expect(c.name).toBe('card_back');
        }

        // AC-5 房间列表字段
        expect((await fetchRooms(port)).rooms[0].spectatorCount).toBe(1);

        // AC-3 实况跟随:调试 setHp 后观战者收到更新(单出口传播实证)
        const updP = waitFor(watcher, 'game:state');
        const hr = await httpJson(port, `/api/rooms/${roomId}/debug/player_0`, {
          method: 'POST',
          body: { cmd: 'setHp', playerId: 'player_1', hp: 1 },
        });
        expect(hr.status).toBe(200);
        const s1 = (await updP) as unknown as { players: { id: string; hp: number }[] };
        expect(s1.players.find((p) => p.id === 'player_1')?.hp).toBe(1);

        // AC-5 断线卸载:计数回落
        watcher.disconnect();
        const dropped = await pollUntil(async () => (await fetchRooms(port)).rooms[0]?.spectatorCount === 0);
        expect(dropped).toBe(true);
      } finally {
        for (const c of clients) c.disconnect();
        await new Promise<void>((resolve) => handle.io.close(() => resolve()));
      }
    } finally {
      // 本用例未动全局 env,无还原项
    }
  });
});

describe('F023 E2E:纯观战房不被拆房(AC-5 空房删除条件)', () => {
  it('全员玩家离开后仅剩观战者:房间保留(观战者可继续在场)', async () => {
    const clients: ClientSocket[] = [];
    try {
      const handle = startServer({ port: 0 });
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      try {
        const watcher = await connectClient(url, clients);
        // 手动建房路径:第一个玩家 room:join 创建房间
        const p1 = await connectClient(url, clients);
        const joinedP = waitFor(p1, 'room:joined');
        p1.emit('room:join', { roomId: 'room_f023_keep', name: 'P1' });
        await joinedP;

        const watchP = waitFor(watcher, 'room:spectated');
        watcher.emit('room:spectate', { roomId: 'room_f023_keep', name: '路人' });
        await watchP;

        // 玩家离开(游戏未开局 → 整个移除),观战者仍在 → 房间必须保留
        p1.disconnect();
        const kept = await pollUntil(async () => {
          const r = await fetchRooms(port);
          return (
            r.rooms.length === 1 &&
            r.rooms[0].roomId === 'room_f023_keep' &&
            r.rooms[0].spectatorCount === 1 &&
            r.rooms[0].playerCount === 0
          );
        });
        expect(kept).toBe(true);
      } finally {
        for (const c of clients) c.disconnect();
        await new Promise<void>((resolve) => handle.io.close(() => resolve()));
      }
    } finally {
      // 无全局态
    }
  });
});

// ==================== 退回修复(002094):P3 观战身份互斥 ====================

describe('F023 退回修复 E2E:P3 观战身份清理', () => {
  it('P3-1 切房观战:旧房 spectator 记录卸载(socket.io 通道同步退出)', async () => {
    const clients: ClientSocket[] = [];
    try {
      const handle = startServer({ port: 0 });
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      try {
        const watcher = await connectClient(url, clients);
        const p1 = await connectClient(url, clients);
        const p2 = await connectClient(url, clients);
        const j1 = waitFor(p1, 'room:joined');
        p1.emit('room:join', { roomId: 'room_f023_a', name: 'P1' });
        await j1;
        const j2 = waitFor(p2, 'room:joined');
        p2.emit('room:join', { roomId: 'room_f023_b', name: 'P2' });
        await j2;

        const w1 = waitFor(watcher, 'room:spectated');
        watcher.emit('room:spectate', { roomId: 'room_f023_a', name: '路人' });
        await w1;
        expect((await fetchRooms(port)).rooms.find((r) => r.roomId === 'room_f023_a')?.spectatorCount).toBe(1);

        // 切房观战 B:旧代码只覆盖 socket.data.roomId,A 房 spectator 残留(计数虚高+双路投影)→ 红
        const w2 = waitFor(watcher, 'room:spectated');
        watcher.emit('room:spectate', { roomId: 'room_f023_b', name: '路人' });
        await w2;
        const roomsNow = await fetchRooms(port);
        expect(roomsNow.rooms.find((r) => r.roomId === 'room_f023_a')?.spectatorCount).toBe(0);
        expect(roomsNow.rooms.find((r) => r.roomId === 'room_f023_b')?.spectatorCount).toBe(1);
      } finally {
        for (const c of clients) c.disconnect();
        await new Promise<void>((resolve) => handle.io.close(() => resolve()));
      }
    } finally {
      // 无全局态
    }
  });

  it('P3-2 持座者观战被拒:座位与观战身份互斥(旧实现叠双路 game:state 必红)', async () => {
    const clients: ClientSocket[] = [];
    try {
      const handle = startServer({ port: 0 });
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      try {
        const p1 = await connectClient(url, clients);
        const p2 = await connectClient(url, clients);
        const roomId = await setup1v1(url, [p1, p2]); // p1/p2 已入座开局

        // 持座玩家请求观战本房:旧代码放行 → 玩家流+观战蒙版流双路灌入 → 红
        const failP = waitFor(p1, 'room:spectateFailed');
        p1.emit('room:spectate', { roomId, name: 'P1' });
        expect((await failP).reason).toBeTruthy();
        expect((await fetchRooms(port)).rooms.find((r) => r.roomId === roomId)?.spectatorCount).toBe(0);
      } finally {
        for (const c of clients) c.disconnect();
        await new Promise<void>((resolve) => handle.io.close(() => resolve()));
      }
    } finally {
      // 无全局态
    }
  });
});
