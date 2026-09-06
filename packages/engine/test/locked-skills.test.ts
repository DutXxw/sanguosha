import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/core/Game.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Player, PlayerConfig } from '../src/core/types.js';

/**
 * F001 Phase 1: 锁定技规则修改器机制测试
 * 验证 5 个核心锁定技的运行时效果：
 * - 张飞咆哮（unlimitedSlash）：解除每回合一次杀限制
 * - 诸葛亮空城（cannotBeTarget）：无手牌时不能成为杀/决斗目标
 * - 吕布无双（requireMultipleDodge）：杀需目标出两张闪
 * - 黄忠烈弓（forceHit）：手牌数>=目标时强制命中
 * - 周瑜英姿（auto-draw）：摸牌阶段自动多摸1张
 */

describe('锁定技规则修改器', () => {
  let game: Game;
  let zhangFei: Player;
  let zhuGeLiang: Player;
  let lvBu: Player;
  let huangZhong: Player;
  let zhouYu: Player;
  let target: Player;

  beforeEach(() => {
    // 5人身份局：张飞(主公) vs 诸葛亮/吕布/黄忠/周瑜 + 1个目标武将(刘备)
    const players: PlayerConfig[] = [
      { id: 'p0', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p1', name: '诸葛亮', heroId: 'zhugeliang', faction: 'shu' },
      { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p3', name: '黄忠', heroId: 'huangzhong', faction: 'shu' },
      { id: 'p4', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
    ];

    game = new Game({ players, mode: 'identity-5' });
    game.start();

    zhangFei = game.getPlayer('p0')!;
    zhuGeLiang = game.getPlayer('p1')!;
    lvBu = game.getPlayer('p2')!;
    huangZhong = game.getPlayer('p3')!;
    zhouYu = game.getPlayer('p4')!;
    target = game.getPlayer('p1')!; // 用诸葛亮作为默认目标
  });

  describe('张飞咆哮（unlimitedSlash）', () => {
    it('张飞一回合可以出多张杀', () => {
      // 给张飞3张杀
      zhangFei.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'slash2', name: '杀', suit: 'spade', number: 8, type: 'basic' },
        { id: 'slash3', name: '杀', suit: 'spade', number: 9, type: 'basic' },
      ];

      const resolver = game.getCardEffectResolver();

      // 第一张杀应该可以使用
      const canUse1 = resolver.canUseCard(zhangFei, zhangFei.hand[0], [target]);
      expect(canUse1).toBe(true);

      // 模拟出第一张杀后，slashUsedThisTurn 应该增加(per-player 键:谁使用记谁)
      game.setExtraState('slashUsedThisTurn_p0', 1);

      // 第二张杀仍然应该可以使用（咆哮解除限制）
      const canUse2 = resolver.canUseCard(zhangFei, zhangFei.hand[1], [target]);
      expect(canUse2).toBe(true);

      // 第三张杀也应该可以使用
      game.setExtraState('slashUsedThisTurn_p0', 2);
      const canUse3 = resolver.canUseCard(zhangFei, zhangFei.hand[2], [target]);
      expect(canUse3).toBe(true);
    });

    it('非张飞武将继续受每回合一次杀限制', () => {
      // 给诸葛亮（非张飞）2张杀
      zhuGeLiang.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'slash2', name: '杀', suit: 'spade', number: 8, type: 'basic' },
      ];

      const resolver = game.getCardEffectResolver();

      // 第一张杀可以使用
      const canUse1 = resolver.canUseCard(zhuGeLiang, zhuGeLiang.hand[0], [zhangFei]);
      expect(canUse1).toBe(true);

      // 模拟出第一张杀后
      game.setExtraState('slashUsedThisTurn_p1', 1);

      // 第二张杀应该不能使用（无咆哮技能）
      const canUse2 = resolver.canUseCard(zhuGeLiang, zhuGeLiang.hand[1], [zhangFei]);
      expect(canUse2).toBe(false);
    });
  });

  describe('诸葛亮空城（cannotBeTarget）', () => {
    it('诸葛亮无手牌时不能成为杀的目标', () => {
      // 清空诸葛亮手牌
      zhuGeLiang.hand = [];

      const resolver = game.getCardEffectResolver();

      // 张飞对无手牌的诸葛亮出杀应该被拒绝
      const canUse = resolver.canUseCard(zhangFei, { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' }, [zhuGeLiang]);
      expect(canUse).toBe(false);
    });

    it('诸葛亮无手牌时不能成为决斗的目标', () => {
      // 清空诸葛亮手牌
      zhuGeLiang.hand = [];

      const resolver = game.getCardEffectResolver();

      // 张飞对无手牌的诸葛亮出决斗应该被拒绝
      const canUse = resolver.canUseCard(zhangFei, { id: 'duel1', name: '决斗', suit: 'spade', number: 1, type: 'trick' }, [zhuGeLiang]);
      expect(canUse).toBe(false);
    });

    it('诸葛亮有手牌时可以成为杀的目标', () => {
      // 给诸葛亮1张手牌
      zhuGeLiang.hand = [
        { id: 'card1', name: '闪', suit: 'heart', number: 2, type: 'basic' },
      ];

      const resolver = game.getCardEffectResolver();

      // 张飞对有手牌的诸葛亮出杀应该可以使用
      const canUse = resolver.canUseCard(zhangFei, { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' }, [zhuGeLiang]);
      expect(canUse).toBe(true);
    });
  });

  describe('吕布无双（requireMultipleDodge）', () => {
    it('吕布的杀需要目标出两张闪', () => {
      // 给吕布一张杀
      lvBu.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
      ];

      const resolver = game.getCardEffectResolver();

      // 吕布对目标出杀应该可以使用
      const canUse = resolver.canUseCard(lvBu, lvBu.hand[0], [target]);
      expect(canUse).toBe(true);

      // 检查吕布是否有 requireMultipleDodge 修改器
      const skillResolver = game.getSkillResolver();
      const mods = skillResolver.getActiveModifiers(game, lvBu, 'requireMultipleDodge');
      expect(mods.length).toBeGreaterThan(0);
      expect(mods[0].type).toBe('requireMultipleDodge');
    });

    it('非吕布武将的杀只需一张闪', () => {
      // 给张飞（非吕布）一张杀
      zhangFei.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
      ];

      // 检查张飞没有 requireMultipleDodge 修改器
      const skillResolver = game.getSkillResolver();
      const mods = skillResolver.getActiveModifiers(game, zhangFei, 'requireMultipleDodge');
      expect(mods.length).toBe(0);
    });
  });

  describe('黄忠烈弓（forceHit）', () => {
    it('黄忠手牌数>=目标时杀强制命中', () => {
      // 给黄忠3张手牌 + 一把武器（攻击范围>1）
      huangZhong.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'card1', name: '闪', suit: 'heart', number: 2, type: 'basic' },
        { id: 'card2', name: '桃', suit: 'heart', number: 3, type: 'basic' },
      ];
      huangZhong.equipment.weapon = {
        id: 'weapon1',
        name: '青龙偃月刀',
        suit: 'spade',
        number: 5,
        type: 'equip',
        subType: 'weapon',
        range: 3,
      };

      // 给目标1张手牌
      target.hand = [
        { id: 'targetCard1', name: '闪', suit: 'heart', number: 2, type: 'basic' },
      ];

      const resolver = game.getCardEffectResolver();

      // 黄忠对目标出杀应该可以使用（有武器，攻击范围内）
      const canUse = resolver.canUseCard(huangZhong, huangZhong.hand[0], [target]);
      expect(canUse).toBe(true);

      // 检查黄忠是否有 forceHit 修改器
      const skillResolver = game.getSkillResolver();
      const mods = skillResolver.getActiveModifiers(game, huangZhong, 'forceHit');
      expect(mods.length).toBeGreaterThan(0);
      expect(mods[0].type).toBe('forceHit');

      // 验证条件：黄忠手牌数(3) >= 目标手牌数(1)
      const conditionMet = skillResolver.evaluateModifyCondition(
        game,
        huangZhong,
        'selfHandSize >= targetHandSize',
        target.id
      );
      expect(conditionMet).toBe(true);
    });

    it('黄忠手牌数<目标时不强制命中', () => {
      // 给黄忠1张手牌 + 一把武器
      huangZhong.hand = [
        { id: 'slash1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
      ];
      huangZhong.equipment.weapon = {
        id: 'weapon1',
        name: '青龙偃月刀',
        suit: 'spade',
        number: 5,
        type: 'equip',
        subType: 'weapon',
        range: 3,
      };

      // 给目标3张手牌
      target.hand = [
        { id: 'targetCard1', name: '闪', suit: 'heart', number: 2, type: 'basic' },
        { id: 'targetCard2', name: '桃', suit: 'heart', number: 3, type: 'basic' },
        { id: 'targetCard3', name: '杀', suit: 'spade', number: 8, type: 'basic' },
      ];

      const skillResolver = game.getSkillResolver();

      // 验证条件：黄忠手牌数(1) < 目标手牌数(3)
      const conditionMet = skillResolver.evaluateModifyCondition(
        game,
        huangZhong,
        'selfHandSize >= targetHandSize',
        target.id
      );
      expect(conditionMet).toBe(false);
    });
  });

  describe('周瑜英姿（auto-draw）', () => {
    it('周瑜摸牌阶段自动多摸1张牌', () => {
      // 获取周瑜的技能定义（标准武将用 getHeroById）
      const hero = getHeroById('zhouyu');
      expect(hero).toBeDefined();

      const yingziSkill = hero?.skills.find(s => s.id === 'yingzi');
      expect(yingziSkill).toBeDefined();
      expect(yingziSkill?.trigger).toBe('phaseStart:draw');
      expect(yingziSkill?.effect?.[0]?.type).toBe('drawCards');
      expect(yingziSkill?.effect?.[0]?.count).toBe(1);
    });
  });
});
