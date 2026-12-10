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
  /**
   * F055 复审第二轮(spec §7.6):转化虚拟牌携带的实体素材引用——虚拟牌进持久区
   * (判定区)或经 handler 预虚拟化直传 resolve 时,出口(判定后入堆/被无懈/被拿走/
   * 被拆掉/中央入堆)按本引用回归实体素材牌(官方规则集3.0 专题二「虚拟牌与实体牌」:
   * 实体牌置入弃牌堆等区域时不会变成虚拟牌名)。使用轴 resolve 中央口 rawCtx.card
   * 恒为实体素材(F055 R3 已修),本字段只服务「虚拟牌本身是 rawCtx.card/持久区在区
   * 对象」的路径;非转化牌恒 undefined。
   */
  materialCard?: Card;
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
  /**
   * F007 轮换制:有序出场武将(官方二-3 固定顺序制,一经决定不可改)。
   * undefined = 非轮换(legacy 行为:阵亡即终局)。保密面对手视图投影由传输层负责(批 2)。
   */
  lineup?: string[];
  /** F007:当前出场位指针(0 起)。阵亡换将时 +1;≥lineup.length = 全灭 */
  lineupIndex?: number;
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
  /**
   * 造成伤害的牌 id(杀/决斗/南蛮/万箭等有主卡伤害);技能伤害(刚烈反噬)、
   * 闪电等无牌伤害缺省——奸雄/反馈类"获得伤害牌"技能以此判定可拿物。
   * operator 第四单根因:原类型无此字段,gainDamageCard 读不到 → 技能从未生效。
   */
  cardId?: string;
  cardName?: string;
  /**
   * F010 批3:连环传导伤害标记。铁索横置角色受属性伤害(fire/thunder)时,damage()
   * 单点 hook 向其余横置角色广播同来源同渠道同属性同额伤害——广播伤害 derived=true,
   * 不再触发二次传导(官方"传导伤害不触发新一轮传导"防 A-B-C 环递归,spec Risk 表)。
   */
  derived?: boolean;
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

export type PlayerConfig = Pick<Player, 'id' | 'name' | 'heroId' | 'faction'> & {
  /** F007 轮换制:有序 3 将出场位;提供即启用轮换(OQ3:1v1 直接升级,引擎层 legacy 面批 2 收口) */
  lineup?: string[];
};
