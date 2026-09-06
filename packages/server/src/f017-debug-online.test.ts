import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'net';
import type { Socket as ClientSocket } from 'socket.io-client';
import { startServer, resolveDebugEnabled, type ServerHandle } from './index.js';
import { connectClient, waitFor } from './integration.helpers.js';

/**
 * F017 批2(spec §批2):在线调试端点集成——server 级显式开关(默认关,安全
 * 边界 author 自决落 spec)、caller 在房纵深防御、命令面与批1 同构、变更后
 * 全房 broadcast(debugSyncState)、debugAction 落 F016(在线局同构审计)。
 * 全真 socket 路径(F022 P1 教训:合成布景掩盖集成面断裂)。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f017-debug-online';

// 真 socket 1v1 凑局+全链在 5s 默认预算贴边(identity8/5 同族教训)——放宽到 20s,
// 与 integration.helpers 内层 10s 预算严格分层(外>内,失败可归因)
vi.setConfig({ testTimeout: 20_000 });

async function post(port: number, path: string, body?: Record<string, unknown>): Promise<Response> {
  return fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

async function get(port: number, path: string): Promise<Response> {
  return fetch(`http://127.0.0.1:${port}${path}`);
}

async function listen(handle: ServerHandle): Promise<number> {
  await new Promise<void>((resolve) => {
    if (handle.httpServer.listening) return resolve();
    handle.httpServer.once('listening', () => resolve());
  });
  return (handle.httpServer.address() as AddressInfo).port;
}

interface QueryResult {
  players: { id: string; hp: number; maxHp: number; hand: unknown[] }[];
  drawPileTop: { id: string }[];
}

/** 1v1 真实凑局:match → 入座 → 选将 → 双 ready → game:start。返回房间坐标。 */
async function setup1v1(
  url: string,
  clients: ClientSocket[],
): Promise<{ roomId: string; playerIds: string[] }> {
  const matchedPs = clients.map((c) => waitFor(c, 'match:matched'));
  clients.forEach((c) => c.emit('match:join', { name: 'E2E', mode: '1v1' }));
  const roomId = (await matchedPs[0]).roomId;

  const joinedPs = clients.map((c) => waitFor(c, 'room:joined'));
  const choicePs = clients.map((c) => waitFor(c, 'room:heroChoices'));
  clients.forEach((c) => c.emit('room:join', { roomId, name: 'E2E' }));
  const joined = await Promise.all(joinedPs);
  const choices = await Promise.all(choicePs);
  const playerIds = joined.map((j) => `player_${j.playerId}`);
  choices.forEach((hc, i) => {
    clients[i].emit('room:selectHero', { heroId: (hc.heroChoices as string[])[0] });
  });

  const startPs = clients.map((c) => waitFor(c, 'game:start'));
  clients.forEach((c) => c.emit('room:ready', {}));
  await Promise.all(startPs);
  return { roomId, playerIds };
}

describe('F017 批2 AC-8:开关解析三态(resolveDebugEnabled 单源)', () => {
  it('env 缺省=false;SANGUOSHA_DEBUG 1/true=true;0/其他=严格 false;显式注入压过 env', () => {
    expect(resolveDebugEnabled(undefined, {})).toBe(false);
    expect(resolveDebugEnabled(undefined, { SANGUOSHA_DEBUG: '1' })).toBe(true);
    expect(resolveDebugEnabled(undefined, { SANGUOSHA_DEBUG: 'true' })).toBe(true);
    expect(resolveDebugEnabled(undefined, { SANGUOSHA_DEBUG: '0' })).toBe(false);
    expect(resolveDebugEnabled(undefined, { SANGUOSHA_DEBUG: 'yes' })).toBe(false);
    expect(resolveDebugEnabled(undefined, { SANGUOSHA_DEBUG: 'TRUE' })).toBe(false); // 显式值区分大小写
    // 显式注入压过 env(部署覆写面)
    expect(resolveDebugEnabled(false, { SANGUOSHA_DEBUG: '1' })).toBe(false);
    expect(resolveDebugEnabled(true, {})).toBe(true);
  });
});

describe('F017 批2 AC-7:默认关——403 显式拒绝 + probe 如实', () => {
  it('不传 debug 且 env 无:在线调试 403(不泄房间存在性)、probe enabled=false', async () => {
    const prev = process.env.SANGUOSHA_DEBUG;
    delete process.env.SANGUOSHA_DEBUG;
    try {
      const handle = startServer({ port: 0 });
      const port = await listen(handle);
      try {
        const probe = await get(port, '/api/debug/enabled');
        expect(probe.status).toBe(200);
        expect(((await probe.json()) as { enabled: boolean }).enabled).toBe(false);

        const denied = await post(port, '/api/rooms/any_room/debug/player_0', { cmd: 'query' });
        expect(denied.status).toBe(403);
        const body = (await denied.json()) as { error: string };
        expect(body.error).toContain('SANGUOSHA_DEBUG'); // 文案指路开启方式
      } finally {
        await new Promise<void>((resolve) => handle.httpServer.close(() => resolve()));
      }
    } finally {
      if (prev === undefined) delete process.env.SANGUOSHA_DEBUG;
      else process.env.SANGUOSHA_DEBUG = prev;
    }
  });

  it('AC-8 集成面:显式 options.debug=false 压过 env SANGUOSHA_DEBUG=1', async () => {
    const prev = process.env.SANGUOSHA_DEBUG;
    process.env.SANGUOSHA_DEBUG = '1';
    try {
      const handle = startServer({ port: 0, debug: false });
      const port = await listen(handle);
      try {
        const probe = await get(port, '/api/debug/enabled');
        expect(((await probe.json()) as { enabled: boolean }).enabled).toBe(false);
        const denied = await post(port, '/api/rooms/r/debug/player_0', { cmd: 'query' });
        expect(denied.status).toBe(403);
      } finally {
        await new Promise<void>((resolve) => handle.httpServer.close(() => resolve()));
      }
    } finally {
      if (prev === undefined) delete process.env.SANGUOSHA_DEBUG;
      else process.env.SANGUOSHA_DEBUG = prev;
    }
  });
});

describe('F017 批2 AC-9/10/11:在线调试全链(真 socket 1v1)', () => {
  it('probe true → caller 边界 → query 全量 → setHp 钳制+全房广播 → dealTop → F016 落盘', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'f017-online-log-'));
    const prevLogDir = process.env.SANGUOSHA_GAME_LOG_DIR;
    process.env.SANGUOSHA_GAME_LOG_DIR = tmpDir; // 在线局 attach 走 env(GameRoom.startGame)

    const clients: ClientSocket[] = [];
    try {
      const handle = startServer({ port: 0, debug: true });
      const port = await listen(handle);
      const url = `http://127.0.0.1:${port}`;
      try {
        // AC-7 反面:开关开 → probe true
        const probe = await get(port, '/api/debug/enabled');
        expect(((await probe.json()) as { enabled: boolean }).enabled).toBe(true);

        const { roomId, playerIds } = await (async () => {
          await Promise.all([connectClient(url, clients), connectClient(url, clients)]);
          return setup1v1(url, clients);
        })();

        // AC-9 caller 边界:不在房 403(纵深防御)/房不存在 404/无对局房 404
        const outsider = await post(port, `/api/rooms/${roomId}/debug/player_9`, { cmd: 'query' });
        expect(outsider.status).toBe(403);
        const noRoom = await post(port, '/api/rooms/no_such_room/debug/player_0', { cmd: 'query' });
        expect(noRoom.status).toBe(404);

        // AC-10 query 全量(调试信任面:他人手牌如实可见)
        const qr = await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, { cmd: 'query' });
        expect(qr.status).toBe(200);
        const q = ((await qr.json()) as { result: QueryResult }).result;
        expect(q.players).toHaveLength(2);
        expect(q.players[0].hand.length).toBeGreaterThan(0);
        expect(q.players[1].hand.length).toBeGreaterThan(0);

        // 白名单 400 面与批1 同构
        expect((await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, { cmd: 'nuke' })).status).toBe(400);
        expect((await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, { cmd: 'dealTop', cardIds: [] })).status).toBe(400);
        expect((await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, { cmd: 'setHp', playerId: playerIds[1], hp: 'five' })).status).toBe(400);

        // AC-10 setHp 钳制 + 全房广播:监听先于变更(开局后无自动广播源,
        // 双方均真人无 AI——首个 game:state 即调试 syncState)
        const statePs = clients.map((c) => waitFor(c, 'game:state'));
        const hr = await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, {
          cmd: 'setHp', playerId: playerIds[1], hp: -5,
        });
        expect(hr.status).toBe(200);
        expect(((await hr.json()) as { result: { applied: number } }).result.applied).toBe(0);
        const states = await Promise.all(statePs);
        for (const s of states) {
          const target = (s.players as { id: string; hp: number }[]).find((p) => p.id === playerIds[1]);
          expect(target?.hp).toBe(0); // 双端都看到钳制后新血量(F022 教训:变更须对真实使用可见)
        }

        // dealTop ok/missing 如实
        const topId = q.drawPileTop[0].id;
        const dr = await post(port, `/api/rooms/${roomId}/debug/${playerIds[0]}`, {
          cmd: 'dealTop', cardIds: [topId, 'ghost'],
        });
        expect(dr.status).toBe(200);
        const d = (await dr.json()) as { result: { ok: string[]; missing: string[] } };
        expect(d.result.ok).toEqual([topId]);
        expect(d.result.missing).toEqual(['ghost']);

        // AC-11 在线局 debugAction 落 F016 JSONL(setHp×1 + dealTop×1)
        const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
        const file = fs.readdirSync(dayDir)[0];
        const lines = fs.readFileSync(path.join(dayDir, file), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
        const debugCmds = lines.filter((l) => l.type === 'debugAction').map((l: { data: { cmd: string } }) => l.data.cmd);
        expect(debugCmds).toEqual(['setHp', 'dealTop']);
      } finally {
        // 拆卸序(discover 于本用例):socket 连接挂着时 httpServer.close() 永不回调
        // (close 等 open connections)——先断客户端再 io.close(内部连带关 http server,
        // identity8 同款);先 close server 后 disconnect = 死锁
        for (const c of clients) c.disconnect();
        await new Promise<void>((resolve) => handle.io.close(() => resolve()));
      }
    } finally {
      if (prevLogDir === undefined) delete process.env.SANGUOSHA_GAME_LOG_DIR;
      else process.env.SANGUOSHA_GAME_LOG_DIR = prevLogDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
