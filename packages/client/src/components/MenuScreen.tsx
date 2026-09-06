/**
 * 主菜单屏(批②自 App.tsx 拆出,2026-09-02)。
 * 纯展示组件:状态与处理器全部由 App 注入;多人/单机/编辑器三卡 + 匹配 + 房间大厅。
 * 样式:sg-menu / sg-btn / sg-input 系列(暗色大厅令牌,见 styles/screens.css)。
 */
import { FACTION_NAMES, MODE_LABELS } from '../types';
import type { HeroInfo, MatchStatus, OfflineMode, RoomSummary } from '../types';

interface MenuScreenProps {
  name: string;
  roomId: string;
  offlineMode: OfflineMode;
  selectedHero: string;
  heroes: HeroInfo[];
  heroesError: boolean;
  onRetryHeroes: () => void;
  roomSummaries: RoomSummary[];
  matchStatus: MatchStatus;
  matchMessage: string;
  serverUnreachable: boolean;
  error: string | null;
  onNameChange: (v: string) => void;
  onRoomIdChange: (v: string) => void;
  onConnect: () => void;
  onOfflineModeChange: (m: OfflineMode) => void;
  onHeroChange: (id: string) => void;
  onStartOffline: () => void;
  onQuickMatch: (mode: OfflineMode) => void;
  onCancelMatch: () => void;
  onOpenEditor: () => void;
  /** F022:对局复盘入口 */
  onOpenReplays: () => void;
  /** F025:战绩屏入口 */
  onOpenRecords: () => void;
  /** F023 观战批1:以观战身份进房(不占座,只读实况) */
  onSpectate: (roomId: string) => void;
  onDismissError: () => void;
}

export function MenuScreen({
  name,
  roomId,
  offlineMode,
  selectedHero,
  heroes,
  heroesError,
  onRetryHeroes,
  roomSummaries,
  matchStatus,
  matchMessage,
  serverUnreachable,
  error,
  onNameChange,
  onRoomIdChange,
  onConnect,
  onOfflineModeChange,
  onHeroChange,
  onStartOffline,
  onQuickMatch,
  onCancelMatch,
  onOpenEditor,
  onOpenReplays,
  onOpenRecords,
  onSpectate,
  onDismissError,
}: MenuScreenProps) {
  const canEnterRoom = !!roomId && !!name;
  return (
    <div className="sg-menu">
      <h1 className="sg-menu__title">⚔️ 三国杀 Online</h1>
      <p className="sg-menu__subtitle">规则引擎优先 · 数据驱动 · 自定义武将</p>
      {(serverUnreachable || error) && (
        <div className="sg-menu__banner" onClick={onDismissError}>
          {serverUnreachable && (
            <div className={`sg-menu__banner-item${error ? ' sg-menu__banner-item--spaced' : ''}`}>
              ⚠️ 本地服务未启动：请运行 <code>pnpm dev:server</code> 后刷新本页（离线对战与匹配也依赖本地服务）
            </div>
          )}
          {error && <div>❌ {error}（点击本条关闭）</div>}
        </div>
      )}
      <div className="sg-menu__cards">
        <div className="sg-menu-card">
          <h2 className="sg-menu-card__title sg-menu-card__title--online">🌐 多人对战</h2>
          <p className="sg-menu-card__desc">和其他玩家在线对战</p>
          <div className="sg-menu-card__form">
            <input
              className="sg-input"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="昵称"
            />
            <input
              className="sg-input"
              value={roomId}
              onChange={(e) => onRoomIdChange(e.target.value)}
              placeholder="房间号"
            />
            <button
              className="sg-btn sg-btn--primary sg-btn--lg"
              onClick={onConnect}
              disabled={!canEnterRoom}
            >
              进入房间
            </button>
            {matchStatus === 'queued' ? (
              <div className="sg-menu__queue">
                <span className="sg-menu__queue-status">⏳ 匹配中…</span>
                <button className="sg-btn sg-btn--ghost" onClick={onCancelMatch}>
                  取消
                </button>
              </div>
            ) : (
              /* F008 批2(OQ1 裁定):单挑/KOF 双轨显式全称——'1v1' 归位单武将,
                 KOF=原三武将轮换独立入口;身份局按 groupSize 凑满成局不变 */
              <div className="sg-menu__modes">
                <div className="sg-menu__modes-row">
                  <button
                    className="sg-btn sg-btn--navy sg-btn--grow"
                    onClick={() => onQuickMatch('1v1')}
                    disabled={!name}
                  >
                    ⚡ 单挑 (1v1)
                  </button>
                  <button
                    className="sg-btn sg-btn--navy sg-btn--grow"
                    onClick={() => onQuickMatch('kof')}
                    disabled={!name}
                  >
                    ⚔️ KOF (三武将轮换)
                  </button>
                </div>
                <div className="sg-menu__modes-row">
                  <button
                    className="sg-btn sg-btn--purple sg-btn--grow"
                    onClick={() => onQuickMatch('identity-5')}
                    disabled={!name}
                  >
                    🀄 身份局 (5人)
                  </button>
                  <button
                    className="sg-btn sg-btn--violet sg-btn--grow"
                    onClick={() => onQuickMatch('identity-8')}
                    disabled={!name}
                  >
                    🀄 身份局 (8人)
                  </button>
                </div>
              </div>
            )}
            {/* F006 P4: 匹配相关提示（拒绝原因 / 瞬断提醒），queued 期间不显示避免闪动 */}
            {matchStatus !== 'queued' && matchMessage && (
              <div className="sg-menu__match-msg">{matchMessage}</div>
            )}

            {/* F006 P2: 房间大厅 */}
            <div className="sg-menu__rooms">
              <div className="sg-menu__rooms-label">
                开放房间（点击填入房间号）
              </div>
              {roomSummaries.length === 0 && (
                <div className="sg-menu__rooms-empty">暂无房间，输入房间号创建一个吧</div>
              )}
              {roomSummaries.map((r) => (
                <div
                  key={r.roomId}
                  className={`sg-room-row${roomId === r.roomId ? ' is-active' : ''}`}
                  onClick={() => onRoomIdChange(r.roomId)}
                >
                  <span>{r.roomId}</span>
                  <span className={r.gameStarted ? 'sg-room-row__meta--started' : 'sg-room-row__meta--open'}>
                    {MODE_LABELS[r.mode] || r.mode} {r.playerCount}/{r.maxPlayers}
                    {r.gameStarted ? ' · 对局中' : ''}
                    {r.spectatorCount > 0 ? ` · 👁${r.spectatorCount}` : ''}
                  </span>
                  {/* F023 观战批1:不占座进房看实况(stopPropagation 防误填房号) */}
                  <button
                    type="button"
                    className="sg-room-row__watch"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSpectate(r.roomId);
                    }}
                  >
                    👁 观战
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="sg-menu-card">
          <h2 className="sg-menu-card__title sg-menu-card__title--offline">🤖 单机对战 AI</h2>
          <p className="sg-menu-card__desc">
            和 AI 对战，无需等待其他玩家（本地服务模式：由本机 pnpm dev:server 托管对局）
          </p>
          <div className="sg-menu-card__form">
            <input
              className="sg-input"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="昵称"
            />
            {/* F008 批2:离线四钮——'1v1' 文案归位「单挑」,新增 KOF 轮换(AI 编队/换将轴) */}
            <div className="sg-menu__modes-row">
              <button
                className={`sg-mode-btn${offlineMode === 'identity-5' ? ' is-active' : ''}`}
                onClick={() => onOfflineModeChange('identity-5')}
              >
                5人局
              </button>
              <button
                className={`sg-mode-btn${offlineMode === 'identity-8' ? ' is-active' : ''}`}
                onClick={() => onOfflineModeChange('identity-8')}
              >
                8人局
              </button>
              <button
                className={`sg-mode-btn${offlineMode === '1v1' ? ' is-active' : ''}`}
                onClick={() => onOfflineModeChange('1v1')}
              >
                单挑 (1v1)
              </button>
              <button
                className={`sg-mode-btn${offlineMode === 'kof' ? ' is-active' : ''}`}
                onClick={() => onOfflineModeChange('kof')}
              >
                KOF
              </button>
            </div>
            {/* 体验优化⑧:KOF 模式单选下拉隐藏——编队窗接管首发(lineup[0]);其余模式保留单选 */}
            {offlineMode === 'kof' ? (
              <div className="sg-menu__kof-hint">
                ⚔️ KOF 轮换：点击「开始游戏」后在编队窗选择三武将出场序，首位为主将
              </div>
            ) : (
              <select
                className="sg-input"
                value={selectedHero}
                onChange={(e) => onHeroChange(e.target.value)}
              >
                {/* 硬化⑤(BACKLOG 体验优化项⑤):空列表不再兜底假「刘备」——
                    loading/error 两态显式化,环境故障不得伪装成单武将列表 */}
                {heroes.length === 0 && (
                  <option value="" disabled>
                    {heroesError ? '武将列表加载失败' : '武将列表加载中…'}
                  </option>
                )}
                {heroes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({FACTION_NAMES[h.faction] || h.faction}) - {h.maxHp}HP
                  </option>
                ))}
              </select>
            )}
            {/* 硬化⑤:失败显式行+一键补拉(轴 b v1);自动探测恢复补拉留后续增强 */}
            {heroes.length === 0 && heroesError && (
              <div className="sg-menu__hero-error">
                <span>⚠️ 武将列表加载失败：服务未连接或响应异常</span>
                <button className="sg-btn sg-btn--ghost" onClick={onRetryHeroes}>
                  重试
                </button>
              </div>
            )}
            <button
              className="sg-btn sg-btn--teal sg-btn--lg"
              onClick={onStartOffline}
              disabled={!name || heroes.length === 0}
            >
              开始游戏
            </button>
          </div>
        </div>

        <div className="sg-menu-card">
          <h2 className="sg-menu-card__title sg-menu-card__title--editor">📝 武将编辑器</h2>
          <p className="sg-menu-card__desc">自定义武将和技能</p>
          <button className="sg-btn sg-btn--gold sg-btn--lg sg-btn--block" onClick={onOpenEditor}>
            打开编辑器
          </button>
        </div>

        <div className="sg-menu-card">
          <h2 className="sg-menu-card__title">📜 对局复盘</h2>
          <p className="sg-menu-card__desc">回看历史对局记录</p>
          <button className="sg-btn sg-btn--lg sg-btn--block" onClick={onOpenReplays}>
            打开复盘
          </button>
        </div>

        {/* F025:战绩入口(与复盘同族卡片;数据源=/api/records 按玩家聚合) */}
        <div className="sg-menu-card">
          <h2 className="sg-menu-card__title">📊 战绩</h2>
          <p className="sg-menu-card__desc">按玩家查看历史胜负</p>
          <button className="sg-btn sg-btn--lg sg-btn--block" onClick={onOpenRecords}>
            查看战绩
          </button>
        </div>
      </div>
    </div>
  );
}
