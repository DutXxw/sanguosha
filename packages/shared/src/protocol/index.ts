export interface RoomConfig {
  /** F008:'kof'=三武将轮换(F007 行为承继);'1v1'=单武将对决(legacy 归位) */
  mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';
  customIdentities?: Record<string, number>;
  heroPool?: string[];
}

export interface GameAction {
  /**
   * F039 攒批(000464 收口注记#2):窗弃权与回合「过」分语义。
   * `pass`=回合「过」专责(出牌阶段结束);`declinePrompt`=询问窗弃权专责——
   * 窗在位时被 provider 归一化为 pass 应答(放弃窗),窗不在位时迟到/漏发的
   * declinePrompt 零副作用(永不误触 endPlayPhase),根修双应答器竞态面。
   */
  type: 'playCard' | 'useSkill' | 'respond' | 'discard' | 'pass' | 'declinePrompt';
  cardId?: string;
  skillId?: string;
  targetIds?: string[];
  cardIds?: string[];
  /** F001 丈八蛇矛重设计: 显式转化出牌——将 cardId + materialCardIds 两张手牌当作 asCardName 使用(当前白名单仅 '杀') */
  asCardName?: string;
  /**
   * F032 批2: 响应窗显式转化应答——cardId 素材牌当作 asName 使用/打出(如闪窗中
   * 杀当闪)。与出牌阶段 asCardName 同族命名(asCardName=出牌阶段主卡+素材组,
   * asName=响应窗单素材一步式)。合法性(技能授权+cost 逐轴+素材在手)引擎单点
   * 权威校验(V2-A),伪造/越权 asName 无效应答按放弃处理。
   */
  asName?: string;
  /** 转化出牌的第二张素材卡 ID(cardId 为第一张,两者都必须真实在手) */
  materialCardIds?: string[];
  /** F001 #9 观星响应:放回顶部的牌 ID 有序(队首=最顶,先被判定吃);合法性权威校验在引擎 */
  topIds?: string[];
  /** F001 #9 观星响应:放回底部的牌 ID 有序(队首=底组中先被摸到);合法性权威校验在引擎 */
  bottomIds?: string[];
  /**
   * 反间:chooseSuit 窗应答——目标角色选择的花色('spade'|'heart'|'club'|'diamond')。
   * 官方「选择一种花色」为必须动作(无弃权语义),超时/缺省由引擎确定性兜底(spade)。
   * 只编组不校验——窗归属(恰为窗主)由 SocketResponseProvider pending 表天然约束,
   * 花色值合法性引擎单点权威(非法值按缺省兜底,零副作用)。
   */
  suit?: string;
}

/**
 * operator 6连:chooseFromRevealed/chooseFromZone 选牌窗的"随机手牌"哨兵值——
 * 过拆/顺手牵羊对不可见手牌官方=随机一张;客户端选择窗与引擎校验共用同一字面量。
 */
export const HAND_RANDOM_PICK = '__HAND_RANDOM__';

export interface GamePrompt {
  /**
   * F036 批4b:'optionalConfirm'=技能确认窗(双雄摸牌阶段「你可以改为」,二选一
   * 表态)。独立窗型而非复用 respondCard+skillOptions(涅槃形态):三内置 AI provider
   * 对未知窗型走 default/无 cardFilter 早退=一律不发动(F034「你可以」保守纪律,
   * AC-5 一致性钉)——respondCard 窗 skillOptions 会触发濒死阶梯发动语义,不可复用。
   * 发动应答=useSkill action skillId 透传(SocketResponseProvider 通用分支现成),
   * 放弃=pass,超时=server 自动弃权;skillId 合法性引擎权威复检(V2-A)。
   */
  type: 'playCard' | 'respondCard' | 'useSkill' | 'discard' | 'chooseTarget' | 'viewTopRearrange' | 'chooseFromRevealed' | 'chooseFromZone' | 'optionalConfirm' | 'chooseSuit';
  message: string;
  /** F010 批2:结构化选牌窗标题(火攻展示窗区分五谷缺省;缺省=面板内置默认,向后兼容) */
  title?: string;
  cardFilter?: {
    types?: string[];
    suits?: string[];
  };
  minTargets?: number;
  maxTargets?: number;
  /**
   * F034:chooseTarget 窗可否指向自己(节命官方「一名角色」含自己;雷击族「其他
   * 角色」缺省 false 零变化)。client 据此推导可点座位集(高亮引导层,合法性
   * 权威仍在引擎——死人/越权 id 零副作用)。
   */
  allowSelfTarget?: boolean;
  /**
   * F054 B2(回审勘正):chooseTarget 窗候选集加性字段——present 时 client 点选面
   * 收窄到该集合(chooseTargetPromptEligibleIds 交集,单一真相源在引擎派生),缺省
   * undefined=不收窄(存量窗零迁移)。奋威子集窗下发「指定目标集」派生面;无它=
   * 任何活体可点,点错=静默放弃限定技窗(spec v1.1 B2)。合法性权威仍在引擎
   * (AC-8 越界 fail-closed 兜底),本字段是引导面。
   */
  candidateTargetIds?: string[];
  minCards?: number;
  maxCards?: number;
  timeout?: number;
  /**
   * F045 限时操作倒计时进度条:SocketResponseProvider wire 副本注入(emit 时剩余
   * 毫秒 ≡ (timeout ?? 30)*1000,B1 定案=相对量——client 锚定本地接收时刻,时钟
   * 偏移在数学上不可表达,弃绝对 epoch)。字段在场性兼作可执法性标记(B4):
   * provider 驱动窗(可执法)才有注入,裸 emit 窗(离线弃牌提示等假生命周期)
   * 永不带它——client 缺字段=无 bar,不做时长模式猜测。只增广 wire 副本,
   * pending.prompt 原对象零触碰(进程内 AI 应答与引擎校验不感知)。
   */
  remainingMs?: number;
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
  /**
   * F032 批2(OQ1 已裁=新字段,不复用 skillOptions——素材 affordance ≠ 技能按钮,
   * 数据形状不同):响应窗转化素材选项。引擎按「该玩家技能 × 当前窗 filter」推导
   * 注入(filter 驱动非窗型白名单,未来「当无懈」技能自动获得通道);拼点窗(真牌
   * 语义)/['all'] 通配窗不注入。client 据此给素材牌挂「当X」affordance,点击发
   * {cardId, asName};合法性引擎权威校验,伪造 asName 无效应答。
   */
  transformOptions?: TransformOption[];
  /**
   * F049:无懈窗结构化上下文(AI 阵营感知决策核 NullifyStrategy 消费)——引擎
   * checkNullify 每层组装下发。layer='root'=根锦囊窗(trickName/sourcePlayerId/
   * targetPlayerId=根上下文);layer='counter'=反无懈窗(trickName/sourcePlayerId/
   * targetPlayerId 恒取根上下文,counterPlayerId=本层 checkNullify 的 source=上层
   * 无懈使用者逐层变——阵营判定轴上 counter 层仅 counterPlayerId 来自本层,
   * 防递归镜像错位)。加性扩展:人类通道忽略未知字段零扰(SocketResponseProvider
   * 只看 cardFilter);nullifyCtx 缺失=AI 保守 none 回落(防未标记窗误触发)。
   */
  nullifyCtx?: NullifyCtx;
}

/** F049:无懈窗结构化上下文(GamePrompt.nullifyCtx 载荷,见上注) */
export interface NullifyCtx {
  layer: 'root' | 'counter';
  /** 根锦囊名(分类表 NULLIFY_TRICK_CLASS 键) */
  trickName: string;
  /** 根锦囊使用者 */
  sourcePlayerId: string;
  /** 根锦囊效果承受者(AOE/多目标牌 targets 恒空时退化为 source;F050 B 轴:借刀杀人=承受者 targets[1] 优先) */
  targetPlayerId: string;
  /**
   * F050:multiTarget 类根窗下发——引擎按锦囊语义计算的受影响集(「真正获得效果/
   * 承担后果者」,与 resolve 分支权威逐锚:南蛮/万箭=存活−source−藤甲、桃园=存活∩
   * 受伤、五谷=存活全员)。仅 multiTarget 四张根窗下发,单目标/表外不下发
   * (undefined,策略走 targetPlayerId 轴);缺失 → 策略保守回落 none(同 nullifyCtx
   * 缺失纪律)。counter 层 rootCtx 整对象透传自动继承(策略 counter 分支不消费)。
   */
  affectedPlayerIds?: string[];
  /** counter 层专用:上层无懈使用者(=本层 checkNullify 的 source,逐层变) */
  counterPlayerId?: string;
}

/** F032 批2:响应窗转化素材选项(引擎推导下行,client/AI 消费同源) */
export interface TransformOption {
  skillId: string;
  skillName: string;
  /** 转化目标牌名(如'闪'/'杀'/'桃') */
  asName: string;
  /**
   * 素材名轴(F032 批2a,operator 000092)——逆名轴(axes−asName)非空时素材牌名必须命中
   * (龙胆当闪素材限真杀,桃/无懈不得充数);缺省(单轴技武圣/急救)=不限名,颜色轴 color
   * 同族约束。与引擎 authorizeTransform 授权单点同判同源,client 徽章/AI 素材选择同源消费。
   */
  materialNames?: string[];
  /** 素材颜色约束(cost.filter 颜色轴真源,V2-C 同源;如武圣/急救 red)——client 高亮素材面用 */
  color?: string;
  /**
   * F039 批5b:素材花色轴(cost.filter.suit 真源;如国色 diamond)——仅声明时下发
   * (零污染:color 轴技不挂字段,批2a 误导 affordance 教训同源)。与引擎
   * authorizeTransform 授权单点 / deriveSkillTransformAxes 声明通道三处同源。
   */
  suit?: string;
  /**
   * F032 批4:素材区轴(cost.zones 真源,批4-UI 装备提交链)——仅含 'equip' 时下发
   * (零污染:缺省 hand 技不挂字段,client 缺字段=hand-only 同判,与引擎
   * authorizeTransform materialZone 缺省同构)。装备素材选牌(急救红装当桃)的授权
   * 信息源——无轴不挂批注(批2a 误导 affordance 教训同源),client/AI 消费同源。
   */
  zones?: string[];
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
