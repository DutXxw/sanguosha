import type { SkillDefinition } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GameEvent, TimingEvent } from '../events/EventBus.js';

export type SkillHandler = (game: Game, player: Player, event: GameEvent, skill: SkillDefinition) => SkillResult;

export interface SkillResult {
  executed: boolean;
  data?: Record<string, unknown>;
}

interface RegisteredSkill {
  definition: SkillDefinition;
  handler?: SkillHandler;
}

export class SkillResolver {
  private skills = new Map<string, RegisteredSkill>();
  private customHandlers = new Map<string, SkillHandler>();

  register(definition: SkillDefinition, handler?: SkillHandler): void {
    this.skills.set(definition.id, { definition, handler });
  }

  registerHandler(skillId: string, handler: SkillHandler): void {
    this.customHandlers.set(skillId, handler);
  }

  getSkill(skillId: string): SkillDefinition | undefined {
    return this.skills.get(skillId)?.definition;
  }

  canTrigger(skillId: string, event: GameEvent): boolean {
    const skill = this.skills.get(skillId);
    if (!skill) return false;

    const def = skill.definition;
    if (!def.trigger) return false;

    if (def.trigger.includes(':')) {
      const [timing, phase] = def.trigger.split(':');
      if (event.type !== (timing as TimingEvent)) return false;
      if (phase && event.data.phase !== phase) return false;
    } else {
      if (event.type !== (def.trigger as TimingEvent)) return false;
    }

    if (def.filter) {
      return this.matchFilter(def.filter, event);
    }

    return true;
  }

  resolve(skillId: string, game: Game, player: Player, event: GameEvent): SkillResult {
    const registered = this.skills.get(skillId);
    if (!registered) return { executed: false };

    const customHandler = this.customHandlers.get(skillId);
    if (customHandler) {
      return customHandler(game, player, event, registered.definition);
    }

    if (registered.handler) {
      return registered.handler(game, player, event, registered.definition);
    }

    return this.resolveFromDefinition(registered.definition, game, player, event);
  }

  private resolveFromDefinition(
    def: SkillDefinition,
    game: Game,
    player: Player,
    event: GameEvent,
  ): SkillResult {
    if (!def.effect || def.effect.length === 0) {
      return { executed: false };
    }

    for (const effect of def.effect) {
      this.applyEffect(effect, game, player, event);
    }

    return { executed: true };
  }

  private applyEffect(effect: Record<string, unknown>, game: Game, player: Player, event: GameEvent): void {
    const type = effect.type as string;

    switch (type) {
      case 'heal': {
        const value = (effect.value as number) || 1;
        const targetId = (effect.targetId as string) || (event.data.targetIds as string[] | undefined)?.[0] || player.id;
        game.heal({ source: player.id, target: targetId, amount: value });
        break;
      }
      case 'damage': {
        const value = (effect.value as number) || 1;
        const element = (effect.element as string) || 'normal';
        const targetId = (effect.targetId as string) || (event.data.targetIds as string[])?.[0] || player.id;
        game.damage({
          source: player.id,
          target: targetId,
          amount: value,
          element: element as 'normal' | 'fire' | 'thunder',
        });
        break;
      }
      case 'drawCards': {
        const count = effect.count === 'equalDiscarded'
          ? ((event.data.discardedCount as number) || 0)
          : ((effect.count as number) || 1);
        game.drawCards(player.id, count);
        break;
      }
      case 'judge': {
        const targetId = (effect.targetId as string) || player.id;
        const card = player.hand[0];
        if (card) {
          const result = game.judge(targetId, card);
          if (effect.then) {
            const then = effect.then as Record<string, unknown>;
            const suitMatch = !then.suit || result.suit === then.suit;
            if (suitMatch && then.effect) {
              this.applyEffect(then.effect as Record<string, unknown>, game, player, event);
            }
          }
        }
        break;
      }
      case 'chooseTarget': {
        const count = (effect.count as number) || 1;
        const filter = effect.filter as Record<string, unknown> | undefined;

        const candidates = game.getAlivePlayers().filter((p) => {
          if (p.id === player.id) return false;
          if (filter?.injured && p.hp >= p.maxHp) return false;
          return true;
        });

        const targetIds: string[] = [];
        for (let i = 0; i < count && i < candidates.length; i++) {
          targetIds.push(candidates[i].id);
        }

        event.data.targetIds = targetIds;
        break;
      }
      case 'playAs': {
        const cardName = effect.cardName as string;
        const costFilter = effect.costFilter as Record<string, unknown> | undefined;

        let candidates = player.hand;
        if (costFilter?.color === 'red') {
          candidates = candidates.filter((c) => c.suit === 'heart' || c.suit === 'diamond');
        } else if (costFilter?.color === 'black') {
          candidates = candidates.filter((c) => c.suit === 'spade' || c.suit === 'club');
        }

        const sourceCard = candidates[0];
        let dyingPlayer: Player | undefined;
        if (sourceCard) {
          const virtualCard: Card = {
            ...sourceCard,
            name: cardName,
            type: 'basic',
          };

          const idx = player.hand.indexOf(sourceCard);
          player.hand.splice(idx, 1);

          dyingPlayer = game.getAlivePlayers().find((p) => p.hp <= 0);
          if (dyingPlayer && cardName === '桃') {
            game.heal({ source: player.id, target: dyingPlayer.id, amount: 1 });
          }

          game.getEventBus().emit('cardUsed', {
            source: player.id,
            cardId: virtualCard.id,
            cardName: virtualCard.name,
            cardType: virtualCard.type,
            target: dyingPlayer?.id,
          });
        }
        break;
      }
      case 'gainDamageCard': {
        const damageCard = event.data.cardId as string;
        if (damageCard) {
          const card = { id: damageCard, name: '', suit: 'spade' as const, number: 1, type: 'basic' as const };
          player.hand.push(card);
        }
        break;
      }
      case 'conditional': {
        const condition = effect.condition as string;
        if (this.evaluateCondition(condition, game, player, event)) {
          const innerEffect = effect.effect as Record<string, unknown>;
          if (innerEffect) this.applyEffect(innerEffect, game, player, event);
        }
        break;
      }
      default:
        break;
    }
  }

  private matchFilter(filter: Record<string, unknown>, event: GameEvent): boolean {
    if (filter.cardName && event.data.cardName !== filter.cardName) return false;
    if (filter.cardType && event.data.cardType !== filter.cardType) return false;
    if (filter.sourceFaction && event.data.sourceFaction !== filter.sourceFaction) return false;
    if (filter.notSelf && event.data.source === event.data.target) return false;
    return true;
  }

  private evaluateCondition(condition: string, game: Game, player: Player, event: GameEvent): boolean {
    if (condition === 'givenCardsThisRound >= 2') {
      return ((event.data.givenCardsThisRound as number) || 0) >= 2;
    }
    if (condition === 'injured') {
      return player.hp < player.maxHp;
    }
    if (condition === 'hp <= 0') {
      return player.hp <= 0;
    }
    if (condition === 'hasWeapon') {
      return player.equipment.weapon !== undefined;
    }
    if (condition === 'hasArmor') {
      return player.equipment.armor !== undefined;
    }
    return false;
  }
}
