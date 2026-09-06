import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';

/**
 * F022:对局回放只读 API(F017 debug REST 同族——独立通道零玩家协议污染)。
 * 数据源=F016 JSONL 落盘(logDir 由 startServer 注入,缺省 resolveGameLogDir
 * env 生产装配;off/null → 空列表,F016 off 语义对齐)。
 *
 * 布局(F022 review 002060 退回 P1 修复):F016 writer 真实落盘在日期子目录
 * `<logDir>/YYYY-MM-DD/<HHmmss>-<mode>-<key>.jsonl`——列表/详情按 `日期/文件`
 * 两段路径表达(旧实现只列根目录,真实日志永远不可见)。
 *
 * 安全面(双段各自白名单 + resolve 前缀纵深):
 * - 日期段 `^\d{4}-\d{2}-\d{2}$`(拒绝 ../ / 分隔符 / 任意点)
 * - 文件名段 `^[\w.-]+\.jsonl$`(拒绝路径分隔符与 ..)
 * - resolve 后前缀校验(词法解析,不解析符号链接——纵深防御,防未来 dir 来源变化)
 * 只读纪律:零写操作,日志目录永不因回放面变更。
 */

/** 文件名白名单:字母数字下划线点横线 + .jsonl 后缀(拒绝路径分隔符与 ..) */
export const SAFE_FILENAME = /^[\w.-]+\.jsonl$/;

/** 日期子目录白名单:F016 writer 的 day 目录形状(ISO 日期) */
export const SAFE_DAY = /^\d{4}-\d{2}-\d{2}$/;

interface ReplayMetaSummary {
  file: string;
  mode?: string;
  createdAt?: string;
  players?: Array<{ id: string; name: string; heroId: string; faction?: string }>;
  /** 运行时可为 null(recorder close(winner ?? null)——中途弃局无胜方) */
  winner?: string | null;
}

/** 读单文件并解析全部行(坏行跳过——观测面不因单行损坏整体失败) */
function parseLines(filePath: string): Array<Record<string, unknown>> {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines: Array<Record<string, unknown>> = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      lines.push(JSON.parse(trimmed) as Record<string, unknown>);
    } catch {
      // 坏行跳过(F016 write 吞错同哲学:观测面降级不炸)
    }
  }
  return lines;
}

/**
 * F023 复审定案(002107)牌序防泄漏:详情下发剥离 meta.data.pile(摸牌堆全量明序)。
 * 磁盘文件保留(initialPile 为未来重放驱动/重模拟预留的数据源),复盘 UI 是事件
 * 时间轴零消费 pile——局中 GET 详情即得牌序=无鉴权 API 上的报点作弊面,只在服务
 * 出口剥离。只剥 meta 行:其余行类型将来若合法携带 pile 字段(如观星公开面)不受扰。
 */
function stripMetaPile(line: Record<string, unknown>): Record<string, unknown> {
  if (line.type !== 'meta') return line;
  const data = line.data as Record<string, unknown> | undefined;
  if (!data || !('pile' in data)) return line;
  const { pile: _pileOnDiskOnly, ...rest } = data;
  return { ...line, data: rest };
}

/**
 * F025 同族防泄漏:players[].identity 局中保密面(F015 死亡揭示语义)——meta 落盘
 * identity 后,无鉴权出口不剥=局中 GET 即偷全场活人身份(比 F023 牌序天眼更直接)。
 * 磁盘保留(F025 战绩聚合数据源),列表+详情两出口同堵;只剥 meta 行 players 项的
 * identity 键,其余数据不受扰(stripMetaPile 同款只剥不误伤哲学)。
 */
export function stripPlayersIdentity(line: Record<string, unknown>): Record<string, unknown> {
  if (line.type !== 'meta') return line;
  const data = line.data as Record<string, unknown> | undefined;
  if (!data || !Array.isArray(data.players)) return line;
  return {
    ...line,
    data: {
      ...data,
      players: (data.players as Array<Record<string, unknown>>).map((p) => {
        if (typeof p !== 'object' || p === null || !('identity' in p)) return p;
        const { identity: _identityOnDiskOnly, ...rest } = p;
        return rest;
      }),
    },
  };
}

export function createReplayRouter(logDir: string | null | undefined): Router {
  const router = Router();

  const resolveDir = (): string | null => {
    if (!logDir) return null; // off/null → 空列表(F016 off 语义)
    if (!fs.existsSync(logDir)) return null; // 目录不存在 → 空列表非报错
    return logDir;
  };

  router.get('/', (req, res) => {
    const dir = resolveDir();
    if (!dir) {
      res.json({ replays: [] });
      return;
    }
    // 日期子目录扫描(F016 布局):仅白名单形状的目录,其余条目跳过
    const days = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && SAFE_DAY.test(e.name))
      .map((e) => e.name);
    const ids: string[] = [];
    for (const day of days) {
      let files: string[] = [];
      try {
        files = fs.readdirSync(path.join(dir, day));
      } catch {
        continue; // 单日读失败跳过,列表其余可用
      }
      for (const f of files) {
        if (SAFE_FILENAME.test(f)) ids.push(`${day}/${f}`);
      }
    }
    ids.sort().reverse(); // 新局在前(复合 id 字典序=日期+时间)
    const replays: ReplayMetaSummary[] = [];
    for (const id of ids) {
      try {
        const lines = parseLines(path.join(dir, id));
        const metaLine = lines.find((l) => l.type === 'meta');
        const meta = metaLine
          ? (stripPlayersIdentity(metaLine).data as {
              mode?: string;
              createdAt?: string;
              players?: ReplayMetaSummary['players'];
            })
          : undefined;
        const summary = lines.find((l) => l.type === 'summary')?.data as
          | { winner?: string }
          | undefined;
        replays.push({
          file: id,
          mode: meta?.mode,
          createdAt: meta?.createdAt,
          players: meta?.players,
          winner: summary?.winner,
        });
      } catch {
        // 单文件读失败(权限/竞态删除)跳过,列表其余可用
      }
    }
    res.json({ replays });
  });

  router.get('/:day/:file', (req, res) => {
    const dir = resolveDir();
    if (!dir) {
      res.status(404).json({ error: 'replay log disabled' });
      return;
    }
    const { day, file } = req.params;
    // 轴1a 日期段白名单(优先 400;404-first 惯例让位安全轴)
    if (!SAFE_DAY.test(day)) {
      res.status(400).json({ error: 'invalid date segment' });
      return;
    }
    // 轴1b 文件名白名单:../ 与路径分隔符不可达
    if (!SAFE_FILENAME.test(file)) {
      res.status(400).json({ error: 'invalid file name' });
      return;
    }
    const full = path.join(dir, day, file);
    // 轴2 纵深:resolve 出界拒绝(词法解析防未来 dir 来源变化;含分隔符卫生)
    if (
      path.resolve(full) !== path.resolve(dir, day, file) ||
      !path.resolve(full).startsWith(path.resolve(dir) + path.sep)
    ) {
      res.status(400).json({ error: 'invalid path' });
      return;
    }
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: 'replay not found' });
      return;
    }
    try {
      // F023 剥 meta.pile(牌序)+F025 剥 players[].identity(身份)——双防泄漏族
      res.json({
        file: `${day}/${file}`,
        lines: parseLines(full).map((l) => stripPlayersIdentity(stripMetaPile(l))),
      });
    } catch {
      res.status(500).json({ error: 'read failed' });
    }
  });

  return router;
}
