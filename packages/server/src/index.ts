import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { GameRoom } from './GameRoom.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

const rooms = new Map<string, GameRoom>();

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
    const joined = room.addPlayer(socket.id, data.name);
    if (joined) {
      socket.join(data.roomId);
      socket.emit('room:joined', {
        roomId: data.roomId,
        playerId: room.getPlayerCount() - 1,
      });
    } else {
      socket.emit('room:joinFailed', { reason: 'Room is full or game already started' });
    }
  });

  socket.on('room:ready', () => {
    for (const room of rooms.values()) {
      room.setReady(socket.id, true);
    }
  });

  socket.on('room:selectHero', (data: { heroId: string }) => {
    for (const room of rooms.values()) {
      room.selectHero(socket.id, data.heroId);
    }
  });

  socket.on('game:action', (action: any) => {
    for (const room of rooms.values()) {
      room.handleAction(socket.id, action);
    }
  });

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    for (const [roomId, room] of rooms) {
      room.removePlayer(socket.id);
      if (room.getPlayerCount() === 0) {
        rooms.delete(roomId);
      }
    }
  });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
