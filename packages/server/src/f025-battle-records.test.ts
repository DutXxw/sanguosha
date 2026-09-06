import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'net';
import { startServer } from './index.js';
import { GameLogRecorder } from './game/GameLogRecorder.js';
import { attachGameLogRecorder } from './game/GameLogRecorder.js';
import { Game } from '@sanguosha/engine';
import type { Faction } from '@sanguosha/engine';

/**
 * F025 战绩(spec §AC):F016 meta identity 增强(AC-1)/回放出口防身份泄漏
 * (AC-2——identity 局中保密面,无鉴权 API 剥离=stripMetaPile 同族)/聚合 API
 * 胜负认领(AC-3 阵营→玩家映射官方口径/AC-4 旧日志与弃局不误判)。
 * fixture 照 f022 真实布局(日期子目录 JSONL),范式 listen 0 + fetch + finally close。
 */

process.env.JWT_SECRET ??= 'test-secret-for-f025-records';

const DAY = '2026-09-07';

function makeTmpLogDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'f025-records-'));
}

interface FixturePlayer {
  id: string;
  name: string;
  heroId: string;
  faction: string;
  identity?: string;
}

interface WriteGameOptions {
  file: string;
  mode?: string;
  day?: string;
  players: FixturePlayer[];
  winner?: string | null;
  /** 局中态:meta 开局即写,summary 终局才写——真实磁盘中间形状(F025 复审 P1 检测器) */
  inProgress?: boolean;
}

/** 按 F016 真实布局写一局 JSONL;players 可带 identity(新日志)/不带(旧日志) */
function writeGame(dir: string, opts: WriteGameOptions): string {
  const { file, mode = 'identity-5', day = DAY, players, winner = 'lord', inProgress = false } = opts;
  const meta = {
    t: `${DAY}T01:00:00.000Z`, seq: 0, type: 'meta',
    data: {
      mode, gameKey: file, createdAt: `${DAY}T01:00:00.000Z`,
      players,
      pile: [],
    },
  };
  const sum = {
    t: `${DAY}T01:30:00Z`, seq: 1, type: 'summary',
    data: { winner, durationMs: 1000, eventCount: 1 },
  };
  const dayDir = path.join(dir, day);
  fs.mkdirSync(dayDir, { recursive: true });
  const lines = inProgress ? [meta] : [meta, sum]; // 局中态只有 meta 行(summary 终局才落)
  fs.writeFileSync(path.join(dayDir, file), lines.map((o) => JSON.stringify(o)).join('\n'));
  return `${day}/${file}`;
}

const ID5_PLAYERS: FixturePlayer[] = [
  { id: 'p0', name: 'Alpha', heroId: 'liubei', faction: 'shu', identity: 'lord' },
  { id: 'p1', name: 'Bravo', heroId: 'caocao', faction: 'wei', identity: 'loyalist' },
  { id: 'p2', name: 'Charlie', heroId: 'sunquan', faction: 'wu', identity: 'spy' },
  { id: 'p3', name: 'Delta', heroId: 'zhangfei', faction: 'shu', identity: 'rebel' },
  { id: 'p4', name: 'Echo', heroId: 'diaochan', faction: 'qun', identity: 'rebel' },
];

// ==================== AC-1: F016 meta identity 增强 ====================

describe('F025 AC-1: GameLogRecorder identity 落盘', () => {
  it('真引擎 identity-5:meta.players 五人各带 identity(引擎分配值),既有四字段不扰', () => {
    const dir = makeTmpLogDir();
    try {
      // 真 Game 构造(identity 构造器内分配,attach 前已可得)
      const game = new Game(
        {
          mode: 'identity-5',
          players: ID5_PLAYERS.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId, faction: p.faction as Faction })),
        },
      );
      attachGameLogRecorder(game, {
        mode: 'identity-5',
        gameKey: 'room_f025',
        players: ID5_PLAYERS.map(({ id, name, heroId, faction }) => ({ id, name, heroId, faction })),
        logDir: dir,
      });

      // recorder 在首个 gameStart 事件落 meta 行(既有机制,手动触发)
      game.getEventBus().emit('gameStart', {});

      // 读磁盘 meta 行
      const dayDir = path.join(dir, new Date().toISOString().slice(0, 10));
      const file = fs.readdirSync(dayDir).find((f) => f.endsWith('.jsonl'))!;
      const metaLine = JSON.parse(
        fs.readFileSync(path.join(dayDir, file), 'utf-8').split('\n')[0],
      ) as { data: { players: Array<FixturePlayer> } };
      const players = metaLine.data.players;

      expect(players).toHaveLength(5);
      for (const p of players) {
        expect(typeof p.identity).toBe('string'); // identity 已入盘
        expect(['lord', 'loyalist', 'rebel', 'spy']).toContain(p.identity);
        expect(p.name).toBeTruthy(); // 既有字段不扰
        expect(p.heroId).toBeTruthy();
      }
      expect(players[0].identity).toBe('lord'); // 座位序分配 seat0=lord(在案前提)
      expect(players.filter((p) => p.identity === 'lord')).toHaveLength(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('离线/无 logDir 不落盘路径不受扰(off 语义零回归)', () => {
    // resolveGameLogDir off 时 attach 直接 return——无文件即无泄漏面
    const dir = makeTmpLogDir();
    try {
      const game = new Game({
        mode: 'identity-5',
        players: ID5_PLAYERS.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId, faction: p.faction as Faction })),
      });
      attachGameLogRecorder(game, {
        mode: 'identity-5',
        gameKey: 'room_off',
        players: ID5_PLAYERS.map(({ id, name, heroId, faction }) => ({ id, name, heroId, faction })),
        logDir: undefined, // off
      });
      game.getEventBus().emit('gameStart', {});
      expect(fs.readdirSync(dir)).toHaveLength(0); // 零文件=off 语义保持
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ==================== AC-2: 回放出口防身份泄漏 ====================

describe('F025 AC-2: replayRouter 列表+详情剥离 players[].identity', () => {
  it('列表响应 players 零 identity;磁盘文件保留(聚合数据源)', async () => {
    const dir = makeTmpLogDir();
    const id = writeGame(dir, { file: '010000-identity-5-a.jsonl', players: ID5_PLAYERS, winner: 'lord' });
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/replays`);
      const body = (await res.json()) as { replays: Array<{ players?: FixturePlayer[] }> };
      const listed = body.replays.find((r) => r.players?.some((p) => p.name === 'Alpha'))!;
      for (const p of listed.players!) expect(p).not.toHaveProperty('identity'); // 出口剥离

      const raw = fs.readFileSync(path.join(dir, id), 'utf-8');
      expect(raw).toContain('"identity"'); // 磁盘保留(聚合需要)
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('详情响应 players 零 identity(局中 GET 不偷活人身份)', async () => {
    const dir = makeTmpLogDir();
    writeGame(dir, { file: '010000-identity-5-a.jsonl', players: ID5_PLAYERS, winner: 'lord' });
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/replays/${DAY}/010000-identity-5-a.jsonl`,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { lines: Array<{ type: string; data: Record<string, unknown> }> };
      const meta = body.lines.find((l) => l.type === 'meta')!;
      const players = meta.data.players as FixturePlayer[];
      for (const p of players) expect(p).not.toHaveProperty('identity');
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ==================== AC-3/AC-4: /api/records 聚合认领 ====================

describe('F025 AC-3/4: GET /api/records 胜负认领', () => {
  function setupMixedGames(): string {
    const dir = makeTmpLogDir();
    // 局A identity-5 lord 胜:Alpha(lord)+Bravo(loyalist)胜;Charlie(spy)+Delta/Echo(rebel)负
    writeGame(dir, { file: '010000-identity-5-a.jsonl', players: ID5_PLAYERS, winner: 'lord' });
    // 局B identity-5 rebel 胜:Delta/Echo 胜;Alpha/Bravo/Charlie 负
    writeGame(dir, {
      file: '020000-identity-5-b.jsonl',
      players: ID5_PLAYERS.map((p) => ({ ...p, name: `${p.name}2` })), // 独立玩家群避免混淆
      winner: 'rebel',
    });
    // 局C spy 胜:单 Charlie3 胜
    writeGame(dir, {
      file: '030000-identity-5-c.jsonl',
      players: ID5_PLAYERS.map((p) => ({ ...p, name: p.name === 'Charlie' ? 'Charlie3' : `${p.name}3` })),
      winner: 'spy',
    });
    // 局D 1v1:Frank(lord) 胜 Grace(rebel) 负
    writeGame(dir, {
      file: '040000-1v1-d.jsonl',
      mode: '1v1',
      players: [
        { id: 'f0', name: 'Frank', heroId: 'liubei', faction: 'shu', identity: 'lord' },
        { id: 'f1', name: 'Grace', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
      ],
      winner: 'lord',
    });
    // 局E 弃局 winner=null:unfinished 不计胜负
    writeGame(dir, {
      file: '050000-1v1-e.jsonl',
      mode: '1v1',
      players: [
        { id: 'e0', name: 'Heidi', heroId: 'liubei', faction: 'shu', identity: 'lord' },
        { id: 'e1', name: 'Ivan', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
      ],
      winner: null,
    });
    // 局F 旧日志(无 identity,本批前存量):winner=lord 但无法认领 → unclaimed
    writeGame(dir, {
      file: '060000-identity-5-f.jsonl',
      players: ID5_PLAYERS.map(({ id, name, heroId, faction }) => ({ id, name, heroId, faction })),
      winner: 'lord',
    });
    return dir;
  }

  interface RecordGame {
    file: string;
    mode: string;
    heroId: string;
    identity?: string;
    result: 'win' | 'loss' | 'unknown';
  }
  interface NameRecord {
    name: string;
    total: number;
    wins: number;
    losses: number;
    unclaimed: number;
    unfinished: number;
    games: RecordGame[];
  }

  async function fetchRecords(dir: string): Promise<NameRecord[]> {
    const { httpServer } = startServer({ replayLogDir: dir });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/records`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { records: NameRecord[] };
      return body.records;
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  }

  function findByName(records: NameRecord[], name: string): NameRecord {
    const r = records.find((x) => x.name === name);
    expect(r, `record for ${name}`).toBeDefined();
    return r!;
  }

  it('AC-3 lord 胜:主公+忠臣记胜,反贼+内奸记负(官方口径)', async () => {
    const dir = setupMixedGames();
    try {
      const records = await fetchRecords(dir);
      const alpha = findByName(records, 'Alpha');
      expect(alpha.wins).toBe(1);
      expect(alpha.losses).toBe(0);
      // 局A 定位(file 前缀;Alpha 亦在局F 旧日志,AC-4 另测)
      const gameA = alpha.games.find((g) => g.file.startsWith(`${DAY}/010000`))!;
      expect(gameA).toMatchObject({ result: 'win', identity: 'lord', mode: 'identity-5' });

      const bravo = findByName(records, 'Bravo');
      expect(bravo.wins).toBe(1); // 忠臣随主公胜
      expect(bravo.games.find((g) => g.file.includes('010000'))!.result).toBe('win');

      const charlie = findByName(records, 'Charlie');
      expect(charlie.losses).toBe(1); // 内奸负(本局)
      expect(charlie.games.find((g) => g.file.includes('010000'))!.result).toBe('loss');

      const delta = findByName(records, 'Delta');
      expect(delta.losses).toBe(1); // 反贼负
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('AC-3 rebel 胜与 spy 胜(单人)认领', async () => {
    const dir = setupMixedGames();
    try {
      const records = await fetchRecords(dir);
      expect(findByName(records, 'Delta2').wins).toBe(1); // rebel 胜
      expect(findByName(records, 'Charlie3').wins).toBe(1); // spy 胜(单人)
      expect(findByName(records, 'Alpha3').losses).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('AC-3 1v1 两方认领', async () => {
    const dir = setupMixedGames();
    try {
      const records = await fetchRecords(dir);
      expect(findByName(records, 'Frank').wins).toBe(1);
      expect(findByName(records, 'Grace').losses).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('AC-4 弃局(winner null)与旧日志(无 identity):计 total 不计胜负不误判', async () => {
    const dir = setupMixedGames();
    try {
      const records = await fetchRecords(dir);
      const heidi = findByName(records, 'Heidi');
      expect(heidi.total).toBe(1);
      expect(heidi.unfinished).toBe(1);
      expect(heidi.wins + heidi.losses).toBe(0);
      expect(heidi.games[0].result).toBe('unknown');

      const old = findByName(records, 'Alpha'); // 局F 旧日志同名玩家(无 identity)
      expect(old.total).toBe(2); // 局A(可认领)+局F(不可认领)
      expect(old.wins).toBe(1);
      expect(old.unclaimed).toBe(1); // 旧日志不可认领,不误判
      expect(old.games.find((g) => g.identity === undefined)?.result).toBe('unknown');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('P1 退回修复:局中文件(meta 有/summary 无)整局跳过——活人 identity 不经战绩下发', async () => {
    const dir = makeTmpLogDir();
    try {
      // 局中态:F016 开局即写 meta(带 identity),summary 终局才写——真实磁盘中间形状
      // (复审 P1:旧实现走 unfinished 分列且 games[] 带 identity = 局中偷活人身份)
      writeGame(dir, { file: '070000-identity-5-live.jsonl', players: ID5_PLAYERS, inProgress: true });
      // 同目录终局局共存:证明排除是精确打击(只跳局中)而非全目录误伤
      writeGame(dir, {
        file: '080000-1v1-done.jsonl',
        mode: '1v1',
        players: [
          { id: 'd0', name: 'Olga', heroId: 'liubei', faction: 'shu', identity: 'lord' },
          { id: 'd1', name: 'Peg', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
        ],
        winner: 'lord',
      });
      const records = await fetchRecords(dir);

      // 局中玩家零记录(total/unfinished/games 任何分列都不出现)
      for (const p of ID5_PLAYERS) {
        expect(records.find((r) => r.name === p.name), `in-progress player ${p.name}`).toBeUndefined();
      }
      // 局中文件零引用
      const allGames = records.flatMap((r) => r.games);
      expect(allGames.some((g) => g.file.includes('070000'))).toBe(false);
      // 终局局照常认领(排除不误伤)
      expect(findByName(records, 'Olga').wins).toBe(1);
      expect(findByName(records, 'Peg').losses).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('P1 对照:显式弃局(winner=null,有 summary 行)保留 unfinished——跳过仅限局中文件', async () => {
    // 复审修法裁定:winner=undefined(局中)与 winner=null(真弃局)语义必须分叉——
    // 本测钉「过度修复」也红(若把 null 一并跳过,弃局局E/本测同时红)
    const dir = makeTmpLogDir();
    try {
      writeGame(dir, {
        file: '090000-1v1-abandoned.jsonl',
        mode: '1v1',
        players: [
          { id: 'a0', name: 'Ruth', heroId: 'liubei', faction: 'shu', identity: 'lord' },
          { id: 'a1', name: 'Sam', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
        ],
        winner: null,
      });
      const records = await fetchRecords(dir);
      const ruth = findByName(records, 'Ruth');
      expect(ruth.total).toBe(1);
      expect(ruth.unfinished).toBe(1);
      expect(ruth.wins + ruth.losses).toBe(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('off 语义:logDir null → 空记录(F016/F022 同族)', async () => {
    const { httpServer } = startServer({ replayLogDir: null });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/records`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { records: unknown[] };
      expect(body.records).toEqual([]);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
