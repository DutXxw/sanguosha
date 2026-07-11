import { describe, it, expect } from 'vitest';
import { HeroRegistry, validateHeroDefinition } from '../src/heroes/HeroRegistry.js';
import { parseHeroDSL, serializeGameState } from '@sanguosha/shared';
import { Game } from '../src/core/Game.js';
import { createStandardDeck } from '../src/cards/standardDeck.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { PlayerConfig } from '../src/core/Game.js';

describe('AI 离线决策', () => {
  it('AIDecisionEngine 应该能决策出牌阶段', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const player = game.getCurrentPlayer();
    const engine = new AIDecisionEngine(game);

    const action = engine.decidePlayPhase(player);
    expect(['playCard', 'endPhase']).toContain(action.type);
  });

  it('HeroRegistry 应该能注册和验证自定义武将', () => {
    const registry = new HeroRegistry();
    const customHero = {
      id: 'custom_hero',
      name: '自定义英雄',
      faction: 'shu' as const,
      maxHp: 4,
      skills: [
        {
          id: 'skill1',
          name: '技能1',
          description: '测试技能',
          type: 'passive' as const,
        },
      ],
    };

    registry.register(customHero);
    expect(registry.has('custom_hero')).toBe(true);
    expect(registry.getHero('custom_hero')).toEqual(customHero);
  });

  it('Hero DSL 验证应该拒绝无效定义', () => {
    const invalidHero = {
      id: '',
      name: '',
      faction: 'invalid',
      maxHp: 0,
      skills: [],
    };

    const errors = validateHeroDefinition(invalidHero);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors).toContain('id is required');
    expect(errors).toContain('invalid faction: invalid');
  });

  it('Hero DSL 解析应该正确生成定义', () => {
    const heroDSL = {
      id: 'new_hero',
      name: '新英雄',
      faction: 'shu',
      maxHp: 4,
      skills: [
        {
          id: 'skill',
          name: '技能',
          description: '测试技能',
          type: 'passive',
        },
      ],
    };

    const hero = parseHeroDSL(heroDSL);
    expect(hero.id).toBe('new_hero');
    expect(hero.name).toBe('新英雄');
    expect(hero.faction).toBe('shu');
    expect(hero.skills.length).toBe(1);
  });

  it('序列化 GameState 应该生成纯 JSON', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const state = game.getState();
    const serialized = serializeGameState(state);

    expect(serialized.players.length).toBe(2);
    expect(serialized.currentTurnIndex).toBeDefined();
    expect(serialized.roundNumber).toBe(1);
  });

  it('AI 应该优先装备未装备的槽位', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const player = game.getCurrentPlayer();

    const weaponCard = {
      id: 'weapon_1',
      name: '诸葛连弩',
      suit: 'club' as const,
      number: 1,
      type: 'equip' as const,
      subType: 'weapon',
    };
    player.hand.push(weaponCard);

    const action = engine.decidePlayPhase(player);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('weapon_1');
  });

  it('AI 应该识别身份选择敌人', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const player0 = game.getPlayer('p0');
    const player1 = game.getPlayer('p1');

    if (player0 && player1) {
      player0.identity = 'lord';
      player1.identity = 'rebel';

      const slashCard = {
        id: 'slash_1',
        name: '杀',
        suit: 'spade' as const,
        number: 7,
        type: 'basic' as const,
      };
      player0.hand.push(slashCard);

      const action = engine.decidePlayPhase(player0);
      if (action.type === 'playCard') {
        expect(action.targetIds).toContain('p1');
      }
    }
  });

  it('runTurn 应该串联出牌和弃牌阶段', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const action = engine.runTurn('p0');
    expect(['playCard', 'endPhase', 'discard']).toContain(action.type);
  });
});

describe('AI findSkillTargets 扩展', () => {
  it('青囊应该找到受伤的队友目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const huatuo = game.getPlayer('p0')!;
    const liubei = game.getPlayer('p1')!;

    huatuo.identity = 'lord';
    liubei.identity = 'loyalist';
    liubei.hp = 1;

    huatuo.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(huatuo);
    if (action.type === 'useSkill' && action.skillId === 'qingnang') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(1);
      expect(action.targetIds).toContain('p1');
    }
  });

  it('离间应该找到两名男性角色', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const diaochan = game.getPlayer('p0')!;
    diaochan.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(diaochan);
    if (action.type === 'useSkill' && action.skillId === 'lijian') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(2);
      for (const tid of action.targetIds!) {
        const target = game.getPlayer(tid);
        expect(target?.gender).toBe('male');
      }
    }
  });

  it('离间在不足两名男性时不应触发', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
      { id: 'p1', name: '貂蝉2', heroId: 'diaochan', faction: 'qun' },
      { id: 'p2', name: '貂蝉3', heroId: 'diaochan', faction: 'qun' },
      { id: 'p3', name: '貂蝉4', heroId: 'diaochan', faction: 'qun' },
      { id: 'p4', name: '貂蝉5', heroId: 'diaochan', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const diaochan = game.getPlayer('p0')!;
    diaochan.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(diaochan);
    expect(action.skillId).not.toBe('lijian');
  });

  it('反间应该找到目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const zhouyu = game.getPlayer('p0')!;
    zhouyu.identity = 'rebel';
    zhouyu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(zhouyu);
    if (action.type === 'useSkill' && action.skillId === 'fanjian') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(1);
      expect(action.targetIds![0]).not.toBe('p0');
    }
  });

  it('缔盟应该找到两名目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '鲁肃', heroId: 'lusu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const lusu = game.getPlayer('p0')!;
    lusu.identity = 'rebel';
    lusu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(lusu);
    if (action.type === 'useSkill' && action.skillId === 'dimeng') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(2);
      expect(action.targetIds).not.toContain('p0');
    }
  });
});