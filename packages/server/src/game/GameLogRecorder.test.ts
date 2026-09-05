import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Game } from '@sanguosha/engine';
import type { PlayerConfig } from '@sanguosha/engine';
import {
  GameLogRecorder,
  attachGameLogRecorder,
  resolveGameLogDir,
} from './GameLogRecorder.js';

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'f016-log-'));
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '玩家一', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: 'AI 2', heroId: 'liubei', faction: 'shu' },
  ];
  return new Game({ players, mode: '1v1' });
}

function readLines(filePath: string): { t: string; seq: number; type: string; data: any }[] {
  return fs
    .readFileSync(filePath, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
}

describe('F016 对局日志落盘——GameLogRecorder', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = makeTmpDir();
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('AC-1: create+record+close 产出 meta/事件/summary 结构完整 JSONL', () => {
    const recorder = GameLogRecorder.create(
      {
        mode: '1v1',
        gameKey: 'room_abc',
        players: [{ id: 'p1', name: '玩家一', heroId: 'caocao', faction: 'wei' }],
        logDir: tmpDir,
      },
      [{ id: 'card_1', name: '杀' }],
    );
    expect(recorder).not.toBeNull();

    recorder!.record('roundStart', { round: 1 });
    recorder!.record('damageTaken', { source: 'p1', target: 'p2', amount: 1 });
    recorder!.close('shu');

    // 文件落 YYYY-MM-DD 日期目录,文件名含 time-mode-key
    const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
    const files = fs.readdirSync(dayDir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^\d{6}-1v1-room_abc\.jsonl$/);

    const lines = readLines(path.join(dayDir, files[0]));
    expect(lines).toHaveLength(4); // meta + 2 事件 + summary

    expect(lines[0].type).toBe('meta');
    expect(lines[0].seq).toBe(0);
    expect(lines[0].data.mode).toBe('1v1');
    expect(lines[0].data.gameKey).toBe('room_abc');
    expect(lines[0].data.players[0].heroId).toBe('caocao');
    expect(lines[0].data.pile).toEqual([{ id: 'card_1', name: '杀' }]);

    expect(lines[1].seq).toBe(1);
    expect(lines[1].type).toBe('roundStart');
    expect(lines[2].seq).toBe(2);
    expect(lines[2].type).toBe('damageTaken');
    expect(lines[2].data.amount).toBe(1);

    expect(lines[3].type).toBe('summary');
    expect(lines[3].data.winner).toBe('shu');
    expect(typeof lines[3].data.durationMs).toBe('number');
    expect(lines[3].data.eventCount).toBe(2);

    // 每行 t 为 ISO 时间戳
    for (const line of lines) expect(line.t).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('close 后再 record 零副作用(防 gameOver 后迟到事件写坏 summary 语义)', () => {
    const recorder = GameLogRecorder.create(
      { mode: '1v1', gameKey: 'k', players: [], logDir: tmpDir },
      [],
    )!;
    recorder.close('wei');
    recorder.record('phaseStart', { phase: 'draw' });

    const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
    const lines = readLines(path.join(dayDir, fs.readdirSync(dayDir)[0]));
    expect(lines).toHaveLength(2); // meta + summary,无迟到行
    expect(lines[1].type).toBe('summary');
  });

  it('同秒同 key 重开局:追加 -2 序号,绝不覆盖旧局(旧局日志=旧 bug 的证据)', () => {
    const opts = {
      mode: 'identity-5',
      gameKey: 'player_x',
      players: [],
      logDir: tmpDir,
    };
    const a = GameLogRecorder.create(opts, [])!;
    const b = GameLogRecorder.create(opts, [])!;

    const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
    const files = fs.readdirSync(dayDir);
    expect(files).toHaveLength(2);
    // ASCII 序 '-2' 排在 '.' 前,按集合判定不依赖排序
    expect(files.filter((f) => /-2\.jsonl$/.test(f))).toHaveLength(1);
    expect(files.filter((f) => /^\d{6}-identity-5-player_x\.jsonl$/.test(f))).toHaveLength(1);
    expect(a.getFilePath()).not.toBe(b.getFilePath());
  });

  it('AC-3: logDir 不可建(被文件占位)→ create 返回 null 零抛出', () => {
    const blocker = path.join(tmpDir, 'not-a-dir');
    fs.writeFileSync(blocker, 'occupied');
    const recorder = GameLogRecorder.create(
      { mode: '1v1', gameKey: 'k', players: [], logDir: blocker },
      [],
    );
    expect(recorder).toBeNull();
  });
});

describe('F016——resolveGameLogDir', () => {
  it("off/none → null(整体关闭);显式值透传;缺省 <cwd>/logs/games", () => {
    expect(resolveGameLogDir('off')).toBeNull();
    expect(resolveGameLogDir('none')).toBeNull();
    expect(resolveGameLogDir('/tmp/xyz')).toBe('/tmp/xyz');
    // 缺省值断言需临时清 env——setup 已注入 off(测试默认关),覆盖到回退路径
    const prev = process.env.SANGUOSHA_GAME_LOG_DIR;
    delete process.env.SANGUOSHA_GAME_LOG_DIR;
    try {
      expect(resolveGameLogDir()).toBe(path.join(process.cwd(), 'logs', 'games'));
    } finally {
      process.env.SANGUOSHA_GAME_LOG_DIR = prev;
    }
  });
});

describe('F016——attachGameLogRecorder 双通道同构接线', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = makeTmpDir();
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('AC-1/AC-2: 挂接引擎事件流——gameStart 建 meta(含牌堆快照),事件逐条落盘,gameOver 收 summary', () => {
    const game = makeGame();
    attachGameLogRecorder(game, {
      mode: '1v1',
      gameKey: 'room_zzz',
      players: [{ id: 'p1', name: '玩家一', heroId: 'caocao', faction: 'wei' }],
      logDir: tmpDir,
    });

    game.getEventBus().emit('gameStart', {});
    game.getEventBus().emit('roundStart', { round: 1 });
    game.getEventBus().emit('gameOver', { winner: 'shu' });

    const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
    const lines = readLines(path.join(dayDir, fs.readdirSync(dayDir)[0]));
    // gameStart/gameOver 事件行本身也落盘(完整事件流);meta 头行另记牌堆快照
    expect(lines.map((l) => l.type)).toEqual([
      'meta',
      'gameStart',
      'roundStart',
      'gameOver',
      'summary',
    ]);

    // 牌堆快照=引擎真实摸牌堆(本用例未 start 未发牌,快照=构造时满堆)
    const pile = lines[0].data.pile as unknown[];
    expect(Array.isArray(pile)).toBe(true);
    expect(pile.length).toBeGreaterThan(0);
    expect(lines[4].data.winner).toBe('shu');
  });

  it("AC-2: env 'off'(经显式 logDir 解析 null 语义同路径)→ attach 后零文件零调用", () => {
    const game = makeGame();
    // 模拟 off:resolveGameLogDir 返回 null 的场景 = 调用方不传 logDir 且 env=off。
    // 这里直接以 env 全链验证:清掉显式注入,靠 env 关闭。
    const prev = process.env.SANGUOSHA_GAME_LOG_DIR;
    process.env.SANGUOSHA_GAME_LOG_DIR = 'off';
    try {
      attachGameLogRecorder(game, {
        mode: '1v1',
        gameKey: 'room_off',
        players: [],
      });
      game.getEventBus().emit('gameStart', {});
      game.getEventBus().emit('gameOver', { winner: 'shu' });
      // tmpDir 保持全空 = off 语义零写
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    } finally {
      if (prev === undefined) delete process.env.SANGUOSHA_GAME_LOG_DIR;
      else process.env.SANGUOSHA_GAME_LOG_DIR = prev;
    }
  });

  it('生产路径防回归:logDir 经 env 解析(无显式注入)→ 文件落 env 目录(f017 集成抓出的 logDir 丢失 bug)', () => {
    const game = makeGame();
    const prev = process.env.SANGUOSHA_GAME_LOG_DIR;
    process.env.SANGUOSHA_GAME_LOG_DIR = tmpDir;
    try {
      // 不传 logDir——生产形态(env 配置路径),create 必须收到解析后的目录
      attachGameLogRecorder(game, { mode: '1v1', gameKey: 'room_env', players: [] });
      game.getEventBus().emit('gameStart', {});

      const dayDir = path.join(tmpDir, new Date().toISOString().slice(0, 10));
      const files = fs.readdirSync(dayDir);
      expect(files).toHaveLength(1);
      expect(files[0]).toContain('room_env');
    } finally {
      if (prev === undefined) delete process.env.SANGUOSHA_GAME_LOG_DIR;
      else process.env.SANGUOSHA_GAME_LOG_DIR = prev;
    }
  });
});
