import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';

/**
 * F022:对局回放只读 API(F017 debug REST 同族——独立通道零玩家协议污染)。
 * 数据源=F016 JSONL 落盘(logDir 由 startServer 注入,缺省 resolveGameLogDir
 * env 生产装配;off/null → 空列表,F016 off 语义对齐)。
 *
 * 安全面:文件名白名单 `^[\w.-]+\.jsonl$`(../ 与路径分隔符不可达)+
 * resolve 后前缀校验纵深双轴(测试钉 ../%2F 与出界两形态)。
 * 只读纪律:零写操作,日志目录永不因回放面变更。
 */

/** 文件名白名单:字母数字下划线点横线 + .jsonl 后缀(拒绝路径分隔符与 ..) */
const SAFE_FILENAME = /^[\w.-]+\.jsonl$/;

interface ReplayMetaSummary {
  file: string;
  mode?: string;
  createdAt?: string;
  players?: Array<{ id: string; name: string; heroId: string; faction?: string }>;
  winner?: string;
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
    const files = fs
      .readdirSync(dir)
      .filter((f) => SAFE_FILENAME.test(f))
      .sort()
      .reverse(); // 新局在前(文件名前缀=时间)
    const replays: ReplayMetaSummary[] = [];
    for (const file of files) {
      try {
        const lines = parseLines(path.join(dir, file));
        const meta = lines.find((l) => l.type === 'meta')?.data as
          | { mode?: string; createdAt?: string; players?: ReplayMetaSummary['players'] }
          | undefined;
        const summary = lines.find((l) => l.type === 'summary')?.data as
          | { winner?: string }
          | undefined;
        replays.push({
          file,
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

  router.get('/:file', (req, res) => {
    const dir = resolveDir();
    if (!dir) {
      res.status(404).json({ error: 'replay log disabled' });
      return;
    }
    const file = req.params.file;
    // 轴1 白名单:../ 与路径分隔符不可达(优先 400,404-first 惯例让位安全轴)
    if (!SAFE_FILENAME.test(file)) {
      res.status(400).json({ error: 'invalid file name' });
      return;
    }
    const full = path.join(dir, file);
    // 轴2 纵深:resolve 出界拒绝(防御未来 dir 来源变化/符号链接)
    if (path.resolve(full) !== path.resolve(dir, file) || !path.resolve(full).startsWith(path.resolve(dir))) {
      res.status(400).json({ error: 'invalid path' });
      return;
    }
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: 'replay not found' });
      return;
    }
    try {
      res.json({ file, lines: parseLines(full) });
    } catch {
      res.status(500).json({ error: 'read failed' });
    }
  });

  return router;
}
