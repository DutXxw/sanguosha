/**
 * F007 批4:有序编队选将遮罩(官方二-3 固定顺序制——从全量池有序选 3,确认后不可改)。
 * F008 语义归位:轮换行为面= 'kof'(标题随 F008 批2 文案裁定同步,原「1v1 轮换制」
 * 语义谎报退场)。在线 kof 房走 room:selectLineup 协议正路;离线 KOF(体验优化⑧)
 * 复用本遮罩,onCancel 提供反悔出口(在线选将阶段无 cancel——server 门禁必选完才开局)。
 * 纯展示组件:候选卡点击=onToggle(选入按出场序排,点击已选=移除重选,逻辑在
 * lineupUi.toggleLineupPick)。
 * 保密面(官方二-4):本组件只渲染自己的编队会话态,对手 lineup 在 server state 投影已剥离。
 * 样式:sg-overlay 复用 + sg-lineup 系列(styles/screens.css)。
 */
import { FACTION_NAMES, FACTION_COLORS } from '../types';
import type { HeroInfo } from '../types';
import { LINEUP_PICK_SIZE } from '../lineupUi';
import { HeroArt } from './HeroArt';

interface LineupSelectOverlayProps {
  heroChoices: string[];
  heroes: HeroInfo[];
  lineup: string[];
  onToggle: (heroId: string) => void;
  onConfirm: () => void;
  /** 可选反悔出口(离线 KOF 用);不传则不渲染取消(在线选将阶段语义) */
  onCancel?: () => void;
}

export function LineupSelectOverlay({ heroChoices, heroes, lineup, onToggle, onConfirm, onCancel }: LineupSelectOverlayProps) {
  return (
    <div className="sg-overlay">
      <h2 className="sg-overlay__title">编队选将(KOF 三武将轮换)</h2>
      <p className="sg-overlay__hint">
        按点击顺序决定出场顺序(第 1 位首发主将),选满 {LINEUP_PICK_SIZE} 名后确认;确认后不可更改
      </p>
      <div className="sg-overlay__row">
        {heroChoices.map((hid) => {
          const hero = heroes.find((h) => h.id === hid);
          const pos = lineup.indexOf(hid);
          const picked = pos >= 0;
          return (
            <div
              key={hid}
              className={`sg-hero-choice${picked ? ' is-selected' : ''}`}
              onClick={() => onToggle(hid)}
            >
              {picked && <div className="sg-lineup__badge">第{pos + 1}位出场</div>}
              {/* F019 批1:武将纹章槽(势力色,未注册回退势力首字),与 HeroSelectOverlay 同构 */}
              <div
                className="sg-hero-choice__art"
                style={{ color: FACTION_COLORS[hero?.faction ?? ''] }}
              >
                <HeroArt heroId={hid} fallback={hero?.faction?.charAt(0).toUpperCase() ?? '?'} />
              </div>
              <div className="sg-hero-choice__name">{hero?.name ?? hid}</div>
              <div className="sg-hero-choice__meta">
                {FACTION_NAMES[hero?.faction ?? ''] ?? hero?.faction} · {hero?.maxHp}HP
              </div>
              <div className="sg-hero-choice__skills">
                {hero?.skills.map((s) => s.name).join(' / ')}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sg-lineup__slots">
        {Array.from({ length: LINEUP_PICK_SIZE }, (_, i) => {
          const hid = lineup[i];
          const name = hid ? (heroes.find((h) => h.id === hid)?.name ?? hid) : '待选';
          return (
            <div key={i} className={`sg-lineup__slot${hid ? ' is-filled' : ''}`}>
              第{i + 1}位:{name}
            </div>
          );
        })}
      </div>
      <button
        className="sg-lineup__confirm"
        disabled={lineup.length !== LINEUP_PICK_SIZE}
        onClick={onConfirm}
      >
        确认编队({lineup.length}/{LINEUP_PICK_SIZE})
      </button>
      {onCancel && (
        <button className="sg-lineup__cancel" onClick={onCancel}>
          取消
        </button>
      )}
    </div>
  );
}
