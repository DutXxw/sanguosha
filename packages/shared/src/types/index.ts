export type Faction = 'wei' | 'shu' | 'wu' | 'qun' | 'god';

export type Identity = 'lord' | 'loyalist' | 'rebel' | 'spy';

export type CardSuit = 'spade' | 'heart' | 'club' | 'diamond';

export type CardType = 'basic' | 'trick' | 'equip';

export type SkillType = 'active' | 'passive' | 'locked' | 'limited' | 'awakening' | 'zhuanhuan' | 'zhu';

export type Phase = 'prepare' | 'judge' | 'draw' | 'play' | 'discard' | 'end';

export type Element = 'normal' | 'fire' | 'thunder';

export type Gender = 'male' | 'female';

export interface HeroDefinition {
  id: string;
  name: string;
  faction: Faction;
  maxHp: number;
  gender?: Gender;
  isLord?: boolean;
  skills: SkillDefinition[];
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  type: SkillType;
  trigger?: string;
  filter?: Record<string, unknown>;
  cost?: SkillCost[];
  effect?: SkillEffect[];
  handler?: string;
}

export interface SkillCost {
  type: string;
  [key: string]: unknown;
}

export interface SkillEffect {
  type: string;
  [key: string]: unknown;
}

export interface CardDefinition {
  id: string;
  name: string;
  suit: CardSuit;
  number: number;
  type: CardType;
  subType?: string;
  range?: number;
}

// F005: 账号系统
export interface User {
  id: string;
  username: string;
  createdAt: number;
}

export interface AuthTokens {
  token: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: User;
  token: string;
  expiresIn: number;
}

export * from '../protocol/index.js';
