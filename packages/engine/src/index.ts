export const VERSION = '0.1.0';

export * from './core/types.js';
export * from './core/Game.js';
export * from './core/PhaseMachine.js';
export * from './core/CardPile.js';

export { EventBus } from './events/EventBus.js';
export type { TimingEvent, GameEvent, EventHandler } from './events/EventBus.js';

export { SkillResolver } from './skills/SkillResolver.js';
export type { SkillHandler, SkillResult } from './skills/SkillResolver.js';

export { CardEffectResolver } from './effects/CardEffectResolver.js';
export type { CardResponse, UseCardContext, UseCardResult } from './effects/CardEffectResolver.js';

export { createStandardDeck, getDeckStats } from './cards/standardDeck.js';
export { STANDARD_HEROES, getHeroById } from './heroes/standardHeroes.js';
