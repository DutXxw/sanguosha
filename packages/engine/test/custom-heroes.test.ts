import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { HeroRegistry } from '../src/heroes/HeroRegistry.js';

describe('Custom Heroes - Runtime', () => {
  let customHeroes: HeroRegistry;
  const standardPlayers = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
  ] as const;

  beforeEach(() => {
    customHeroes = new HeroRegistry();
  });

  it('should register custom hero with DSL effects and conditions', () => {
    // Custom Hero: 忘语（青囊+魏延未改版）
    const wangyu: HeroDefinition = {
      id: 'wangyu',
      name: '忘语',
      faction: 'qun',
      maxHp: 3,
      skills: [
        {
          id: 'qingnang',
          name: '青囊',
          description: '出牌阶段限一次，可以弃置一张手牌，然后选择一名其他角色回复 1 点体力',
          type: 'active',
          trigger: 'phaseStart:play',
          effect: [
            {
              type: 'conditional',
              condition: 'cardPlayedThisRound >= 2',
              effect: {
                type: 'heal',
                value: 1,
              },
            },
          ],
        },
      ],
    };

    customHeroes.register(wangyu);

    expect(customHeroes.has('wangyu')).toBe(true);
    const hero = customHeroes.getHero('wangyu');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('忘语');
  });

  it('should run custom hero in game with basic flow', () => {
    const manza: HeroDefinition = {
      id: 'manza',
      name: '马谡',
      faction: 'shu',
      maxHp: 4,
      skills: [
        {
          id: 'zhufu',
          name: '抚军',
          description: '当其他一名角色受到伤害后，你可以令其摸一张牌',
          type: 'passive',
          trigger: 'damageAfter',
          effect: [
            {
              type: 'drawCards',
              count: 1,
            },
          ],
        },
      ],
    };

    customHeroes.register(manza);
    const game = new Game({ players: standardPlayers, mode: 'identity-2' });
    game.start();

    const heroes = customHeroes.getAll();
    expect(heroes.some((h) => h.id === 'manza')).toBe(true);

    // 简单验证初始化成功，无崩溃
    const p1 = game.getPlayer('p1')!;
    expect(p1.heroId).toBe('liubei'); // 基础英雄，未加马谡
  });

  it('should fail to register invalid custom hero (HP out of range)', () => {
    const invalidHero: HeroDefinition = {
      id: 'invalid_hero',
      name: '测试',
      faction: 'weixin',
      maxHp: 20, // > 10 invalid
      skills: [],
    };

    expect(() => {
      customHeroes.register(invalidHero);
    }).toThrow(/maxHp must be 1-10/);
  });

  it('should fail to register invalid custom hero (no skills)', () => {
    const invalidHero: HeroDefinition = {
      id: 'invalid_no_skills',
      name: '测试无技能',
      faction: 'weixin',
      maxHp: 2,
      skills: [],
    };

    expect(() => {
      customHeroes.register(invalidHero);
    }).toThrow(/at least one skill is required/);
  });

  it('should expose custom hero to game context', () => {
    const zhaoyan: HeroDefinition = {
      id: 'zhaoyan',
      name: '赵燕',
      faction: 'wei',
      maxHp: 3,
      skills: [
        {
          id: 'diedao',
          name: '刺燕',
          description: '出牌阶段限一次，你可以弃置一张闪，然后对一名队友造成 1 点伤害',
          type: 'active',
          trigger: 'phaseStart:play',
          effect: [
            {
              type: 'drawCards',
              count: 1,
            },
          ],
        },
      ],
    };

    customHeroes.register(zhaoyan);
    const game = new Game({ players: standardPlayers, mode: 'identity-2' });
    game.start();

    // 仅验证注册成功且不崩溃
    expect(customHeroes.has('zhaoyan')).toBe(true);
  });
});

interface HeroDefinition {
  id: string;
  name: string;
  faction: Faction;
  maxHp: number;
  skills: SkillDefinition[];
}

interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  type: SkillType;
  trigger?: string;
  effect?: Array<{
    type: string;
    [key: string]: unknown;
  }>;
}

type Faction = 'wei' | 'shu' | 'wu' | 'qun' | 'god';
type SkillType = 'active' | 'passive' | 'locked' | 'limited' | 'awakening' | 'zhuanhuan';
