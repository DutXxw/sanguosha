import { describe, it, expect, vi } from 'vitest';
import type { Socket as ClientSocket } from 'socket.io-client';
import { GameRoom } from './GameRoom.js';
import { startServer, type ServerHandle } from './index.js';
import { connectClient, waitFor } from './integration.helpers.js';
import { STANDARD_HEROES } from '@sanguosha/engine';
import type { AddressInfo } from 'net';

/**
 * F024 断线重连增强——座位凭据化(spec §AC):GameRoom 单元(三态重连/token 零泄漏)
 * + 真 socket E2E(token 下发→断线→劫持拒→对 token 认领恢复)。
 * 安全边界:重连凭据=座位级 bearer token(name 房间内公开可抄,name-only 认领
 * =局中座位劫持作弊面);token 只经 room:joined 单播达本人,永不进广播面。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f024-reconnect';
vi.setConfig({ testTimeout: 20_000 });

const SEAT_HEROES = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
const tick = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

/** identity-5 直驱房间:5 人各选各座武将+全 ready → 开局(座位序=加入序) */
function setupRunningRoom() {
  const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
  const emitToRoom = vi.fn();
  const room = new GameRoom(
    'room_f024_unit',
    { mode: 'identity-5' },
    (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
    emitToRoom,
  );
  for (let i = 0; i < 5; i++) {
    room.addPlayer(`s${i}`, `P${i}`);
    const player = (room as unknown as { players: { socketId: string; heroChoices: string[] }[] }).players
      .find((p) => p.socketId === `s${i}`);
    if (player) player.heroChoices = [...STANDARD_HEROES.map((h) => h.id)];
    room.selectHero(`s${i}`, SEAT_HEROES[i]);
    room.setReady(`s${i}`, true);
  }
  return { room, toPlayer, emitToRoom };
}

describe('F024 GameRoom 单元:座位凭据三态重连', () => {
  it('AC-5 token 下发面:每座位 token 唯一;开局至今全部广播/per-player 载荷零 token 泄漏', async () => {
    const { room, toPlayer, emitToRoom } = setupRunningRoom();
    await tick();
    const tokens = ['s0', 's1', 's2', 's3', 's4'].map((id) => room.getReconnectToken(id));
    tokens.forEach((t) => expect(typeof t).toBe('string'));
    expect(new Set(tokens).size).toBe(5); // 座位间互异(不可互认)

    // 泄漏扫描:开局流程产生过的所有广播(emitToRoom)+逐玩家投影(toPlayer)
    // 载荷里不得出现任何座位 token 值——token 只走 room:joined 单播(经 index.ts,
    // GameRoom 结构上接触不到该出口)
    const serialized = JSON.stringify({ toPlayer, broadcast: emitToRoom.mock.calls });
    for (const t of tokens) expect(serialized).not.toContain(t);
  });

  it('AC-1 正确 token:三态 reconnected+座位认领+playerReconnected 广播', async () => {
    const { room, emitToRoom } = setupRunningRoom();
    await tick();
    const token0 = room.getReconnectToken('s0');

    room.removePlayer('s0');
    expect(room.getPlayerCount()).toBe(4);

    const result = room.reconnectPlayer('s0new', 'P0', token0);
    expect(result).toBe('reconnected');
    expect(room.getPlayerCount()).toBe(5);
    expect(room.getSocketId('player_0')).toBe('s0new');
    expect(emitToRoom).toHaveBeenCalledWith(
      'room:playerReconnected',
      expect.objectContaining({ playerId: 'player_0', name: 'P0' }),
    );
  });

  it('AC-2 错 token:bad-token 拒+座位保持断线原态+原 token 仍可认领(座位未被污染)', async () => {
    const { room } = setupRunningRoom();
    await tick();
    const token0 = room.getReconnectToken('s0');

    room.removePlayer('s0');
    expect(room.reconnectPlayer('attacker', 'P0', 'hijack-attempt')).toBe('bad-token');
    expect(room.getPlayerCount()).toBe(4); // 座位未被占

    // 座位未被污染:本人原 token 仍可认领
    expect(room.reconnectPlayer('s0back', 'P0', token0)).toBe('reconnected');
  });

  it('AC-2 缺 token:undefined 亦拒(bearer 语义——知道名字不构成凭据)', async () => {
    const { room } = setupRunningRoom();
    await tick();
    room.removePlayer('s0');
    expect(room.reconnectPlayer('attacker', 'P0')).toBe('bad-token');
    expect(room.getPlayerCount()).toBe(4);
  });

  it('AC-3 他人 token:凭据绑座位非绑房间——合法 token 碰别人座位同样拒', async () => {
    const { room } = setupRunningRoom();
    await tick();
    const token1 = room.getReconnectToken('s1');
    room.removePlayer('s0');
    expect(room.reconnectPlayer('attacker', 'P0', token1!)).toBe('bad-token');
    expect(room.getPlayerCount()).toBe(4);
  });

  it('AC-4 no-seat:未开局无此名座/局中未知名 → no-seat(回落新入座路径)', async () => {
    // 未开局:座位整删制,断线者不存在 → no-seat(正常走 addPlayer 新入座)
    const fresh = new GameRoom('room_f024_fresh', { mode: 'identity-5' }, vi.fn(), vi.fn());
    fresh.addPlayer('only', 'Only');
    expect(fresh.reconnectPlayer('newcomer', 'Ghost')).toBe('no-seat');

    // 局中:未知名字 → no-seat(index.ts 回落 addPlayer → game started 拒绝面,既有行为)
    const { room } = setupRunningRoom();
    await tick();
    room.removePlayer('s0');
    expect(room.reconnectPlayer('newcomer', 'Unknown')).toBe('no-seat');
  });

  it('F025 AC-6 同名双断线:各 token 各自认领本座,不因 find 首匹配误拒', async () => {
    // 双座位同名 'Twin'(addPlayer 无重名拒绝=赛前重名非目标面);双双断线后
    // 先认领第二座位:现行 find(disconnected && name) 首匹配座位0 → token1
    // 比对座位0 凭据 false → bad-token 误拒(F024 review 002142 留观①)
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f025_twin',
      { mode: 'identity-5' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      vi.fn(),
    );
    const names = ['Twin', 'Twin', 'P2', 'P3', 'P4'];
    for (let i = 0; i < 5; i++) {
      room.addPlayer(`s${i}`, names[i]);
      const player = (room as unknown as { players: { socketId: string; heroChoices: string[] }[] }).players
        .find((p) => p.socketId === `s${i}`);
      if (player) player.heroChoices = [...STANDARD_HEROES.map((h) => h.id)];
      room.selectHero(`s${i}`, SEAT_HEROES[i]);
      room.setReady(`s${i}`, true);
    }
    await tick();
    const token0 = room.getReconnectToken('s0');
    const token1 = room.getReconnectToken('s1');
    room.removePlayer('s0');
    room.removePlayer('s1');

    // 先认领第二座位(误拒场景):token1 应认领 player_1 而非碰座位0 被拒
    expect(room.reconnectPlayer('s1back', 'Twin', token1)).toBe('reconnected');
    expect(room.getSocketId('player_1')).toBe('s1back');
    // 第一座位随后照常认领
    expect(room.reconnectPlayer('s0back', 'Twin', token0)).toBe('reconnected');
    expect(room.getSocketId('player_0')).toBe('s0back');
  });

  it('F025 AC-6 同名双断线:错 token 仍全拒(fail-closed 不因遍历放宽)', async () => {
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f025_twin2',
      { mode: 'identity-5' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      vi.fn(),
    );
    const names = ['Twin', 'Twin', 'P2', 'P3', 'P4'];
    for (let i = 0; i < 5; i++) {
      room.addPlayer(`s${i}`, names[i]);
      const player = (room as unknown as { players: { socketId: string; heroChoices: string[] }[] }).players
        .find((p) => p.socketId === `s${i}`);
      if (player) player.heroChoices = [...STANDARD_HEROES.map((h) => h.id)];
      room.selectHero(`s${i}`, SEAT_HEROES[i]);
      room.setReady(`s${i}`, true);
    }
    await tick();
    const token3 = room.getReconnectToken('s3'); // 第三方合法 token(绑座位3,非 Twin)
    room.removePlayer('s0');
    room.removePlayer('s1');
    expect(room.reconnectPlayer('attacker', 'Twin', token3!)).toBe('bad-token');
    expect(room.getPlayerCount()).toBe(3); // 两座位均未被占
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

describe('F024 E2E:座位凭据全链(下发→断线→劫持拒→认领恢复)', () => {
  it('AC-1/2/5:token 单播本人→断线→错 token joinFailed→对 token reconnected+投影恢复', async () => {
    const handle = startServer({ port: 0 });
    const clients: ClientSocket[] = [];
    try {
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      const a = await connectClient(url, clients);
      const b = await connectClient(url, clients);

      // 匹配 1v1(异名——同名是赛前重名非目标面,此处异名保重连无歧义)
      const matchedPs = [waitFor(a, 'match:matched'), waitFor(b, 'match:matched')];
      a.emit('match:join', { name: 'Alpha', mode: '1v1' });
      b.emit('match:join', { name: 'Bravo', mode: '1v1' });
      const roomId = (await matchedPs[0]).roomId as string;

      // 先听后发(flake 协议):joined/heroChoices 注册先于 join emit
      const joinedPs = [waitFor(a, 'room:joined'), waitFor(b, 'room:joined')];
      const choicePs = [waitFor(a, 'room:heroChoices'), waitFor(b, 'room:heroChoices')];
      a.emit('room:join', { roomId, name: 'Alpha' });
      b.emit('room:join', { roomId, name: 'Bravo' });
      const [ja, jb] = await Promise.all(joinedPs);
      expect(typeof ja.token).toBe('string'); // AC-5:token 随 room:joined 单播本人
      expect(typeof jb.token).toBe('string');
      expect(ja.token).not.toBe(jb.token);

      const choices = await Promise.all(choicePs);
      const startPs = [waitFor(a, 'game:start'), waitFor(b, 'game:start')];
      a.emit('room:selectHero', { heroId: choices[0].heroChoices[0] });
      b.emit('room:selectHero', { heroId: choices[1].heroChoices[0] });
      a.emit('room:ready', {});
      b.emit('room:ready', {});
      await Promise.all(startPs);

      // Alpha 局中断线
      a.disconnect();
      await tick(300);

      // 劫持者:知道名字(房间公开面),错 token → joinFailed(旧实现此处直接得座)
      const attacker = await connectClient(url, clients);
      const failP = waitFor(attacker, 'room:joinFailed');
      attacker.emit('room:join', { roomId, name: 'Alpha', token: 'hijack-attempt' });
      const fail = await failP;
      expect(fail.reason).toBe('Reconnect token mismatch');

      // 座位未被污染:同一 socket 换对 token 认领成功(模拟刷新重连)
      const rejoinP = waitFor(attacker, 'room:joined');
      const stateP = waitFor(attacker, 'game:state');
      const reconnectedBroadcastP = waitFor(b, 'room:playerReconnected');
      attacker.emit('room:join', { roomId, name: 'Alpha', token: ja.token });
      const jr = await rejoinP;
      expect(jr.reconnected).toBe(true);
      expect(jr.token).toBe(ja.token); // 座位级稳定 token(重连不轮换)
      await reconnectedBroadcastP;
      await stateP; // 认领后收到专属视角投影
    } finally {
      clients.forEach((c) => c.disconnect());
      handle.httpServer.close();
    }
  });
});
