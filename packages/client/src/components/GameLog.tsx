import React from 'react';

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
          entries.map((entry, i) => (
            <div key={i} className="sg-log__entry">
              {entry}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
