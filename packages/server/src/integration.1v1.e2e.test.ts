import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { startServer, ServerHandle } from './index.js';
import { connectClient, waitFor } from './integration.helpers.js';

// AuthService (AC-6) 要求 JWT_SECRET 才肯启动——测试进程不读 .env，就地提供
process.env.JWT_SECRET ??= 'test-secret-for-f007-integration';

// 与 match/identity 系同预算纪律:外层严格高于内层 waitFor(10s 单源 helpers)
vi.setConfig({ testTimeout: 20_000 });

/**
 * F007 批2:三武将轮换制 socket 全链 E2E。
 * F008 起轮换制 mode='kof'(原挂 '1v1',见 docs/features/F008-mode-split-kof.md §二)。
 * match(mode:'kof') → 入座 → room:heroChoices(全量池) → room:selectLineup 有序编队 →
 * room:ready → game:start → game:state(先手-1 接线实证 + lineup 保密投影) →
 * 对局中击杀换将(game:heroReplaced 双端广播 + 引擎换将真相)。
 */

const ACTIVE_CLIENTS: ClientSocket[] = [];

let handle: ServerHandle;
let url: string;

beforeAll(async () => {
  handle = startServer({ port: 0 });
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

const connect = (): Promise<ClientSocket> => connectClient(url, ACTIVE_CLIENTS);

interface RotationState {
  players: { id: string; heroId: string; hand: unknown[]; lineup?: string[] }[];
}

interface RotationFixture {
  c1: ClientSocket;
  c2: ClientSocket;
  roomId: string;
  lineup1: string[];
  lineup2: string[];
  s1: RotationState;
  s2: RotationState;
}

/** 双人轮换局就位:match → 入座 → 有序编队 → 就绪开局(先听后发,identity 系同范式) */
async function setupRotationGame(): Promise<RotationFixture> {
  const [c1, c2] = await Promise.all([connect(), connect()]);
  const matchedPs = [waitFor(c1, 'match:matched'), waitFor(c2, 'match:matched')];
  c1.emit('match:join', { name: 'R0', mode: 'kof' }); // F008:KOF 独立队列(显式 mode,不再借道 1v1 缺省)
  c2.emit('match:join', { name: 'R1', mode: 'kof' });
  const [m1, m2] = await Promise.all(matchedPs);
  expect(m1.roomId).toBe(m2.roomId);
  expect(m1.mode).toBe('kof'); // 匹配回执 mode 回带(双队列路由实证)
  const roomId = m1.roomId;

  // 入座瞬间 room:heroChoices 与 room:joined 同时单发(identity5 实测教训)——先挂监听再发
  const joinedPs = [waitFor(c1, 'room:joined'), waitFor(c2, 'room:joined')];
  const hc1P = waitFor(c1, 'room:heroChoices');
  const hc2P = waitFor(c2, 'room:heroChoices');
  c1.emit('room:join', { roomId, name: 'R0' });
  c2.emit('room:join', { roomId, name: 'R1' });
  await Promise.all(joinedPs);

  // KOF 房 choices=全量池:双方各取互异的有序 3 将
  const pool1 = (await hc1P).heroChoices as string[];
  await hc2P;
  expect(pool1.length).toBeGreaterThanOrEqual(18);
  const lineup1 = pool1.slice(0, 3);
  const lineup2 = pool1.slice(3, 6);

  const selPs = [waitFor(c1, 'room:heroSelected'), waitFor(c2, 'room:heroSelected')];
  c1.emit('room:selectLineup', { lineup: lineup1 });
  c2.emit('room:selectLineup', { lineup: lineup2 });
  await Promise.all(selPs);

  // 开局广播一次(waitFor=once 语义,消费后返回给用例复用,勿重复等待)
  const stateP1 = waitFor(c1, 'game:state');
  const stateP2 = waitFor(c2, 'game:state');
  c1.emit('room:ready');
  c2.emit('room:ready');
  const s1 = (await stateP1) as RotationState;
  const s2 = (await stateP2) as RotationState;

  return { c1, c2, roomId, lineup1, lineup2, s1, s2 };
}

describe('F007 批2:KOF 轮换制 socket 全链(F008 起 mode=kof)', () => {
  it('编队选择流全链:开局先手-1(接线实证)+lineup 保密投影(自见/他盲)', async () => {
    const { lineup1, lineup2, s1, s2 } = await setupRotationGame();

    // 接线实证:先手(座位0)开局4张+首回合摸1=5——server→engine lineup 流全通才可达
    expect(s1.players[0].hand).toHaveLength(5);
    expect(s1.players[0].heroId).toBe(lineup1[0]);
    expect(s1.players[1].heroId).toBe(lineup2[0]);

    // 保密投影:本人可见自身编队,对手视图 lineup 剥离(官方二-4)
    expect(s1.players[0].lineup).toEqual(lineup1);
    expect(s1.players[1].lineup).toBeUndefined();
    expect(s2.players[1].lineup).toEqual(lineup2);
    expect(s2.players[0].lineup).toBeUndefined();
  });

  it('对局中换将:game:heroReplaced 双端广播+引擎换将真相(新将亮面/摸4/存活)', async () => {
    const { c1, c2, roomId, lineup2 } = await setupRotationGame();

    const repP1 = waitFor(c1, 'game:heroReplaced');
    const repP2 = waitFor(c2, 'game:heroReplaced');

    // E2E 布景经可观察点触达引擎(identity 系先例):击杀座位1当前将触发换将流
    const game = handle.getRoom(roomId)!.getGame()!;
    game.killPlayer('player_1');

    const [r1, r2] = await Promise.all([repP1, repP2]);
    // 载荷全公开面(阵亡/亮将全场可见,不泄编队保密面)
    expect(r1).toMatchObject({
      playerId: 'player_1',
      prevHeroId: lineup2[0],
      newHeroId: lineup2[1],
      remaining: 1,
    });
    expect(r2).toEqual(r1);

    // 引擎换将真相:新将原位上场/体力补满/摸4/对局未终局
    const p1 = game.getPlayer('player_1')!;
    expect(p1.isDead).toBe(false);
    expect(p1.heroId).toBe(lineup2[1]);
    expect(p1.hp).toBe(p1.maxHp);
    expect(p1.hand).toHaveLength(4);
    expect(game.getStatus()).toBe('running');
  });
});
