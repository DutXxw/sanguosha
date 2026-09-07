import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'net';
import { startServer } from './index.js';
import { GameLogRecorder } from './game/GameLogRecorder.js';

/**
 * F022(spec AC-1/AC-2):对局回放只读 API——列表 meta 解析、单局全文、
 * off 门空列表、404-first、路径穿越双轴拒绝(白名单+resolve 前缀)。
 * 范式照 f017(listen 0 + fetch + finally close);logDir 显式注入
 * (StartServerOptions.replayLogDir——缺省走 env 生产装配路径)。
 *
 * F022 review(宪宪_review 002060)退回 P1 修复:布局对齐真实 F016 writer——
 * 落盘在日期子目录 `<logDir>/YYYY-MM-DD/<HHmmss>-<mode>-<key>.jsonl`,
 * 列表/详情 API 按 `日期/文件` 两段路径表达;并补真实 GameLogRecorder
 * 写盘的集成面测试(合成平铺文件掩盖布局不匹配的同族教训,F017 教训布局版)。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f022-replay';

const DAY = '2026-09-06';

function makeTmpLogDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'f022-replays-'));
}

/** 按 F016 真实布局写一局最小合法 JSONL:<logDir>/<day>/<file> */
function writeGame(dir: string, file: string, mode = '1v1', day = DAY): void {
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
  const ev = { t: '2026-09-06T01:34:15Z', seq: 1, type: 'damageTaken', data: { source: 'h1', target: 'ai_1', amount: 1 } };
  const sum = { t: '2026-09-06T01:40:00Z', seq: 2, type: 'summary', data: { winner: 'h1', durationMs: 345000, eventCount: 1 } };
  const dayDir = path.join(dir, day);
  fs.mkdirSync(dayDir, { recursive: true });
  fs.writeFileSync(path.join(dayDir, file), [meta, ev, sum].map((o) => JSON.stringify(o)).join('\n'));
}

describe('F022 GET /api/replays(AC-1 列表,日期子目录布局)', () => {
  it('跨日两局:meta 解析成列表(mode/players/createdAt)+summary 胜方并入,file=日期/文件 两段 id', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, '013414-1v1-a.jsonl');
    writeGame(dir, '090000-identity-5-b.jsonl', 'identity-5', '2026-09-05');
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { replays: Array<Record<string, unknown>> };
      expect(body.replays).toHaveLength(2);
      // 新局在前:复合 id 字典序倒序=日期新者先
      expect(body.replays[0].file).toBe(`${DAY}/013414-1v1-a.jsonl`);
      const first = body.replays[0];
      expect(first.mode).toBe('1v1');
      expect((first.players as Array<{ name: string }>)[0].name).toBe('玩家一');
      expect(first.winner).toBe('h1'); // summary 胜方并入列表(免二次请求)
      expect(body.replays[1].file).toBe(`2026-09-05/090000-identity-5-b.jsonl`);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('真实 GameLogRecorder 写盘 → 列表可见(review P1 集成面:防布局漂移活体)', async () => {
    const dir = makeTmpLogDir();
    // 真 writer 全链:create(日期子目录+meta 头行)→record→close(summary 尾行)
    const rec = GameLogRecorder.create(
      {
        mode: '1v1', gameKey: 'room-it',
        players: [{ id: 'h1', name: '玩家一', heroId: 'liubei', faction: 'shu' }],
        logDir: dir,
      },
      [],
    );
    expect(rec).not.toBeNull();
    rec!.record('damageTaken', { source: 'h1', target: 'ai_1', amount: 1 });
    rec!.close('h1');
    // 布局锚=<logDir>/YYYY-MM-DD/<文件>.jsonl;日期取 recorder 自身时钟——
    // 原硬编码 '2026-09-06' 跨日历日即红(墙钟敏感断言,BACKLOG 观测#6 同族教训),
    // F026 批1 全仓回归期间(2026-09-08)抓到,非当批回归,按布局契约改动态断言
    expect(rec!.getFilePath()).toMatch(/[/\\]\d{4}-\d{2}-\d{2}[/\\][^/\\]+\.jsonl$/);

    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { replays: Array<Record<string, unknown>> };
      // 旧实现(只列根目录)此处恒空列表——本断言即退回 P1 的红转绿钉
      expect(body.replays).toHaveLength(1);
      expect(String(body.replays[0].file)).toMatch(/^\d{4}-\d{2}-\d{2}\/[\w.-]+\.jsonl$/);
      expect(body.replays[0].mode).toBe('1v1');
      expect(body.replays[0].winner).toBe('h1');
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

describe('F022 GET /api/replays/:day/:file(AC-2 两段读取+安全面)', () => {
  it('合法两段路径:三段全行返回(meta/事件/summary)', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, '013414-1v1-a.jsonl');
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays/${DAY}/013414-1v1-a.jsonl`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { lines: Array<{ type: string }> };
      expect(body.lines.map((l) => l.type)).toEqual(['meta', 'damageTaken', 'summary']);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('真实 recorder 写盘 → 两段详情可读(集成面全链)', async () => {
    const dir = makeTmpLogDir();
    const rec = GameLogRecorder.create(
      {
        mode: 'kof', gameKey: 'room-it2',
        players: [{ id: 'h1', name: '玩家一', heroId: 'liubei', faction: 'shu' }],
        logDir: dir,
      },
      [],
    );
    rec!.record('damageTaken', { source: 'ai_1', target: 'h1', amount: 2 });
    rec!.close(null);
    const rel = path.relative(dir, rec!.getFilePath()).replace(/\\/g, '/'); // <day>/<file>

    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays/${rel}`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { lines: Array<{ type: string; data?: Record<string, unknown> }> };
      expect(body.lines.map((l) => l.type)).toEqual(['meta', 'damageTaken', 'summary']);
      expect(body.lines[1].data).toEqual({ source: 'ai_1', target: 'h1', amount: 2 });
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('F023 复审定案:详情 API 剥离 meta.pile(牌序防泄漏)——磁盘保留,下发剥离(旧实现透传必红)', async () => {
    const dir = makeTmpLogDir();
    // 真实 recorder + 非空 initialPile(全量明序=F016 开局 meta 头行真实形状)
    const realPile = [
      { id: 'c1', name: '杀', type: 'basic', suit: 'spade', number: 7 },
      { id: 'c2', name: '桃', type: 'basic', suit: 'heart', number: 5 },
    ];
    const rec = GameLogRecorder.create(
      {
        mode: '1v1', gameKey: 'room-pile-strip',
        players: [{ id: 'h1', name: '玩家一', heroId: 'liubei', faction: 'shu' }],
        logDir: dir,
      },
      realPile,
    );
    rec!.record('damageTaken', { source: 'h1', target: 'ai_1', amount: 1 });
    rec!.close('h1');
    const rel = path.relative(dir, rec!.getFilePath()).replace(/\\/g, '/');

    // 磁盘文件保留 initialPile(未来重放驱动/重模拟数据源——剥离只发生在 API 下发面)
    const rawOnDisk = fs.readFileSync(path.join(dir, rel), 'utf-8');
    const diskMeta = JSON.parse(rawOnDisk.split('\n')[0]) as { data: { pile?: unknown } };
    expect(diskMeta.data.pile).toEqual(realPile);

    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays/${rel}`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { lines: Array<{ type: string; data?: Record<string, unknown> }> };
      const meta = body.lines.find((l) => l.type === 'meta');
      expect(meta).toBeDefined();
      // 🔴 检测器:旧实现 meta.data.pile 全量明序透传 → 必红
      expect(meta!.data).not.toHaveProperty('pile');
      // 其余 meta 字段不受扰(mode/players 照常服务,列表 API 同源取用)
      expect(meta!.data?.mode).toBe('1v1');
      expect(meta!.data?.players).toBeTruthy();
      // 事件/summary 行不受扰(只剥 meta 行——将来合法携带 pile 的事件面不误伤)
      expect(body.lines.find((l) => l.type === 'damageTaken')?.data).toEqual({
        source: 'h1', target: 'ai_1', amount: 1,
      });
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
      // 合法形状但不存在 → 404
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/${DAY}/no_such.jsonl`)).status).toBe(404);
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/2099-01-01/no_such.jsonl`)).status).toBe(404);
      // 穿越轴0(URL 编码逃逸):%2F decode 后 `/`/`%` 不在白名单字符类 → 白名单拒
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/${DAY}/..%2Ff022-secret.jsonl`)).status).toBe(400);
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/..%2F${DAY}/safe.jsonl`)).status).toBe(400);
      // 穿越轴1a:裸 `..` 段被 http 栈路径规范化(/api/replays/../x → /api/x)
      // → 404 兜底拒(规范化先于路由,白名单不可达此形态)
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/../f022-secret.jsonl`)).status).toBe(404);
      // 穿越轴1b 白名单 400 直测:非 .jsonl 后缀/非法日期段(段内可达形态)
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/${DAY}/secret.txt`)).status).toBe(400);
      expect((await fetch(`http://127.0.0.1:${port}/api/replays/not-a-day/safe.jsonl`)).status).toBe(400);
      // 轴2 resolve 前缀校验为纵深防御(无 URL 层可达形态——出界必含分隔符被轴0/1 挡),
      // 实现在案防未来 dir 来源变化(词法 resolve,不解析符号链接——留观察)
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(secret, { force: true });
    }
  });
});
