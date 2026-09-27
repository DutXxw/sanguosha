import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GameToolbar } from './GameToolbar';

/**
 * F043 批2 渲染契约:黄天交牌人 affordance——群势力交牌人(官方发动者)的
 * 技能下拉虚拟项+选中后操作提示。零 jsdom 走 SSR 分支(F009/F011/F012 同款)。
 * 注入资格判定本身在 skillTargeting 纯函数钉(huangtianGiverEligible);
 * GameToolbar 通用壳零改承载(skills prop+getSkillTargetSpec hint 既有链)。
 */

function renderToolbar(skills: { id: string; name: string }[], selectedSkill: string): string {
  return renderToString(
    <GameToolbar
      modeLabel="test"
      playerId="g1"
      canReady={false}
      canPlay={false}
      asCardMode={false}
      showSpear={false}
      canDiscard={false}
      skills={skills}
      selectedSkill={selectedSkill}
      costCount={0}
      targetCount={0}
      onReady={() => {}}
      onPlayCard={() => {}}
      onToggleAsCard={() => {}}
      onToggleTransform={() => {}}
      onDiscard={() => {}}
      onSkillChange={() => {}}
      onUseSkill={() => {}}
      onPass={() => {}}
      onExit={() => {}}
    />,
  );
}

describe('GameToolbar 黄天交牌人 affordance(F043 批2)', () => {
  it('虚拟技能项渲染进下拉(交牌人入口可见)', () => {
    const html = renderToolbar([{ id: 'huangtian', name: '黄天' }], '');
    expect(html).toContain('>黄天</option>');
  });

  it('选中黄天:spec hint 渲染(交给主公张角操作引导)', () => {
    const html = renderToolbar([{ id: 'huangtian', name: '黄天' }], 'huangtian');
    expect(html).toContain('交给主公张角');
  });

  it('未注入时不渲染(资格不符的 viewer 零 affordance)', () => {
    const html = renderToolbar([], '');
    expect(html).not.toContain('>黄天</option>');
  });
});
