// 响应窗手牌门控 isCardAllowed——operator 实测:无懈询问窗手握无懈可击却全灰选不中
// 根因:filter types:['nullify'] 在 isCardAllowed 匹配链(card.type/card.name/英中别名)全不命中。
// 同族:'all' 通配(贯石斧强制命中/鬼才替换窗)无特判,任意手牌全灰。
import { describe, it, expect } from 'vitest';
import { isCardAllowed } from './Card';
import type { Card as CardType } from '../socketClient';

const wuxie: CardType = { id: 'wx1', name: '无懈可击', suit: 'spade', number: 11, type: 'trick' };
const slash: CardType = { id: 's1', name: '杀', suit: 'spade', number: 7, type: 'basic' };
const peach: CardType = { id: 'p1', name: '桃', suit: 'heart', number: 3, type: 'basic' };

describe('isCardAllowed 响应窗手牌门控', () => {
  it('无懈询问窗(types:nullify):手牌无懈可击可选(实测修复目标)', () => {
    expect(isCardAllowed(wuxie, { types: ['nullify'] })).toBe(true);
  });

  it('杀/闪/桃英中别名映射不回归;非候选牌保持灰卡守卫', () => {
    expect(isCardAllowed(slash, { types: ['slash'] })).toBe(true);
    expect(isCardAllowed(peach, { types: ['peach'] })).toBe(true);
    expect(isCardAllowed(wuxie, { types: ['slash'] })).toBe(false);
  });

  it("'all' 通配:任意手牌可选(贯石斧/鬼才替换窗同族)", () => {
    expect(isCardAllowed(slash, { types: ['all'] })).toBe(true);
    expect(isCardAllowed(peach, { types: ['all'] })).toBe(true);
    expect(isCardAllowed(wuxie, { types: ['all'] })).toBe(true);
  });

  it('suits 轴独立生效(types 放行不吞花色过滤)', () => {
    expect(isCardAllowed(slash, { types: ['all'], suits: ['heart'] })).toBe(false);
    expect(isCardAllowed(peach, { types: ['all'], suits: ['heart'] })).toBe(true);
  });

  it('无 filter(出牌阶段):全部可选', () => {
    expect(isCardAllowed(wuxie, undefined)).toBe(true);
  });
});
