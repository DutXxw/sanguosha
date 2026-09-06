import React from 'react';

/**
 * F022:对局回放查看器(体验优化后基建③)——F016 落盘日志的复盘呈现。
 * v1=结构化时间轴查看器(非动画重放,spec 非目标在案);数据源=server 只读
 * API(/api/replays,F017 debug REST 同族零玩家协议污染)。
 * apiBase prop 注入(DebugPanel 同款纪律:绕 apiBase.ts 模块级 window 访问,
 * renderToString 不炸);formatReplayEvent 纯函数导出可测。
 */

export interface ReplaySummary {
  file: string;
  mode?: string;
  createdAt?: string;
  players?: Array<{ id: string; name: string; heroId: string; faction?: string }>;
  winner?: string;
}

export interface ReplayLine {
  t?: string;
  seq?: number;
  type?: string;
  data?: Record<string, unknown>;
}

const PHASE_CN: Record<string, string> = {
  start: '准备', judge: '判定', draw: '摸牌', play: '出牌', discard: '弃牌', end: '结束',
};

function nameOf(nameMap: Map<string, string>, id: unknown): string {
  return (typeof id === 'string' && nameMap.get(id)) || String(id ?? '?');
}

/** 事件行中文化(纯函数):已知类型语义格式,未知类型 type 徽章+精简 data fallback */
export function formatReplayEvent(line: ReplayLine, nameMap: Map<string, string>): string {
  const d = (line.data ?? {}) as Record<string, unknown>;
  switch (line.type) {
    case 'meta':
      return '📋 对局信息';
    case 'gameStart':
      return '🎮 游戏开始';
    case 'phaseStart': {
      const phase = PHASE_CN[String(d.phase)] ?? String(d.phase ?? '');
      return `▶ ${nameOf(nameMap, d.player)} 进入${phase}阶段`;
    }
    case 'drawAfter':
      return `🎴 ${nameOf(nameMap, d.player)} 摸 ${Array.isArray(d.cards) ? d.cards.length : '?'} 张`;
    case 'discardAfter':
      return `🗑 ${nameOf(nameMap, d.player)} 弃置 ${Array.isArray(d.cards) ? d.cards.length : '?'} 张`;
    case 'cardUsed':
      return `🃏 ${nameOf(nameMap, d.source)} 使用【${String(d.cardName ?? '?')}】`;
    case 'damageAfter':
      return `⚔️ ${nameOf(nameMap, d.source)} → ${nameOf(nameMap, d.target)} 造成 ${String(d.amount ?? '?')} 点伤害`;
    case 'healAfter':
      return `❤️ ${nameOf(nameMap, d.target)} 回复 ${String(d.amount ?? '?')} 点体力`;
    case 'judgeAfter':
      return `🎲 ${nameOf(nameMap, d.owner ?? d.player)} 判定【${String(d.cardName ?? '?')}】`;
    case 'dieAfter':
    case 'playerDied':
      return `💀 ${nameOf(nameMap, d.player ?? d.target)} 阵亡`;
    case 'summary': {
      const dur = typeof d.durationMs === 'number' ? `(${Math.round(d.durationMs / 1000)}s)` : '';
      return `🏆 游戏结束,胜方:${nameOf(nameMap, d.winner)} ${dur}`;
    }
    default:
      return `❔ [${String(line.type ?? 'unknown')}] ${JSON.stringify(d).slice(0, 80)}`;
  }
}

export const ReplayScreen: React.FC<{
  apiBase: string;
  onBack: () => void;
}> = ({ apiBase, onBack }) => {
  const [replays, setReplays] = React.useState<ReplaySummary[] | null>(null);
  const [selected, setSelected] = React.useState<{ file: string; lines: ReplayLine[] } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    fetch(`${apiBase}/api/replays`)
      .then((r) => r.json())
      .then((b: { replays: ReplaySummary[] }) => {
        if (alive) setReplays(b.replays);
      })
      .catch(() => {
        if (alive) setError('无法加载对局记录(后端未启动?)');
      });
    return () => {
      alive = false;
    };
  }, [apiBase]);

  const openReplay = (file: string): void => {
    fetch(`${apiBase}/api/replays/${encodeURIComponent(file)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((b: { lines: ReplayLine[] }) => setSelected({ file, lines: b.lines }))
      .catch(() => setError('无法加载该对局详情'));
  };

  const nameMap = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const r of replays ?? []) {
      for (const p of r.players ?? []) m.set(p.id, p.name);
    }
    // 详情页玩家映射以所选局 meta 为准(列表缺省时兜底)
    if (selected) {
      const meta = selected.lines.find((l) => l.type === 'meta')?.data as
        | { players?: Array<{ id: string; name: string }> }
        | undefined;
      for (const p of meta?.players ?? []) m.set(p.id, p.name);
    }
    return m;
  }, [replays, selected]);

  return (
    <div className="sg-replay">
      <h1 className="sg-menu__title">📜 对局复盘</h1>
      <button className="sg-btn" onClick={onBack}>
        返回大厅
      </button>
      {error && <div className="sg-replay__error">{error}</div>}
      {!selected && replays !== null && (
        <div className="sg-replay__list">
          {replays.length === 0 && (
            <div className="sg-replay__empty">暂无对局记录(打完一局后这里会出现复盘)</div>
          )}
          {replays.map((r) => (
            <button key={r.file} className="sg-replay__item" onClick={() => openReplay(r.file)}>
              [{r.mode ?? '?'}] {r.file}
              {r.winner && <span> — 胜方 {r.winner}</span>}
            </button>
          ))}
        </div>
      )}
      {selected && (
        <div className="sg-replay__detail">
          <div className="sg-replay__file">{selected.file}</div>
          <ol className="sg-replay__timeline">
            {selected.lines.map((l, i) => (
              <li key={l.seq ?? i}>{formatReplayEvent(l, nameMap)}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
