/**
 * 在线选将遮罩(批②自 App.tsx 拆出,2026-09-02)。
 * 纯展示组件:server 下发的 heroChoices 渲染为可选卡,点击即 onSelect
 * (App 侧 handleSelectHero 同步本地态 + socket 上报)。
 * 样式:sg-overlay 与 sg-hero-choice 系列(暗色,见 styles/screens.css)。
 */
import { FACTION_NAMES, FACTION_COLORS } from '../types';
import type { HeroInfo } from '../types';
import { HeroArt } from './HeroArt';

interface HeroSelectOverlayProps {
  heroChoices: string[];
  heroes: HeroInfo[];
  selectedHero: string;
  onSelect: (heroId: string) => void;
}

export function HeroSelectOverlay({ heroChoices, heroes, selectedHero, onSelect }: HeroSelectOverlayProps) {
  return (
    <div className="sg-overlay">
      <h2 className="sg-overlay__title">选择武将</h2>
      <div className="sg-overlay__row">
        {heroChoices.map((hid) => {
          const hero = heroes.find((h) => h.id === hid);
          return (
            <div
              key={hid}
              className={`sg-hero-choice${selectedHero === hid ? ' is-selected' : ''}`}
              onClick={() => onSelect(hid)}
            >
              {/* F019 批1:武将纹章槽(势力色,未注册回退势力首字),固定高度防选将卡高度抖动 */}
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
      <p className="sg-overlay__hint">点击武将确认选择</p>
    </div>
  );
}
