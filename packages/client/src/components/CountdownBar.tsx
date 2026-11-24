import React from 'react';
import { computeCountdown } from '../countdown';

/**
 * F045 倒计时进度条纯呈现组件(spec §3.2):只吃 leftMs/totalMs 两个 props,
 * width/秒数/urgent/零值态全部经 computeCountdown 派生(呈现面与倒数数学单源,
 * 零/负防御同源——管家钉③ 呈现面:零值态而非 NaN 样式)。
 * prompt 无 remainingMs 时挂点侧根本不渲染本组件(零足迹,B4 gate 在矩阵函数)。
 */

interface CountdownBarProps {
  /** clamp 后剩余毫秒(computeCountdown 输出) */
  leftMs: number;
  /** 窗总时长(=prompt.remainingMs) */
  totalMs: number;
}

export const CountdownBar: React.FC<CountdownBarProps> = ({ leftMs, totalMs }) => {
  // 恒等换算复用倒数数学:receivedAt=0 / now=totalMs-leftMs → leftMs 原样回落,
  // width/秒数/urgent/零值态判定与真实倒数同源,两处不再各写一份。
  const state = computeCountdown({
    remainingMs: totalMs,
    receivedAtMs: 0,
    nowMs: totalMs - leftMs,
  });
  const widthPct = Math.round(state.fraction * 1000) / 10; // 0.1% 精度
  const cls = [
    'sg-countdown',
    state.urgent ? 'sg-countdown--urgent' : '',
    state.leftMs <= 0 ? 'sg-countdown--zero' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} role="timer">
      <div className="sg-countdown__track">
        <div className="sg-countdown__fill" style={{ width: `${widthPct}%` }} />
      </div>
      <div className="sg-countdown__sec">{`${state.leftSec}s`}</div>
    </div>
  );
};
