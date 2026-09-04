/**
 * F007 批4:1v1 有序编队选将遮罩(官方二-3 固定顺序制——从全量池有序选 3,确认后不可改)。
 * 纯展示组件:候选卡点击=onToggle(选入按出场序排,点击已选=移除重选,逻辑在
 * lineupUi.toggleLineupPick);恰 3 名后确认走 room:selectLineup 协议正路(server 批2 在案)。
 * 保密面(官方二-4):本组件只渲染自己的编队会话态,对手 lineup 在 server state 投影已剥离。
 * 样式:sg-overlay 复用 + sg-lineup 系列(styles/screens.css)。
 */
import { FACTION_NAMES } from '../types';
import type { HeroInfo } from '../types';
import { LINEUP_PICK_SIZE } from '../lineupUi';

interface LineupSelectOverlayProps {
  heroChoices: string[];
  heroes: HeroInfo[];
  lineup: string[];
  onToggle: (heroId: string) => void;
  onConfirm: () => void;
}

export function LineupSelectOverlay({ heroChoices, heroes, lineup, onToggle, onConfirm }: LineupSelectOverlayProps) {
  return (
    <div className="sg-overlay">
      <h2 className="sg-overlay__title">编队选将(1v1 轮换制)</h2>
      <p className="sg-overlay__hint">
        按点击顺序决定出场顺序(第 1 位首发),选满 {LINEUP_PICK_SIZE} 名后确认;确认后不可更改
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
    </div>
  );
}
