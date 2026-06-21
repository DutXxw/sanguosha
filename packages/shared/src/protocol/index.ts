export interface RoomConfig {
  mode: 'identity-5' | 'identity-8' | '1v1';
  customIdentities?: Record<string, number>;
  heroPool?: string[];
}

export interface GameAction {
  type: 'playCard' | 'useSkill' | 'respond' | 'discard' | 'pass';
  cardId?: string;
  skillId?: string;
  targetIds?: string[];
  cardIds?: string[];
}

export interface GamePrompt {
  type: 'playCard' | 'respondCard' | 'useSkill' | 'discard' | 'chooseTarget';
  message: string;
  cardFilter?: {
    types?: string[];
    suits?: string[];
  };
  minTargets?: number;
  maxTargets?: number;
  minCards?: number;
  maxCards?: number;
  timeout?: number;
}

export interface GameEvent {
  type: string;
  playerId?: string;
  targetIds?: string[];
  cardId?: string;
  skillId?: string;
  data?: Record<string, unknown>;
}
