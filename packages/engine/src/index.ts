export const VERSION = '0.1.0';

export * from './core/types.js';
export * from './core/Game.js';
export * from './core/PhaseMachine.js';
export * from './core/CardPile.js';

export { EventBus } from './events/EventBus.js';
export type { TimingEvent, GameEvent, EventHandler } from './events/EventBus.js';

export { SkillResolver, heroHasSkill, playerOwnsSkill, findSkillOwner, checkActorAxisGate, ONCE_PER_TURN_KEY } from './skills/SkillResolver.js';
export type { SkillHandler, SkillResult } from './skills/SkillResolver.js';

export { CardEffectResolver, SELF_TARGET_FORBIDDEN } from './effects/CardEffectResolver.js';
export type { UseCardContext, UseCardResult } from './effects/CardEffectResolver.js';

export { ResponseManager, AutoResponseProvider } from './effects/ResponseManager.js';
export type { ResponseProvider, CardResponse } from './effects/ResponseManager.js';
export { createStandardDeck, getDeckStats, getCardTemplateByName } from './cards/standardDeck.js';
export { CARD_DESCRIPTIONS, getCardDescription } from './cards/cardText.js';
export { STANDARD_HEROES, getHeroById, deriveHeroTransformAxes, deriveSkillTransformAxes } from './heroes/standardHeroes.js';
export type { TransformAxis } from './heroes/standardHeroes.js';
export { HeroRegistry, validateHeroDefinition, validateSkillDefinition } from './heroes/HeroRegistry.js';

export * from './ai/index.js';
