import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { startServer, ServerHandle } from './index.js';

/**
 * 方向 A（owner 决策前的自决质量项）：
 * identity-5 五人局「凑局→入座→选将→ready→开局」socket 实战全链验证。
 * F006 P3 已验证凑局+入座；本文件补齐砚砚复审指出的缺口——
 * GameRoom 5 人开局的实战路径从未走过。
 */

process.env.JWT_SECRET ??= 'test-secret-for-identity5-e2e';

// flake 第4次观测(2026-08-31 连跑复现实锤):vitest 默认测试级超时 5s,本文件全链
// (connect×5+match+join+选将+ready+开局)在资源竞争下贴边——主因。放宽到 20s,
// 与 offline.test.ts 显式预算先例对齐;失败判定逻辑不变,只是不再把竞争慢轮误判为红。
vi.setConfig({ testTimeout: 20_000 });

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
    // 5s:连跑 engine 后资源竞争放大建连耗时(flake 第3次观测线索,2026-08-30 对齐)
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
    const timer = setTimeout(() => reject(new Error(`timeout waiting "${event}"`)), 5000);
    socket.once(event, (data: Record<string, any>) => {
      clearTimeout(timer);
      resolve(data ?? {});
    });
  });
}

/** 五人全链就位：match 凑局 → 入座 → 按各自 heroChoices 选将（不预设具体武将） */
async function setupFiveIdentity5(): Promise<ClientSocket[]> {
  const clients = await Promise.all(Array.from({ length: 5 }, () => connect()));

  const matchedPs = clients.map((c) => waitFor(c, 'match:matched'));
  clients.forEach((c) => c.emit('match:join', { name: 'E2E', mode: 'identity-5' }));
  const matcheds = await Promise.all(matchedPs);
  const roomId = matcheds[0].roomId;

  // 教训（本轮实测踩中）：room:heroChoices 与 room:joined 在入座瞬间同时单发，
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

describe('方向A: identity-5 五人局开局全链（socket 实战）', () => {
  it('凑局→入座→选将→全 ready→game:start 到达全员', async () => {
    const clients = await setupFiveIdentity5();

    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    clients.forEach((c) => c.emit('room:ready'));
    const starts = await Promise.all(startPs);

    // 开局广播全员可达，且都描述同一个 5 人局
    expect(starts).toHaveLength(5);
    for (const s of starts) {
      const players = s.players as Array<Record<string, any>>;
      expect(players).toHaveLength(5);
    }
  });

  it('身份视角防作弊：开局公开仅主公；game:state 中他人身份不可见（laten bug 回归护栏）', async () => {
    const clients = await setupFiveIdentity5();

    // 先听后发：game:start 与 game:state 在最后一 ready 时同时下发
    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    const statePs = clients.map((c) => waitFor(c, 'game:state'));
    clients.forEach((c) => c.emit('room:ready'));
    const starts = await Promise.all(startPs);

    // game:start 公开契约：仅主公亮明身份（座位序映射 IDENTITY_5[0]='lord'），其余 unknown
    const seat0LordPublic = (starts[0].players as Array<Record<string, any>>)[0].identity;
    expect(seat0LordPublic).toBe('lord');
    for (const s of starts) {
      const ids = (s.players as Array<Record<string, any>>).map((p) => p.identity);
      expect(ids[0]).toBe('lord');
      expect(ids.slice(1)).toEqual(['unknown', 'unknown', 'unknown', 'unknown']);
    }

    // game:state 分发：每人知道自己身份 + 主公已公开 + 其余他人身份必须 unknown
    const states = await Promise.all(statePs);

    const expectedSeats = ['lord', 'loyalist', 'rebel', 'rebel', 'spy'];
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
    const clients = await setupFiveIdentity5();

    const startPs = clients.map((c) => waitFor(c, 'game:start'));
    const statePs = clients.map((c) => waitFor(c, 'game:state'));
    clients.forEach((c) => c.emit('room:ready'));
    await Promise.all(startPs);

    const states = await Promise.all(statePs);

    // 主公先行（engine: currentTurnIndex = indexOf('lord') = 座位0）
    const playerIds = (states[0].players as Array<Record<string, any>>).map((p) => p.id);
    expect(states[0].currentPlayerId).toBe(playerIds[0]);

    // 手牌视角：自家全明牌且不少于起手数（主公 game:state 抵达时或已过摸牌阶段=6 张，
    // 不耦合引擎回合细节）；他人视角手牌只显示背面。跨视角手牌数一致性由蒙版保证。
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
    // 开局运行态不变量：人人体力=上限（engine 给主公 maxHp+1 后仍满值；
    // 各武将 maxHp 不同，不跨玩家比差值）
    const st0 = states[0];
    for (const p of st0.players as Array<Record<string, any>>) {
      expect(Number(p.hp), `${p.id} 开局应满体力`).toBe(Number(p.maxHp));
    }
  });
});
