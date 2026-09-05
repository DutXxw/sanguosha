import React from 'react';
import { resolvePlayerLabel, JUDGE_SUIT_ICONS } from '../logPresentation';
import { JudgeAnimState } from '../judgeAnimation';

interface JudgeAnimationLayerProps {
  anim: JudgeAnimState;
  /** id→武将名解析源(resolvePlayerLabel registry 单源,⑥批3 同款) */
  players: ReadonlyArray<{ id: string; heroId: string }>;
}

/**
 * F011 判定动画层(纯呈现,非阻塞)——中央翻牌+结果展示,与 F009 出牌动画层
 * 同族异构(spec 方案决策):判定无方向性(牌从牌堆翻出,UI 无牌堆位置)故无
 * origin/箭头;单槽覆盖语义(judgeAnimation.ts 后到优先),不与出牌队列互挤。
 * 固定定位盖在对局区中央,pointer-events:none(prompt 交互恒优先,AC-3);
 * aria-hidden 装饰层语义(信息走日志面 formatJudgeLog,读屏不播报,AC-4);
 * reduced-motion 降级在 CSS(screens.css @media)——瞬显驻留,信息不丢。
 * 花色符号消费 JUDGE_SUIT_ICONS 导出复用(单源,不建第二份符号表,O-1 定案)。
 */
export const JudgeAnimationLayer: React.FC<JudgeAnimationLayerProps> = ({ anim, players }) => {
  const cur = anim.current;
  if (!cur) return null;
  const suitIcon = JUDGE_SUIT_ICONS[cur.suit] ?? cur.suit;
  return (
    <div className="sg-judge-anim" aria-hidden="true" key={cur.seq}>
      <div className="sg-judge-anim__card" data-judge-card={cur.cardName}>
        {cur.cardName}
        <span className="sg-judge-anim__face">
          {suitIcon}
          {cur.number ?? ''}
        </span>
      </div>
      <div className={`sg-judge-anim__result sg-judge-anim__result--${cur.success ? 'hit' : 'miss'}`}>
        {cur.success ? '命中' : '未命中'}
      </div>
      <div className="sg-judge-anim__owner">
        {resolvePlayerLabel(players, cur.ownerId)}
        {cur.source ? ` 判定·${cur.source}` : ' 判定'}
      </div>
    </div>
  );
};
