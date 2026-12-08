import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { Game, STANDARD_HEROES } from '@sanguosha/engine';
import { GameRoom } from './GameRoom.js';
import { MatchQueue } from './MatchQueue.js';
import { startServer } from './index.js';
import { httpJson, type HttpJsonResult } from './integration.helpers.js';

/**
 * F008 批1:mode 语义重整——server 面(红先绿后)。
 * spec: docs/features/F008-mode-split-kof.md §一/§二/§三批1。
 * 含 review 修点:server index.ts offline REST 映射层(L88)未入侦察表——
 * `mode` 来自 req.body 未校验,三元静默回落 identity-5;'kof'/垃圾 mode 会
 * 静默开错局(TS 抓不住)。本批改显式白名单拒绝,绝不静默降级。
 * F007 轮换接线本体见 f007-1v1-lineup.test.ts(本批迁移 mode:'kof');
 * engine 面矩阵见 packages/engine/test/f008-mode-split.test.ts。
 */

// AuthService (AC-6) 要求 JWT_SECRET 才肯启动——测试进程不读 .env,就地提供(integration 同范式)
process.env.JWT_SECRET ??= 'test-secret-for-f008-mode-split';

const POOL = STANDARD_HEROES.map((h) => h.id);

type AnyMode = '1v1' | 'kof' | 'identity-5' | 'identity-8';

function captureRoom(mode: AnyMode) {
  const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
  const room = new GameRoom(
    'room_f008',
    { mode },
    (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
    () => {},
  );
  return { room, toPlayer };
}

function getGame(room: GameRoom): Game {
  return (room as unknown as { game: Game }).game;
}

function heroChoicesOf(
  toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[],
  socketId: string,
): { heroChoices: string[]; mode?: string } {
  const entries = toPlayer.filter((e) => e.socketId === socketId && e.event === 'room:heroChoices');
  return entries[entries.length - 1]!.data as { heroChoices: string[]; mode?: string };
}

describe('F008 批1:GameRoom mode 分支搬移', () => {
  it("'1v1' 房单选池:heroChoices=3 随机候选(非全量池),载荷不带 mode 字段(claim 1/3 双兼容回落)", () => {
    const { room, toPlayer } = captureRoom('1v1');
    room.addPlayer('s1', 'A');
    const hc = heroChoicesOf(toPlayer, 's1');
    expect(hc.heroChoices).toHaveLength(3); // RED:当前下发全量池(轮换编队窗面)
    expect('mode' in hc).toBe(false); // RED:当前带 mode:'1v1'——'1v1' 房应缺省(新老 client 均回落单选)
  });

  it("'kof' 房编队池:heroChoices=全量池,载荷 mode='kof'(claim 2 前置)", () => {
    const { room, toPlayer } = captureRoom('kof');
    room.addPlayer('s1', 'A');
    const hc = heroChoicesOf(toPlayer, 's1');
    expect(hc.heroChoices.length).toBeGreaterThanOrEqual(POOL.length); // RED:当前落到 3 随机候选
    expect(hc.mode).toBe('kof'); // 守卫(载荷 mode 透传在案,拆分后不得丢)
  });

  it("selectLineup 门禁:仅 'kof' 房受理;'1v1' 房拒绝(门禁重排,claim 1)", () => {
    const v1 = captureRoom('1v1');
    v1.room.addPlayer('s1', 'A');
    expect(v1.room.selectLineup('s1', [POOL[0], POOL[1], POOL[2]])).toBe(false); // RED:当前受理

    const kof = captureRoom('kof');
    kof.room.addPlayer('s1', 'A');
    expect(kof.room.selectLineup('s1', [POOL[0], POOL[1], POOL[2]])).toBe(true); // RED:当前拒绝
  });

  it("selectHero 降级面:'kof' 房保留合成编队;'1v1' 房回归纯单选(不合成)", () => {
    const v1 = captureRoom('1v1');
    v1.room.addPlayer('s1', 'A');
    v1.room.selectHero('s1', v1.room.getPlayers()[0].heroChoices[0]);
    expect(v1.room.getPlayers()[0].lineup).toBeUndefined(); // RED:当前 synth 3 将(降级面已搬 kof)

    const kof = captureRoom('kof');
    kof.room.addPlayer('s1', 'A');
    const first = kof.room.getPlayers()[0].heroChoices[0];
    kof.room.selectHero('s1', first);
    expect(kof.room.getPlayers()[0].lineup).toHaveLength(3); // RED:当前不合成(老 client 兼容面应在 kof)
    expect(kof.room.getPlayers()[0].lineup![0]).toBe(first); // 所选将首发
  });

  it("开局投影:'kof' 房 engine 带 lineup(轮换激活);'1v1' 房无 lineup(legacy 单将)", async () => {
    const v1 = captureRoom('1v1');
    v1.room.addPlayer('s1', 'A');
    v1.room.addPlayer('s2', 'B');
    v1.room.selectHero('s1', v1.room.getPlayers()[0].heroChoices[0]);
    v1.room.selectHero('s2', v1.room.getPlayers()[1].heroChoices[0]);
    v1.room.setReady('s1', true);
    v1.room.setReady('s2', true);
    await new Promise((r) => setTimeout(r, 50)); // 开局装配
    expect(getGame(v1.room).getPlayer('player_0')!.lineup).toBeUndefined(); // RED:当前带 synth lineup(轮换误激活)

    const kof = captureRoom('kof');
    kof.room.addPlayer('s1', 'A');
    kof.room.addPlayer('s2', 'B');
    expect(kof.room.selectLineup('s1', [POOL[0], POOL[1], POOL[2]])).toBe(true);
    expect(kof.room.selectLineup('s2', [POOL[3], POOL[4], POOL[5]])).toBe(true);
    kof.room.setReady('s1', true);
    kof.room.setReady('s2', true);
    await new Promise((r) => setTimeout(r, 50));
    expect(getGame(kof.room).getPlayer('player_0')!.lineup).toEqual([POOL[0], POOL[1], POOL[2]]); // RED:当前 selectLineup 拒→无 lineup
  });
});

describe('F008 批1:MatchQueue 双队列(claim 5)', () => {
  it("'kof' 独立登记成局(groupSize=2),与 '1v1' 队列互不干扰", () => {
    const created: { roomId: string; mode: string }[] = [];
    const queue = new MatchQueue((roomId, mode) => created.push({ roomId, mode }));
    expect(queue.join('a', 'A', '1v1').status).toBe('queued');
    expect(queue.join('b', 'B', 'kof').status).toBe('queued'); // RED:当前抛「未登记 groupSize」
    expect(queue.getQueueLength('1v1')).toBe(1);
    expect(queue.getQueueLength('kof')).toBe(1);
    const r = queue.join('c', 'C', 'kof');
    expect(r.status).toBe('matched'); // RED
    expect(created).toEqual([{ roomId: (r as { roomId: string }).roomId, mode: 'kof' }]); // RED:成局 mode='kof'
    expect(queue.getQueueLength('1v1')).toBe(1); // kof 成局不动 1v1 队
  });
});

describe('F008 批1:offline REST 映射白名单(review 修点:显式拒绝,绝不静默降级)', () => {
  // node:http 通道(integration.helpers httpJson):E2E 请求与被测 transport 同栈,
  // 不受 undici WHATWG bad-port list 拒绝(startServer port:0 撞本机动态池内
  // 19 个封禁端口时 fetch 直接红——f023 flake 同根因,单源收口)
  async function postStart(port: number, body: Record<string, unknown>): Promise<HttpJsonResult> {
    return httpJson(port, '/api/offline/start', { method: 'POST', body });
  }

  it("垃圾 mode 显式 400——绝不静默回落 identity-5;'kof' 批 2 起放行(离线轴接线)", async () => {
    const { httpServer } = startServer({});
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const garbage = await postStart(port, { playerId: 'p_g', name: 'B', heroId: 'liubei', mode: 'ranked' });
      expect(garbage.status).toBe(400); // 垃圾值仍显式拒绝(白名单守卫永续)
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it("F008 批2:offline 'kof' 轴放行 → 200 且开 kof 双人轮换局(编队挂载+主公不加血)", async () => {
    const { httpServer } = startServer({});
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const kof = await postStart(port, { playerId: 'p_kof2', name: 'A', heroId: 'liubei', mode: 'kof' });
      expect(kof.status).toBe(200); // RED:当前白名单未放行,400
      const state = (await httpJson(port, '/api/offline/state/p_kof2')).json as {
        state: { players: Array<{ id: string; maxHp: number; lineup?: string[] }> };
      };
      expect(state.state.players).toHaveLength(2); // RED:当前落 identity-5 default 五人局
      const human = state.state.players.find((p) => p.id === 'p_kof2');
      const ai = state.state.players.find((p) => p.id !== 'p_kof2');
      expect(human?.lineup).toHaveLength(3); // RED:当前 kof 无编队(synthLineup 降级未接线)
      expect(ai?.lineup).toBeUndefined(); // 保密投影(官方二-4):AI 编队对人类不可见
      expect(human?.maxHp).toBe(4); // RED:当前 kof→identity-5 主公 +1=5;kof 主公不加血
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('合法面不受扰:1v1 → 200 双人局;缺省 → identity-5(既有行为守卫)', async () => {
    const { httpServer } = startServer({});
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const ok = await postStart(port, { playerId: 'p_v1', name: 'A', heroId: 'liubei', mode: '1v1' });
      expect(ok.status).toBe(200);
      const state = (await httpJson(port, '/api/offline/state/p_v1')).json as {
        state: { players: unknown[] };
      };
      expect(state.state.players).toHaveLength(2);

      const dflt = await postStart(port, { playerId: 'p_d5', name: 'B', heroId: 'caocao' });
      expect(dflt.status).toBe(200); // 缺省 mode 维持 identity-5(老 client 零改动)
      const state5 = (await httpJson(port, '/api/offline/state/p_d5')).json as {
        state: { players: unknown[] };
      };
      expect(state5.state.players).toHaveLength(5);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
