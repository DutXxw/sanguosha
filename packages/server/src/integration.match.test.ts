import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { startServer, ServerHandle } from './index.js';

// AuthService (AC-6) 要求 JWT_SECRET 才肯启动——测试进程不读 .env，就地提供
process.env.JWT_SECRET ??= 'test-secret-for-f006-integration';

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
    const timer = setTimeout(() => reject(new Error('connect timeout')), 3000);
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
    const timer = setTimeout(() => reject(new Error(`timeout waiting "${event}"`)), 3000);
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

  it('非 1v1 mode 被白名单显式拒绝', async () => {
    const c = await connect();
    const rejP = waitFor(c, 'match:rejected');
    c.emit('match:join', { name: 'Carol', mode: 'identity-5' });

    const data = await rejP;
    expect(data.reason).toContain('identity-5');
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
});
