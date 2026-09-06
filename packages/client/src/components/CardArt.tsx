/**
 * F019 批1(体验优化⑯):程序化牌面图——纹章器物剪影风,零外部图片依赖。
 *
 * 单一真相源:CARD_ART 注册表紧邻渲染组件(照 cardText.ts 先例)——
 * 牌堆新增牌未配图时 CardArt 返回 null 静默降级(纯文字牌面),布局不破;
 * CardArt.test.tsx 反向卫生护栏强制注册表键 ⊆ 牌堆唯一牌名(垃圾键即红);
 * 批2 全量铺开时补正向完整性护栏(牌堆唯一牌名 ⊆ CARD_ART,漏配即红)。
 *
 * 主题化纪律:fill/stroke 一律 currentColor,颜色由消费方 CSS 控制
 * (.sg-card__art 墨色),测试禁硬编码色值。
 */
import React from 'react';

/** 器物剪影公共件:立剑(居中 48×48,雌雄双股剑旋转复用) */
export const SwordGlyph: React.FC = () => (
  <>
    {/* 剑身(尖朝上) */}
    <path d="M24 3 L27 9 L27 31 L21 31 L21 9 Z" />
    {/* 剑格 */}
    <path d="M15 31 L33 31 L33 34 L15 34 Z" />
    {/* 剑茎 */}
    <path d="M22.4 34 L25.6 34 L25.6 40 L22.4 40 Z" />
    {/* 剑首 */}
    <circle cx="24" cy="42.5" r="2.5" />
  </>
);

const CrossbowGlyph: React.FC = () => (
  <>
    {/* 弓臂 */}
    <path
      d="M8 20 Q24 4 40 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
    {/* 弓弦 */}
    <path d="M8 20 L40 20" stroke="currentColor" strokeWidth="1.2" />
    {/* 箭身 */}
    <rect x="14" y="18.7" width="21" height="2.6" rx="1.2" />
    {/* 箭镞 */}
    <path d="M35 16.5 L42 20 L35 23.5 Z" />
    {/* 弩身(托) */}
    <rect x="10" y="25" width="26" height="5" rx="2" />
    {/* 悬刀(握把) */}
    <path d="M27 30 L31 30 L30 40 L27 40 Z" />
  </>
);

/** 牌名 → 器物剪影注册表。批1 样本:杀(最高频基本牌)/诸葛连弩(装备 icon 化)。 */
export const CARD_ART: Record<string, React.FC> = {
  杀: SwordGlyph,
  诸葛连弩: CrossbowGlyph,
};

/** 牌面图:注册表未命中返回 null(无空壳 DOM),消费方 Card.tsx 静默降级为纯文字牌面 */
export const CardArt: React.FC<{ name: string }> = ({ name }) => {
  const Glyph = CARD_ART[name];
  if (!Glyph) return null;
  return (
    <div className="sg-card__art" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="currentColor" role="img" aria-label={name}>
        <Glyph />
      </svg>
    </div>
  );
};
