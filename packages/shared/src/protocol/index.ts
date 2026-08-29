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
  /** F001 #9 观星响应:放回顶部的牌 ID 有序(队首=最顶,先被判定吃);合法性权威校验在引擎 */
  topIds?: string[];
  /** F001 #9 观星响应:放回底部的牌 ID 有序(队首=底组中先被摸到);合法性权威校验在引擎 */
  bottomIds?: string[];
}

export interface GamePrompt {
  type: 'playCard' | 'respondCard' | 'useSkill' | 'discard' | 'chooseTarget' | 'viewTopRearrange';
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
  /** F001 #9 观星:viewTopRearrange 专用——本次观看张数 X(引擎按存活数 cap 5 + 牌堆余量收缩后的定值) */
  count?: number;
  /** F001 #9 观星:被查看牌面(UI 渲染用),最顶在前(队首=最先被判定/摸牌吃) */
  cards?: PromptCardView[];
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
}

export interface GameEvent {
  type: string;
  playerId?: string;
  targetIds?: string[];
  cardId?: string;
  skillId?: string;
  data?: Record<string, unknown>;
}
