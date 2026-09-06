// 硬化⑤(BACKLOG 体验优化项⑤):菜单武将列表三态显式化——失败面渲染契约。
// 红因(旧码):heroes 空时无条件渲染假「刘备」选项(MenuScreen L196),环境故障
// (僵尸进程占口/服务未启动/代理劫持)被伪装成「列表里只有刘备」(operator
// 2026-09-04 实测定案),且加载失败无任何显式提示、无恢复入口。
// 绿目标:loading/error 两态显式提示 + 失败带「重试」补拉,假刘备兜底删除;
// 列表失败期间「开始游戏」禁用(服务不可达时离线开局本就必败,不再伪装可玩)。
// 渲染断言用 react-dom/server(零新依赖,node 环境与仓内纯逻辑测试文化一致)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MenuScreen } from './MenuScreen';
import type { HeroInfo } from '../types';

const hero = (id: string, name: string): HeroInfo => ({
  id,
  name,
  faction: 'shu',
  maxHp: 4,
  skills: [{ id: `${id}-s1`, name: '技能', description: '', type: 'active' }],
});

function renderMenu(overrides: { heroes?: HeroInfo[]; heroesError?: boolean } = {}) {
  return renderToString(
    <MenuScreen
      name="玩家42"
      roomId=""
      offlineMode="identity-5"
      selectedHero="liubei"
      heroes={overrides.heroes ?? []}
      heroesError={overrides.heroesError ?? false}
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
      onRetryHeroes={() => {}}
    />,
  );
}

describe('MenuScreen 武将列表三态(硬化⑤)', () => {
  it('红1 放行面:列表加载失败必须显式报错+带「重试」,不得渲染假「刘备」选项,开局禁用', () => {
    const html = renderMenu({ heroesError: true });
    expect(html).toContain('武将列表加载失败');
    expect(html).toContain('重试');
    expect(html).not.toContain('value="liubei"');
    expect(html).toMatch(/disabled="">开始游戏/);
  });

  it('红2 无声面:空列表(加载中)同样不得渲染假「刘备」选项,显式「加载中」,开局禁用', () => {
    const html = renderMenu();
    expect(html).toContain('武将列表加载中');
    expect(html).not.toContain('value="liubei"');
    expect(html).toMatch(/disabled="">开始游戏/);
  });

  it('ready 态回归守卫:正常列表照常渲染选项且开局可用,不出现失败/加载文案', () => {
    const html = renderMenu({ heroes: [hero('liubei', '刘备'), hero('caocao', '曹操')] });
    expect(html).toContain('刘备');
    expect(html).toContain('曹操');
    expect(html).not.toContain('武将列表加载失败');
    expect(html).not.toContain('武将列表加载中');
    expect(html).not.toMatch(/disabled="">开始游戏/);
  });
});
