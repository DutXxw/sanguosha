import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { RecordsScreen, winRateLabel, resultBadge, identityLabel } from './RecordsScreen';

/**
 * F025(spec AC-5):战绩屏渲染契约(renderToString 零 jsdom——项目测试文化,
 * ReplayScreen 同款纪律;renderToString 不跑 effect,数据加载为浏览器行为,
 * 本测钉静态壳+纯函数语义面)。
 */

describe('F025 纯函数:统计与徽标语义', () => {
  it('winRateLabel:零可判局显示 —,否则百分比四舍五入', () => {
    expect(winRateLabel(0, 0)).toBe('—');
    expect(winRateLabel(3, 1)).toBe('75%');
    expect(winRateLabel(1, 2)).toBe('33%');
    // unclaimed/unfinished 不进胜率分母(只认领面计)
    expect(winRateLabel(0, 0)).not.toContain('%');
  });

  it('resultBadge:三态中文徽标', () => {
    expect(resultBadge('win')).toBe('✅ 胜');
    expect(resultBadge('loss')).toBe('❌ 负');
    expect(resultBadge('unknown')).toBe('➖ 未记');
  });

  it('identityLabel:四身份中文+旧日志缺失兜底', () => {
    expect(identityLabel('lord')).toBe('主公');
    expect(identityLabel('loyalist')).toBe('忠臣');
    expect(identityLabel('rebel')).toBe('反贼');
    expect(identityLabel('spy')).toBe('内奸');
    expect(identityLabel(undefined)).toBe('—'); // 旧日志无 identity
  });
});

describe('F025 RecordsScreen:静态壳(renderToString 不跑 effect)', () => {
  it('渲染标题/返回入口/加载态(数据未达)', () => {
    const html = renderToString(
      <RecordsScreen apiBase="http://test" initialName="玩家42" onBack={() => {}} onOpenReplay={() => {}} />,
    );
    expect(html).toContain('战绩');
    expect(html).toContain('返回'); // 返回入口
  });

  it('初始玩家名注入查询框(缺省过滤当前输入名)', () => {
    const html = renderToString(
      <RecordsScreen apiBase="http://test" initialName="玩家42" onBack={() => {}} onOpenReplay={() => {}} />,
    );
    expect(html).toContain('玩家42');
  });
});

describe('F025 MenuScreen:战绩入口', () => {
  it('入口按钮渲染(与复盘入口同族卡片)', async () => {
    const { MenuScreen } = await import('./MenuScreen');
    const html = renderToString(
      <MenuScreen
        name="玩家42"
        roomId=""
        offlineMode="identity-5"
        selectedHero="liubei"
        heroes={[]}
        heroesError={false}
        onRetryHeroes={() => {}}
        roomSummaries={[]}
        matchStatus="idle"
        matchMessage=""
        serverUnreachable={false}
        error={null}
        onNameChange={() => {}}
        onRoomIdChange={() => {}}
        onConnect={() => {}}
        onOfflineModeChange={() => {}}
        onHeroChange={() => {}}
        onStartOffline={() => {}}
        onQuickMatch={() => {}}
        onCancelMatch={() => {}}
        onOpenEditor={() => {}}
        onOpenReplays={() => {}}
        onOpenRecords={() => {}}
        onSpectate={() => {}}
        onDismissError={() => {}}
      />,
    );
    expect(html).toContain('战绩');
  });
});
