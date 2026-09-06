import fs from 'node:fs';
import path from 'node:path';
import type { Game } from '@sanguosha/engine';

/**
 * F016 对局日志落盘(体验优化⑯,调试模式 F017 共用基座)。
 *
 * Why(spec §Why):对局日志此前纯内存——client gameLog state 回菜单即清,
 * server/引擎对局结束即弃,查 bug 无据可查。本模块在引擎 EventBus 层(原始
 * 未脱敏事件,server 本地文件无防作弊泄漏面)把每局事件流逐条落成 JSONL,
 * 复盘可解析、喂 F017 调试模式「指定发牌」对照。
 *
 * 设计要点(spec §What):
 * - 每局一个文件 <logDir>/YYYY-MM-DD/<HHmmss>-<mode>-<gameKey>.jsonl,
 *   同秒同 key 冲突追加 -N 序号。
 * - 每行 {t, seq, type, data}:meta 头行(mode/players/pile 初始牌堆快照)
 *   + 事件行 + summary 尾行(winner/durationMs/eventCount)。
 * - gameStart 事件在引擎发牌前 emit(Game.ts L229 emit → L254 dealt),
 *   此时抓 cardPile 即完整初始洗牌序。
 * - appendFileSync 逐条同步落盘:对局事件频率低,同步写换崩溃安全,
 *   定位场景宁全勿快。
 * - 落盘失败不伤对局:写入/建目录全程 try/catch console.error 吞错零抛出
 *   ——日志是观测面,不能成为对局新故障面。
 * - env SANGUOSHA_GAME_LOG_DIR:缺省 <server cwd>/logs/games(pnpm --filter
 *   dev 的 cwd=packages/server);设 off/none 整体关闭(attach no-op)。
 *   测试默认关(server vitest setup 注入 off),显式用例自行指向 tmpdir。
 */

/** 落盘事件集:与 GameRoom/OfflineGameMode 上 wire 的呈现面事件集同构(spec 侦察),
 *  但落盘走 EventBus 原始载荷(如 drawAfter 含完整牌面 cards),不经 server 脱敏层 */
const RECORDED_EVENTS = [
  'gameStart',
  'roundStart',
  'phaseStart',
  'cardUsed',
  'damageTaken',
  'healAfter',
  'drawAfter',
  'dieAfter',
  'judgeAfter',
  'heroReplaced',
  'gameOver',
  'debugAction', // F017:调试干预全量落日志(复盘证据链——知道哪些是调试操作)
] as const;

export interface GameLogPlayerMeta {
  id: string;
  name: string;
  heroId: string;
  faction: string;
  /**
   * F025:引擎身份(lord/loyalist/rebel/spy)——战绩胜负认领依据(winner=阵营值)。
   * 局中保密面(F015 死亡揭示语义):磁盘保留供复盘/聚合,无鉴权服务出口剥离
   * (replayRouter stripPlayersIdentity 同族)。
   */
  identity?: string;
}

export interface AttachGameLogOptions {
  mode: string;
  /** 在线=roomId,离线=playerId——文件名定位用 */
  gameKey: string;
  players: GameLogPlayerMeta[];
  /** 缺省读 SANGUOSHA_GAME_LOG_DIR(resolveGameLogDir);测试注入 tmpdir */
  logDir?: string;
}

/** JSONL 单行形状 */
export interface GameLogLine {
  t: string;
  seq: number;
  type: string;
  data: unknown;
}

/**
 * 解析日志根目录。off/none → null(整体关闭);未设 → <cwd>/logs/games。
 * 独立导出供测试断言默认值语义。
 */
export function resolveGameLogDir(envValue?: string): string | null {
  const v = envValue ?? process.env.SANGUOSHA_GAME_LOG_DIR;
  if (v === 'off' || v === 'none') return null;
  return v && v.trim() !== '' ? v : path.join(process.cwd(), 'logs', 'games');
}

export class GameLogRecorder {
  private seq = 0;
  private startedAt = Date.now();
  /** 对局事件行数(不含 meta/summary 自身)——summary 落账语义 */
  private eventCount = 0;

  private constructor(private filePath: string) {}

  /**
   * 建文件并写 meta 头行。目录/文件创建失败 → 返回 null(调用方零感知,
   * 对局照常;AC-3 落盘故障不伤对局)。
   */
  static create(opts: AttachGameLogOptions, initialPile: unknown): GameLogRecorder | null {
    try {
      const day = new Date().toISOString().slice(0, 10);
      const time = new Date().toISOString().slice(11, 19).replace(/:/g, '');
      const dir = path.join(opts.logDir!, day);
      fs.mkdirSync(dir, { recursive: true });
      const base = `${time}-${opts.mode}-${sanitizeKey(opts.gameKey)}`;
      let filePath = path.join(dir, `${base}.jsonl`);
      // 同秒同 key 重开局:追加 -N 序号,绝不覆盖旧局(旧局日志 = 旧 bug 的证据)
      for (let n = 2; fs.existsSync(filePath); n++) {
        filePath = path.join(dir, `${base}-${n}.jsonl`);
      }
      const recorder = new GameLogRecorder(filePath);
      recorder.write('meta', {
        mode: opts.mode,
        gameKey: opts.gameKey,
        players: opts.players,
        createdAt: new Date().toISOString(),
        // gameStart 前抓取 = 完整初始洗牌序(F017 指定发牌复盘对照)
        pile: initialPile,
      });
      return recorder;
    } catch (err) {
      console.error('[GameLogRecorder] create failed (对局继续,日志缺位):', err);
      return null;
    }
  }

  record(type: string, data: unknown): void {
    if (this.seq === -1) return; // 已 close:计数与写盘同步零副作用
    this.eventCount++;
    this.write(type, data);
  }

  /** summary 尾行(gameOver 时由 attach 自动调用);重复调用零副作用 */
  close(winner: unknown): void {
    if (this.seq === -1) return;
    this.write('summary', {
      winner,
      durationMs: Date.now() - this.startedAt,
      eventCount: this.eventCount,
    });
    this.seq = -1;
  }

  getFilePath(): string {
    return this.filePath;
  }

  private write(type: string, data: unknown): void {
    if (this.seq === -1) return;
    try {
      const line: GameLogLine = {
        t: new Date().toISOString(),
        seq: this.seq,
        type,
        data,
      };
      fs.appendFileSync(this.filePath, JSON.stringify(line) + '\n', 'utf8');
      this.seq++;
    } catch (err) {
      console.error('[GameLogRecorder] append failed (对局继续):', err);
    }
  }
}

function sanitizeKey(key: string): string {
  // 文件名安全:白名单字符,其余折叠为 _(gameKey 来源是 roomId/playerId,本就受限,
  // 此处防御未来 key 形态漂移)
  return key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'game';
}

/**
 * 双通道同构接线入口(GameRoom 在线 / OfflineGameMode 离线各一行调用)。
 * logDir 解析为 null(off)或 create 失败 → 静默 no-op,零接线成本关闭。
 * meta 里 pile 在 gameStart 事件时抓取(发牌前,完整初始洗牌序)。
 */
export function attachGameLogRecorder(game: Game, opts: AttachGameLogOptions): void {
  const logDir = opts.logDir ?? resolveGameLogDir();
  if (!logDir) return;

  let recorder: GameLogRecorder | null = null;
  for (const event of RECORDED_EVENTS) {
    game.getEventBus().on(event, (ev) => {
      if (event === 'gameStart' && !recorder) {
        // 此刻=发牌前(Game.ts gameStart emit 先于 dealt),pile 即初始洗牌序。
        // logDir 必须显式透传给 create——opts.logDir 在生产路径(env 配置)下是
        // undefined,f017 集成测试抓出的真实 bug(F016 单测全走显式注入未覆盖)
        recorder = GameLogRecorder.create(
          { ...opts, logDir, players: withIdentities(game, opts.players) },
          safePileSnapshot(game),
        );
        if (!recorder) return; // 建文件失败:本局后续零尝试,不再逐事件吞错刷屏
      }
      recorder?.record(event, ev.data);
      if (event === 'gameOver' && recorder) {
        recorder.close((ev.data as { winner?: unknown }).winner ?? null);
        recorder = null; // 局已收尾,防 gameOver 后迟到事件写坏 summary 语义
      }
    });
  }
}

/**
 * F025:meta.players 合入引擎身份——战绩胜负认领的依据。引擎终局 winner 是
 * 阵营值(lord/rebel/spy),落盘无 identity 则「谁赢了」无法落到玩家。
 * Game 构造器内 identityTable 已分配,gameStart(attach 之后)读即得;
 * 读失败按旧日志语义降级(无 identity=不可认领),零抛出不伤落盘(F016 AC-3 同哲学)。
 */
function withIdentities(game: Game, players: AttachGameLogOptions['players']): AttachGameLogOptions['players'] {
  try {
    const enginePlayers = game.getState().players;
    return players.map((p) => {
      const identity = enginePlayers.find((ep) => ep.id === p.id)?.identity;
      return identity ? { ...p, identity } : p;
    });
  } catch {
    return players;
  }
}

function safePileSnapshot(game: Game): unknown {
  try {
    return game.getState().cardPile;
  } catch {
    return null;
  }
}
