import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { startServer, ServerHandle } from './index.js';

// AuthService (AC-6) 要求 JWT_SECRET 才肯启动——测试进程不读 .env，就地提供
process.env.JWT_SECRET ??= 'test-secret-for-f006-integration';

// flake 第4次观测同族护栏:队列级链路较轻,预算 10s( heavy E2E 文件为 20s)
vi.setConfig({ testTimeout: 10_000 });

/**
 * F006 P4: socket 级集成测试。
 * index.ts 可测化后（startServer({port})），这里用真实 socket.io 客户端
 * 走「match:join → matched → room:join 入座」全链，覆盖此前单测够不到的
 * io 层路由 / 白名单 / 断线出队。
 */

const ACTIVE_CLIENTS: ClientSocket[] = [];

let handle: ServerHandle;
let url: string;

beforeAll(async () => {
  handle = startServer({ port: 0 }); // OS 分配端口，避免与 dev/CI 冲突
  await new Promise<void>((resolve) => {
    if (handle.httpServer.listening) return resolve();
    handle.httpServer.once('listening', () => resolve());
  });
  const addr = handle.httpServer.address() as AddressInfo;
  url = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  for (const c of ACTIVE_CLIENTS) c.disconnect();
  await new Promise<void>((resolve) => handle.io.close(() => resolve()));
});

function connect(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const c = ioClient(url, { transports: ['websocket'], reconnection: false });
    ACTIVE_CLIENTS.push(c);
    // 5s:与 identity 系 E2E 惯例对齐——连跑 engine 后资源竞争会放大真实 socket 建连耗时(flake 第3次观测线索)
    const timer = setTimeout(() => reject(new Error('connect timeout')), 5000);
    c.on('connect', () => {
      clearTimeout(timer);
      resolve(c);
    });
    c.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitFor(socket: ClientSocket, event: string): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    // 5s:与 identity 系 waitFor 预算对齐(match 原为全仓最紧的 3s 事件预算)
    const timer = setTimeout(() => reject(new Error(`timeout waiting "${event}"`)), 5000);
    socket.once(event, (data: Record<string, any>) => {
      clearTimeout(timer);
      resolve(data ?? {});
    });
  });
}

describe('F006 P4: 匹配→入座 socket 全链（真实连接）', () => {
  it('双人 join → 双方收同一 roomId 的 matched → 常规 room:join 入座成功', async () => {
    const [c1, c2] = await Promise.all([connect(), connect()]);
    const m1p = waitFor(c1, 'match:matched');
    const m2p = waitFor(c2, 'match:matched');

    c1.emit('match:join', { name: 'Alice' });
    c2.emit('match:join', { name: 'Bob' });

    const [m1, m2] = await Promise.all([m1p, m2p]);
    expect(m1.roomId).toBe(m2.roomId);
    expect(String(m1.roomId)).toMatch(/^match_/);

    // 成局后走既有 room:join 路径入座（客户端 MatchClient 的既定设计）
    const j1p = waitFor(c1, 'room:joined');
    const j2p = waitFor(c2, 'room:joined');
    c1.emit('room:join', { roomId: m1.roomId, name: 'Alice' });
    c2.emit('room:join', { roomId: m1.roomId, name: 'Bob' });

    const [r1, r2] = await Promise.all([j1p, j2p]);
    expect(r1.playerId).toBe(0);
    expect(r2.playerId).toBe(1);
  });

  it('排队中断线 → 自动出队（防幽灵占位导致成局死房）', async () => {
    const c1 = await connect();
    c1.emit('match:join', { name: 'Dave' });
    await waitFor(c1, 'match:queued');
    expect(handle.matchQueue.getQueueLength('1v1')).toBe(1);

    c1.disconnect();
    // server 端处理 disconnect 是异步到达的，轮询至出队完成
    await vi.waitFor(
      () => {
        expect(handle.matchQueue.getQueueLength('1v1')).toBe(0);
      },
      { timeout: 3000 },
    );
  });

  it('cancel 收 canceled ack；未排队者 cancel 得 mode=null', async () => {
    const c = await connect();
    c.emit('match:join', { name: 'Eve' });
    await waitFor(c, 'match:queued');

    const ackP = waitFor(c, 'match:canceled');
    c.emit('match:cancel');
    expect((await ackP).mode).toBe('1v1');

    const idleAckP = waitFor(c, 'match:canceled');
    c.emit('match:cancel'); // 已经不在队列里
    expect((await idleAckP).mode).toBeNull();
  });

  // ===== F006 Phase 3: identity-5 白名单放开，5 人凑局 =====

  it('identity-5: 5 客户端凑局 → 全员 matched 同一房 → room:join 座位号 0..4', async () => {
    const clients = await Promise.all(Array.from({ length: 5 }, (_, i) => connect()));

    // 全员先注册 matched 监听再发 join（与既有模式一致：先听后发无竞态窗口）
    const matchedPs = clients.map((c) => waitFor(c, 'match:matched'));
    clients.forEach((c, i) => c.emit('match:join', { name: `ID5_P${i}`, mode: 'identity-5' }));

    const matcheds = await Promise.all(matchedPs);
    const roomIds = new Set(matcheds.map((m) => m.roomId));
    expect(roomIds.size).toBe(1);
    expect(matcheds.every((m) => m.mode === 'identity-5')).toBe(true);
    const roomId = matcheds[0].roomId;

    // 成局后全员走常规 room:join 入座（GameRoom identity-5 容量=5）
    const joinedPs = clients.map((c) => waitFor(c, 'room:joined'));
    clients.forEach((c) => c.emit('room:join', { roomId, name: 'ID5' }));

    const joined = await Promise.all(joinedPs);
    expect(joined.map((j) => j.playerId).sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('排队不满不成局：identity-5 凑到 3 人仍 queued，且与 1v1 道互不干扰', async () => {
    // 1v1 先独立成局（分道验证）
    const [soloA, soloB] = await Promise.all([connect(), connect()]);
    const pa = waitFor(soloA, 'match:matched');
    const pb = waitFor(soloB, 'match:matched');
    soloA.emit('match:join', { name: 'SoloA' });
    soloB.emit('match:join', { name: 'SoloB' });
    await Promise.all([pa, pb]);

    // identity-5 只凑 3 人 → 全员 queued，不成局
    const queuedClients = await Promise.all([connect(), connect(), connect()]);
    for (const [c, i] of queuedClients.map((c, i) => [c, i] as const)) {
      c.emit('match:join', { name: `I${i}`, mode: 'identity-5' });
      await waitFor(c, 'match:queued');
    }

    expect(handle.matchQueue.getQueueLength('identity-5')).toBe(3);
    expect(handle.matchQueue.getQueueLength('1v1')).toBe(0); // 1v1 已成局清空

    // 自清理：不留 queued 残队污染后续用例（队列无跨用例 reset API，出队即控场）
    for (const c of queuedClients) {
      c.emit('match:cancel');
      await waitFor(c, 'match:canceled');
    }
    expect(handle.matchQueue.getQueueLength('identity-5')).toBe(0);
  });

  it('identity-8 放行：入队不被拒（原拒绝护栏随白名单放开翻转为放行断言）', async () => {
    const c = await connect();
    const qP = waitFor(c, 'match:queued');
    c.emit('match:join', { name: 'Big', mode: 'identity-8' });

    const data = await qP;
    expect(data.mode).toBe('identity-8');

    // 自清理：不让残队留幽灵占位污染本文件后续（Phase 3 踩过的教训）——排空有断言背书
    c.emit('match:cancel');
    await waitFor(c, 'match:canceled');
    expect(handle.matchQueue.getQueueLength('identity-8')).toBe(0);
  });
});
