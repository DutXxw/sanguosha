// F028 AC-7①②:重铸日志面(formatter 单源,在线/离线双通道共用——spec scope 定案)。
// ♻️ tone 入 action 族;round/replace 🔄 撞车消歧回归钉(classifyLogTone 既有语义)。
import { describe, it, expect } from 'vitest';
import { classifyLogTone, formatCardRecastLog } from './logPresentation';

describe('F028 重铸日志面', () => {
  it('AC-7① formatCardRecastLog:「♻️ 刘备 重铸【铁索连环】」', () => {
    // PlayerLabelSource=座位数组(resolvePlayerLabel 经 heroId→registry 武将名)
    const players = [{ id: 'p1', heroId: 'liubei' }];
    expect(formatCardRecastLog(players, { source: 'p1', cardName: '铁索连环' })).toBe(
      '♻️ 刘备 重铸【铁索连环】',
    );
    // 缺省字段容错(与 formatDamageLog 主语空串同款哲学)
    expect(formatCardRecastLog([], {})).toBe('♻️  重铸【】');
  });

  it('AC-7② classifyLogTone ♻️=action 族(round/replace 撞车消歧回归)', () => {
    expect(classifyLogTone('♻️ 刘备 重铸【铁索连环】')).toBe('action');
    // 撞车回归钉:回合锚点仍优先 round;换将 🔄 仍 replace
    expect(classifyLogTone('🔄 第 1 回合开始')).toBe('round');
    expect(classifyLogTone('🔄 张飞 换将 赵云')).toBe('replace');
  });
});
