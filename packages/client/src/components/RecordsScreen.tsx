import React from 'react';

/**
 * F025(spec AC-5):战绩屏——按玩家聚合历史对局胜负(F025 server /api/records)。
 * renderToString 零 jsdom 测试文化:数据加载为浏览器行为(effect),静态壳与
 * 纯函数语义面钉在测试里(ReplayScreen 同款纪律)。
 *
 * 复盘联动:明细点击 → onOpenReplay(file)——App 层切复盘屏并预选该局
 * (ReplayScreen initialFile),file=`日期/文件` 复合 id 与复盘路由同形。
 *
 * 载荷类型与 server recordsRouter.ts 的 NameRecord/RecordGame 形状对齐
 * (两端内联先例同 F024 批注——shared 类型面不动)。
 */

export interface RecordGame {
  file: string;
  mode?: string;
  createdAt?: string;
  heroId?: string;
  identity?: string;
  result: 'win' | 'loss' | 'unknown';
}

export interface NameRecord {
  name: string;
  total: number;
  wins: number;
  losses: number;
  unclaimed: number;
  unfinished: number;
  games: RecordGame[];
}

/** 胜率:只按可认领面(wins+losses)计,unclaimed/unfinished 不进分母 */
export function winRateLabel(wins: number, losses: number): string {
  const decided = wins + losses;
  if (decided === 0) return '—';
  return `${Math.round((wins / decided) * 100)}%`;
}

export function resultBadge(result: RecordGame['result']): string {
  switch (result) {
    case 'win':
      return '✅ 胜';
    case 'loss':
      return '❌ 负';
    default:
      return '➖ 未记';
  }
}

export function identityLabel(identity?: string): string {
  switch (identity) {
    case 'lord':
      return '主公';
    case 'loyalist':
      return '忠臣';
    case 'rebel':
      return '反贼';
    case 'spy':
      return '内奸';
    default:
      return '—'; // 旧日志无 identity(本批前存量)
  }
}

interface RecordsScreenState {
  records: NameRecord[] | null;
  error: string | null;
}

export const RecordsScreen: React.FC<{
  apiBase: string;
  /** 缺省过滤=主菜单当前输入名(我的战绩一步可达) */
  initialName?: string;
  onBack: () => void;
  /** 明细点击 → 跳复盘屏预选该局 */
  onOpenReplay: (file: string) => void;
}> = ({ apiBase, initialName = '', onBack, onOpenReplay }) => {
  const [state, setState] = React.useState<RecordsScreenState>({ records: null, error: null });
  const [nameFilter, setNameFilter] = React.useState(initialName);

  React.useEffect(() => {
    let alive = true;
    fetch(`${apiBase}/api/records`)
      .then((r) => r.json())
      .then((b: { records: NameRecord[] }) => {
        if (alive) setState({ records: b.records, error: null });
      })
      .catch(() => {
        if (alive) setState({ records: null, error: '无法加载战绩(后端未启动?)' });
      });
    return () => {
      alive = false;
    };
  }, [apiBase]);

  const selected =
    state.records && nameFilter
      ? state.records.find((r) => r.name === nameFilter) ?? null
      : null;
  const names = state.records?.map((r) => r.name) ?? [];

  return (
    <div className="sg-replays">
      <div className="sg-replays__header">
        <button className="sg-btn sg-btn--ghost" onClick={onBack}>
          ← 返回
        </button>
        <h1>📊 战绩</h1>
      </div>

      {state.error && <div className="sg-replays__error">{state.error}</div>}
      {!state.records && !state.error && <div className="sg-replays__loading">加载中…</div>}

      {/* 玩家过滤常驻(加载中亦可输入)——缺省值=主菜单当前输入名 */}
      <div className="sg-records__picker">
        <input
          className="sg-input"
          value={nameFilter}
          onChange={(e) => setNameFilter(e.target.value)}
          placeholder="输入玩家名过滤"
          list="sg-records-names"
        />
        <datalist id="sg-records-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </div>

      {state.records && (
        <>
          {selected ? (
            <div className="sg-records__summary">
              <div className="sg-records__stats">
                <span>👤 {selected.name}</span>
                <span>总局 {selected.total}</span>
                <span>✅ 胜 {selected.wins}</span>
                <span>❌ 负 {selected.losses}</span>
                <span>胜率 {winRateLabel(selected.wins, selected.losses)}</span>
                {selected.unclaimed > 0 && <span>未认领 {selected.unclaimed}</span>}
                {selected.unfinished > 0 && <span>未终局 {selected.unfinished}</span>}
              </div>
              <ul className="sg-records__list">
                {selected.games.map((g) => (
                  <li key={g.file}>
                    <button
                      className="sg-btn sg-btn--ghost sg-records__game"
                      onClick={() => onOpenReplay(g.file)}
                    >
                      <span>{resultBadge(g.result)}</span>
                      <span>{g.mode ?? '—'}</span>
                      <span>{g.createdAt?.slice(0, 10) ?? '—'}</span>
                      <span>{g.heroId}</span>
                      <span>{identityLabel(g.identity)}</span>
                      <span className="sg-records__replay-hint">▶ 复盘</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="sg-records__empty">
              {nameFilter ? `没有「${nameFilter}」的对局记录` : '输入玩家名查看战绩'}
            </div>
          )}
        </>
      )}
    </div>
  );
};
