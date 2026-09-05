import React from 'react';
import {
  classifyLogTone,
  formatLogTime,
  groupExpanded,
  groupLogEntriesByRound,
  type LogEntry,
} from '../logPresentation';

interface GameLogProps {
  entries: LogEntry[];
}

/**
 * 体验优化⑥批2(operator 2026-09-05 裁定:时间戳+分组折叠):
 * - 回合分组:「🔄 第 N 回合开始」升格组头(纯函数 groupLogEntriesByRound 单源);
 * - 折叠:缺省历史组收起/当前组展开,组头点击双向 toggle(override 记忆);
 * - 时间戳:每条 HH:MM:SS 前缀(单表达式插值,规避 SSR 伪影)。
 * 分组/折叠/格式化逻辑全在 logPresentation 纯函数(组件纯展示,仓内测试文化)。
 */
export const GameLog: React.FC<GameLogProps> = ({ entries }) => {
  const endRef = React.useRef<HTMLDivElement>(null);
  // 用户显式 toggle 的组(id→展开与否);未记录的组走缺省规则(历史收/当前开)
  const [overrides, setOverrides] = React.useState<Map<string, boolean>>(new Map());

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  const groups = React.useMemo(() => groupLogEntriesByRound(entries), [entries]);

  const toggleGroup = (id: string, currentlyExpanded: boolean) => {
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(id, !currentlyExpanded);
      return next;
    });
  };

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
          groups.map((g, gi) => {
            const isLast = gi === groups.length - 1;
            const expanded = groupExpanded(g.id, isLast, overrides);
            return (
              <div
                key={g.id}
                className={`sg-log__group${expanded ? '' : ' sg-log__group--collapsed'}`}
              >
                <button
                  type="button"
                  className="sg-log__group-header"
                  onClick={() => toggleGroup(g.id, expanded)}
                >
                  <span className="sg-log__group-arrow">{expanded ? '▾' : '▸'}</span>
                  <span className="sg-log__group-label">{g.label}</span>
                  <span className="sg-log__time">{formatLogTime(g.ts)}</span>
                </button>
                {expanded && (
                  <div className="sg-log__group-body">
                    {g.entries.map((entry, i) => {
                      // 体验优化⑥:分类着色(伤害红/治疗绿/阵亡灰/换将紫/阶段降权)
                      const tone = classifyLogTone(entry.text);
                      return (
                        <div key={i} className={`sg-log__entry sg-log__entry--${tone}`}>
                          <span className="sg-log__time">{formatLogTime(entry.ts)}</span>
                          {entry.text}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
