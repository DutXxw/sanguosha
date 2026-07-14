import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { GameRoom } from './GameRoom.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { AuthService } from './auth/AuthService.js';
import { createAuthRouter } from './auth/authRouter.js';
import { InMemoryUserRepository } from './db/UserRepository.js';

const app = express();
app.use(cors());
app.use(express.json());

// F005: 账号系统
const userRepository = new InMemoryUserRepository();
const authService = new AuthService(userRepository);
app.use('/api/auth', createAuthRouter(authService));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.get('/api/heroes', async (_req, res) => {
  try {
    const { STANDARD_HEROES } = await import('@sanguosha/engine');
    res.json(STANDARD_HEROES.map((h) => ({
      id: h.id,
      name: h.name,
      faction: h.faction,
      maxHp: h.maxHp,
      skills: h.skills.map((s) => ({ id: s.id, name: s.name, description: s.description, type: s.type })),
    })));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load heroes' });
  }
});

app.post('/api/offline/start', async (req, res) => {
  const { playerId, name, heroId, mode } = req.body;
  if (!playerId || !name || !heroId) {
    res.status(400).json({ error: 'Missing required fields: playerId, name, heroId' });
    return;
  }

  const offlineGame = new OfflineGameMode({
    humanPlayerId: playerId,
    humanName: name,
    humanHeroId: heroId,
    emitToHuman: () => {},
    mode: mode === '1v1' ? '1v1' : mode === 'identity-8' ? 'identity-8' : 'identity-5',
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

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

const rooms = new Map<string, GameRoom>();
const offlineGames = new Map<string, OfflineGameMode>();

function getOrCreateRoom(roomId: string): GameRoom {
  let room = rooms.get(roomId);
  if (!room) {
    room = new GameRoom(
      roomId,
      { mode: 'identity-5' },
      (socketId, event, data) => {
        io.to(socketId).emit(event, data);
      },
      (event, data) => {
        io.to(roomId).emit(event, data);
      },
    );
    rooms.set(roomId, room);
  }
  return room;
}

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);

  socket.on('room:join', (data: { roomId: string; name: string }) => {
    const room = getOrCreateRoom(data.roomId);

    // Try reconnection first
    if (room.reconnectPlayer(socket.id, data.name)) {
      socket.join(data.roomId);
      socket.data.roomId = data.roomId;
      const playerIdx = room.getPlayers().findIndex((p: any) => p.socketId === socket.id);
      socket.emit('room:joined', {
        roomId: data.roomId,
        playerId: playerIdx,
        reconnected: true,
      });
      return;
    }

    const joined = room.addPlayer(socket.id, data.name);
    if (joined) {
      socket.join(data.roomId);
      socket.data.roomId = data.roomId;
      socket.emit('room:joined', {
        roomId: data.roomId,
        playerId: room.getPlayerCount() - 1,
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

  socket.on('game:action', (action: any) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    room?.handleAction(socket.id, action);
  });

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    const roomId = socket.data.roomId;
    if (roomId) {
      const room = rooms.get(roomId);
      room?.removePlayer(socket.id);
      if (room && room.getPlayerCount() === 0) {
        rooms.delete(roomId);
      }
    }
  });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
