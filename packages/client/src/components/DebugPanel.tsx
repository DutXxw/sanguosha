import React from 'react';
import { debugEndpointUrl } from '../debugUrl';

/**
 * F017 调试模式批1(spec §What-3)+批2(§批2 What-2):调试面板。
 *
 * - 批1:仅离线局渲染(App 传 visible=appMode==='offline';在线/菜单零代码路径,AC-5);
 *   批2:在线局由 App probe /api/debug/enabled 为 true 时同面板复用
 *   (endpointUrl 指向在线端点;probe false/失败→不渲染,生产在线局零噪音);
 * - 命令走独立 REST(不进 GameAction 协议面),URL 单源 debugUrl.ts;
 * - 所有执行反馈经 onFeedback 落 gameLog(🛠 前缀,与对局日志同窗可读);
 * - 指定发牌选择源=query 返回的牌堆顶/弃牌堆顶(公开区域,牌源语义与
 *   engine CardPile.moveCardsToTop 一致);
 * - 缺省收起(误触防线,spec §Risk);hp 直调为确定性上帝干预(不走伤害链)。
 */

interface DebugPlayer {
  id: string;
  name: string;
  heroId: string;
  hp: number;
  maxHp: number;
  isDead: boolean;
  hand: unknown[];
}

export interface DebugQueryResult {
  roundNumber: number;
  currentPhase: string;
  players: DebugPlayer[];
  drawPileSize: number;
  drawPileTop: { id: string; name: string }[];
  discardPileSize: number;
  discardPileTop: { id: string; name: string }[];
}

export const DebugPanel: React.FC<{
  visible: boolean;
  myPlayerId: string;
  onFeedback: (text: string) => void;
  /**
   * F017 批2:调试命令端点 URL(不含 apiBase 前缀)。缺省=批1 offline 老路径
   * (零破坏);在线局由 App 传 debugEndpointUrl('online', pid, roomId)。
   * URL 构造单源在 debugUrl.ts 纯函数(逐段编码)。
   */
  endpointUrl?: string;
  /** API 基址由 App 注入(API_BASE)——本组件不 import apiBase(模块级 window
   *  访问会炸 renderToString 测试环境,仓内测试文化) */
  apiBase?: string;
}> = ({ visible, myPlayerId, onFeedback, endpointUrl, apiBase = '' }) => {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState<DebugQueryResult | null>(null);
  const [picked, setPicked] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);

  if (!visible) return null;

  const url = endpointUrl ?? debugEndpointUrl('offline', myPlayerId);

  const call = async (body: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}${url}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as Record<string, unknown> & { error?: string };
      if (!res.ok || !json.success) {
        onFeedback(`🛠 调试失败: ${json.error ?? res.status}`);
        return null;
      }
      return json;
    } catch (err) {
      onFeedback(`🛠 调试请求异常: ${err instanceof Error ? err.message : 'unknown'}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const runQuery = async () => {
    const json = await call({ cmd: 'query' });
    if (json) {
      setQuery(json.result as DebugQueryResult);
      onFeedback(`🛠 调试·查询: 第 ${((json.result as DebugQueryResult).roundNumber)} 回合 ${(json.result as DebugQueryResult).currentPhase} 相位`);
    }
  };

  const togglePick = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyDealTop = async () => {
    if (picked.length === 0) return;
    const json = await call({ cmd: 'dealTop', cardIds: picked });
    if (json) {
      const r = json.result as { ok: string[]; missing: string[] };
      onFeedback(`🛠 调试·指定发牌: 已压顶 ${r.ok.length} 张${r.missing.length ? `,未找到 ${r.missing.length} 张` : ''}——下次摸牌依次到手`);
      setPicked([]);
    }
  };

  const changeHp = async (playerId: string, hp: number) => {
    const json = await call({ cmd: 'setHp', playerId, hp });
    if (json) {
      onFeedback(`🛠 调试·调血: ${playerId} → ${(json.result as { applied: number }).applied}`);
      void runQuery();
    }
  };

  return (
    <div className="sg-debug">
      <button type="button" className="sg-debug__toggle" onClick={() => setOpen((v) => !v)}>
        {open ? '▾' : '▸'} 🛠 调试面板
      </button>
      {open && (
        <div className="sg-debug__body">
          <DebugPanelBody
            query={query}
            picked={picked}
            busy={busy}
            onQuery={runQuery}
            onApply={applyDealTop}
            onTogglePick={togglePick}
            onChangeHp={changeHp}
          />
        </div>
      )}
    </div>
  );
};

/**
 * 纯展示子组件(仓内测试文化:renderToString 断言面,零 fetch 零内部状态)。
 */
export const DebugPanelBody: React.FC<{
  query: DebugQueryResult | null;
  picked: string[];
  busy: boolean;
  onQuery: () => void;
  onApply: () => void;
  onTogglePick: (id: string) => void;
  onChangeHp: (playerId: string, hp: number) => void;
}> = ({ query, picked, busy, onQuery, onApply, onTogglePick, onChangeHp }) => (
  <>
    <div className="sg-debug__row">
      <button type="button" disabled={busy} onClick={onQuery}>查询状态</button>
      <button type="button" disabled={busy || picked.length === 0} onClick={onApply}>
        应用指定发牌{picked.length ? `(${picked.length})` : ''}
      </button>
    </div>

    {query && (
      <>
        <div className="sg-debug__section">状态: 第 {query.roundNumber} 回合 · {query.currentPhase} · 摸牌堆 {query.drawPileSize} / 弃牌堆 {query.discardPileSize}</div>

        <div className="sg-debug__section">武将血量(确定性干预,不走伤害链)</div>
        {query.players.map((p) => (
          <div key={p.id} className="sg-debug__player">
            <span className="sg-debug__player-name">{p.name}({p.hp}/{p.maxHp}){p.isDead ? ' 💀' : ''}</span>
            <button type="button" disabled={busy} onClick={() => onChangeHp(p.id, p.hp - 1)}>-</button>
            <button type="button" disabled={busy} onClick={() => onChangeHp(p.id, p.hp + 1)}>+</button>
          </div>
        ))}

        <div className="sg-debug__section">点击牌加入指定发牌(下次摸牌依次到手;已选 {picked.length})</div>
        <div className="sg-debug__cards">
          <span className="sg-debug__pile-label">牌堆顶</span>
          {query.drawPileTop.map((c) => (
            <button
              key={`d_${c.id}`}
              type="button"
              className={`sg-debug__card${picked.includes(c.id) ? ' sg-debug__card--picked' : ''}`}
              onClick={() => onTogglePick(c.id)}
            >
              {c.name}
            </button>
          ))}
          <span className="sg-debug__pile-label">弃牌堆顶</span>
          {query.discardPileTop.map((c) => (
            <button
              key={`s_${c.id}`}
              type="button"
              className={`sg-debug__card${picked.includes(c.id) ? ' sg-debug__card--picked' : ''}`}
              onClick={() => onTogglePick(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </>
    )}
  </>
);
