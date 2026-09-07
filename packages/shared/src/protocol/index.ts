export interface RoomConfig {
  /** F008:'kof'=三武将轮换(F007 行为承继);'1v1'=单武将对决(legacy 归位) */
  mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';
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
  /** F001 #9 观星响应:放回顶部的牌 ID 有序(队首=最顶,先被判定吃);合法性权威校验在引擎 */
  topIds?: string[];
  /** F001 #9 观星响应:放回底部的牌 ID 有序(队首=底组中先被摸到);合法性权威校验在引擎 */
  bottomIds?: string[];
}

/**
 * operator 6连:chooseFromRevealed/chooseFromZone 选牌窗的"随机手牌"哨兵值——
 * 过拆/顺手牵羊对不可见手牌官方=随机一张;客户端选择窗与引擎校验共用同一字面量。
 */
export const HAND_RANDOM_PICK = '__HAND_RANDOM__';

export interface GamePrompt {
  type: 'playCard' | 'respondCard' | 'useSkill' | 'discard' | 'chooseTarget' | 'viewTopRearrange' | 'chooseFromRevealed' | 'chooseFromZone';
  message: string;
  /** F010 批2:结构化选牌窗标题(火攻展示窗区分五谷缺省;缺省=面板内置默认,向后兼容) */
  title?: string;
  cardFilter?: {
    types?: string[];
    suits?: string[];
  };
  minTargets?: number;
  maxTargets?: number;
  minCards?: number;
  maxCards?: number;
  timeout?: number;
  /** F001 #9 观星:viewTopRearrange 专用——本次观看张数 X(引擎按存活数 cap 5 + 牌堆余量收缩后的定值) */
  count?: number;
  /** F001 #9 观星:被查看牌面(UI 渲染用),最顶在前(队首=最先被判定/摸牌吃) */
  cards?: PromptCardView[];
  /** operator 6连:chooseFromZone 专用——目标有不可见手牌时提供"随机手牌"选项(HAND_RANDOM_PICK) */
  allowHandPick?: boolean;
  /**
   * F026 批2:窗内技能选项(涅槃濒死窗 OQ① 合并窗定案)——respondCard 窗可携带
   * 可发动技能(引擎已权威过滤:持有+限定技未消耗才下发)。client 渲染发动按钮,
   * 应答走 useSkill action(skillId),CardResponse.skillId 透传,合法性引擎权威校验。
   */
  skillOptions?: Array<{ skillId: string; skillName: string }>;
}

/** F001 #9 观星:prompt 携带的最小牌面视图(shared 不依赖 engine 的 Card 全量形状) */
export interface PromptCardView {
  id: string;
  name: string;
  suit: string;
  number: number;
  /** F004 观星 AI v2:牌类型(basic/trick/equip)——AI 留顶策略价值分级用,UI 可选消费 */
  type?: string;
  /** F004 观星 AI v2:延时锦囊标记('delay')——AI 沉底判定用 */
  subType?: string;
  /** operator 6连:chooseFromZone 窗中牌所在区域(hand/equipment/judge),UI 分组标注用 */
  zone?: string;
}

export interface GameEvent {
  type: string;
  playerId?: string;
  targetIds?: string[];
  cardId?: string;
  skillId?: string;
  data?: Record<string, unknown>;
}
