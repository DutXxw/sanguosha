import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'net';
import { startServer } from './index.js';
import { httpJson, type HttpJsonResult } from './integration.helpers.js';

/**
 * F017 批1(spec §AC-4/AC-3 server 面):离线调试端点集成——白名单分发、
 * 协议零污染(独立 REST 不进 GameAction)、debugAction 落 F016 日志全链。
 * 范式照抄 f008-mode-split offline REST 块(listen 0 + httpJson + finally close)。
 */

// AuthService 要求 JWT_SECRET 才肯启动——测试进程不读 .env,就地提供(1v1 e2e 先例)
process.env.JWT_SECRET ??= 'test-secret-for-f017-debug';

// HTTP 通道走 integration.helpers httpJson 单源(node:http 同栈)——undici fetch
// 撞 WHATWG 封禁端口直接 reject(f023 flake 同根因,通道守卫钉强制)
function post(port: number, path: string, body?: Record<string, unknown>): Promise<HttpJsonResult> {
  return httpJson(port, path, { method: 'POST', body: body ?? {} });
}

async function startGame(port: number, playerId: string): Promise<void> {
  const r = await post(port, '/api/offline/start', { playerId, name: '测试', heroId: 'liubei', mode: '1v1' });
  expect(r.status).toBe(200);
}

interface QueryResult {
  players: { id: string; name: string; heroId: string; hp: number; maxHp: number; isDead: boolean; hand: unknown[] }[];
  roundNumber: number;
  currentPhase: string;
  drawPileSize: number;
  drawPileTop: { id: string; name: string }[];
  discardPileSize: number;
}

describe('F017 POST /api/offline/debug——白名单分发(AC-4)', () => {
  it('非法 cmd 显式 400;未知局 404;不存在的 cmd 形状零副作用', async () => {
    const { httpServer } = startServer({});
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      // 路由 404-first(既有 offline 路由族惯例):未知局先行
      const missing = await post(port, '/api/offline/debug/no_such_game', { cmd: 'query' });
      expect(missing.status).toBe(404);

      // 白名单 400:须在局存在时打到 cmd 校验层
      await startGame(port, 'p_x17');
      const badCmd = await post(port, '/api/offline/debug/p_x17', { cmd: 'nukeEverything' });
      expect(badCmd.status).toBe(400);

      const badDeal = await post(port, '/api/offline/debug/p_x17', { cmd: 'dealTop', cardIds: [] });
      expect(badDeal.status).toBe(400);
      const badHp = await post(port, '/api/offline/debug/p_x17', { cmd: 'setHp', playerId: 'p_x17', hp: 'five' });
      expect(badHp.status).toBe(400);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});

describe('F017 三命令全链(AC-1/2 通道面 + AC-3 日志面)', () => {
  it('query 全量状态 → dealTop 压顶 → setHp 钳制;debugAction 落 F016 JSONL', async () => {
    // AC-3:日志目录在局创建前指向 tmpdir(attach 在 /offline/start 时读 env)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'f017-log-'));
    const prevLogDir = process.env.SANGUOSHA_GAME_LOG_DIR;
    process.env.SANGUOSHA_GAME_LOG_DIR = tmpDir;

    try {
      const { httpServer } = startServer({});
      await new Promise<void>((resolve) => httpServer.listen(0, resolve));
      const port = (httpServer.address() as AddressInfo).port;
      try {
        await startGame(port, 'p_full17');

        // query:调试面不脱敏(离线单人),players 含手牌与牌堆顶
        const qr = await post(port, '/api/offline/debug/p_full17', { cmd: 'query' });
        expect(qr.status).toBe(200);
        const q = (qr.json as { result: QueryResult }).result;
        expect(q.players).toHaveLength(2);
        expect(q.players[0].hand.length).toBeGreaterThan(0);
        expect(q.drawPileSize).toBeGreaterThan(0);
        expect(q.drawPileTop.length).toBeGreaterThan(0);

        // dealTop:压 2 张真实牌 + 1 张幽灵牌
        const [a, b] = [q.drawPileTop[0].id, q.drawPileTop[1]?.id ?? q.drawPileTop[0].id];
        const dr = await post(port, '/api/offline/debug/p_full17', { cmd: 'dealTop', cardIds: [a, b, 'ghost'] });
        expect(dr.status).toBe(200);
        const d = dr.json as { result: { ok: string[]; missing: string[] } };
        expect(d.result.ok).toEqual([a, b]);
        expect(d.result.missing).toEqual(['ghost']);

        // setHp:钳制生效;幽灵玩家 400
        const hr = await post(port, '/api/offline/debug/p_full17', { cmd: 'setHp', playerId: 'p_full17', hp: -5 });
        expect(hr.status).toBe(200);
        expect((hr.json as { result: { applied: number } }).result.applied).toBe(0);
        const ghostHp = await post(port, '/api/offline/debug/p_full17', { cmd: 'setHp', playerId: 'ghost', hp: 1 });
        expect(ghostHp.status).toBe(400);

        // AC-3:debugAction 落 F016 JSONL——dealTop×1 + setHp×1(幽灵玩家在
        // engine 早退 return null,不 emit;query 不落盘,纯只读)
        const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
        const file = fs.readdirSync(dayDir)[0];
        const lines = fs.readFileSync(path.join(dayDir, file), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
        const debugLines = lines.filter((l) => l.type === 'debugAction');
        expect(debugLines.map((l: { data: { cmd: string } }) => l.data.cmd)).toEqual(['dealTop', 'setHp']);
        expect(debugLines[0].data.args).toEqual({ cardIds: [a, b, 'ghost'] });
        expect(debugLines[1].data.result).toEqual({ applied: 0 });
        // meta 头行同样在案(同局同文件)
        expect(lines[0].type).toBe('meta');
        expect(lines[0].data.mode).toBe('1v1');
      } finally {
        await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      }
    } finally {
      if (prevLogDir === undefined) delete process.env.SANGUOSHA_GAME_LOG_DIR;
      else process.env.SANGUOSHA_GAME_LOG_DIR = prevLogDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
