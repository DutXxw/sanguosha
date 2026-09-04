import { describe, it, expect } from 'vitest';
import { toggleLineupPick, isLineupMode, formatHeroReplacedLog } from './lineupUi';

/**
 * F007 批4:1v1 编队选将 UI 可测内核(纯逻辑)。
 * 客户端测试文化:交互逻辑收纯函数,组件纯展示(renderToString 断言,零 jsdom)。
 * toggleLineupPick / isLineupMode 供选将遮罩;formatHeroReplacedLog 供换将日志呈现。
 */

describe('F007 批4:编队选将 UI 纯逻辑', () => {
  it('toggleLineupPick:未选追加(保出场序),点击已选=移除重选,满 3 再选拒绝', () => {
    expect(toggleLineupPick([], 'a')).toEqual(['a']);
    expect(toggleLineupPick(['a'], 'b')).toEqual(['a', 'b']); // 追加保序=出场序
    expect(toggleLineupPick(['a', 'b'], 'a')).toEqual(['b']); // 移除
    expect(toggleLineupPick(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c']); // 满员拒绝,显式优于隐式挤掉
  });

  it('isLineupMode:仅 kof 走有序编队选(F008 批2);1v1 归位单武将,身份系与未知值回落单选老路径(兼容面)', () => {
    expect(isLineupMode('kof')).toBe(true); // RED:当前仅 '1v1'
    expect(isLineupMode('1v1')).toBe(false); // F008:1v1 归位单武将,无轮换
    expect(isLineupMode('identity-5')).toBe(false);
    expect(isLineupMode('identity-8')).toBe(false);
    expect(isLineupMode(undefined)).toBe(false); // 老 server 无 mode 字段,回落老路径
    expect(isLineupMode('ranked')).toBe(false); // 未知值守卫,显式回落不猜
  });

  it('formatHeroReplacedLog:武将名经 engine registry 单源解析(PlayerSeat 同源),未知名回退 id', () => {
    const line = formatHeroReplacedLog({
      playerId: 'player_1',
      prevHeroId: 'guanyu',
      newHeroId: 'zhangfei',
      remaining: 1,
    });
    expect(line).toContain('player_1');
    expect(line).toContain('关羽');
    expect(line).toContain('张飞');
    expect(line).toContain('1'); // 替补余量

    const unknown = formatHeroReplacedLog({
      playerId: 'p0',
      prevHeroId: 'nope',
      newHeroId: 'nope2',
      remaining: 0,
    });
    expect(unknown).toContain('nope2'); // 回退 id,不抛
  });
});
