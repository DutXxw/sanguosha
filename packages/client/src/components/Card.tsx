import React from 'react';
import { getCardDescription } from '@sanguosha/engine';
import { CardArt } from './CardArt';
import { Card as CardType } from '../socketClient';

interface CardProps {
  card: CardType;
  onClick?: () => void;
  selected?: boolean;
  /** F001 #6: 丈八蛇矛当杀模式下的素材卡(紫色虚线高亮) */
  material?: boolean;
  /** operator bug④: 技能 cost 弃牌多选已选卡(蓝色虚线高亮,如制衡) */
  skillCost?: boolean;
  disabled?: boolean;
  isBack?: boolean;
  filterCard?: { types?: string[]; suits?: string[] };
  currentPromptType?: string;
  /** F032 批2:转化素材 affordance 批注(如「当闪」)——挂批注的素材牌不再灰显禁点 */
  transformHint?: string;
  /** F032 批6:出牌阶段不可直出置灰(advisory affordance,可点击,引擎授权兜底)——
   * 与 disabled 独立:不吞 onClick;与 transform 批注正交并存(闪置灰+当杀批注) */
  unplayable?: boolean;
}

const SUIT_SYMBOLS = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

const SUIT_COLORS = {
  spade: '#1a1a1a',
  heart: '#e74c3c',
  club: '#1a1a1a',
  diamond: '#e74c3c',
};

const CARD_NAME_ALIASES: Record<string, string> = {
  slash: '杀',
  dodge: '闪',
  peach: '桃',
  wine: '酒', // F010 批1:濒死自救窗(本人)types 含 wine——酒牌不灰可选
  nullify: '无懈可击', // operator 实测:无懈询问窗(types:nullify)原全灰选不中
  Equip: 'equip',
  Trick: 'trick',
  Basic: 'basic',
};

export const isCardAllowed = (
  card: CardType,
  filterCard?: { types?: string[]; suits?: string[] }
): boolean => {
  if (!filterCard) return true;
  // 'all' 通配(贯石斧强制命中/鬼才替换窗):types 维度放行,suits 轴仍独立生效
  if (filterCard.types && filterCard.types.length > 0 && !filterCard.types.includes('all')) {
    const matched = filterCard.types.some(
      (t) => card.type === t || card.name === t || card.name === CARD_NAME_ALIASES[t]
    );
    if (!matched) return false;
  }
  if (filterCard.suits && filterCard.suits.length > 0) {
    if (!filterCard.suits.includes(card.suit)) return false;
  }
  return true;
};

/**
 * F032 批1(002428「把当前可选项高亮」):响应窗正向高亮判定。
 * 既有 isCardAllowed 灰显=负向过滤(不可用变灰);本判定补正向态(合格牌绿光)。
 * 仅 filter 语境(响应窗)激活——出牌阶段(无 filter)不高亮,不泛化污染。
 */
export const isCardHighlightOf = (
  card: CardType,
  filterCard?: { types?: string[]; suits?: string[] }
): boolean => !!filterCard && isCardAllowed(card, filterCard);

/** F032 批2:转化素材选项视图形状(引擎 deriveTransformOptions 下行,shared 同源) */
export interface TransformOptionView {
  skillId: string;
  skillName: string;
  asName: string;
  /** F032 批2a:素材名轴(逆轴非空时素材牌名必须命中;缺省=颜色轴同族) */
  materialNames?: string[];
  color?: string;
  /** F039 批5b:素材花色轴(cost.filter.suit 真源,如国色 diamond;零污染缺省不挂) */
  suit?: string;
  /** F032 批4:素材区轴(缺省=hand-only 同判;含 'equip' 时装备区牌可作素材) */
  zones?: string[];
}

/** F032 批2:转化窗语境(prompt 形状子集)——Card/HandArea/App 共用 */
export interface TransformPromptView {
  cardFilter?: { types?: string[]; suits?: string[] };
  transformOptions?: TransformOptionView[];
}

/**
 * F032 批2:转化素材判定单源(D1 一步式素材选择)——牌不过窗 filter(真名轴未过)
 * 且满足某转化选项的素材轴(颜色 color)时返回该选项;真名牌走原路返回 undefined
 * (asName 仅素材路径携带)。零 transformOptions 恒 undefined(零污染)。
 * Card 渲染 affordance/HandArea 挂 hint/App handlePlayCard 携带 asName 三处同源消费。
 * F032 批4:zone 参数(缺省 'hand' 零迁移)——装备区选牌传 'equip',按选项 zones 轴
 * 精确判(缺省 hand-only 技如武圣的装备牌零批注,防误导 affordance 批2a 同源);
 * zones 轴与引擎 authorizeTransform materialZone 授权轴同判同源。
 */
export const transformOptionOf = (
  card: CardType,
  prompt?: TransformPromptView,
  zone: 'hand' | 'equip' = 'hand',
): TransformOptionView | undefined => {
  if (!prompt?.transformOptions?.length) return undefined;
  if (isCardAllowed(card, prompt.cardFilter)) return undefined; // 真名走原路
  return prompt.transformOptions.find((opt) => {
    // F032 批4:zones 素材区轴——素材所在区必须命中选项声明;缺省=hand-only(与引擎
    // authorizeTransform zones 缺省 ['hand'] 同构,武圣等单区技装备牌拒=防误导钉)
    const zones = opt.zones ?? ['hand'];
    if (!zones.includes(zone)) return false;
    // F032 批2a(operator 000092):素材名轴与引擎授权单点同源——materialNames 非空时
    // 素材牌名必须命中(闪窗桃不再挂「当闪」);缺省=颜色轴同族不变
    if (opt.materialNames !== undefined && !opt.materialNames.includes(card.name)) return false;
    if (opt.color === 'red') return card.suit === 'heart' || card.suit === 'diamond';
    if (opt.color === 'black') return card.suit === 'spade' || card.suit === 'club';
    // F039 批5b:花色轴与引擎授权单点同源(单花色精确定,color 二值不可表达)
    if (opt.suit !== undefined) return card.suit === opt.suit;
    return true;
  });
};

/**
 * 批④(体验优化④):牌面悬停 tooltip 文案。
 * 单源=engine cardText 表;未知名/背面卡回退 undefined → 不渲染 data-tip 静默降级。
 * F028 前哨(002292 属性杀可观测性):subType fire/thunder → 分派「火杀/雷杀」条目,
 * 属性伤害语义可见;其余牌按 name 查表不变。
 */
export const cardTipOf = (card: CardType): string | undefined => {
  if (card.name === 'card_back') return undefined;
  if (card.subType === 'fire' && card.name === '杀') return getCardDescription('火杀');
  if (card.subType === 'thunder' && card.name === '杀') return getCardDescription('雷杀');
  return getCardDescription(card.name);
};

/** 属性杀牌面名(官方牌名即火【杀】/雷【杀】)。引擎规则面 name='杀' 不动(杀限计数
 * 按名轴不受扰),仅显示层映射;非杀牌 subType(trick 的 immediate/delay)零扰。 */
export const cardDisplayNameOf = (card: CardType): string => {
  if (card.name === '杀' && card.subType === 'fire') return '火杀';
  if (card.name === '杀' && card.subType === 'thunder') return '雷杀';
  return card.name;
};

export const Card: React.FC<CardProps> = ({
  card,
  onClick,
  selected,
  material,
  skillCost,
  disabled,
  isBack,
  filterCard,
  transformHint,
  unplayable,
}) => {
  const allowed = isCardAllowed(card, filterCard);
  // F032 批2:转化素材牌(transformHint 在挂)豁免灰显禁点——可点击出转化应答
  const greyed = filterCard && !allowed && !transformHint;
  const highlighted = isCardHighlightOf(card, filterCard); // F032 批1:正向绿光与灰显互斥双态

  if (isBack || card.name === 'card_back') {
    return (
      <div
        className={`sg-card sg-card--back${disabled ? ' sg-card--disabled' : ''}`}
        onClick={disabled ? undefined : onClick}
      >
        ?
      </div>
    );
  }

  const suitSymbol = SUIT_SYMBOLS[card.suit];
  const suitColor = SUIT_COLORS[card.suit];
  const suitClass = suitColor === SUIT_COLORS.heart || suitColor === SUIT_COLORS.diamond
    ? ' sg-card__suit--red'
    : '';

  const stateClasses = [
    selected ? ' sg-card--selected' : '',
    material ? ' sg-card--material' : '',
    skillCost ? ' sg-card--cost' : '',
    disabled || greyed ? ' sg-card--disabled' : '',
    highlighted ? ' sg-card--eligible' : '',
    transformHint ? ' sg-card--transform' : '',
    unplayable ? ' sg-card--unplayable' : '',
  ].join('');

  return (
    <div
      className={`sg-card${stateClasses}`}
      onClick={disabled || greyed ? undefined : onClick}
      data-tip={cardTipOf(card)}
    >
      <div className={`sg-card__suit${suitClass}`}>
        {suitSymbol} {card.number}
      </div>
      {/* F019 批1:程序化牌面图(注册表未命中返回 null,布局不破降级纯文字) */}
      <CardArt name={card.name} />
      <div className="sg-card__name">
        {cardDisplayNameOf(card)}
      </div>
      <div className="sg-card__type">
        {card.type}
      </div>
      {/* F032 批2:转化素材 affordance 批注(「当闪」)——点必中引导,素材可当需求牌 */}
      {transformHint && <div className="sg-card__transform">{transformHint}</div>}
    </div>
  );
};
