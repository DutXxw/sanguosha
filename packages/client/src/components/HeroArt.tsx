/**
 * F019 批1(体验优化⑯):程序化武将纹章——纹章器物剪影风,零外部图片依赖。
 *
 * 单一真相源:HERO_ART 注册表(heroId → 剪影),照 cardText.ts 先例。
 * 降级纪律:未命中(含 F003 自定义武将)渲染 fallback 节点(调用方传入,
 * 如势力首字母/色块),布局不破零崩溃;HeroArt.test.tsx 反向卫生护栏
 * 强制注册表键 ⊆ STANDARD_HEROES id(垃圾键即红);批2 全量铺开时补
 * 正向完整性护栏(STANDARD_HEROES ⊆ HERO_ART,漏配即红)。
 *
 * 主题化纪律:fill=currentColor,武将纹章色由消费方给(势力色/白色反白)。
 */
import React from 'react';
import { SwordGlyph } from './CardArt';

/** 刘备:雌雄双股剑(双剑交叉纹章,±35° 旋转复用立剑剪影) */
const LiuBeiCrest: React.FC = () => (
  <>
    <g transform="rotate(35 24 24)">
      <SwordGlyph />
    </g>
    <g transform="rotate(-35 24 24)">
      <SwordGlyph />
    </g>
  </>
);

/** heroId → 武将纹章注册表。批1 样本:刘备(主公+蜀势力色最典型)。 */
export const HERO_ART: Record<string, React.FC> = {
  liubei: LiuBeiCrest,
};

/**
 * 武将纹章:命中渲染 SVG;未命中渲染 fallback ReactNode(调用方控制降级形态)。
 * 三点位消费:PlayerSeat avatar(反白)/ HeroSelectOverlay / LineupSelectOverlay(势力色)。
 */
export const HeroArt: React.FC<{ heroId: string; fallback?: React.ReactNode }> = ({
  heroId,
  fallback,
}) => {
  const Glyph = HERO_ART[heroId];
  if (!Glyph) return <>{fallback ?? null}</>;
  return (
    <svg
      className="sg-hero-art"
      viewBox="0 0 48 48"
      fill="currentColor"
      role="img"
      aria-label={heroId}
    >
      <Glyph />
    </svg>
  );
};
