import { describe, it, expect } from 'vitest';
import { HeroRegistry, validateHeroDefinition } from '../src/heroes/HeroRegistry.js';
import { parseHeroDSL, serializeGameState } from '@sanguosha/shared';
import { Game } from '../src/core/Game.js';
import { createStandardDeck } from '../src/cards/standardDeck.js';
import { OfflineDecisionEngine } from '../src/ai/OfflineDecisionEngine.js';
import type { PlayerConfig } from '../src/core/Game.js';

describe('AI 离线决策', () => {
  it('OfflineDecisionEngine 应该能决策出牌阶段', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const player = game.getCurrentPlayer();
    const engine = new OfflineDecisionEngine(game);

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
    const engine = new OfflineDecisionEngine(game);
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
    const engine = new OfflineDecisionEngine(game);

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
    const engine = new OfflineDecisionEngine(game);

    const action = engine.runTurn('p0');
    expect(['playCard', 'endPhase', 'discard']).toContain(action.type);
  });
});