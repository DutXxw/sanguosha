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
  /**
   * F001 Phase 1: 规则修改器（锁定技运行时效果）。
   * locked 技能通过 modify 在 canUseCard/resolveSlash 等规则检查点注入规则变更，
   * 不硬编码每个技能。存在即生效，无需 trigger/cost。
   */
  modify?: SkillModifier;
  /**
   * F001 #9: 结构化交互标记——引擎在特定时点按标记主动发起询问窗,
   * 不硬编码 skill id 字符串(替换窗 V2-G 的 effect 标记同款先例驱动思路)。
   * viewTopRearrange=观星族:回合开始观看牌堆顶 X 张,任意重排顶/底两组。
   * F014 askTarget=雷击族:触发事实发生时(cardResolved)引擎显式询问「是否发动
   * +选目标」——官方「你可以令一名其他角色」双决策点的 DSL 声明面;带此标记的
   * 被动技不进 triggerSkills 自动结算链(Game.ts 分发点门禁),由结算点
   * (CardEffectResolver.noteDodgePlayed → Game.triggerAskTargetSkills)驱动。
   * F036 批4b optionalConfirm=双雄族:回合装配头部(摸牌前)「你可以」二选一确认窗
   * (观星同位分诊),发动/放弃由玩家表态;不进 triggerSkills 自动结算链(askTarget
   * 同款门禁),真实执行收口 Game 装配头显式询问。
   */
  interaction?: { type: 'viewTopRearrange' } | { type: 'askTarget' } | { type: 'optionalConfirm' } | { type: 'factionPlay' };
  /**
   * F046 批1(F044 OQ-③ 预留轴兑现):manual 声明轴——手动通道 useSkill 可发动
   * 集合判据扩为 `active ∪ manual ∪ zhu∧actor='others'`(三通道同构,显式声明制
   * fail-closed 哲学不变:未声明技判据等价,存量零破坏)。首个消费者=激将
   * (主动面无杀入口:官方招牌场景「无杀时激将」无 useCard 声明可达,唯一入口
   * =useSkill{jijiang,targetIds});护驾(批2)同构跟进。
   */
  manual?: boolean;
  /**
   * F021:通用「出牌阶段限一次」轴(active 技声明面)——resolve 入口检查通用
   * oncePerTurnSkills 态,占用/重置单点收口(SkillResolver)。离间/缔盟走自定义
   * handler 自行消费同一通用态;制衡逐技自实现键为历史遗留,后续可迁移归一。
   * 苦肉/结姻(F021)为声明式首个消费者。
   */
  limitOncePerTurn?: boolean;
  /**
   * F026 批2:通用「每局限一次」轴(限定技声明面)——resolve 入口检查通用
   * oncePerGameSkills 态,占用后整局不复位(nextTurn 不清,与 limitOncePerTurn
   * 唯一差异)。涅槃(F026)为首个消费者;Game.askForPeach 濒死窗选项下发同键过滤。
   */
  limitOncePerGame?: boolean;
  /**
   * F043:他人代发轴(actor)——声明后技能可由「其他角色」经手动通道提交发动,
   * 提交者(actor)≠技主(holder):归属门 playerOwnsSkill 换 actor 资格统一门
   * (checkActorAxisGate,engine 单点收口防通道漂移),canTrigger holderId=技主
   * (F042 zhu 身份门原样生效),event.data 增 source/sourceFaction/target 三键
   * (matchFilter 消费契约)。fail-closed:未声明的技他人提交恒拒(V2-A 归属门
   * 回归面,AC-5 钉守护)。首个消费者=黄天(官方「其他群势力角色...交给你」,
   * 官方规则集3.0 六源零分歧 seal)。
   */
  actor?: 'others';
}

/**
 * F001 Phase 1: 锁定技规则修改器。
 * 数据驱动——在规则检查点（canUseCard/目标选择/闪响应）查询玩家技能，
 * 命中 modify.type 即应用对应规则变更。
 */
export interface SkillModifier {
  type:
    | 'unlimitedSlash'        // 咆哮（张飞）：解除每回合一次杀限制
    | 'cannotBeTarget'        // 空城（诸葛亮）：无手牌时不能成为指定卡牌的目标
    | 'requireMultipleDodge'  // 无双（吕布）：杀需目标出两张闪抵消
    | 'forceHit'              // 烈弓（黄忠）：条件满足时杀强制命中（闪无效）
    | 'skipDiscardIfNoSlash'  // 克己（吕蒙）：本回合未使用/打出过杀则弃牌阶段跳过
    | 'diamondSlashUnlimitedRange'; // 武圣②（界关羽 F052）：♦️【杀】无距离限制（花色条件在消费点判）
  /** 限定卡牌名（如 cannotBeTarget 限杀/决斗） */
  cardName?: string;
  /**
   * 额外条件（复用 SkillResolver.evaluateCondition）。
   * 如 forceHit 的"手牌数>=目标手牌数"在此表达；cannotBeTarget 的"无手牌"
   * 用 'selfHandSize <= 0'。
   */
  condition?: string;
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
