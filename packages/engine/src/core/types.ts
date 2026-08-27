import type {
  CardSuit,
  CardType,
  Faction,
  Gender,
  Identity,
  Phase,
  SkillType,
  Element,
  HeroDefinition,
  SkillDefinition,
  CardDefinition,
} from '@sanguosha/shared';

export type {
  CardSuit,
  CardType,
  Faction,
  Gender,
  Identity,
  Phase,
  SkillType,
  Element,
};
export type { HeroDefinition, SkillDefinition, CardDefinition };

export interface Card {
  id: string;
  name: string;
  suit: CardSuit;
  number: number;
  type: CardType;
  subType?: string;
  range?: number;
}

export interface Player {
  id: string;
  name: string;
  heroId: string;
  faction: Faction;
  gender?: Gender;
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
  currentPhase: Phase;
  cardPile: Card[];
  discardPile: Card[];
  roundNumber: number;
  extraState: Record<string, unknown>;
}

export interface DamageInfo {
  /** 伤害来源;无来源伤害(闪电判定等官方无主伤害)V2-H 起可缺省 */
  source?: string;
  target: string;
  amount: number;
  element: Element;
}

export interface HealInfo {
  source: string;
  target: string;
  amount: number;
}

/**
 * V2-G:performJudge 统一判定结果。judgeCard 为 null = 牌堆+弃牌堆全空,判定取消
 * (消费方按取消分支处理);success 由消费方 settleSuccess 语义定义
 * (八卦=红/闪电=♠2-9/乐=♥/刚烈=非♥),未传 settleSuccess 或判定取消时为 undefined。
 */
export interface PerformJudgeResult {
  judgeCard: Card | null;
  success?: boolean;
}

export type PlayerConfig = Pick<Player, 'id' | 'name' | 'heroId' | 'faction'>;
