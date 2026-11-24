import { describe, expect, it } from 'vitest';
import { isEnemyOf } from '../src/ai/relation.js';
import type { Player } from '../src/core/types.js';

// F048 观星 AI v3 关系单源钉:isEnemyOf 与 AIDecisionEngine.filterEnemies 逐语义同构
// (红先绿后:红相=模块缺失文件级红;绿相落地后本组为委托重构的行为守卫,防敌我判定镜像漂移)

const mk = (id: string, identity: Player['identity']): Player => ({
  id,
  name: id,
  heroId: 'liubei',
  faction: 'shu',
  identity,
  hp: 4,
  maxHp: 4,
  hand: [],
  equipment: {},
  judgeCards: [],
  isDead: false,
  isChained: false,
  isTurnedOver: false,
});

describe('F048 isEnemyOf 关系单源(filterEnemies 语义同构)', () => {
  it('主公/忠臣轴:敌=rebel+spy,友=loyalist', () => {
    const lord = mk('p0', 'lord');
    const loyalist = mk('p1', 'loyalist');
    const rebel = mk('p2', 'rebel');
    const spy = mk('p3', 'spy');
    const others = [loyalist, rebel, spy];
    expect(isEnemyOf(lord, loyalist, others)).toBe(false);
    expect(isEnemyOf(lord, rebel, others)).toBe(true);
    expect(isEnemyOf(lord, spy, others)).toBe(true);
    expect(isEnemyOf(loyalist, rebel, [rebel, lord])).toBe(true);
    expect(isEnemyOf(loyalist, mk('l1', 'loyalist'), [mk('l1', 'loyalist'), lord])).toBe(false);
  });

  it('反贼轴:敌=lord+loyalist,同反非敌', () => {
    const rebel = mk('r0', 'rebel');
    const rebel2 = mk('r1', 'rebel');
    const lord = mk('b0', 'lord');
    expect(isEnemyOf(rebel, rebel2, [rebel2, lord])).toBe(false);
    expect(isEnemyOf(rebel, lord, [rebel2, lord])).toBe(true);
    expect(isEnemyOf(rebel, mk('c0', 'loyalist'), [mk('c0', 'loyalist')])).toBe(true);
  });

  it('内奸轴:清场期(主公+反/忠存活)敌=rebel+loyalist,主公与同内奸非敌', () => {
    const spy = mk('s0', 'spy');
    const lord = mk('lord1', 'lord');
    const rebel = mk('reb1', 'rebel');
    const loyalist = mk('loy1', 'loyalist');
    const alive = [lord, rebel, loyalist];
    expect(isEnemyOf(spy, rebel, alive)).toBe(true);
    expect(isEnemyOf(spy, loyalist, alive)).toBe(true);
    expect(isEnemyOf(spy, lord, alive)).toBe(false); // 清场期帮主公
    expect(isEnemyOf(spy, mk('s1', 'spy'), [mk('s1', 'spy'), ...alive])).toBe(false);
  });

  it('内奸轴:终局期(仅剩主公存活)敌=主公', () => {
    const spy = mk('s0', 'spy');
    const lord = mk('lord1', 'lord');
    const spy2 = mk('s2', 'spy');
    expect(isEnemyOf(spy, lord, [lord, spy2])).toBe(true);
    expect(isEnemyOf(spy, spy2, [lord, spy2])).toBe(false);
  });

  it('内奸轴:主公已死——其余全员为敌(镜像 filterEnemies return others)', () => {
    const spy = mk('s0', 'spy');
    const rebel = mk('reb1', 'rebel');
    const spy2 = mk('s2', 'spy');
    expect(isEnemyOf(spy, rebel, [rebel, spy2])).toBe(true);
    expect(isEnemyOf(spy, spy2, [rebel, spy2])).toBe(true);
  });
});
