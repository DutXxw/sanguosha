import React from 'react';
import { CardAnimArrowTarget, CardAnimState } from '../cardAnimation';
import { resolvePlayerLabel } from '../logPresentation';

interface CardAnimationLayerProps {
  anim: CardAnimState;
  /** id→武将名解析源(resolvePlayerLabel registry 单源,⑥批3 同款) */
  players: ReadonlyArray<{ id: string; heroId: string }>;
  /** C1 起点偏移(座位→中央,App 侧 measureSeatCenterOffset 实测;null=就地淡入) */
  origin?: { dx: number; dy: number } | null;
  /** F009 批2:C3 箭头终点几何(App 侧 measureArrowTargets 实测;空=降级无箭头) */
  arrowTargets?: ReadonlyArray<CardAnimArrowTarget>;
}

/**
 * F009 出牌动画层(纯呈现,非阻塞)。
 * 固定定位盖在对局区中央,pointer-events:none(prompt 交互恒优先,AC-3);
 * aria-hidden 装饰层语义(信息走日志面,读屏不播报,AC-5 信息不丢)。
 * 自定义属性 --sg-anim-from-x/y 供 CSS keyframes 取座位飞入起点(OQ1
 * getBoundingClientRect 实测值由 App 传入);reduced-motion 降级在 CSS
 * (screens.css @media)——瞬显驻留,信息不丢。
 * 批2 C3 箭头:SVG 锚在容器锚点(50%/50%=座位偏移坐标系原点),线段从
 * 出牌者座位画到各目标座位(App 实测透传);目标全未解析或无目标牌不渲染。
 */
export const CardAnimationLayer: React.FC<CardAnimationLayerProps> = ({ anim, players, origin, arrowTargets }) => {
  const cur = anim.current;
  if (!cur) return null;
  const style = origin
    ? ({
        '--sg-anim-from-x': `${origin.dx}px`,
        '--sg-anim-from-y': `${origin.dy}px`,
      } as React.CSSProperties)
    : undefined;
  const showArrows = cur.targetIds.length > 0 && !!origin && !!arrowTargets && arrowTargets.length > 0;
  return (
    <div className="sg-card-anim" aria-hidden="true" style={style} key={cur.seq}>
      {showArrows && (
        <svg className="sg-card-anim__arrows">
          <defs>
            <marker id="sg-anim-arrowhead" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path className="sg-card-anim__arrowhead" d="M0,0 L7,3.5 L0,7 Z" />
            </marker>
          </defs>
          {arrowTargets!.map((t) => (
            <line
              key={t.targetId}
              className="sg-card-anim__arrow"
              x1={origin!.dx}
              y1={origin!.dy}
              x2={t.dx}
              y2={t.dy}
              markerEnd="url(#sg-anim-arrowhead)"
            />
          ))}
        </svg>
      )}
      <div className="sg-card-anim__card" data-card-name={cur.cardName}>
        {cur.cardName}
      </div>
      <div className="sg-card-anim__source">{resolvePlayerLabel(players, cur.sourcePlayerId)}</div>
    </div>
  );
};
