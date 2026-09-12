import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GameToolbar } from './GameToolbar';

/**
 * F012 批B 渲染契约:弃牌按钮进度文案「弃牌 (X/N)」——数量提示的
 * 工具栏承载面(OQ4 定案:prompt 条不加联动,GameBoard 通用渲染不动)。
 * 零 jsdom 走 SSR 分支(F009/F011 同款文化)。门禁布尔在 App 侧计算
 * 传入(纯展示组件),多选交互面=纯函数测试+实机目验。
 */

function renderToolbar(canDiscard: boolean, discardProgress?: string): string {
  return renderToString(
    <GameToolbar
      modeLabel="test"
      playerId="p1"
      canReady={false}
      canPlay={false}
      asCardMode={false}
      showSpear={false}
      canDiscard={canDiscard}
      discardProgress={discardProgress}
      skills={[]}
      selectedSkill=""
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

describe('GameToolbar 弃牌按钮(F012 批B)', () => {
  it('多选态:进度文案「弃牌 (X/N)」渲染+弃牌钮可确认(RED:无 discardProgress prop)', () => {
    const html = renderToolbar(true, '2/3');
    expect(html).toContain('(2/3)');
    // 弃牌钮本体无 disabled(其他钮 canReady/canPlay=false 照常 disabled,不能全文断言)
    expect(html).not.toContain('disabled="">弃牌');
  });

  it('降级/非弃牌态:无进度缺省纯「弃牌」+ canDiscard=false 禁用', () => {
    const html = renderToolbar(false);
    expect(html).toContain('>弃牌</button>'); // 无进度后缀(多选态为 弃牌<!-- --> (X/N)</button>)
    expect(html).toContain('disabled="" title="operator bug③'); // 禁用(title 为弃牌钮独有锚)
  });
});
