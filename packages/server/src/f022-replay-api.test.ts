import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'net';
import { startServer } from './index.js';

/**
 * F022(spec AC-1/AC-2):对局回放只读 API——列表 meta 解析、单局全文、
 * off 门空列表、404-first、路径穿越双轴拒绝(白名单+resolve 前缀)。
 * 范式照 f017(listen 0 + fetch + finally close);logDir 显式注入
 * (StartServerOptions.replayLogDir——缺省走 env 生产装配路径)。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f022-replay';

function makeTmpLogDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'f022-replays-'));
}

/** 写一局最小合法 JSONL(meta+事件+summary) */
function writeGame(dir: string, file: string, mode = '1v1'): void {
  const meta = {
    t: '2026-09-06T01:34:14.951Z', seq: 0, type: 'meta',
    data: {
      mode, gameKey: file, createdAt: '2026-09-06T01:34:14.951Z',
      players: [
        { id: 'h1', name: '玩家一', heroId: 'liubei', faction: 'shu' },
        { id: 'ai_1', name: 'AI 1', heroId: 'caocao', faction: 'wei' },
      ],
      pile: [],
    },
  };
  const ev = { t: '2026-09-06T01:34:15Z', seq: 1, type: 'phaseStart', data: { phase: 'draw', player: 'h1' } };
  const sum = { t: '2026-09-06T01:40:00Z', seq: 2, type: 'summary', data: { winner: 'h1', durationMs: 345000, eventCount: 1 } };
  fs.writeFileSync(path.join(dir, file), [meta, ev, sum].map((o) => JSON.stringify(o)).join('\n'));
}

describe('F022 GET /api/replays(AC-1 列表)', () => {
  it('两局文件:meta 解析成列表(mode/players/createdAt),summary 胜方并入', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, '013414-1v1-a.jsonl');
    writeGame(dir, '090000-identity-5-b.jsonl', 'identity-5');
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { replays: Array<Record<string, unknown>> };
      expect(body.replays).toHaveLength(2);
      const first = body.replays.find((r) => r.file === '013414-1v1-a.jsonl');
      expect(first).toBeDefined();
      expect(first!.mode).toBe('1v1');
      expect((first!.players as Array<{ name: string }>)[0].name).toBe('玩家一');
      expect(first!.winner).toBe('h1'); // summary 胜方并入列表(免二次请求)
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('off 门(replayLogDir:null)与目录不存在:空列表非报错(F016 off 语义)', async () => {
    const { httpServer } = startServer({ replayLogDir: null });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const off = await fetch(`http://127.0.0.1:${port}/api/replays`);
      expect(off.status).toBe(200);
      expect(((await off.json()) as { replays: unknown[] }).replays).toEqual([]);

      const missing = startServer({ replayLogDir: path.join(os.tmpdir(), 'f022-no-such-dir') });
      await new Promise<void>((resolve) => missing.httpServer.listen(0, resolve));
      const mport = (missing.httpServer.address() as AddressInfo).port;
      try {
        const r = await fetch(`http://127.0.0.1:${mport}/api/replays`);
        expect(r.status).toBe(200);
        expect(((await r.json()) as { replays: unknown[] }).replays).toEqual([]);
      } finally {
        await new Promise<void>((resolve) => missing.httpServer.close(() => resolve()));
      }
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});

describe('F022 GET /api/replays/:file(AC-2 读取+安全面)', () => {
  it('合法文件:三段全行返回(meta/事件/summary)', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, '013414-1v1-a.jsonl');
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays/013414-1v1-a.jsonl`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { lines: Array<{ type: string }> };
      expect(body.lines.map((l) => l.type)).toEqual(['meta', 'phaseStart', 'summary']);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('404-first:不存在文件 404;穿越攻击(../ 逃逸)拒绝不泄盘', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, 'safe.jsonl');
    const secret = path.join(os.tmpdir(), 'f022-secret.jsonl');
    fs.writeFileSync(secret, JSON.stringify({ secret: 'outside' }));
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/no_such.jsonl`)).status).toBe(404);
      // 穿越轴0(URL 编码逃逸):express 路由匹配先于 decode,%2F 段无字面 / 照进
      // handler——decode 后 `%` 不在白名字符类 [\w.-] → 400 白名单拒(不泄盘)
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/..%2Ff022-secret.jsonl`)).status).toBe(400);
      // 穿越轴1a:裸 `..` 段被 http 栈路径规范化(/api/replays/.. → /api/replays/)
      // → 404 兜底拒(规范化先于路由,白名单不可达此形态)
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/..`)).status).toBe(404);
      // 穿越轴1b 白名单 400 直测:非 .jsonl 后缀白名单拒(段内可达形态)
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/secret.txt`)).status).toBe(400);
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/a%2F..%2Fsecret.jsonl`)).status).toBe(400);
      // 轴2 resolve 前缀校验为纵深防御(无 URL 层可达形态——出界必含分隔符被轴0/1 挡),
      // 实现在案防未来 dir 来源变化/符号链接
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(secret, { force: true });
    }
  });
});
