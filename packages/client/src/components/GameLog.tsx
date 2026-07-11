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
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        padding: '12px',
        background: '#343a40',
        color: '#fff',
        fontSize: '14px',
        fontWeight: 'bold',
        borderBottom: '1px solid #495057',
      }}>
        📜 游戏日志
      </div>
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '8px',
      }}>
        {entries.length === 0 ? (
          <div style={{ color: '#999', fontSize: '13px', textAlign: 'center', marginTop: '20px' }}>
            暂无日志
          </div>
        ) : (
          entries.map((entry, i) => (
            <div
              key={i}
              style={{
                fontSize: '13px',
                padding: '6px 8px',
                marginBottom: '4px',
                background: '#fff',
                borderRadius: '4px',
                border: '1px solid #e9ecef',
                color: '#495057',
              }}
            >
              {entry}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
