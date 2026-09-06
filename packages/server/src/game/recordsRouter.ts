import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { SAFE_DAY, SAFE_FILENAME } from './replayRouter.js';

/**
 * F025:战绩只读聚合 API(F022 回放 API 同族——独立通道零玩家协议污染)。
 *
 * 数据源=F016 JSONL 落盘(单一真相源,零新存储):请求时扫描聚合,不做写入时
 * 增量统计(第二真相源必漂移);家庭部署规模全量扫描无性能题。
 *
 * 胜负认领(唯一规则源=claimResult,官方口径):
 * - winner='lord' → 主公+忠臣胜(忠臣随主公)
 * - winner='rebel' → 反贼胜;winner='spy' → 内奸胜(单人)
 * - winner=null(真弃局,有 summary 行) → unfinished;identity 缺失(旧日志存量) → unclaimed
 * - winner=undefined(局中文件:meta 开局即写/summary 终局才写) → **整局跳过**——
 *   战绩=终局后历史局,局中活人 identity 不经本路由下发(F025 复审 P1 修法裁定)
 *
 * 鉴权面:与 F022 同族无鉴权只读——历史局公开面无作弊增量;账号绑定(F005)留观。
 * 防泄漏轴:identity 只在此服务端聚合消费,本 API 下发面**包含** identity(战绩
 * 语义=终局后历史局,身份已按 F015 揭示)——**终局性由 summary 行钉死**:无
 * summary 行=局中文件,整局跳过(复审 P1:曾走 unfinished 分列且 games[] 带
 * identity 下发=局中偷活人身份)。局中保密面的堵口另在 replayRouter 列表/
 * 详情两出口(F025 AC-2),两轴互为纵深。
 */

export type ClaimResult = 'win' | 'loss' | 'unknown';

/** 胜负认领唯一规则源:winner(阵营值)×identity → 玩家胜负 */
export function claimResult(winner: unknown, identity: unknown): ClaimResult {
  if (typeof winner !== 'string' || typeof identity !== 'string') return 'unknown';
  const winnerIdentities = winner === 'lord' ? ['lord', 'loyalist'] : [winner];
  return winnerIdentities.includes(identity) ? 'win' : 'loss';
}

export interface RecordGame {
  /** `日期/文件` 复合 id——与 F022 复盘路由同形,明细点击直跳复盘 */
  file: string;
  mode?: string;
  createdAt?: string;
  heroId?: string;
  identity?: string;
  result: ClaimResult;
}

export interface NameRecord {
  name: string;
  total: number;
  wins: number;
  losses: number;
  /** winner 存在但 identity 缺失(本批前旧日志)——计局不误判胜负 */
  unclaimed: number;
  /** winner=null(弃局/无胜方) */
  unfinished: number;
  games: RecordGame[];
}

interface ParsedMeta {
  mode?: string;
  createdAt?: string;
  players?: Array<{ id?: string; name?: string; heroId?: string; identity?: string }>;
}

function parseJsonl(filePath: string): { meta?: ParsedMeta; winner?: string | null } {
  const raw = fs.readFileSync(filePath, 'utf-8');
  let meta: ParsedMeta | undefined;
  let winner: string | null | undefined;
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed) as { type?: string; data?: Record<string, unknown> };
      if (obj.type === 'meta') meta = obj.data as ParsedMeta;
      else if (obj.type === 'summary') winner = obj.data?.winner as string | null | undefined;
    } catch {
      // 坏行跳过(F022 parseLines 同哲学:观测面不因单行损坏整体失败)
    }
  }
  return { meta, winner };
}

export function createRecordsRouter(logDir: string | null | undefined): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const dir = logDir && fs.existsSync(logDir) ? logDir : null;
    if (!dir) {
      res.json({ records: [] });
      return;
    }

    // 日期子目录扫描(F016/F022 同款白名单布局)
    const days = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && SAFE_DAY.test(e.name))
      .map((e) => e.name)
      .sort();

    const byName = new Map<string, NameRecord>();
    const recordFor = (name: string): NameRecord => {
      let r = byName.get(name);
      if (!r) {
        r = { name, total: 0, wins: 0, losses: 0, unclaimed: 0, unfinished: 0, games: [] };
        byName.set(name, r);
      }
      return r;
    };

    for (const day of days) {
      let files: string[] = [];
      try {
        files = fs.readdirSync(path.join(dir, day));
      } catch {
        continue; // 单日读失败跳过,其余可用
      }
      for (const f of files) {
        if (!SAFE_FILENAME.test(f)) continue;
        const file = `${day}/${f}`;
        try {
          const { meta, winner } = parseJsonl(path.join(dir, day, f));
          if (!meta?.players) continue; // 无 meta 行(半写文件)不进统计
          if (winner === undefined) continue; // 局中文件(无 summary 行):整局跳过,活人 identity 不经本路由下发(F025 复审 P1)
          for (const p of meta.players) {
            if (typeof p.name !== 'string') continue;
            const rec = recordFor(p.name);
            rec.total++;
            const result = claimResult(winner, p.identity);
            if (winner === null) rec.unfinished++;
            else if (result === 'win') rec.wins++;
            else if (result === 'loss') rec.losses++;
            else rec.unclaimed++;
            rec.games.push({
              file,
              mode: meta.mode,
              createdAt: meta.createdAt,
              heroId: p.heroId,
              identity: p.identity,
              result,
            });
          }
        } catch {
          continue; // 单文件读失败跳过(权限/竞态删除),其余可用
        }
      }
    }

    // 新局在前(与 F022 列表同向:file 复合 id 字典序倒序)
    const records = [...byName.values()].map((r) => ({
      ...r,
      games: [...r.games].sort((a, b) => (a.file < b.file ? 1 : -1)),
    }));
    records.sort((a, b) => a.name.localeCompare(b.name));
    res.json({ records });
  });

  return router;
}
