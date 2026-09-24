import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Socket as ClientSocket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import type { Card, Game } from '@sanguosha/engine';
import type { GamePrompt } from '@sanguosha/shared';
import { startServer, ServerHandle } from './index.js';
import { connectClient, waitFor } from './integration.helpers.js';

/**
 * F006 后续阶段（owner「继续开发」拍板放行 identity-8）：
 * identity-8 八人局「凑局→入座→选将→ready→开局」socket 实战全链验证。
 * 模式沿用 integration.identity5.e2e.test.ts——5 人版首跑抓出过 game:state
 * 身份泄漏洞，本文件是同一族漏洞在 8 人局的回归护栏。
 *
 * F001 #5 扩招（规则审计 docs/features/F001-rules-audit.md §四/§五#5）：
 * 审计点名「5/8 人真实路径下，一至四节的全部逻辑从未 E2E」——identity 骨架
 * 止于 game:start 开局不变量，濒死链座位序求桃（排序#4）/击杀奖励（排序#3）/
 * 延时锦囊真实流+V2-G 判定统一入口（V2-D/V2-G）/出牌合法性（canUseCard 单源）
 * 在 socket 真实对局流零覆盖。本文件新增「行动合法性」describe：布景经
 * ServerHandle.getRoom().getGame() 直改引擎状态（手牌/体力/牌堆顶播种，与
 * engine 侧 seedPile 同源姿势），动作与响应全走 socket 协议（prompt-response
 * 逐条驱动），护栏验证的是「server 权威转发 + 引擎结算 + 蒙版下发」完整链路。
 */

process.env.JWT_SECRET ??= 'test-secret-for-identity8-e2e';

// flake 第4次观测同族护栏:vitest 默认测试级超时 5s,本文件多回合流程(逐 prompt 驱动
// +AI 500ms 应答延迟×8 座)竞争下必贴边——放宽到 20s(与 identity5 同批对齐)。
// flake #7/#8/#9(同签名 waitFor 5s 贴边)后,内层 connect/waitFor 预算已单源化上调至
// integration.helpers.ts(10s,严格低于本外层)——本文件不再持有内层预算副本。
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

// 建连/事件预算单源在 integration.helpers.ts(flake #7/#8/#9 漂移根因收口);
// 闭包 url 由 beforeAll 填充,调用只发生在用例内,时序安全
const connect = (): Promise<ClientSocket> => connectClient(url, CLIENTS);

/** 八人全链就位：match 凑局 → 入座 → 按各自 heroChoices 选将（不预设具体武将） */
async function setupEightIdentity8(): Promise<{
  clients: ClientSocket[];
  playerIds: string[];
  roomId: string;
  ctxs: ClientCtx[];
  feed: EventFeed;
}> {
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
  const joined = await Promise.all(joinedPs);
  const choices = await Promise.all(choicePs);
  const playerIds = joined.map((j) => `player_${j.playerId}`);

  // 选将：以服务端下发的 heroChoices 为准（数据驱动，不硬编码武将池）
  choices.forEach((hc, i) => {
    const first = (hc.heroChoices as Array<string | { id: string }>)[0];
    clients[i].emit('room:selectHero', { heroId: typeof first === 'string' ? first : first.id });
  });

  // F001 #5：prompt/state/广播镜像须先于 room:ready 挂载——game:start 后
  // game.start() 装配完成即广播首个 game:state，迟到的监听器会漏掉
  const feed = attachFeed(clients[0]);
  const ctxs = clients.map((c, i) => attachCtx(c, `player_${i}`));

  return { clients, playerIds, roomId, ctxs, feed };
}

// ==================== F001 #5 行动合法性 E2E 基座 ====================

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number: number): Card {
  return { id, name, type, suit, number };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface ClientCtx {
  socket: ClientSocket;
  playerId: string;
  prompts: GamePrompt[];
  state: Record<string, any> | null;
  waiters: Array<{ pred: (p: GamePrompt) => boolean; resolve: (p: GamePrompt) => void }>;
}

interface EventFeed {
  events: Array<{ type: string; data: Record<string, any> }>;
}

/** 房间广播事件按到达序收集（roundStart/phaseStart/playerDied/gameOver） */
function attachFeed(socket: ClientSocket): EventFeed {
  const feed: EventFeed = { events: [] };
  for (const ev of ['game:roundStart', 'game:phaseStart', 'game:playerDied', 'game:over']) {
    socket.on(ev, (data: Record<string, any>) => feed.events.push({ type: ev, data }));
  }
  return feed;
}

/**
 * 每客户端 prompt 路由：测试显式认领（expectPrompt）的 prompt 交给测试响应；
 * 未认领的一律默认应答——弃牌 prompt 弃够 minCards 并补 pass 推进回合，
 * 其余（闪/桃/无懈）一律 pass。socket.io 同连接保序，弃牌+pass 连发安全。
 */
function attachCtx(socket: ClientSocket, playerId: string): ClientCtx {
  const ctx: ClientCtx = { socket, playerId, prompts: [], state: null, waiters: [] };
  socket.on('game:prompt', (p: GamePrompt) => {
    ctx.prompts.push(p);
    const wi = ctx.waiters.findIndex((w) => w.pred(p));
    if (wi >= 0) {
      ctx.waiters.splice(wi, 1)[0].resolve(p);
      return; // 认领的 prompt 由测试自行响应
    }
    defaultRespond(ctx, p);
  });
  socket.on('game:state', (s: Record<string, any>) => {
    ctx.state = s;
  });
  return ctx;
}

function defaultRespond(ctx: ClientCtx, p: GamePrompt): void {
  if (p.type === 'discard') {
    const me = ctx.state?.players?.find((pl: Record<string, any>) => pl.id === ctx.playerId);
    const hand = (me?.hand ?? []) as Array<Record<string, any>>;
    const need = p.minCards ?? 0;
    ctx.socket.emit('game:action', { type: 'discard', cardIds: hand.slice(0, need).map((c) => c.id) });
    ctx.socket.emit('game:action', { type: 'pass' });
    return;
  }
  // F039 攒批:兜底应答改窗弃权专用语义(declinePrompt)——窗内被 provider 归一化
  // 为放弃应答语义不变;窗不在位(双应答器竞态第二发)时零副作用,永不误终出牌阶段。
  ctx.socket.emit('game:action', { type: 'declinePrompt' });
}

async function waitState(
  ctx: ClientCtx,
  pred: (s: Record<string, any>) => boolean,
  timeout = 5000,
): Promise<Record<string, any>> {
  const t0 = Date.now();
  for (;;) {
    if (ctx.state && pred(ctx.state)) return ctx.state;
    if (Date.now() - t0 > timeout) throw new Error(`waitState timeout (player=${ctx.playerId})`);
    await sleep(25);
  }
}

function expectPrompt(
  ctx: ClientCtx,
  pred: (p: GamePrompt) => boolean,
  timeout = 5000,
): Promise<GamePrompt> {
  const hit = ctx.prompts.find(pred);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`expectPrompt timeout (player=${ctx.playerId})`)), timeout);
    ctx.waiters.push({
      pred,
      resolve: (p) => {
        clearTimeout(timer);
        resolve(p);
      },
    });
  });
}

async function waitEvent(feed: EventFeed, pred: (e: { type: string; data: Record<string, any> }) => boolean, timeout = 5000): Promise<void> {
  const t0 = Date.now();
  for (;;) {
    if (feed.events.some(pred)) return;
    if (Date.now() - t0 > timeout) throw new Error('waitEvent timeout');
    await sleep(25);
  }
}

/** 某玩家回合内的相位序列（roundStart 分界；判定族/延时锦囊 E2E 的核心观察面） */
function phasesOf(feed: EventFeed, playerId: string): string[] {
  const evs = feed.events;
  const startIdx = evs.findIndex((e) => e.type === 'game:roundStart' && e.data.player === playerId);
  if (startIdx === -1) return [];
  let end = evs.length;
  for (let i = startIdx + 1; i < evs.length; i++) {
    if (evs[i].type === 'game:roundStart') {
      end = i;
      break;
    }
  }
  return evs
    .slice(startIdx + 1, end)
    .filter((e) => e.type === 'game:phaseStart')
    .map((e) => e.data.phase as string);
}

function getGame(roomId: string): Game {
  const game = handle.getRoom(roomId)?.getGame();
  if (!game) throw new Error('game not started');
  return game;
}

/** 播种（drawPile 顶=数组尾，draw 尾弹）：与 engine 侧 seedPile 同源姿势 */
const seedPile = (game: Game, ...cards: Card[]) => {
  (game.getState().cardPile as unknown as Card[]).push(...cards);
};
const pileHas = (game: Game, id: string) => game.getDiscardPile().some((c) => c.id === id);

/**
 * 净化技能面：heroId 指向不存在武将 → triggerSkills/modifier 全部跳过，
 * 护栏锚定无技能基座下的规则链（武将技能交互面归 engine 侧 V2-H/V2-G 用例）。
 * maxHp/身份/座位序开局已定，不受影响。
 */
function neutralizeHeroes(game: Game): void {
  for (const p of game.getState().players) {
    const real = game.getPlayer(p.id);
    if (real) real.heroId = 'e2e_plain';
  }
}

const setHp = (game: Game, playerId: string, hp: number) => {
  game.getPlayer(playerId)!.hp = hp;
};
const addHand = (game: Game, playerId: string, ...cards: Card[]) => {
  game.getPlayer(playerId)!.hand.push(...cards);
};

/** 依次 pass 掉当前行动者的出牌阶段（弃牌 prompt 由默认路由处理），直到 targetIdx 行动 */
async function advanceTurnTo(ctxs: ClientCtx[], playerIds: string[], targetIdx: number): Promise<void> {
  for (let guard = 0; guard < 10; guard++) {
    const cur = ctxs[0].state!.currentPlayerId as string;
    if (cur === playerIds[targetIdx]) return;
    const curIdx = playerIds.indexOf(cur);
    ctxs[curIdx].socket.emit('game:action', { type: 'pass' });
    await waitState(ctxs[0], (s) => s.currentPlayerId !== cur);
  }
  throw new Error(`advanceTurnTo(${targetIdx}) exhausted`);
}

async function startAndPrepare(
  roomId: string,
  clients: ClientSocket[],
  ctxs: ClientCtx[],
): Promise<Game> {
  const startPs = clients.map((c) => waitFor(c, 'game:start'));
  clients.forEach((c) => c.emit('room:ready'));
  await Promise.all(startPs);
  await waitState(ctxs[0], (s) => Array.isArray(s.players) && s.players.length === 8);
  const game = getGame(roomId);
  neutralizeHeroes(game);
  return game;
}

const isPeachPrompt = (p: GamePrompt) => p.cardFilter?.types?.includes('peach') === true;

describe('F006 后续阶段: identity-8 八人局开局全链（socket 实战）', () => {
  it('凑局→入座→选将→全 ready→game:start 到达全员', async () => {
    const { clients } = await setupEightIdentity8();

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
    const { clients } = await setupEightIdentity8();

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
    const { clients } = await setupEightIdentity8();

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

describe('F001 #5: identity-8 行动合法性（socket 真实流，护栏建在 1-4+V2-G 修复后实装面）', () => {
  it('濒死链座位序求桃：从当前回合角色起询问，主公用桃救活下家，链即终止（F001 #4 经典口径）', async () => {
    const { clients, playerIds, roomId, ctxs, feed } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    // 布景：座位1（loyalist）体力压到 1，主公手播【杀】+【桃】
    setHp(game, playerIds[1], 1);
    const slash = makeCard('e2e_t1_slash', '杀', 'basic', 'spade', 7);
    const peach = makeCard('e2e_t1_peach', '桃', 'basic', 'heart', 5);
    addHand(game, playerIds[0], slash, peach);

    // 座位序证据：主公（当前回合角色）必被第一个问桃
    const peachP = expectPrompt(ctxs[0], isPeachPrompt);

    clients[0].emit('game:action', { type: 'playCard', cardId: slash.id, targetIds: [playerIds[1]] });
    const prompt = await peachP;
    // R2 话术修复的 socket 层护栏：应答者收到的 prompt 指向濒死者（"濒死"字样），
    // 而非把应答者自己当成濒死者（旧话术 player.name 在泛化应答者后曾错位）
    expect(prompt.message).toContain('濒死');

    // 主公响应桃 → 濒死链在第一个应答者处救活终止
    clients[0].emit('game:action', { type: 'playCard', cardId: peach.id });

    const st = await waitState(ctxs[0], (s) => {
      const p1 = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[1]);
      return !!p1 && Number(p1.hp) === 1;
    });
    const p1 = (st.players as Array<Record<string, any>>).find((p) => p.id === playerIds[1])!;
    expect(p1.isDead).toBe(false);

    // 桃真实离手入弃牌堆（V2-A 收口：救命的桃必须真实在手并扣牌）
    expect(pileHas(game, peach.id)).toBe(true);
    const lord = game.getPlayer(playerIds[0])!;
    expect(lord.hand.some((c) => c.id === peach.id)).toBe(false);

    // 座位序核心断言：救活即 break，其余 7 人不被问桃
    expect(ctxs[0].prompts.filter(isPeachPrompt)).toHaveLength(1);
    for (let i = 1; i < 8; i++) {
      expect(ctxs[i].prompts.filter(isPeachPrompt), `seat${i} 不应被问桃`).toHaveLength(0);
    }
    // 无死亡广播
    expect(feed.events.some((e) => e.type === 'game:playerDied')).toBe(false);
  });

  it('V2-A socket 层回归：濒死求桃跨区冒充（装备牌 id 回给 peach prompt）被拒，装备不被白嫖', async () => {
    const { clients, playerIds, roomId, ctxs } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    // 布景：主公杀座位7（spy，环形上家距离1）；主公手无桃，装备区埋陷阱牌
    setHp(game, playerIds[7], 1);
    const slash = makeCard('e2e_t2_slash', '杀', 'basic', 'club', 8);
    addHand(game, playerIds[0], slash);
    const trap = makeCard('e2e_t2_trap', '无中生有', 'trick', 'heart', 3);
    game.getPlayer(playerIds[0])!.equipment.weapon = trap;

    const lordHandBeforeSlash = game.getPlayer(playerIds[0])!.hand.length; // 含杀的出牌前手牌数
    const peachP = expectPrompt(ctxs[0], isPeachPrompt);

    clients[0].emit('game:action', { type: 'playCard', cardId: slash.id, targetIds: [playerIds[7]] });
    await peachP;
    // 恶意回装备牌 id——provider 找卡域已收窄回手牌（V2-A），必须视为放弃
    clients[0].emit('game:action', { type: 'playCard', cardId: trap.id });

    // 无人救援 → spy 死亡（killer=lord，victim=spy → 无击杀奖励，顺带钉死该口径）
    await waitState(ctxs[0], (s) => {
      const p7 = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[7]);
      return !!p7 && p7.isDead === true;
    });

    const lord = game.getPlayer(playerIds[0])!;
    // 装备牌不被白嫖：仍在装备区、未入弃牌堆
    expect(lord.equipment.weapon?.id).toBe(trap.id);
    expect(pileHas(game, trap.id)).toBe(false);
    // 无摸 3（杀 spy 无奖励）：手牌数=杀离手后即止，不再 +3
    expect(lord.hand).toHaveLength(lordHandBeforeSlash - 1);
    // 全员 pass，链走完 8 个应答者（主公 1 条恶意 + 其余 7 人默认 pass）
    expect(ctxs[0].prompts.filter(isPeachPrompt)).toHaveLength(1);
  });

  it('击杀奖励·惩罚分支：主公杀忠臣（有桃也不救）→ 主公弃全部手牌+装备（官方口径不含判定区）', async () => {
    const { clients, playerIds, roomId, ctxs, feed } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    setHp(game, playerIds[1], 1);
    const slash = makeCard('e2e_t3_slash', '杀', 'basic', 'spade', 9);
    const peach = makeCard('e2e_t3_peach', '桃', 'basic', 'heart', 6);
    addHand(game, playerIds[0], slash, peach);
    const trapArmor = makeCard('e2e_t3_armor', '八卦阵', 'equip', 'spade', 2);
    game.getPlayer(playerIds[0])!.equipment.armor = trapArmor;

    const peachP = expectPrompt(ctxs[0], isPeachPrompt);
    clients[0].emit('game:action', { type: 'playCard', cardId: slash.id, targetIds: [playerIds[1]] });
    await peachP;
    clients[0].emit('game:action', { type: 'pass' }); // 手里有桃也放弃

    // 座位序继续：濒死者本人及其余全员（默认 pass）各被问一次 → 一轮未脱困 → 死亡
    await waitState(ctxs[0], (s) => {
      const p1 = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[1]);
      return !!p1 && p1.isDead === true;
    });

    // dieAfter 广播携带凶手
    const died = feed.events.find((e) => e.type === 'game:playerDied');
    expect(died).toBeDefined();
    expect(died!.data.player).toBe(playerIds[1]);
    expect(died!.data.killer).toBe(playerIds[0]);
    // F015 AC-1:官方唯一合法泄漏点——死亡广播附真实身份(loyalist,座位序表)
    expect(died!.data.identity).toBe('loyalist');

    // F015 AC-2 双向钉(防作弊不回归):非特权观者(座位2,loyalist,既非死者自见
    // 也非 lord)视图——①死亡者 identity 真实值放开(阵亡即亮身份牌);
    // ②幸存非主公(rebel 座位4)仍 unknown;③自见面/主公开面语义不变
    //(回归护栏,管家 review 非阻塞观察①)
    const view2 = await waitState(ctxs[2], (s) => {
      const dead = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[1]);
      return !!dead && dead.isDead === true;
    });
    const byId = (id: string) =>
      (view2.players as Array<Record<string, any>>).find((p) => p.id === id)!;
    expect(byId(playerIds[1]).identity).toBe('loyalist'); // 死亡者放开
    expect(byId(playerIds[4]).identity).toBe('unknown'); // 幸存 rebel 仍蒙
    expect(byId(playerIds[2]).identity).toBe('loyalist'); // 自见面不变
    expect(byId(playerIds[0]).identity).toBe('lord'); // 主公开面不变

    // 惩罚分支：主公手牌+装备全部弃置（杀已离手，剩 7 张含桃全入弃牌堆）
    const lord = game.getPlayer(playerIds[0])!;
    expect(lord.hand).toHaveLength(0);
    expect(lord.equipment.armor).toBeUndefined();
    expect(pileHas(game, trapArmor.id)).toBe(true);
    expect(pileHas(game, peach.id)).toBe(true);

    // 忠臣死不触发胜利（反贼/内奸俱在）
    expect(feed.events.some((e) => e.type === 'game:over')).toBe(false);
  });

  it('击杀奖励·奖励分支：rebel 杀 rebel（座位3→座位4）→ 凶手立即摸三张', async () => {
    const { clients, playerIds, roomId, ctxs, feed } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    // 驱动到座位3（rebel）回合
    await advanceTurnTo(ctxs, playerIds, 3);
    setHp(game, playerIds[4], 1);
    const slash = makeCard('e2e_t4_slash', '杀', 'basic', 'club', 4);
    addHand(game, playerIds[3], slash);
    const handBefore = game.getPlayer(playerIds[3])!.hand.length;

    // 座位3 被第一个问桃（当前回合角色），主动放弃
    const peachP = expectPrompt(ctxs[3], isPeachPrompt);
    clients[3].emit('game:action', { type: 'playCard', cardId: slash.id, targetIds: [playerIds[4]] });
    await peachP;
    clients[3].emit('game:action', { type: 'pass' });

    // 座位4（rebel）无人救 → 死亡 → 凶手摸 3
    await waitState(ctxs[3], (s) => {
      const p4 = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[4]);
      return !!p4 && p4.isDead === true;
    });

    const died = feed.events.find((e) => e.type === 'game:playerDied');
    expect(died!.data.player).toBe(playerIds[4]);
    expect(died!.data.killer).toBe(playerIds[3]);
    // F015 AC-1:死亡广播附真实身份(座位4=rebel,IDENTITY_8[4])——奖励分支死者面
    expect(died!.data.identity).toBe('rebel');

    const p3 = game.getPlayer(playerIds[3])!;
    // 凶手摸 3：handBefore 含杀，杀离手后 +3
    expect(p3.hand).toHaveLength(handBefore - 1 + 3);
    expect(pileHas(game, slash.id)).toBe(true);
  });

  it('延时锦囊真实流·乐不思蜀命中：判定非红桃 → 座位1 回合跳过出牌（V2-D 回合装配 + V2-G 统一入口）', async () => {
    const { clients, playerIds, roomId, ctxs, feed } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    const le = makeCard('e2e_t5_le', '乐不思蜀', 'trick', 'spade', 6);
    addHand(game, playerIds[0], le);
    clients[0].emit('game:action', { type: 'playCard', cardId: le.id, targetIds: [playerIds[1]] });

    // 无懈窗全员默认 pass → 乐入座位1判定区
    await waitState(ctxs[0], (s) => {
      const p1 = game.getPlayer(playerIds[1])!;
      return p1.judgeCards.length === 1;
    });

    // 三张法播种（V2-L 官方序镜像）：判定先于摸牌且从尾 pop——判定牌最后 push（尾=判定位），
    // 判定吃真播种（黑桃 → 乐命中），座位1 回合摸牌吃掉两张假人（红桃 → 若误判即红）
    const judgeCard = makeCard('e2e_t5_judge', '杀', 'basic', 'spade', 3);
    const dummyA = makeCard('e2e_t5_dummy_a', '闪', 'basic', 'heart', 4);
    const dummyB = makeCard('e2e_t5_dummy_b', '闪', 'basic', 'heart', 5);
    seedPile(game, dummyA, dummyB, judgeCard);

    clients[0].emit('game:action', { type: 'pass' }); // 主公结束出牌（弃牌由默认路由）

    await waitEvent(feed, (e) => e.type === 'game:roundStart' && e.data.player === playerIds[2]);

    // 座位1 回合相位序列：判定后直接弃牌，无 play（乐命中官方口径）
    const phases = phasesOf(feed, playerIds[1]);
    // 判定命中:prepare 后直达 discard,全程无 play 相位
    expect(phases).toContain('discard');
    expect(phases).not.toContain('play');

    // 判定牌真实走了 V2-G 统一入口：真抽牌堆顶+结算后入弃牌堆，判定区清空
    expect(pileHas(game, judgeCard.id)).toBe(true);
    expect(game.getPlayer(playerIds[1])!.judgeCards).toHaveLength(0);
    // 两张假人被回合摸牌吃进座位1手牌（播种法自证：抽牌序完全确定）
    const p1Hand = game.getPlayer(playerIds[1])!.hand;
    expect(p1Hand.some((c) => c.id === dummyA.id)).toBe(true);
    expect(p1Hand.some((c) => c.id === dummyB.id)).toBe(true);
  });

  it('延时锦囊真实流·乐不思蜀未命中（守卫）：判定红桃 → 座位1 正常进入出牌阶段', async () => {
    const { clients, playerIds, roomId, ctxs, feed } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    const le = makeCard('e2e_t6_le', '乐不思蜀', 'trick', 'diamond', 6);
    addHand(game, playerIds[0], le);
    clients[0].emit('game:action', { type: 'playCard', cardId: le.id, targetIds: [playerIds[1]] });
    await waitState(ctxs[0], () => game.getPlayer(playerIds[1])!.judgeCards.length === 1);

    // V2-L 官方序镜像:判定牌最后 push(尾=判定位)——旧序播种下官方判定会吃到 spade 假人 → 假命中
    const judgeCard = makeCard('e2e_t6_judge', '杀', 'basic', 'heart', 3);
    const dummyA = makeCard('e2e_t6_dummy_a', '闪', 'basic', 'spade', 4);
    const dummyB = makeCard('e2e_t6_dummy_b', '闪', 'basic', 'spade', 5);
    seedPile(game, dummyA, dummyB, judgeCard);

    clients[0].emit('game:action', { type: 'pass' });
    // 乐不命中 → 座位1 正常进入 play 相位（无 prompt 等输入），须显式 pass 推进到座位2
    await advanceTurnTo(ctxs, playerIds, 2);
    await waitEvent(feed, (e) => e.type === 'game:roundStart' && e.data.player === playerIds[2]);

    // 乐不命中：座位1 有完整出牌阶段（pass 掉），判定牌同样入弃牌堆
    const phases = phasesOf(feed, playerIds[1]);
    expect(phases).toContain('play');
    expect(pileHas(game, judgeCard.id)).toBe(true);
    expect(game.getPlayer(playerIds[1])!.judgeCards).toHaveLength(0);
  });

  it('出牌合法性单源透传：杀每回合限一次在 socket 层生效，非法第二次杀不扣牌（canUseCard 先行）', async () => {
    const { clients, playerIds, roomId, ctxs } = await setupEightIdentity8();
    const game = await startAndPrepare(roomId, clients, ctxs);

    const slashA = makeCard('e2e_t7_slash_a', '杀', 'basic', 'spade', 7);
    const slashB = makeCard('e2e_t7_slash_b', '杀', 'basic', 'club', 8);
    addHand(game, playerIds[0], slashA, slashB);
    const p1MaxHp = game.getPlayer(playerIds[1])!.maxHp;
    expect(p1MaxHp).toBeGreaterThanOrEqual(3); // 布景前提：两杀不致死

    const results: Array<Record<string, any>> = [];
    clients[0].on('game:actionResult', (r: Record<string, any>) => results.push(r));

    clients[0].emit('game:action', { type: 'playCard', cardId: slashA.id, targetIds: [playerIds[1]] });
    await waitState(ctxs[0], (s) => {
      const p1 = (s.players as Array<Record<string, any>>).find((p) => p.id === playerIds[1]);
      return !!p1 && Number(p1.hp) === p1MaxHp - 1;
    });

    clients[0].emit('game:action', { type: 'playCard', cardId: slashB.id, targetIds: [playerIds[1]] });
    // 条件轮询：等第二次结算的 actionResult 落地（不依赖固定 sleep）
    const t0 = Date.now();
    while (results.length < 2 && Date.now() - t0 < 3000) await sleep(25);

    expect(results).toHaveLength(2);
    expect(results[0].success).toBe(true);
    expect(results[1].success).toBe(false);
    // 体力只掉 1（第二杀未生效）
    expect(game.getPlayer(playerIds[1])!.hp).toBe(p1MaxHp - 1);
    // canUseCard 校验先行：非法杀不扣牌，仍留主公手中
    expect(game.getPlayer(playerIds[0])!.hand.some((c) => c.id === slashB.id)).toBe(true);
    expect(pileHas(game, slashB.id)).toBe(false);
  });
});
