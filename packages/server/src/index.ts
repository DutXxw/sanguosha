import express, { Express } from 'express';
import cors from 'cors';
import { createServer, Server as HTTPServer } from 'http';
import { Server } from 'socket.io';
import type { Game } from '@sanguosha/engine';
import { GameRoom } from './GameRoom.js';
import { MatchQueue } from './MatchQueue.js';
import { findStaleEmptyRoomIds } from './roomGC.js';
import { createRoomsRouter } from './roomList.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { resolveGameLogDir } from './game/GameLogRecorder.js';
import { createReplayRouter } from './game/replayRouter.js';
import { createRecordsRouter } from './game/recordsRouter.js';
import { AuthService } from './auth/AuthService.js';
import { createAuthRouter } from './auth/authRouter.js';
import { InMemoryUserRepository } from './db/UserRepository.js';

export interface StartServerOptions {
  /**
   * 监听端口。传入即开始 listen（`0` = OS 分配随机端口，供集成测试
   * 从 httpServer.address() 取实际值）；缺省仅装配不监听（测试/复用场景）。
   */
  port?: number;
  /**
   * F022 回放日志目录:缺省 undefined=走 resolveGameLogDir() env 生产装配
   * (F017 教训:生产缺省路径必须有集成面覆盖);显式 string=测试注入 tmpdir;
   * 显式 null=禁用(off 空列表,F016 off 语义)。
   */
  replayLogDir?: string | null;
  /**
   * F017 批2 在线调试开关(spec §批2 安全边界定案,author 自决):三态——
   * undefined=走 resolveDebugEnabled env 生产装配(SANGUOSHA_DEBUG=1/true 才开,
   * 默认关;生产缺省路径同上须有集成面覆盖);true/false=显式注入压过 env
   * (测试/部署覆写)。关=老行为零变化,在线调试端点 403 显式拒绝绝不静默。
   */
  debug?: boolean;
}

/**
 * F017 批2 开关解析单源:显式注入 > env;env 仅认字面 '1'/'true'(区分大小写,
 * 拒绝 'yes'/'TRUE' 类模糊值静默开调试面)。默认关=多人局作弊面不破(spec OQ-2 定案)。
 */
export function resolveDebugEnabled(
  explicit: boolean | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (explicit !== undefined) return explicit;
  const v = env.SANGUOSHA_DEBUG;
  return v === '1' || v === 'true';
}

export interface ServerHandle {
  app: Express;
  httpServer: HTTPServer;
  io: Server;
  /** F006 匹配队列引用（可观察点：断言排队人数，如断线出队） */
  matchQueue: MatchQueue;
  /**
   * F001 #5 可观察点：按 roomId 取房（E2E 布景经 GameRoom.getGame() 触达引擎状态；
   * 只读语义，调用方不得借道变更房间玩家表）。找不到返回 undefined。
   */
  getRoom: (roomId: string) => GameRoom | undefined;
}

/**
 * F006 P4 可测化：原先全部模块顶层副作用（app/io/rooms/interval/listen）
 * 收敛进本函数。进程入口见 main.ts；本文件作为库导出时不产生任何副作用。
 */
export function startServer(options: StartServerOptions = {}): ServerHandle {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // F005: 账号系统
  const userRepository = new InMemoryUserRepository();
  const authService = new AuthService(userRepository);
  app.use('/api/auth', createAuthRouter(authService));

  const rooms = new Map<string, GameRoom>();
  // F006 Phase 2: 房间列表
  app.use('/api/rooms', createRoomsRouter(() => [...rooms.values()]));

  // F022:对局回放只读 API(logDir 三态见 StartServerOptions.replayLogDir)
  const replayLogDir =
    options.replayLogDir === undefined ? resolveGameLogDir() : options.replayLogDir;
  app.use('/api/replays', createReplayRouter(replayLogDir));

  // F025:战绩只读聚合 API(F022 同族数据源/同 logDir 三态)
  app.use('/api/records', createRecordsRouter(replayLogDir));

  // F017 批2:在线调试开关(三态解析见 StartServerOptions.debug/resolveDebugEnabled)
  const debugEnabled = resolveDebugEnabled(options.debug);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
  });

  app.get('/api/heroes', async (_req, res) => {
    try {
      const { STANDARD_HEROES, deriveSkillTransformAxes } = await import('@sanguosha/engine');
      res.json(STANDARD_HEROES.map((h) => ({
        id: h.id,
        name: h.name,
        faction: h.faction,
        maxHp: h.maxHp,
        skills: h.skills.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          type: s.type,
          // F032 批2a(operator 000092):效果集仅含 playAs 的转化技标记——client 技能
          // 面板隐藏(声明通道 fail-close 后点击为 no-op 死按钮;响应窗转化不经面板)
          playAsOnly:
            (s.effect?.length ?? 0) > 0 &&
            (s.effect as Array<Record<string, unknown>>).every((e) => e.type === 'playAs'),
          // F032 批3:出牌阶段转化 affordance 静态轴(引擎单源推导,skill 级薄投影)——
          // client「当X使用」按钮数据驱动;引擎授权唯一权威,伪造提交零副作用
          ...(deriveSkillTransformAxes(s).length > 0
            ? { transformAxes: deriveSkillTransformAxes(s) }
            : {}),
        })),
      })));
    } catch (err) {
      res.status(500).json({ error: 'Failed to load heroes' });
    }
  });

  const offlineGames = new Map<string, OfflineGameMode>();

  // F008 批1(review 修点):req.body 是 any——原三元对未知 mode 静默回落 identity-5,
  // 垃圾值会静默开错局。显式白名单拒绝,绝不静默降级。批2:'kof' 离线轴接线放行。
  const VALID_OFFLINE_MODES = new Set(['1v1', 'kof', 'identity-5', 'identity-8']);

  app.post('/api/offline/start', async (req, res) => {
    const { playerId, name, heroId, mode } = req.body;
    if (!playerId || !name || !heroId) {
      res.status(400).json({ error: 'Missing required fields: playerId, name, heroId' });
      return;
    }
    if (mode !== undefined && !VALID_OFFLINE_MODES.has(mode)) {
      res.status(400).json({
        error: `mode "${mode}" 不支持（当前支持 单挑1v1 / KOF轮换 / 身份局5 / 身份局8）`,
      });
      return;
    }

    const offlineGame = new OfflineGameMode({
      humanPlayerId: playerId,
      humanName: name,
      humanHeroId: heroId,
      // F008:'kof' 有序编队可选载荷(缺省=服务端合成降级,老 client 零改动可玩)
      ...(Array.isArray(req.body.lineup) ? { humanLineup: req.body.lineup } : {}),
      emitToHuman: () => {},
      // 白名单已校验,此处仅 any→联合收窄;'kof' 编队/换将轴,其余 mode 语义见 OfflineGameMode
      mode: mode === 'kof' ? 'kof' : mode === '1v1' ? '1v1' : mode === 'identity-8' ? 'identity-8' : 'identity-5',
    });

    offlineGames.set(playerId, offlineGame);
    offlineGame.start();

    res.json({ success: true, playerId });
  });

  app.post('/api/offline/action', async (req, res) => {
    const { playerId, action } = req.body;
    const game = offlineGames.get(playerId);
    if (!game) {
      res.status(404).json({ error: 'Offline game not found' });
      return;
    }
    const success = game.handleHumanAction(action);
    res.json({ success });
  });

  app.get('/api/offline/state/:playerId', (req, res) => {
    const game = offlineGames.get(req.params.playerId);
    if (!game) {
      res.status(404).json({ error: 'Offline game not found' });
      return;
    }
    res.json({
      state: game.getHumanState(),
      events: game.drainEvents(),
    });
  });

  // F017 调试模式批1(spec §What-2):离线局调试命令——协议零污染(独立 REST,
  // 不进 GameAction 玩家动作协议面)。批2 起分发逻辑单源共享(offline/online
  // 同构,家规);在线面另见下方 /api/rooms/:roomId/debug 门禁层。
  // cmd 白名单分发,引擎 API 内 emit debugAction → F016 日志全量落盘(复盘证据链)。
  const VALID_DEBUG_CMDS = new Set(['dealTop', 'setHp', 'query']);

  function dispatchDebugCommand(
    engine: Game,
    body: Record<string, unknown> | undefined,
    res: express.Response,
    afterMutate?: () => void,
  ): void {
    const { cmd, cardIds, playerId: targetPlayerId, hp } = body ?? {};
    if (typeof cmd !== 'string' || !VALID_DEBUG_CMDS.has(cmd)) {
      res.status(400).json({ error: `cmd 必须是 ${[...VALID_DEBUG_CMDS].join(' / ')}` });
      return;
    }

    if (cmd === 'dealTop') {
      if (!Array.isArray(cardIds) || cardIds.some((c) => typeof c !== 'string') || cardIds.length === 0) {
        res.status(400).json({ error: 'dealTop 需要 cardIds: string[](非空)' });
        return;
      }
      const result = engine.debugDealTop(cardIds);
      afterMutate?.();
      res.json({ success: true, result });
      return;
    }

    if (cmd === 'setHp') {
      if (typeof targetPlayerId !== 'string' || typeof hp !== 'number' || !Number.isFinite(hp)) {
        res.status(400).json({ error: 'setHp 需要 playerId: string + hp: number' });
        return;
      }
      const applied = engine.debugSetHp(targetPlayerId, hp);
      if (applied === null) {
        res.status(400).json({ error: `玩家 ${targetPlayerId} 不存在` });
        return;
      }
      afterMutate?.();
      res.json({ success: true, result: { applied } });
      return;
    }

    // cmd === 'query':调试查询面不脱敏(信任边界=server 级调试开关,spec §批2
    // 安全边界 1)。cardPile 数组尾=堆顶(drawPile.pop 出牌),top 卡=下一次将
    // 被摸到的牌序
    const s = engine.getState();
    res.json({
      success: true,
      result: {
        roundNumber: s.roundNumber,
        currentPhase: s.currentPhase,
        players: s.players.map((p) => ({
          id: p.id,
          name: p.name,
          heroId: p.heroId,
          hp: p.hp,
          maxHp: p.maxHp,
          isDead: p.isDead,
          hand: p.hand,
        })),
        drawPileSize: s.cardPile.length,
        drawPileTop: s.cardPile.slice(-5).map((c) => ({ id: c.id, name: c.name })),
        discardPileSize: s.discardPile.length,
        discardPileTop: s.discardPile.slice(-8).map((c) => ({ id: c.id, name: c.name })),
      },
    });
  }

  app.post('/api/offline/debug/:playerId', (req, res) => {
    const game = offlineGames.get(req.params.playerId);
    if (!game) {
      res.status(404).json({ error: 'Offline game not found' });
      return;
    }
    dispatchDebugCommand(game.getGame(), req.body, res);
  });

  // F017 批2(spec §批2):在线局调试——server 级显式开关,默认关。校验序:
  // 403(off,先于房间枚举不泄存在性)→ 404(房/局)→ 403(caller 不在房,
  // 纵深防御:忘关开关时非本房成员也动不了这间房)→ 400(白名单,共享分发)。
  // 变更后 debugSyncState 全房广播(F022 教训:变更须对真实使用立即可见)。
  app.get('/api/debug/enabled', (_req, res) => {
    res.json({ enabled: debugEnabled });
  });

  app.post('/api/rooms/:roomId/debug/:playerId', (req, res) => {
    if (!debugEnabled) {
      res.status(403).json({ error: '调试模式未开启:服务端需 SANGUOSHA_DEBUG=1 显式开启(F017 批2,默认关)' });
      return;
    }
    const room = rooms.get(req.params.roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const engine = room.getGame();
    if (!engine) {
      res.status(404).json({ error: 'No running game in room' });
      return;
    }
    const callerId = req.params.playerId;
    if (!room.getPlayers().some((p) => p.playerId === callerId)) {
      res.status(403).json({ error: `调用者 ${callerId} 不在本房间(调试纵深防御边界)` });
      return;
    }
    dispatchDebugCommand(engine, req.body, res, () => room.debugSyncState());
  });

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' },
  });

  // F006 F2 复审项: 空房创建时间戳,供 GC 回收从未入座的陈旧 match 房
  const roomCreatedAt = new Map<string, number>();
  const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;

  function getOrCreateRoom(
    roomId: string,
    mode: '1v1' | 'kof' | 'identity-5' | 'identity-8' = 'identity-5',
  ): GameRoom {
    let room = rooms.get(roomId);
    if (!room) {
      room = new GameRoom(
        roomId,
        { mode },
        (socketId, event, data) => {
          io.to(socketId).emit(event, data);
        },
        (event, data) => {
          io.to(roomId).emit(event, data);
        },
      );
      rooms.set(roomId, room);
      roomCreatedAt.set(roomId, Date.now());
    }
    return room;
  }

  function sweepStaleEmptyRooms(now = Date.now()): string[] {
    const snapshots = [...rooms.entries()].map(([roomId, room]) => ({
      roomId,
      playerCount: room.getPlayerCount(),
      playerSlots: room.getPlayers().length,
      createdAt: roomCreatedAt.get(roomId) ?? now,
    }));
    const staleIds = findStaleEmptyRoomIds(snapshots, now, EMPTY_ROOM_TTL_MS);
    for (const roomId of staleIds) {
      rooms.delete(roomId);
      roomCreatedAt.delete(roomId);
      console.log(`[RoomGC] swept empty room ${roomId}`);
    }
    return staleIds;
  }

  // F006 F2: 周期回收空房（泄漏防御；房间一旦有人入座即由 disconnect 路径管理）。
  // 复审非阻塞项落地：interval 挂接 httpServer close——startServer 若被多次调用
  // （库嵌入场景），旧实例关闭时定时器随之清理，不累积
  const gcTimer = setInterval(() => {
    sweepStaleEmptyRooms();
  }, 60 * 1000);
  gcTimer.unref();
  httpServer.on('close', () => clearInterval(gcTimer));

  // F023 退回 P3-2:座位归属查询(任意房)——观战与持座身份互斥的判定底座,
  // 防止"玩家流+观战蒙版流"双路 game:state 同时灌给同一 socket
  function findSeatedRoom(socketId: string): GameRoom | null {
    for (const room of rooms.values()) {
      if (room.getPlayers().some((p) => p.socketId === socketId)) return room;
    }
    return null;
  }

  // F006 快速匹配队列 —— 成局时创建空房，N 人再走既有 room:join 路径入座。
  // Phase 3: factory 接住 queue 给的 mode，identity-5 房容量由 GameRoom.getMaxPlayers 决定
  const matchQueue = new MatchQueue((roomId, mode) => {
    getOrCreateRoom(roomId, mode as '1v1' | 'kof' | 'identity-5' | 'identity-8');
  });

  // F006 匹配白名单。F1 复审项：非白名单显式 rejected 绝不静默降级。
  // 放行 1v1 / kof(F008) / identity-5 / identity-8（queue 内 groupSize 表未登记的 mode 还有第二道抛错防御）
  const MATCHABLE_MODES = new Set(['1v1', 'kof', 'identity-5', 'identity-8']);

  io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    socket.on('room:join', (data: { roomId: string; name: string; token?: string }) => {
      // F023 退回 P3:入座成功即清观战身份(旧房 spectator 记录 + socket.io 通道)——
      // 防「观战 A 房 + 入座 B 房」双流残留;失败不清(保持原态)
      const spectatedRoomId: string | undefined = socket.data.spectator ? socket.data.roomId : undefined;
      const clearSpectatorIdentity = () => {
        if (spectatedRoomId) {
          rooms.get(spectatedRoomId)?.removeSpectator(socket.id);
          socket.leave(spectatedRoomId); // socket.io 房间通道同步退出(emitToRoom 广播不再灌入)
        }
        socket.data.spectator = false;
      };
      const room = getOrCreateRoom(data.roomId);

      // F024:重连先于新入座,凭据化三态分流——
      // 'bad-token' → joinFailed 拒绝(座位保持断线原态,不再被 name-only 静默认领);
      // 'reconnected' → 认领+token 随单播回本人(座位级稳定,不轮换);
      // 'no-seat' → 回落既有新入座路径(行为不变)
      const reconnect = room.reconnectPlayer(socket.id, data.name, data.token);
      if (reconnect === 'bad-token') {
        socket.emit('room:joinFailed', { reason: 'Reconnect token mismatch' });
        return;
      }
      if (reconnect === 'reconnected') {
        clearSpectatorIdentity();
        socket.join(data.roomId);
        socket.data.roomId = data.roomId;
        const playerIdx = room.getPlayers().findIndex((p: any) => p.socketId === socket.id);
        socket.emit('room:joined', {
          roomId: data.roomId,
          playerId: playerIdx,
          reconnected: true,
          token: room.getReconnectToken(socket.id),
        });
        return;
      }

      const joined = room.addPlayer(socket.id, data.name);
      if (joined) {
        clearSpectatorIdentity();
        socket.join(data.roomId);
        socket.data.roomId = data.roomId;
        socket.emit('room:joined', {
          roomId: data.roomId,
          playerId: room.getPlayerCount() - 1,
          token: room.getReconnectToken(socket.id),
        });
      } else {
        socket.emit('room:joinFailed', { reason: 'Room is full or game already started' });
      }
    });

    socket.on('room:ready', () => {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      room?.setReady(socket.id, true);
    });

    socket.on('room:selectHero', (data: { heroId: string }) => {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      room?.selectHero(socket.id, data.heroId);
    });

    // F007 批2:1v1 有序编队选择(编队窗正路;旧 client selectHero 路径由 GameRoom 合成降级承接)
    socket.on('room:selectLineup', (data: { lineup: string[] }) => {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      room?.selectLineup(socket.id, data?.lineup);
    });

    // F023 观战批1(spec §What-2):只进已存在房间(rooms.get 落空即拒——观战请求
    // 不得 materialize 幽灵房,大厅 0 人房过滤防线不破);socket.join(roomId) 复用
    // 既有 emitToRoom 广播通道=房间事件免费可达,对局投影由 broadcastGameState
    // 观战分支蒙版下发。观战者动作面天然惰性:handleAction/selectHero/ready 按
    // socketId 找 player 落空即 no-op(结构保证,spec §安全边界 2)。
    socket.on('room:spectate', (data: { roomId: string; name?: string }) => {
      if (!data?.roomId) return;
      if (socket.data.spectator && socket.data.roomId === data.roomId) return; // 幂等:重复观战同房
      // F023 退回 P3-2:持座者(任意房)拒绝观战——座位流与观战流互斥,协议层堵
      // 「玩家态+蒙版态」双路灌入(旧实现放行,蒙版流还会覆盖玩家流)
      if (findSeatedRoom(socket.id)) {
        socket.emit('room:spectateFailed', { reason: 'Seated players cannot spectate' });
        return;
      }
      const room = rooms.get(data.roomId);
      if (!room) {
        socket.emit('room:spectateFailed', { reason: 'Room not found' });
        return;
      }
      // F023 退回 P3-1:切房观战先卸旧房 spectator 记录 + socket.io 通道——旧实现只
      // 覆盖 socket.data.roomId,旧房计数虚高且双路投影互灌
      if (socket.data.spectator && socket.data.roomId && socket.data.roomId !== data.roomId) {
        rooms.get(socket.data.roomId)?.removeSpectator(socket.id);
        socket.leave(socket.data.roomId);
      }
      socket.join(data.roomId);
      socket.data.roomId = data.roomId;
      socket.data.spectator = true;
      room.addSpectator(socket.id, typeof data.name === 'string' ? data.name : '');
      socket.emit('room:spectated', { roomId: data.roomId });
    });

    socket.on('game:action', (action: any) => {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      room?.handleAction(socket.id, action);
    });

    // F006 匹配白名单（实例级状态，与 matchQueue 同层；复审观察：勿放进 connection 回调重建）
    // F1 复审项：非白名单显式 rejected 绝不静默降级。
    // 放行 1v1 / identity-5 / identity-8（queue 内 groupSize 表未登记的 mode 还有第二道抛错防御）
    socket.on('match:join', (data: { name: string; mode?: string }) => {
      if (!data?.name) return;
      const requestedMode = data.mode ?? '1v1';
      if (!MATCHABLE_MODES.has(requestedMode)) {
        socket.emit('match:rejected', {
          reason: `mode "${requestedMode}" 暂不支持匹配（当前支持 1v1 / KOF / 身份局 5 人 / 身份局 8 人）`,
        });
        return;
      }
      const result = matchQueue.join(socket.id, data.name, requestedMode);
      if (result.status === 'queued') {
        socket.emit('match:queued', { mode: requestedMode });
      } else {
        for (const sid of result.socketIds) {
          io.to(sid).emit('match:matched', { roomId: result.roomId, mode: requestedMode });
        }
      }
    });

    socket.on('match:cancel', () => {
      // F006 F3 复审项: 实现 canceled ack（mode 为 null 表示本就未在排队）
      const mode = matchQueue.cancel(socket.id);
      socket.emit('match:canceled', { mode });
    });

    socket.on('disconnect', () => {
      console.log('Player disconnected:', socket.id);
      matchQueue.cancel(socket.id); // F006: 排队中断线自动出队
      const roomId = socket.data.roomId;
      if (roomId) {
        const room = rooms.get(roomId);
        room?.removePlayer(socket.id);
        room?.removeSpectator(socket.id); // F023:观战者断线卸载(与玩家路径同一入口)
        // F023:拆房条件补观战轴——观战在场(纯观战房)不被提前拆房
        if (room && room.getPlayerCount() === 0 && room.getSpectatorCount() === 0) {
          rooms.delete(roomId);
        }
      }
    });
  });

  if (options.port != null) {
    httpServer.listen(options.port, () => {
      console.log(`Server running on port ${options.port}`);
    });
  }

  return { app, httpServer, io, matchQueue, getRoom: (roomId: string) => rooms.get(roomId) };
}
