import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { STANDARD_HEROES, getHeroById } from '../src/heroes/standardHeroes.js';
import type { PlayerConfig } from '../src/core/types.js';

describe('New Heroes - Registration', () => {
  it('all 22 standard heroes are defined (F026 批2 庞统入池)', () => {
    expect(STANDARD_HEROES.length).toBe(27); // F039 批5c 曹丕入池 26→27
  });

  it('guanyu has wusheng skill', () => {
    const hero = getHeroById('guanyu');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('关羽');
    expect(hero!.faction).toBe('shu');
    expect(hero!.maxHp).toBe(4);
    expect(hero!.skills.some((s) => s.id === 'wusheng')).toBe(true);
  });

  it('zhangfei has paoxiao skill', () => {
    const hero = getHeroById('zhangfei');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('张飞');
    expect(hero!.skills.some((s) => s.id === 'paoxiao')).toBe(true);
  });

  it('zhaoyun has longdan skill', () => {
    const hero = getHeroById('zhaoyun');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('赵云');
    expect(hero!.skills.some((s) => s.id === 'longdan')).toBe(true);
  });

  it('zhugeliang has guanxing and kongcheng skills', () => {
    const hero = getHeroById('zhugeliang');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('诸葛亮');
    expect(hero!.maxHp).toBe(3);
    expect(hero!.skills.some((s) => s.id === 'guanxing')).toBe(true);
    expect(hero!.skills.some((s) => s.id === 'kongcheng')).toBe(true);
  });

  it('simayi has guicai and fankui skills', () => {
    const hero = getHeroById('simayi');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('司马懿');
    expect(hero!.faction).toBe('wei');
    expect(hero!.skills.some((s) => s.id === 'guicai')).toBe(true);
    expect(hero!.skills.some((s) => s.id === 'fankui')).toBe(true);
  });

  it('guojia has tiandu and yiji skills', () => {
    const hero = getHeroById('guojia');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('郭嘉');
    expect(hero!.skills.some((s) => s.id === 'tiandu')).toBe(true);
    expect(hero!.skills.some((s) => s.id === 'yiji')).toBe(true);
  });

  it('zhouyu has yingzi and fanjian skills', () => {
    const hero = getHeroById('zhouyu');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('周瑜');
    expect(hero!.faction).toBe('wu');
    expect(hero!.skills.some((s) => s.id === 'yingzi')).toBe(true);
    expect(hero!.skills.some((s) => s.id === 'fanjian')).toBe(true);
  });

  it('lvbu has wushuang skill', () => {
    const hero = getHeroById('lvbu');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('吕布');
    expect(hero!.faction).toBe('qun');
    expect(hero!.skills.some((s) => s.id === 'wushuang')).toBe(true);
  });

  it('diaochan has lijian and biyue skills', () => {
    const hero = getHeroById('diaochan');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('貂蝉');
    expect(hero!.skills.some((s) => s.id === 'lijian')).toBe(true);
    expect(hero!.skills.some((s) => s.id === 'biyue')).toBe(true);
  });
});

describe('New Heroes - Game Integration', () => {
  it('can create game with new heroes', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '司马懿', heroId: 'simayi', faction: 'wei' },
      { id: 'p3', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p4', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    expect(game.getStatus()).toBe('running');
  });

  it('new hero skills are registered in SkillResolver', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '司马懿', heroId: 'simayi', faction: 'wei' },
      { id: 'p3', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p4', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    const resolver = game.getSkillResolver();
    expect(resolver.getSkill('wusheng')).toBeDefined();
    expect(resolver.getSkill('guicai')).toBeDefined();
    expect(resolver.getSkill('fankui')).toBeDefined();
    expect(resolver.getSkill('yiji')).toBeDefined();
    expect(resolver.getSkill('wushuang')).toBeDefined();
  });

  it('fankui triggers on damageAfter', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '司马懿', heroId: 'simayi', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const resolver = game.getSkillResolver();
    const event = {
      type: 'damageAfter' as const,
      data: { source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'slash_0' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('fankui', event)).toBe(true);
  });

  it('yingzi trigger matches phaseStart:draw', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'draw' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('yingzi', event)).toBe(true);
  });

  it('biyue triggers on phaseStart:end (官方口径,2026-09-05 闭月批纠正:结束阶段开始时)', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'end' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('biyue', event)).toBe(true);
  });

  it('wusheng trigger 匹配 phaseStart:play(canTrigger 语义;自动触发由 Game.triggerSkills 分发点门禁拦截,2026-09-05 闭月批)', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const resolver = game.getSkillResolver();
    const event = {
      type: 'phaseStart' as const,
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('wusheng', event)).toBe(true);
  });

  it('paoxiao is a locked skill', () => {
    const hero = getHeroById('zhangfei');
    const paoxiao = hero!.skills.find((s) => s.id === 'paoxiao');
    expect(paoxiao!.type).toBe('locked');
  });

  it('kongcheng is a locked skill', () => {
    const hero = getHeroById('zhugeliang');
    const kongcheng = hero!.skills.find((s) => s.id === 'kongcheng');
    expect(kongcheng!.type).toBe('locked');
  });

  it('wushuang is a locked skill', () => {
    const hero = getHeroById('lvbu');
    const wushuang = hero!.skills.find((s) => s.id === 'wushuang');
    expect(wushuang!.type).toBe('locked');
  });

  it('all new heroes have valid factions', () => {
    const validFactions = ['wei', 'shu', 'wu', 'qun', 'god'];
    for (const hero of STANDARD_HEROES) {
      expect(validFactions).toContain(hero.faction);
    }
  });

  it('all new hero skills have valid types', () => {
    const validTypes = ['active', 'passive', 'locked', 'limited', 'awakening', 'zhuanhuan', 'zhu'];
    for (const hero of STANDARD_HEROES) {
      for (const skill of hero.skills) {
        expect(validTypes).toContain(skill.type);
      }
    }
  });
});
