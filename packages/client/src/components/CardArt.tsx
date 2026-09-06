/**
 * F019(体验优化⑯):程序化牌面图——纹章器物剪影风,零外部图片依赖。
 *
 * 单一真相源:CARD_ART 注册表紧邻渲染组件(照 cardText.ts 先例)。
 * 双向完整性护栏(CardArt.test.tsx):牌堆唯一牌名 = CARD_ART 键集
 * (批2 全量铺开后双向钉死——新牌漏配图/注册表垃圾键都即红)。
 * 降级语义保留:防御性未知牌名(custom 扩展等)返回 null 静默降级,布局不破。
 *
 * 主题化纪律:fill/stroke 一律 currentColor,颜色由消费方 CSS 控制
 * (.sg-card__art 墨色),测试禁硬编码色值。
 * 管家 review 001975 观察②已清:外层 aria-hidden 足够,svg 不再冗余
 * role/aria-label(隐藏子树对 AT 不可达)。
 *
 * 剪影原语(SwordGlyph/CrossedSwords/Shield/Bow/Flame 等)同时导出给
 * HeroArt 复用——牌武器与武将招牌兵器同源,风格一致性单点维护。
 */
import React from 'react';

/* ============ 剪影原语(共享件,HeroArt 亦复用) ============ */

/** 立剑:尖朝上,居中(杀/青釭剑基底/刘备双股剑旋转复用) */
export const SwordGlyph: React.FC = () => (
  <>
    <path d="M24 3 L27 9 L27 31 L21 31 L21 9 Z" />
    <path d="M15 31 L33 31 L33 34 L15 34 Z" />
    <path d="M22.4 34 L25.6 34 L25.6 40 L22.4 40 Z" />
    <circle cx="24" cy="42.5" r="2.5" />
  </>
);

/** 双剑交叉:雌雄双股剑(刘备)/决斗 */
export const CrossedSwordsGlyph: React.FC = () => (
  <>
    <g transform="rotate(35 24 24)">
      <SwordGlyph />
    </g>
    <g transform="rotate(-35 24 24)">
      <SwordGlyph />
    </g>
  </>
);

/** 盾牌轮廓(闪基底/无懈可击/夏侯惇独目盾复用) */
export const ShieldGlyph: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <>
    <path
      d="M24 4 L38 9 L38 22 C38 33 32 40 24 44 C16 40 10 33 10 22 L10 9 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
    />
    {children}
  </>
);

/** 长柄大刀:偃月刀(关羽)/周瑜古锭刀同族 */
export const PoleBladeGlyph: React.FC = () => (
  <>
    <path d="M24 44 L24 14" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M24 12 C24 5 30 3 37 5 C33.5 7.5 32.5 11 33.5 15 C30 13 27 13 24 14 Z" />
    <path d="M24 12 L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

/** 蛇形矛:丈八蛇矛(张飞) */
export const SnakeSpearGlyph: React.FC = () => (
  <>
    <path
      d="M24 44 C19 38 29 34 24 28 C19 22 29 18 24 13"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    />
    <path d="M24 2 L28 10 L24 15 L20 10 Z" />
  </>
);

/** 直矛:红缨枪(赵云亮银枪) */
export const SpearGlyph: React.FC = () => (
  <>
    <path d="M24 44 L24 15" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M24 2 L28 11 L24 16 L20 11 Z" />
    <path
      d="M24 16 L19 21 M24 16 L29 21 M24 16 L24 23"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </>
);

/** 画戟:方天画戟(吕布) */
export const HalberdGlyph: React.FC = () => (
  <>
    <path d="M24 44 L24 16" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M24 2 L27 9 L24 15 L21 9 Z" />
    <path d="M24 15 C30 13.5 34 16.5 35.5 22 C31 20 27 20 24 21 Z" />
    <path d="M24 15 L18.5 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

/** 弓+箭:麒麟弓(黄忠复用) */
export const BowGlyph: React.FC = () => (
  <>
    <path
      d="M16 4 C31 14 31 34 16 44"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path d="M16 4 L16 44" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 24 L33 24" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M33 20 L42 24 L33 28 Z" />
    <path
      d="M9 24 L13 20.5 M9 24 L13 27.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </>
);

/** 火焰:火攻(周瑜赤壁复用) */
export const FlameGlyph: React.FC = () => (
  <path d="M20 4 C23 10 17 13 16 20 C11 25 11 33 16 38 C19 41 21.5 42.5 24 44 C26.5 42.5 29 41 32 38 C37 33 37 25 32 20 C31 13 25 10 28 4 C24 8.5 22 8.5 20 4 Z" />
);

/** 桃:桃(桃园结义三桃组合复用) */
export const PeachGlyph: React.FC = () => (
  <>
    <path d="M24 17 C20 10.5 10.5 12.5 10.5 22 C10.5 31.5 18 39.5 24 43.5 C30 39.5 37.5 31.5 37.5 22 C37.5 12.5 28 10.5 24 17 Z" />
    <path d="M24 15.5 C26 9.5 32 7.5 38 8.5 C36 13.5 30 16.5 24 15.5 Z" />
  </>
);

/** 马蹄铁:坐骑族六马共用剪影(绝影/的卢/爪黄飞电/赤兔/大宛/紫骍;
 *  +1/-1 方向语义由牌名文字与 tooltip 承担,视觉分化留观察项) */
export const HorseGlyph: React.FC = () => (
  <>
    <path
      d="M13 40 L13 25 C13 15 35 15 35 25 L35 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <path
      d="M13 30 L13 34 M35 30 L35 34 M24 16.5 L24 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </>
);

/* ============ 牌面专用剪影 ============ */

/** 酒坛 */
const JugGlyph: React.FC = () => (
  <>
    <circle cx="24" cy="8" r="2.5" />
    <path d="M21 11 L27 11 L28.5 17 L19.5 17 Z" />
    <path d="M19 17 C14 21 12.5 28 14 34 C15.5 40 19.5 43.5 24 43.5 C28.5 43.5 32.5 40 34 34 C35.5 28 34 21 29 17 Z" />
  </>
);

/** 双牌翻起:无中生有 */
const TwoCardsGlyph: React.FC = () => (
  <>
    <g transform="rotate(-14 24 26)">
      <rect x="16" y="9" width="15" height="23" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </g>
    <g transform="rotate(10 24 26)">
      <rect x="18" y="14" width="15" height="23" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </g>
  </>
);

/** 断桥:过河拆桥 */
const BrokenBridgeGlyph: React.FC = () => (
  <>
    <path d="M4 28 L19 28 L19 34 L4 34 Z" />
    <path d="M29 28 L44 28 L44 34 L29 34 Z" />
    <path d="M7 34 L10.5 34 L10.5 41 L7 41 Z" />
    <path d="M37.5 34 L41 34 L41 41 L37.5 41 Z" />
    <path d="M21 24 L24 30 M27 24 L24 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </>
);

/** 攫取钩:顺手牵羊(钩走一笔) */
const GrabHookGlyph: React.FC = () => (
  <>
    <path
      d="M11 38 C8 24 16 11 30 9"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path d="M28 4 L38 9 L30 16 Z" />
    <circle cx="13" cy="39" r="3" />
  </>
);

/** 借刀:剑+递送箭(借刀杀人) */
const BorrowSwordGlyph: React.FC = () => (
  <>
    <g transform="rotate(32 24 20)">
      <path d="M24 2 L26.5 7 L26.5 26 L21.5 26 L21.5 7 Z" />
      <path d="M17 26 L31 26 L31 29 L17 29 Z" />
      <path d="M22.6 29 L25.4 29 L25.4 34 L22.6 34 Z" />
    </g>
    <path
      d="M12 42 C18 45.5 30 45.5 36 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path d="M34 38.5 L40 42.5 L33.5 45.5 Z" />
  </>
);

/** 战鼓:南蛮入侵 */
const WarDrumGlyph: React.FC = () => (
  <>
    <rect x="12" y="20" width="24" height="13" rx="3" />
    <ellipse cx="24" cy="20" rx="12" ry="3.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M16 33 L13 42 M32 33 L35 42" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M17 9 L25 16 M31 9 L23 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

/** 箭矢组:万箭齐发(三矢扇形) */
const ArrowFanGlyph: React.FC = () => {
  const arrow = (
    <>
      <path d="M24 42 L24 14" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M24 5 L20 14 L28 14 Z" />
    </>
  );
  return (
    <>
      <g transform="rotate(-26 24 44)">{arrow}</g>
      {arrow}
      <g transform="rotate(26 24 44)">{arrow}</g>
    </>
  );
};

/** 盾+格挡:无懈可击 */
const NullifyGlyph: React.FC = () => (
  <ShieldGlyph>
    <path
      d="M18 18 L30 30 M30 18 L18 30"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </ShieldGlyph>
);

/** 麦穗:五谷丰登 */
const WheatGlyph: React.FC = () => (
  <>
    <path d="M24 44 C24 34 24 22 24 10" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <ellipse cx="24" cy="9" rx="3" ry="5" />
    <ellipse cx="18.5" cy="17" rx="3" ry="5.5" transform="rotate(28 18.5 17)" />
    <ellipse cx="29.5" cy="17" rx="3" ry="5.5" transform="rotate(-28 29.5 17)" />
    <ellipse cx="18.5" cy="26" rx="3" ry="5.5" transform="rotate(28 18.5 26)" />
    <ellipse cx="29.5" cy="26" rx="3" ry="5.5" transform="rotate(-28 29.5 26)" />
    <ellipse cx="18.5" cy="35" rx="3" ry="5.5" transform="rotate(28 18.5 35)" />
    <ellipse cx="29.5" cy="35" rx="3" ry="5.5" transform="rotate(-28 29.5 35)" />
  </>
);

/** 铁环链:铁索连环 */
const ChainGlyph: React.FC = () => (
  <>
    <ellipse cx="14" cy="24" rx="6" ry="9" fill="none" stroke="currentColor" strokeWidth="3" />
    <ellipse cx="24" cy="24" rx="6" ry="9" fill="none" stroke="currentColor" strokeWidth="3" />
    <ellipse cx="34" cy="24" rx="6" ry="9" fill="none" stroke="currentColor" strokeWidth="3" />
  </>
);

/** 雷电:闪电 */
const BoltGlyph: React.FC = () => (
  <path d="M28 3 L13 26 L21.5 26 L18 45 L35 19 L26 19 Z" />
);

/** 音符:乐不思蜀(乐=礼乐之乐) */
const NoteGlyph: React.FC = () => (
  <>
    <ellipse cx="18.5" cy="36.5" rx="5.5" ry="4.5" transform="rotate(-18 18.5 36.5)" />
    <path d="M23.5 35 L23.5 9" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M23.5 9 C31 11 33.5 17 30.5 24 C31.5 17 27.5 14 23.5 15 Z" />
  </>
);

/** 裂碗:兵粮寸断 */
const BrokenBowlGlyph: React.FC = () => (
  <>
    <path d="M7 27 C7 35 13 40 20.5 41 L20.5 27 Z" />
    <path d="M27.5 27 L27.5 41 C35 40 41 35 41 27 Z" />
    <path d="M24 15 L21.5 20.5 L26.5 20.5 L24 26" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

/** 宝剑:青釭剑(细刃+环首,与杀的战剑区分) */
const GemSwordGlyph: React.FC = () => (
  <>
    <path d="M24 3 L26.5 8 L26.5 31 L21.5 31 L21.5 8 Z" />
    <path d="M16.5 31 L31.5 31 L31.5 34 L16.5 34 Z" />
    <path d="M22.5 34 L25.5 34 L25.5 39 L22.5 39 Z" />
    <circle cx="24" cy="42.5" r="3" fill="none" stroke="currentColor" strokeWidth="2.5" />
  </>
);

/** 战斧:贯石斧 */
const AxeGlyph: React.FC = () => (
  <>
    <path d="M28 6 L28 44" fill="none" stroke="currentColor" strokeWidth="3.5" />
    <path d="M28 6 C17 6 9.5 12.5 8 21.5 C15 19.5 21.5 20.5 28 24 Z" />
    <path d="M28 6 L34 10 M28 6 L22 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </>
);

/** 八卦:八角+卦象三爻(八卦阵) */
const BaguaGlyph: React.FC = () => (
  <>
    <path
      d="M15.5 5 L32.5 5 L43 15.5 L43 32.5 L32.5 43 L15.5 43 L5 32.5 L5 15.5 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    />
    <path d="M16 19 L32 19" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M16 24.5 L32 24.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M16 30 L22.5 30 M25.5 30 L32 30" fill="none" stroke="currentColor" strokeWidth="2.5" />
  </>
);

/** 藤甲:编织胸甲(藤甲) */
const VineArmorGlyph: React.FC = () => (
  <>
    <path
      d="M14 8 L34 8 L36.5 23 C36.5 33.5 31 40.5 24 43 C17 40.5 11.5 33.5 11.5 23 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    />
    <path d="M24 9.5 L24 41.5 M13 22 L35 22 M16.5 32 L31.5 32" fill="none" stroke="currentColor" strokeWidth="2" />
  </>
);

/** 弩机:诸葛连弩(批1 样本) */
const CrossbowGlyph: React.FC = () => (
  <>
    <path
      d="M8 20 Q24 4 40 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path d="M8 20 L40 20" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <rect x="14" y="18.7" width="21" height="2.6" rx="1.2" />
    <path d="M35 16.5 L42 20 L35 23.5 Z" />
    <rect x="10" y="25" width="26" height="5" rx="2" />
    <path d="M27 30 L31 30 L30 40 L27 40 Z" />
  </>
);

/** 牌名 → 器物剪影注册表(35 全量,F019 批2)。
 *  键集 = standardDeck 唯一牌名(双向护栏钉死),增牌须同步配图。 */
export const CARD_ART: Record<string, React.FC> = {
  // === 基本牌 ===
  杀: SwordGlyph,
  闪: ShieldGlyph,
  桃: PeachGlyph,
  酒: JugGlyph,
  // === 即时锦囊 ===
  无中生有: TwoCardsGlyph,
  过河拆桥: BrokenBridgeGlyph,
  顺手牵羊: GrabHookGlyph,
  决斗: CrossedSwordsGlyph,
  借刀杀人: BorrowSwordGlyph,
  南蛮入侵: WarDrumGlyph,
  万箭齐发: ArrowFanGlyph,
  桃园结义: PeachGlyph,
  无懈可击: NullifyGlyph,
  五谷丰登: WheatGlyph,
  火攻: FlameGlyph,
  铁索连环: ChainGlyph,
  // === 延时锦囊 ===
  闪电: BoltGlyph,
  乐不思蜀: NoteGlyph,
  兵粮寸断: BrokenBowlGlyph,
  // === 武器 ===
  诸葛连弩: CrossbowGlyph,
  青釭剑: GemSwordGlyph,
  雌雄双股剑: CrossedSwordsGlyph,
  青龙偃月刀: PoleBladeGlyph,
  丈八蛇矛: SnakeSpearGlyph,
  贯石斧: AxeGlyph,
  方天画戟: HalberdGlyph,
  麒麟弓: BowGlyph,
  // === 防具 ===
  八卦阵: BaguaGlyph,
  藤甲: VineArmorGlyph,
  // === 坐骑(+1 防御马/-1 进攻马共用蹄铁剪影) ===
  绝影: HorseGlyph,
  的卢: HorseGlyph,
  爪黄飞电: HorseGlyph,
  赤兔: HorseGlyph,
  大宛: HorseGlyph,
  紫骍: HorseGlyph,
};

/** 牌面图:注册表未命中返回 null(无空壳 DOM),消费方 Card.tsx 静默降级为纯文字牌面 */
export const CardArt: React.FC<{ name: string }> = ({ name }) => {
  const Glyph = CARD_ART[name];
  if (!Glyph) return null;
  return (
    <div className="sg-card__art" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="currentColor">
        <Glyph />
      </svg>
    </div>
  );
};
