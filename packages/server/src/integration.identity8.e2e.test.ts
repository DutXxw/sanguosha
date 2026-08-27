import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { startServer, ServerHandle } from './index.js';

/**
 * F006 后续阶段（owner「继续开发」拍板放行 identity-8）：
 * identity-8 八人局「凑局→入座→选将→ready→开局」socket 实战全链验证。
 * 模式沿用 integration.identity5.e2e.test.ts——5 人版首跑抓出过 game:state
 * 身份泄漏洞，本文件是同一族漏洞在 8 人局的回归护栏。
 */

process.env.JWT_SECRET ??= 'test-secret-for-identity8-e2e';

const CLIENTS: ClientSocket[] = [];
let handle: ServerHandle;
let url: string;

beforeAll(async () => {
  handle = startServer({ port: 0 });
  await new Promise<void>((resolve) => {
    if (handle.httpServer.listening) return resolve();
    handle.httpServer.once('listening', () => resolve());
  });
  url = `http://127.0.0.1:${(handle.httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const c of CLIENTS) c.disconnect();
  await new Promise<void>((resolve) => handle.io.close(() => resolve()));
});

function connect(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const c = ioClient(url, { transports: ['websocket'], reconnection: false });
    CLIENTS.push(c);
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
    const timer = setTimeout(() => reject(new Error(`timeout waiting "${event}"`)), 5000);
    socket.once(event, (data: Record<string, any>) => {
      clearTimeout(timer);
      resolve(data ?? {});
    });
  });
}

/** 八人全链就位：match 凑局 → 入座 → 按各自 heroChoices 选将（不预设具体武将） */
async function setupEightIdentity8(): Promise<ClientSocket[]> {
  const clients = await Promise.all(Array.from({ length: 8 }, () => connect()));

  const matchedPs = clients.map((c) => waitFor(c, 'match:matched'));
  clients.forEach((c) => c.emit('match:join', { name: 'E2E', mode: 'identity-8' }));
  const matcheds = await Promise.all(matchedPs);
  const roomIds = new Set(matcheds.map((m) => m.roomId));
  if (roomIds.size !== 1) throw new Error(`凑局应全员同房，实得 ${roomIds.size} 个 roomId`);
  const roomId = matcheds[0].roomId;

  // 教训（identity5 版实测踩中）：room:heroChoices 与 room:joined 在入座瞬间同时单发，
  // 监听必须先于 emit 注册，否则事件已逝 once 永不再触发
  const joinedPs = clients.map((c) => waitFor(c, 'room:joined'));
  const choicePs = clients.map((c) => waitFor(c, 'room:heroChoices'));
  // 依序入座保证座位序=client 序（身份表按座位分配，lord=座位0）
  for (const c of clients) {
    c.emit('room:join', { roomId, name: 'E2E' });
  }
  await Promise.all(joinedPs);
  const choices = await Promise.all(choicePs);

  // 选将：以服务端下发的 heroChoices 为准（数据驱动，不硬编码武将池）
  choices.forEach((hc, i) => {
    const first = (hc.heroChoices as Array<string | { id: string }>)[0];
    clients[i].emit('room:selectHero', { heroId: typeof first === 'string' ? first : first.id });
  });

  return clients;
}

describe('F006 后续阶段: identity-8 八人局开局全链（socket 实战）', () => {
  it('凑局→入座→选将→全 ready→game:start 到达全员', async () => {
    const clients = await setupEightIdentity8();

    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    clients.forEach((c) => c.emit('room:ready'));
    const starts = await Promise.all(startPs);

    // 开局广播全员可达，且都描述同一个 8 人局
    expect(starts).toHaveLength(8);
    for (const s of starts) {
      const players = s.players as Array<Record<string, any>>;
      expect(players).toHaveLength(8);
    }
  });

  it('身份视角防作弊：开局公开仅主公；game:state 中他人身份不可见（IDENTITY_8 视角矩阵护栏）', async () => {
    const clients = await setupEightIdentity8();

    // 先听后发：game:start 与 game:state 在最后一 ready 时同时下发
    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    const statePs = clients.map((c) => waitFor(c, 'game:state'));
    clients.forEach((c) => c.emit('room:ready'));
    const starts = await Promise.all(startPs);

    // game:start 公开契约：仅主公亮明身份（座位序映射 IDENTITY_8[0]='lord'），其余 unknown
    for (const s of starts) {
      const ids = (s.players as Array<Record<string, any>>).map((p) => p.identity);
      expect(ids[0]).toBe('lord');
      expect(ids.slice(1)).toEqual([
        'unknown', 'unknown', 'unknown', 'unknown',
        'unknown', 'unknown', 'unknown',
      ]);
    }

    // game:state 分发：每人知道自己身份 + 主公已公开 + 其余他人身份必须 unknown。
    // expectedSeats 与 engine Game.ts IDENTITY_8 表逐位一致：
    // [lord, loyalist, loyalist, rebel, rebel, rebel, rebel, spy]
    const states = await Promise.all(statePs);

    const expectedSeats = ['lord', 'loyalist', 'loyalist', 'rebel', 'rebel', 'rebel', 'rebel', 'spy'];
    states.forEach((st, viewerSeat) => {
      const visible = (st.players as Array<Record<string, any>>).map((p) => p.identity);
      visible.forEach((identity, seat) => {
        if (seat === viewerSeat) {
          expect(identity, `viewer=${viewerSeat} 自见 seat=${seat}`).toBe(expectedSeats[seat]);
        } else if (seat === 0) {
          expect(identity, `viewer=${viewerSeat} 主公座公开`).toBe('lord');
        } else {
          expect(identity, `viewer=${viewerSeat} 不得窥探 seat=${seat}`).toBe('unknown');
        }
      });
    });
  });

  it('开局运行态：当前行动者=主公座位0，各视角手牌仅自见明牌', async () => {
    const clients = await setupEightIdentity8();

    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    const statePs = clients.map((c) => waitFor(c, 'game:state'));
    clients.forEach((c) => c.emit('room:ready'));
    await Promise.all(startPs);

    const states = await Promise.all(statePs);

    // 主公先行（engine: currentTurnIndex = indexOf('lord') = 座位0）
    const playerIds = (states[0].players as Array<Record<string, any>>).map((p) => p.id);
    expect(states[0].currentPlayerId).toBe(playerIds[0]);

    // 手牌视角：自家全明牌且不少于起手数；他人视角手牌只显示背面
    states.forEach((st, viewerSeat) => {
      const players = st.players as Array<Record<string, any>>;
      players.forEach((p, seat) => {
        const hand = p.hand as Array<Record<string, any>>;
        if (seat === viewerSeat) {
          expect(hand.length).toBeGreaterThanOrEqual(4);
          expect(hand.every((card) => card.name !== 'card_back')).toBe(true);
        } else {
          expect(hand.every((card) => card.name === 'card_back')).toBe(true);
        }
      });
    });
    // 开局运行态不变量：人人体力=上限（各武将 maxHp 不同，不跨玩家比差值）
    const st0 = states[0];
    for (const p of st0.players as Array<Record<string, any>>) {
      expect(Number(p.hp), `${p.id} 开局应满体力`).toBe(Number(p.maxHp));
    }
  });
});
