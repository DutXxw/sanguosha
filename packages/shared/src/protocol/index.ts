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
  /** F001 丈八蛇矛重设计: 显式转化出牌——将 cardId + materialCardIds 两张手牌当作 asCardName 使用(当前白名单仅 '杀') */
  asCardName?: string;
  /** 转化出牌的第二张素材卡 ID(cardId 为第一张,两者都必须真实在手) */
  materialCardIds?: string[];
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
