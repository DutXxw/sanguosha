import { describe, it, expect } from 'vitest';
import {
  toggleForDiscard,
  canConfirmDiscard,
  discardProgressLabel,
} from './discardSelection';

/**
 * F012 批B 纯函数(弃牌多选门禁/确认/进度文案单源,组件纯展示)。
 * 范式=F009/F011 纯函数测试:引用恒等 toBe 钉死覆盖语义。
 * 门禁挂 App handleCardClick(纯函数可测),store 只存(setXxx)——
 * App 层接线保真=review 亲验+实机目验(F011 AC-5 校准同款现状)。
 */
describe('toggleForDiscard 弃牌多选 toggle', () => {
  it('未满 req:点选加入(新数组)', () => {
    const r = toggleForDiscard(['a'], 'b', 3);
    expect(r.rejected).toBe(false);
    expect(r.selected).toEqual(['a', 'b']);
    expect(r.selected).not.toBe(['a', 'b']); // 新引用,React 重渲染
  });

  it('已选:再点取消(移除,不受 req 限制)', () => {
    const cur = ['a', 'b'];
    const r = toggleForDiscard(cur, 'a', 2);
    expect(r.rejected).toBe(false);
    expect(r.selected).toEqual(['b']);
  });

  it('超选门禁:已满 req 再点新牌被拒,保持原引用(RED:当前无此函数)', () => {
    const cur = ['a', 'b'];
    const r = toggleForDiscard(cur, 'c', 2);
    expect(r.rejected).toBe(true);
    expect(r.selected).toBe(cur); // 引用恒等=状态无变化
  });
});

describe('canConfirmDiscard 确认门禁', () => {
  it('选中数===req 才可确认', () => {
    expect(canConfirmDiscard(['a', 'b'], 2)).toBe(true);
    expect(canConfirmDiscard(['a'], 2)).toBe(false);
    expect(canConfirmDiscard(['a', 'b', 'c'], 2)).toBe(false);
  });

  it('req=0(降级态/无窗)恒不可确认多选', () => {
    expect(canConfirmDiscard([], 0)).toBe(false);
  });
});

describe('discardProgressLabel 进度文案', () => {
  it('X/N 形态', () => {
    expect(discardProgressLabel(['a'], 3)).toBe('1/3');
    expect(discardProgressLabel(['a', 'b', 'c'], 3)).toBe('3/3');
  });
});
