// F008 批2:模式拆分入口契约——在线匹配双钮(单挑/KOF)+离线模式四钮。
// 红因(旧码):在线匹配「⚡ 快速匹配 (1v1)」单钮实为三武将轮换局(F007 行为),
// 无 KOF 独立入口;离线模式按钮组无 KOF。spec §三批 2 + OQ1 裁定文案:
// 「⚡ 单挑 (1v1)」+「⚔️ KOF (三武将轮换)」显式全称(operator 命名指示露出)。
// 渲染断言用 react-dom/server(零新依赖,仓内纯逻辑测试文化,同 MenuScreen.heroes.test.tsx)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MenuScreen } from './MenuScreen';
import type { HeroInfo, RoomSummary } from '../types';

const hero = (id: string, name: string): HeroInfo => ({
  id,
  name,
  faction: 'shu',
  maxHp: 4,
  skills: [{ id: `${id}-s1`, name: '技能', description: '', type: 'active' }],
});

function renderMenu(offlineMode: 'identity-5' | 'identity-8' | '1v1' | 'kof' = 'identity-5', roomSummaries: RoomSummary[] = []) {
  return renderToString(
    <MenuScreen
      name="玩家42"
      roomId=""
      offlineMode={offlineMode}
      selectedHero="liubei"
      heroes={[hero('liubei', '刘备'), hero('caocao', '曹操')]}
      heroesError={false}
      roomSummaries={roomSummaries}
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
      onRetryHeroes={() => {}}
    />,
  ).replace(/<!-- -->/g, ''); // 插值边界注释伪影剥离(F007 坑记档:断言前须剥)
}

describe('MenuScreen 模式入口(F008 批2:单挑/KOF 拆分)', () => {
  it('在线匹配双钮:「⚡ 单挑 (1v1)」+「⚔️ KOF (三武将轮换)」显式全称,旧「快速匹配 (1v1)」退场', () => {
    const html = renderMenu();
    expect(html).toContain('⚡ 单挑 (1v1)'); // RED:当前是「⚡ 快速匹配 (1v1)」
    expect(html).toContain('⚔️ KOF (三武将轮换)'); // RED:当前无 KOF 入口
    expect(html).not.toContain('快速匹配 (1v1)'); // 旧文案退场(语义谎报:实为轮换局)
    expect(html).toContain('🀄 身份局 (5人)'); // 身份系入口不受扰
    expect(html).toContain('🀄 身份局 (8人)');
  });

  it('离线模式四钮:5人局/8人局/单挑/KOF,选中态 is-active 落在所选 mode', () => {
    const html = renderMenu('kof');
    expect(html).toContain('单挑 (1v1)'); // RED:当前离线钮文案是裸「1v1」
    expect(html).toContain('KOF'); // RED:当前无 KOF 离线钮
    expect(html).toContain('5人局');
    expect(html).toContain('8人局');
    expect(html).toMatch(/sg-mode-btn is-active[^>]*>KOF/); // 选中态跟随 offlineMode
  });

  it('体验优化⑧:KOF 模式单武将下拉隐藏(编队窗接管首发),其余模式保留', () => {
    const kofHtml = renderMenu('kof');
    expect(kofHtml).not.toContain('刘备 (蜀)'); // RED:当前 kof 仍渲染单选下拉武将选项
    expect(kofHtml).toContain('编队'); // KOF 模式指引:开始游戏后选编队
    expect(renderMenu('1v1')).toContain('刘备 (蜀)'); // 单挑保持单选
    expect(renderMenu('identity-5')).toContain('刘备 (蜀)'); // 身份系保持单选
  });
});

describe('F023 观战批1:大厅观战入口', () => {
  const roomRow = (spectatorCount: number): RoomSummary[] => [
    { roomId: 'room_x', mode: '1v1', playerCount: 2, maxPlayers: 2, gameStarted: true, spectatorCount },
  ];

  it('房间行渲染「👁 观战」按钮;观战人数>0 时显示 👁N', () => {
    const html = renderMenu('identity-5', roomRow(2));
    expect(html).toContain('👁 观战');
    expect(html).toContain('👁2');
    expect(html).toContain('对局中');
  });

  it('观战人数为 0 时不显示计数(零噪音)', () => {
    const html = renderMenu('identity-5', roomRow(0));
    expect(html).toContain('👁 观战');
    expect(html).not.toContain('👁0');
  });
});
