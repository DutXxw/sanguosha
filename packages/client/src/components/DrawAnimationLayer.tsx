import React from 'react';
import { DrawAnimState, DRAW_ANIM_STAGGER_MS } from '../drawAnimation';
import { measureSeatCenterOffset } from '../cardAnimation';

interface DrawAnimationLayerProps {
  anim: DrawAnimState;
}

/** F009 同款 SSR/浏览器双态 effect:layout 时序——终点实测先于首帧(防飞行
 *  中 CSS 变量更新致轨迹拐弯);SSR 端退化为 useEffect(renderToString 不跑)。 */
const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/**
 * F013 批B:摸牌动画层(纯呈现,非阻塞)——牌背自视口中央(牌堆示意位)飞向
 * 摸牌者座位,与 F009 出牌/F011 判定同族异构独立层(spec 方案:单向飞行无箭头
 * 无翻牌)。单槽覆盖(drawAnimation.ts 后到优先)。视觉契约:全程 face-down
 * (sg-card-back 复用,**含自己摸牌**——自己摸的牌面由手牌区权威呈现,动画纯
 * 装饰零信息职责,operator「牌面是暗着的」);终点几何 measureSeatCenterOffset
 * 复用(F009 同坐标系:容器锚点=视口中央扣侧栏半宽 150px+42%vh,偏移 px 直传
 * CSS 自定义属性);OQ4 错峰=CSS animation-delay 零 JS 计时器;pointer-events
 * none(prompt 交互恒优先)+aria-hidden 装饰层(信息走日志面 formatDrawLog);
 * reduced-motion 降级在 CSS(screens.css @media 瞬显驻留,信息不丢)。
 */
export const DrawAnimationLayer: React.FC<DrawAnimationLayerProps> = ({ anim }) => {
  const cur = anim.current;
  const [target, setTarget] = React.useState<{ dx: number; dy: number } | null>(null);

  useIsoLayoutEffect(() => {
    if (!cur) return;
    setTarget(measureSeatCenterOffset(cur.playerId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.seq]);

  if (!cur) return null;
  const toX = target ? `${target.dx}px` : '0px';
  const toY = target ? `${target.dy}px` : '0px';
  return (
    <div
      className="sg-draw-anim"
      aria-hidden="true"
      key={cur.seq}
      data-draw-player={cur.playerId}
      style={{ ['--sg-draw-to-x' as string]: toX, ['--sg-draw-to-y' as string]: toY }}
    >
      {Array.from({ length: cur.count }, (_, i) => (
        <div
          key={i}
          className="sg-draw-anim__card sg-card-back"
          data-draw-card={i}
          style={{ animationDelay: `${i * DRAW_ANIM_STAGGER_MS}ms` }}
        />
      ))}
    </div>
  );
};
