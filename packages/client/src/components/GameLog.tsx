import React from 'react';
import { classifyLogTone } from '../logPresentation';

interface GameLogProps {
  entries: string[];
}

export const GameLog: React.FC<GameLogProps> = ({ entries }) => {
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  return (
    <div className="sg-log">
      <div className="sg-log__header">
        📜 游戏日志
      </div>
      <div className="sg-log__body">
        {entries.length === 0 ? (
          <div className="sg-log__empty">
            暂无日志
          </div>
        ) : (
          entries.map((entry, i) => {
            // 体验优化⑥:分类着色(伤害红/治疗绿/阵亡灰/换将紫/回合分隔条/阶段降权)
            const tone = classifyLogTone(entry);
            return (
              <div key={i} className={`sg-log__entry sg-log__entry--${tone}`}>
                {entry}
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
