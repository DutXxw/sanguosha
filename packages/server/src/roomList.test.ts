import { describe, it, expect } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import http from 'http';
import { GameRoom } from './GameRoom.js';
import { toRoomSummary } from './roomList.js';
import { createRoomsRouter } from './roomList.js';
import { httpJson } from './integration.helpers.js';

describe('F006 Phase 2: 房间列表', () => {
  it('toRoomSummary: 未开局 1v1 房摘要字段完整', () => {
    const room = new GameRoom('r_a', { mode: '1v1' }, () => {}, () => {});
    room.addPlayer('s1', 'P1');

    const s = toRoomSummary(room);
    expect(s).toEqual({
      roomId: 'r_a',
      mode: '1v1',
      playerCount: 1,
      maxPlayers: 2,
      gameStarted: false,
      spectatorCount: 0, // F023 观战批1:摘要字段扩容(默认 0)
    });
  });

  it('toRoomSummary: 已开局房 gameStarted=true，断线占位计入容量不计入在线数', async () => {
    const room = new GameRoom('r_b', { mode: 'identity-5' }, () => {}, () => {});
    const heroes = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo'];
    for (let i = 0; i < 5; i++) {
      room.addPlayer(`s${i}`, `P${i}`);
      (room as any).players[i].heroChoices = heroes;
      room.selectHero(`s${i}`, heroes[i]);
      room.setReady(`s${i}`, true);
    }
    await new Promise((r) => setTimeout(r, 10));
    expect(room.hasStarted()).toBe(true);

    room.removePlayer('s0'); // 游戏中断线占位

    const s = toRoomSummary(room);
    expect(s.gameStarted).toBe(true);
    expect(s.playerCount).toBe(4); // 在线数
    expect(s.maxPlayers).toBe(5);
  });

  it('GET /api/rooms 返回全部房间摘要（真实 HTTP 集成）', async () => {
    const app = express();
    const rA = new GameRoom('r_empty', { mode: 'identity-8' }, () => {}, () => {});
    app.use('/api/rooms', createRoomsRouter(() => [rA]));

    const server: Server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      // node:http 通道(httpJson):listen(0) 随机端口撞本机动态池内 WHATWG 封禁
      // 端口时 fetch(undici) 直接 reject——与 socket.io 同栈无此校验(f023 同根因)
      const res = await httpJson(port, '/api/rooms');
      expect(res.status).toBe(200);
      const body = res.json as { rooms: unknown[] };
      expect(body.rooms).toHaveLength(1);
      expect(body.rooms[0]).toMatchObject({
        roomId: 'r_empty',
        mode: 'identity-8',
        playerCount: 0,
        maxPlayers: 8,
        gameStarted: false,
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
