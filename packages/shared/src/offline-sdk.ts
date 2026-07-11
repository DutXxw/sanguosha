import type { HeroDefinition, SkillDefinition } from './types/index.js';

export interface OfflineGameState {
  players: OfflinePlayer[];
  currentTurnIndex: number;
  currentPhase: string;
  roundNumber: number;
  winner: string | null;
}

export interface OfflinePlayer {
  id: string;
  name: string;
  heroId: string;
  hp: number;
  maxHp: number;
  hand: OfflineCard[];
  identity: string;
  isDead: boolean;
}

export interface OfflineCard {
  id: string;
  name: string;
  suit: string;
  number: number;
  type: string;
}

export function serializeGameState(state: {
  players: Array<{
    id: string;
    name: string;
    heroId: string;
    hp: number;
    maxHp: number;
    hand: Array<{ id: string; name: string; suit: string; number: number; type: string }>;
    identity: string;
    isDead: boolean;
  }>;
  currentTurnIndex: number;
  currentPhase: string;
  roundNumber: number;
  extraState: Record<string, unknown>;
}): OfflineGameState {
  return {
    players: state.players.map((p) => serializePlayer(p)),
    currentTurnIndex: state.currentTurnIndex,
    currentPhase: state.currentPhase,
    roundNumber: state.roundNumber,
    winner: (state.extraState?.winner as string) ?? null,
  };
}

export function serializePlayer(player: {
  id: string;
  name: string;
  heroId: string;
  hp: number;
  maxHp: number;
  hand: Array<{ id: string; name: string; suit: string; number: number; type: string }>;
  identity: string;
  isDead: boolean;
}): OfflinePlayer {
  return {
    id: player.id,
    name: player.name,
    heroId: player.heroId,
    hp: player.hp,
    maxHp: player.maxHp,
    hand: player.hand.map((c) => serializeCard(c)),
    identity: player.identity,
    isDead: player.isDead,
  };
}

export function serializeCard(card: {
  id: string;
  name: string;
  suit: string;
  number: number;
  type: string;
}): OfflineCard {
  return {
    id: card.id,
    name: card.name,
    suit: card.suit,
    number: card.number,
    type: card.type,
  };
}

export interface HeroDSLInput {
  id: string;
  name: string;
  faction: string;
  maxHp: number;
  isLord?: boolean;
  skills: SkillDSLInput[];
}

export interface SkillDSLInput {
  id: string;
  name: string;
  description: string;
  type: string;
  trigger?: string;
  filter?: Record<string, unknown>;
  cost?: Record<string, unknown>[];
  effect?: Record<string, unknown>[];
}

export function parseHeroDSL(input: HeroDSLInput): HeroDefinition {
  return {
    id: input.id,
    name: input.name,
    faction: input.faction as HeroDefinition['faction'],
    maxHp: input.maxHp,
    isLord: input.isLord,
    skills: input.skills.map((s) => parseSkillDSL(s)),
  };
}

export function parseSkillDSL(input: SkillDSLInput): SkillDefinition {
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    type: input.type as SkillDefinition['type'],
    trigger: input.trigger,
    filter: input.filter,
    cost: input.cost as any,
    effect: input.effect as any,
  };
}