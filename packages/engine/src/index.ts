import type {
  CardSuit,
  CardType,
  Faction,
  Identity,
  Phase,
  SkillType,
  Element,
  HeroDefinition,
  SkillDefinition,
  CardDefinition,
} from '@sanguosha/shared';

export const VERSION = '0.1.0';

export type { CardSuit, CardType, Faction, Identity, Phase, SkillType, Element };
export type { HeroDefinition, SkillDefinition, CardDefinition };

export interface Card {
  id: string;
  name: string;
  suit: CardSuit;
  number: number;
  type: CardType;
  subType?: string;
}

export interface Player {
  id: string;
  name: string;
  heroId: string;
  faction: Faction;
  identity: Identity;
  hp: number;
  maxHp: number;
  hand: Card[];
  equipment: {
    weapon?: Card;
    armor?: Card;
    horsePlus?: Card;
    horseMinus?: Card;
  };
  judgeCards: Card[];
  isDead: boolean;
  isChained: boolean;
  isTurnedOver: boolean;
}

export interface GameState {
  players: Player[];
  currentTurnIndex: number;
  currentPhase: Phase | 'end';
  cardPile: Card[];
  discardPile: Card[];
  roundNumber: number;
  extraState: Record<string, unknown>;
}

export class Game {
  private state: GameState;

  constructor(players: Player[]) {
    this.state = {
      players,
      currentTurnIndex: 0,
      currentPhase: 'prepare',
      cardPile: [],
      discardPile: [],
      roundNumber: 1,
      extraState: {},
    };
  }

  getState(): Readonly<GameState> {
    return this.state;
  }

  getCurrentPlayer(): Player {
    return this.state.players[this.state.currentTurnIndex];
  }
}
