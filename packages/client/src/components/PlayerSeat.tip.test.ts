// 批④(体验优化④):武将悬停 tooltip——getHeroById 单源取文案的格式化契约。
// 顺带钉死单源化约束:文案来自 engine standardHeroes,client 不再维护 HERO_NAMES 冗余映射。
import { describe, it, expect } from 'vitest';
import { formatHeroTip } from './PlayerSeat';

describe('formatHeroTip 武将悬停文案', () => {
  it('已知武将:技能名【】包裹+官方描述,多技能换行分隔', () => {
    const tip = formatHeroTip('liubei');
    expect(tip).toBeDefined();
    expect(tip).toContain('【仁德】');
    expect(tip).toContain('【激将】');
    expect(tip!.split('\n').length).toBe(2);
  });

  it('文案与 engine 单源一致(制衡描述来自 standardHeroes 而非 client 拷贝)', () => {
    const tip = formatHeroTip('sunquan');
    expect(tip).toContain('弃置任意数量的牌');
  });

  it('未知 heroId 容错回退 undefined', () => {
    expect(formatHeroTip('ghost-hero')).toBeUndefined();
  });
});
