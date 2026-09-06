/**
 * F006 Phase 2: 房间列表
 *
 * GET /api/rooms —— 列出开放房间摘要,供大厅浏览/加入。
 * 纯映射函数 + router 工厂分离,与 authRouter 同风格可测。
 */
import express from 'express';
import type { GameRoom } from './GameRoom.js';

export interface RoomSummary {
  roomId: string;
  mode: string;
  /** 在线玩家数(断线占位不计) */
  playerCount: number;
  maxPlayers: number;
  /** 引擎对局是否已开始(开局后加入走重连路径而非入座) */
  gameStarted: boolean;
  /** F023 观战批1:在场观战者数(大厅热度显示) */
  spectatorCount: number;
}

export function toRoomSummary(room: GameRoom): RoomSummary {
  return {
    roomId: room.id,
    mode: room.getMode(),
    playerCount: room.getPlayerCount(),
    maxPlayers: room.getMaxPlayers(),
    gameStarted: room.hasStarted(),
    spectatorCount: room.getSpectatorCount(),
  };
}

export function createRoomsRouter(listRooms: () => GameRoom[]): express.Router {
  const router = express.Router();
  router.get('/', (_req, res) => {
    res.json({ rooms: listRooms().map(toRoomSummary) });
  });
  return router;
}
