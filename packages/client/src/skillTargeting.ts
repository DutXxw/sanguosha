// 甲·离间:client 技能目标轴(2026-09-01)。
// 旧态:技能下拉只有"选 cost 牌"轴,目标轴缺席——带目标技能(离间)无法完成发动。
// 本模块是 UX 提示层(规格小映射,沿用方天/借刀 client 侧元数据先例);
// 目标合法性权威校验在引擎 lijian handler(持有权/回合/限一次/男性/空城/cost 六轴)。

export interface SkillTargetSpec {
  /** 技能显示名(日志/提示用) */
  name: string;
  /** 需要点选的目标数 */
  count: number;
  /** F026 批2:目标数下限(缺省=count 即"恰 count"零迁移)——连环 0-2 目标:
   *  0 目标=重铸,1-2=转化当铁索;handleUseSkill 区间门与引擎双模分诊同义 */
  minCount?: number;
  /** 是否有序:true=点击序即协议序(如离间 [出杀者,被杀者]) */
  ordered: boolean;
  /** 目标性别过滤(引擎同样权威校验,此处仅前置引导) */
  gender?: 'male' | 'female';
  /** 华佗②:目标须已受伤(青囊;引擎 injured 轴同源权威校验,此处仅前置引导) */
  injured?: boolean;
  /** F027 驱虎:目标体力值须>自己(引擎 handler 轴2 同源权威校验,此处仅前置引导) */
  hpHigherThanSelf?: boolean;
  /** 华佗②附:允许选自己(青囊自救;缺省排除自己=离间/缔盟「其他角色」语义) */
  allowSelf?: boolean;
  /** 需要先点选的 cost 手牌数(0=无 cost 选牌;与 dynamicCost 互斥,静态值) */
  needCostCards?: number;
  /** F018 仁德:cost 选牌下限(官方「任意数量」轴,上限=手牌数天然封顶;
   *  与 needCostCards 精确门互斥——命中本字段走「至少 N 张」门) */
  minCostCards?: number;
  /** F018 仁德:cost 可选区(声明即前置镜像,引擎 zones 同源权威校验兜底;
   *  缺省不限制=制衡手牌/装备均可;rende 官方「手牌」限 hand) */
  costZones?: Array<'hand' | 'equipment'>;
  /** F043 批2:cost 牌名轴(黄天「一张【闪】或【闪电】」)——点选 cost 牌前置镜像,
   *  非轴内牌名不进 cost 多选(点必中);引擎 giveCard filter.cardNames 权威兜底。
   *  缺省不限制(制衡族存量零迁移)。 */
  costCardNames?: string[];
  /** F053 遗留 nit(000112 批序):cost 花色轴(国色界版「一张♦️牌」)——点选 cost 牌
   *  花色前置镜像,非轴内花色不进 cost 多选(点必中);引擎 handler 花色轴权威兜底。
   *  缺省不限制(制衡族/黄天牌名轴存量零迁移)。 */
  costSuit?: string;
  /** 动态 cost 牌数(乙·缔盟:'handCountDiff'=两名目标手牌数的差,
   *  需先点满目标才能算出;引擎同式权威校验,此处仅省必败往返) */
  dynamicCost?: 'handCountDiff';
  /** 操作提示文案 */
  hint: string;
}

const SKILL_TARGET_SPECS: Record<string, SkillTargetSpec> = {
  lijian: {
    name: '离间',
    count: 2,
    ordered: true,
    gender: 'male',
    needCostCards: 1,
    hint: '先点出决斗者,再点决斗目标(两名男性角色),点一张手牌或装备作弃置——目标先出杀,轮流打出,先断者受伤',
  },
  dimeng: {
    name: '缔盟',
    count: 2,
    ordered: false,
    dynamicCost: 'handCountDiff',
    hint: '点选两名其他角色,弃置其手牌数之差数量的牌(手牌或装备均可),两人交换手牌',
  },
  // 华佗①:此前无 spec——handlePlayerSelect 技能目标轴不激活,点座位零反馈
  // (selectedPlayerIds 永远空=无高亮,targetIds 恒空=引擎自动选目标)
  qingnang: {
    name: '青囊',
    count: 1,
    ordered: false,
    injured: true,
    allowSelf: true,
    hint: '点选一名已受伤角色(可点自己自救),可先点手牌指定弃置,弃一张牌令其回复1点体力',
  },
  // F018 仁德:此前无 spec——目标轴不激活点座位零反馈(engine 侧 giveCards 硬取
  // allies[0],双端同根因,引擎面同批修复见 f018-rende-target.test.ts)
  rende: {
    name: '仁德',
    count: 1,
    ordered: false,
    minCostCards: 1,
    costZones: ['hand'],
    hint: '点选一名其他角色,再点任意张手牌(至少1张)交给其;每回合累计给出2张后你回复1点体力',
  },
  // F021 结姻(孙尚香):目标轴激活——官方「一名已受伤的男性角色」;
  // needCostCards=2(官方「弃置两张手牌」,engine discardCards min2/max2 权威同源)
  jieyin: {
    name: '结姻',
    count: 1,
    ordered: false,
    gender: 'male',
    injured: true,
    needCostCards: 2,
    costZones: ['hand'],
    hint: '点选一名已受伤的男性角色,再点两张手牌弃置——你与其各回复1点体力(每回合限一次)',
  },
  // F026 批2 连环(庞统):双模分诊=目标数(引擎 handler 同轴权威校验)——
  // 0 目标=重铸(弃1梅花手牌摸1),1-2 目标=转化当铁索连环(可含自己);
  // minCount=0 解锁"不点目标直接发动"的重铸路径(恰 count 门会堵死它)
  lianhuan: {
    name: '连环',
    count: 2,
    minCount: 0,
    ordered: false,
    allowSelf: true,
    needCostCards: 1,
    costZones: ['hand'],
    hint: '点1张梅花手牌;不点目标=重铸(弃掉摸1张),点1-2名角色(可含自己)=当【铁索连环】横置/重置其武将牌',
  },
  // F027 驱虎(荀彧):恰 1 目标,体力值>自己(引擎 handler 轴2 同源权威校验兜底);
  // 拼点牌在效果面 Game.pindian 串行窗权威选出,本 spec 零 cost 选牌轴
  quihu: {
    name: '驱虎',
    count: 1,
    ordered: false,
    hpHigherThanSelf: true,
    needCostCards: 0,
    hint: '选择一名体力值大于你的角色拼点:你赢,其攻击范围内你选的一名角色受1点伤害;你没赢,其对你造成1点伤害(每回合限一次)',
  },
  // F043 批2 黄天(张角主公技,他人代发):0 目标——holder 由 server findSkillOwner
  // 自推导(提交者=交牌人 actor,target=技主张角,均 server 侧权威);恰 1 张 cost
  // 手牌限【闪】/【闪电】(官方「将一张闪或闪电交给你」,costCardNames 轴点必中)。
  // 发动资格镜像=huangtianGiverEligible(注入面),合法性权威在 engine
  // checkActorAxisGate(mode_gate/phase_gate/self_submit 五轴)+canTrigger filter
  // (群势力/notSelf)+F042 身份门(张角=主公)单点。
  huangtian: {
    name: '黄天',
    count: 0,
    minCount: 0,
    ordered: false,
    needCostCards: 1,
    costZones: ['hand'],
    costCardNames: ['闪', '闪电'],
    hint: '群势力角色:点一张【闪】或【闪电】手牌交给主公张角(每回合限一次,无需点选目标)',
  },
  // F053 国色界版(界大乔):handler 技通用 interaction 通道(B1 勘正——jieguose 无
  // playAs 声明,F032 声明式 affordance/高亮/可出性投影不适用,引擎 authorizeTransform
  // 对其 fail-closed=AC-10 防绕行钉;合法性权威在 engine handler 六轴)。
  // 恰 1 目标+1 张 cost 手牌;♦花色轴 costSuit 前置镜像(F053 遗留 nit 兑现,
  // 原为「v1 已知限制:非方片由引擎拒」——点必中哲学下镜像补齐,引擎权威兜底不变)。
  jieguose: {
    name: '国色',
    count: 1,
    ordered: false,
    needCostCards: 1,
    costZones: ['hand'],
    costSuit: 'diamond',
    hint: '点一张方片手牌,再点一名其他角色:其判定区有【乐不思蜀】则两张都弃置(然后你摸一张牌),否则方片牌当【乐不思蜀】对其使用,然后你摸一张牌(每回合限一次)',
  },
};

export function getSkillTargetSpec(skillId: string | undefined): SkillTargetSpec | undefined {
  if (!skillId) return undefined;
  return SKILL_TARGET_SPECS[skillId];
}

/** F032 批1:eligible 推导的最小目标面(结构化,不依赖 gameStore 完整 PlayerState) */
export interface TargetEligibilityInput {
  id: string;
  gender?: string;
  hp: number;
  maxHp: number;
  isDead?: boolean;
}

/**
 * F032 批1(002428「发动时高亮男性角色座位」泛化):目标 eligible 集推导。
 * 纯函数镜像 handlePlayerSelect 点击前置四轴(自指门/gender/injured/hpHigherThanSelf,
 * 逐轴同判)——高亮集=点击可过的集合,点必中、零「点了才报错」;另加 isDead 门
 * (死亡座位高亮可选属误导,严格于点击镜像;引擎权威校验同判兜底)。
 * 合法性权威仍在引擎 handler,此处仅前置引导(skillspec 模块同一契约)。
 */
export function isPlayerEligibleForTargetSpec(
  spec: SkillTargetSpec,
  target: TargetEligibilityInput,
  self: TargetEligibilityInput | undefined,
): boolean {
  if (target.isDead) return false;
  if (target.id === self?.id && !spec.allowSelf) return false;
  if (spec.gender && target.gender !== spec.gender) return false;
  if (spec.injured && target.hp >= target.maxHp) return false;
  if (spec.hpHigherThanSelf && self && target.hp <= self.hp) return false;
  return true;
}

/**
 * 求值当前应弃置的 cost 牌数(乙·缔盟):动态规格按已点目标手牌数算差,
 * 未点满目标时返回 0(目标数门控先行拦截,不会以 0 成本误发);静态规格回落 needCostCards。
 * 纯函数:输入 pickedHandCounts(与点击序一致),输出 cost 张数。
 */
export function resolveSkillCostCount(spec: SkillTargetSpec, pickedHandCounts: number[]): number {
  if (spec.dynamicCost === 'handCountDiff') {
    if (pickedHandCounts.length < 2) return 0;
    return Math.abs(pickedHandCounts[0] - pickedHandCounts[1]);
  }
  return spec.needCostCards ?? 0;
}

/**
 * 有序选区推演(纯函数):点已选=移除(保序);满员点新=挤掉最早一个。
 * 返回新数组(不改变原数组)。
 */
export function applySkillTargetPick(current: string[], clicked: string, max: number): string[] {
  if (current.includes(clicked)) {
    return current.filter((id) => id !== clicked);
  }
  const next = [...current, clicked];
  while (next.length > max) {
    next.shift();
  }
  return next;
}

/**
 * F032 批2a(operator 000092):出牌阶段技能面板可见性(纯函数)。
 * playAs-only 转化技(龙胆/武圣/急救/奇袭)隐藏——引擎声明通道已 fail-close(点击
 * 零副作用),面板保留=死按钮误导;响应窗转化不经此面板(批2 asName 通道)。
 * 防御缺省:playAsOnly 未下发(undefined,旧 server)按可见,引擎权威兜底。
 */
export function isPanelSkillVisible(skill: { type: string; playAsOnly?: boolean }): boolean {
  if (skill.playAsOnly === true) return false;
  return skill.type === 'active' || skill.type === 'limited';
}

/** F032 批3:出牌阶段转化轴视图(HeroInfo.skills[].transformAxes 元素,server deriveHeroTransformAxes 下行同构) */
export interface TransformAxisView {
  /** 转化目标牌名(如'杀'/'闪'/'过河拆桥') */
  asName: string;
  /** 素材名轴(逆名轴,非空时素材牌名必须命中——批2a 同源哲学) */
  materialNames?: string[];
  /** 素材颜色约束(cost.filter 真源,如武圣 red/奇袭 black) */
  color?: string;
  /** F039 批5b:素材花色约束(cost.filter.suit 真源,如国色 diamond;零污染缺省不挂) */
  suit?: string;
  /** F055:素材区轴(cost.zones 真源,如奇袭 ['hand','equip'])——仅含 'equip' 时下发
   *  (零污染缺省不挂);缺省=['hand'] 与引擎 authorizeTransform 同判 */
  zones?: string[];
  /** 回合外限定技标记(急救「你的回合外」)——client 据回合语境过滤 */
  outOfTurn?: boolean;
}

/**
 * F032 批3:出牌阶段转化 affordance 判定(纯函数单源)。选中牌按
 * HeroInfo.skills[].transformAxes 逐轴推导:outOfTurn 轴(自家回合不显示回合外技)/
 * 逆名轴 materialNames(批2a 同源:选中桃不显示「当杀」)/颜色轴 color(武圣黑牌
 * 不超发)。命中返回该轴(client 渲染「当X使用」按钮,提交 playCard{asCardName});
 * 未命中 undefined(真名牌走原路)。transformAxes 缺省(旧 server)恒 undefined——
 * 引擎授权唯一权威(prepareAsPlay 技能分支),客户端推导仅 affordance,伪造提交
 * 引擎拒绝零副作用(V2-A 同批2 响应窗 asName 语义)。
 */
export function activeTransformOptionOf(
  card: { name: string; suit: string },
  skills: Array<{ transformAxes?: TransformAxisView[] }>,
  isOwnTurn: boolean,
  /** F055:素材所在区(缺省 'hand' 零迁移)——zones 轴按位精确判,缺省=['hand']
   *  与引擎 authorizeTransform 缺省同判(武圣等 hand-only 技装备牌拒=防误导批2a 同源) */
  zone: 'hand' | 'equip' = 'hand',
): TransformAxisView | undefined {
  // F055 复审 R1:恒不可主动使用轴——闪/无懈可击结构性仅响应窗牌(引擎 canUseCard
  // 无其 playCard 分支,出牌阶段恒拒),指向它们的转化轴(asName=闪/无懈可击)在出牌
  // 阶段不可能有合法消费面,affordance 不亮(点必中哲学——引擎拒的绝不亮)。修掉
  // F055 引入的界曹仁解围装备区「当无懈可击」死路+龙胆「杀当闪」孪生(F032 批3 起)。
  // 响应窗通道走 engine transformOptions 下行不经本函数,杀当闪等打出面零扰动。
  // 杠位与批3 复审认可同款:client affordance 同判+引擎权威兜底(伪造提交零副作用)。
  const RESPONSE_ONLY_AS_NAMES = new Set(['闪', '无懈可击']);
  for (const skill of skills) {
    for (const axis of skill.transformAxes ?? []) {
      if (RESPONSE_ONLY_AS_NAMES.has(axis.asName)) continue;
      if (axis.outOfTurn === true && isOwnTurn) continue;
      // F055:素材区轴——轴缺 zones=['hand'] 缺省同构(transformOptionOf 批4 同款);
      // 引擎拒的面不挂 affordance,伪造提交引擎拒绝零副作用(V2-A 同杠位)
      const zones = axis.zones ?? ['hand'];
      if (!zones.includes(zone)) continue;
      if (axis.materialNames !== undefined && !axis.materialNames.includes(card.name)) continue;
      if (axis.color === 'red' && !(card.suit === 'heart' || card.suit === 'diamond')) continue;
      if (axis.color === 'black' && !(card.suit === 'spade' || card.suit === 'club')) continue;
      // F039 批5b:花色轴(单花色精确定,color 二值不可表达)——与引擎授权单点同源
      if (axis.suit !== undefined && card.suit !== axis.suit) continue;
      return axis;
    }
  }
  return undefined;
}

/**
 * F032 批5(operator 002428 ①「回合内对应语境高亮可当杀/闪打出的手牌」):
 * 出牌阶段转化语境高亮聚合(纯函数单源)——逐张手牌跑 activeTransformOptionOf
 * (批3 同一判定,零新协议:transformAxes 批3 已下发),命中牌 cardId→asName,
 * 供 HandArea 挂「当X」批注。门=isOwnTurn(非自家回合恒空集——回合外转化语境
 * 走响应窗 transformOptions 通道,F032 批2/批4);outOfTurn 技(急救)在自家
 * 回合被 activeTransformOptionOf 过滤,天然不入聚合。批2a 教训延伸:聚合与
 * 单判同源不另起 client 猜面;误导面与「当X使用」按钮同一杠(axes 同判,
 * 引擎 杀限等权威校验兜底,批3 复审已认可该杠位)。
 */
export function playPhaseTransformHints(
  cards: Array<{ id: string; name: string; suit: string }>,
  skills: Array<{ transformAxes?: TransformAxisView[] }>,
  isOwnTurn: boolean,
  /** F055:素材所在区(缺省 'hand' 零迁移)——装备区聚合传 'equip'(App 双区各聚一次) */
  zone: 'hand' | 'equip' = 'hand',
): Record<string, string> {
  if (!isOwnTurn) return {};
  const hints: Record<string, string> = {};
  for (const card of cards) {
    const axis = activeTransformOptionOf(card, skills, true, zone);
    if (axis) hints[card.id] = axis.asName;
  }
  return hints;
}

/**
 * F034(operator 实测「节命没法选择目标」client 轴):chooseTarget 询问窗可点座位集
 * (纯函数单源,App eligiblePlayerIds 的 chooseTarget 分支由此推导)。缺省=存活非
 * 自己(雷击 askTarget 族现行为回归钉);prompt.allowSelfTarget=true(节命官方
 * 「一名角色」含自己)扩含自己。高亮仅引导,合法性权威在引擎(放弃/死人 id 零
 * 副作用,V2-A);点必中哲学(批1)——引擎拒的绝不亮。
 */
export function chooseTargetPromptEligibleIds(
  prompt: { allowSelfTarget?: boolean; candidateTargetIds?: string[] },
  players: Array<{ id: string; isDead?: boolean }>,
  myPlayerId: string,
): string[] {
  const allowSelf = prompt.allowSelfTarget === true;
  const base = players
    .filter((p) => !p.isDead && (allowSelf || p.id !== myPlayerId))
    .map((p) => p.id);
  // F054 B2(回审勘正):candidateTargetIds present 时点选面收窄到候选集(引擎
  // 「指定目标集」派生的下发面,单一真相源在引擎派生);缺省 undefined=不收窄
  // (F054 之前窗型零迁移)。合法性权威仍在引擎(越界 fail-closed 视为放弃)。
  if (!prompt.candidateTargetIds) return base;
  const candidates = new Set(prompt.candidateTargetIds);
  return base.filter((id) => candidates.has(id));
}

/**
 * F054 B2(回审勘正):chooseTarget 窗挂载门单源——App 两处挂载点(GameBoard 姊妹
 * 门语义同族)统一由此判定。语义=窗型是 chooseTarget 且 minTargets>0:奋威子集窗
 * (min=1/max=n,B2 改形)天然过门;雌雄 min0/max0 窗保持不渲染(F014 管家 001811
 * 观察②回归面——min0 窗若误挂载,确认门区间化后会零选即确认,静默吞掉「放弃」
 * 表态面,本谓词+契约钉守护)。
 */
export function isChooseTargetWindowMountable(prompt: {
  type: string;
  minTargets?: number;
  maxTargets?: number;
}): boolean {
  return prompt.type === 'chooseTarget' && (prompt.minTargets ?? 0) > 0;
}

/**
 * F054 B2(回审勘正):chooseTarget 确认门区间化——[minTargets, maxTargets] 区间。
 * min===max 存量窗(雷击/涯角/流离转移族)行为零差(精确计数是区间闭退化);
 * 奋威子集窗 min=1/max=n 承载 OQ2「任意名 1..n 合法,选满=整卡无效」。max 缺省
 * 取 min(存量 prompt 不带 maxTargets 时零漂移)。
 */
export function isChooseTargetCountSatisfied(
  selectedCount: number,
  minTargets?: number,
  maxTargets?: number,
): boolean {
  const min = minTargets ?? 1;
  const max = maxTargets ?? min;
  return selectedCount >= min && selectedCount <= max;
}

/**
 * F054 修单-4(回审 000166,AC-10):chooseTarget 窗确认门完整校验(计数+成员单源)。
 * 旧码确认门只看计数(isChooseTargetCountSatisfied),候选集外成员(残留选区/越界
 * 点选)放行提交——引擎 AC-8 fail-closed 静默判放弃,client 日志却写「🎯 已确认」
 * =玩家误以为限定技已发动(reviewer PR-C2 实证)。成员轴:candidateTargetIds 在场
 * (奋威窗)时选集须 ⊆ 候选集;缺省(存量窗)不收窄零迁移。点选面镜像门在 App
 * handlePlayerSelect(同批),高亮收窄在 chooseTargetPromptEligibleIds——三面同源
 * 引擎派生集,本谓词兜残留选区轴(纵深防御)。
 */
export function isChooseTargetSelectionValid(
  selectedIds: string[],
  prompt: { type: string; minTargets?: number; maxTargets?: number; candidateTargetIds?: string[] },
): boolean {
  if (prompt.type !== 'chooseTarget') return false;
  if (!isChooseTargetCountSatisfied(selectedIds.length, prompt.minTargets, prompt.maxTargets)) {
    return false;
  }
  if (!prompt.candidateTargetIds) return true;
  const candidates = new Set(prompt.candidateTargetIds);
  return selectedIds.every((id) => candidates.has(id));
}

/**
 * F036 批4b 修单 OQ②(复审裁定「入口必须补」):双雄动态轴 affordance(纯函数
 * 单源)——静态 transformAxes 链对双雄恒空(effect:[] 无 playAs,动态轴不入静态
 * 投影=spec v1 裁量),人类玩家原本完全无法发动「当决斗」。修法=引擎 skillTriggered
 * 带 judgeColor 下行 → store 记授权态 → 本函数给异色手牌推导「当决斗」轴(与静态
 * 轴同构 TransformAxisView,GameToolbar 通用壳+transformMode 提交分支零新 UI 复用)。
 * 门=isMyPlayPhase(回合外恒空,与静态轴同构)+授权者=我;同色手牌不亮(官方「颜色
 * 不同」轴)。授权合法性引擎权威单点(authorizeTransform 动态分支),伪造提交引擎
 * 拒绝零副作用(V2-A,与批3 静态轴 affordance 同杠位)。
 */
export function shuangxiongTransformOption(
  card: { suit: string },
  auth: { playerId: string; color: string } | null | undefined,
  myPlayerId: string | undefined,
  isMyPlayPhase: boolean,
): TransformAxisView | undefined {
  if (!auth || !isMyPlayPhase || auth.playerId !== myPlayerId) return undefined;
  const cardColor = card.suit === 'heart' || card.suit === 'diamond' ? 'red' : 'black';
  if (cardColor === auth.color) return undefined; // 官方「颜色不同」轴
  return { asName: '决斗' };
}

/**
 * F035(operator 实测「驱虎一直报『两名目标手牌数相同,无需弃牌,可直接发动』」):
 * 技能是否有 cost 选牌轴——handleCardClick cost 多选通道门与 handleUseSkill
 * 缔盟式数量校验门同源单判。needCostCards===0 = spec 作者显式声明零选牌轴
 * (quihu:拼点牌在效果面 pindian 窗权威选出);字段缺省=未知/可选轴(制衡族无 spec、
 * 青囊可选弃牌),保守保持既有通道——合法性权威仍在引擎 handler。
 */
export function hasCostCardAxis(spec: SkillTargetSpec | undefined): boolean {
  return spec?.needCostCards !== 0;
}

// ─────────────── F043 批2:黄天交牌人 affordance(交牌人轴 client 入口) ───────────────
// 批1(63c783c)engine/server 全链已通(actor 资格门+giveCard 交牌人轴),但 client
// 技能面板 owner-centric(技能项=技主自己的 skills)——群势力交牌人(官方发动者)
// 零入口,F042 定案4「client 零 diff」在本 feature 不可延续。修法=资格镜像纯函数
// 推导虚拟技能项注入下拉(client 侧 affordance;合法性权威在 engine checkActorAxisGate
// +canTrigger filter+F042 身份门单点,伪造提交引擎拒绝零副作用,V2-A 同款杠位)。

/** 黄天虚拟技能项——非技主 skills 下拉注入用(资格推导见 huangtianGiverEligible) */
export const HUANGTIAN_TOOLBAR_SKILL = { id: 'huangtian', name: '黄天' } as const;

/**
 * cost 牌名轴(F043 批2):黄天「一张【闪】或【闪电】」点选前置镜像。
 * spec 缺 costCardNames/无 spec → 恒 true(制衡族存量零迁移,缺省=不限制);
 * 声明轴 → 牌名∈轴才放行(点必中——引擎 giveCard filter.cardNames 权威兜底,
 * 此处省必败往返,handleCardClick 点选门与 handleUseSkill 提交镜像同源单判)。
 */
export function isCostCardAllowed(spec: SkillTargetSpec | undefined, cardName: string): boolean {
  if (!spec?.costCardNames) return true;
  return spec.costCardNames.includes(cardName);
}

/**
 * cost 花色轴(F053 遗留 nit):国色界版「一张♦️牌」点选前置镜像。
 * spec 缺 costSuit/无 spec → 恒 true(缺省=不限制,存量零迁移);
 * 声明轴 → 花色∈轴才放行(点必中——引擎 handler 花色权威兜底,
 * handleCardClick 点选门与 handleUseSkill 提交镜像同源单判)。
 */
export function isCostCardSuitAllowed(spec: SkillTargetSpec | undefined, cardSuit: string): boolean {
  if (!spec?.costSuit) return true;
  return spec.costSuit === cardSuit;
}

/** huangtianGiverEligible 输入面(结构化最小集,不依赖完整 PlayerState) */
export interface HuangtianGiverContext {
  /** identity 局(identity-5/8)——App identityGate 既有单源(offlineMode/roomMode) */
  isIdentityMode: boolean;
  /** 轮到我出牌(phase==='play' && currentPlayerId===myPlayerId) */
  isMyPlayPhase: boolean;
  myId: string;
  players: Array<{
    id: string;
    isDead?: boolean;
    faction?: string;
    identity?: string;
    heroId?: string;
  }>;
}

/**
 * F043 批2:黄天交牌人资格镜像(纯函数单源)。镜像 engine 资格门中 client 可见轴:
 * ①mode_gate——非 identity 局(1v1/kof)恒 false(AC-6 死技语义同层不可见,不抢跑
 * F042 批2 OQ-A gate);②phase_gate——交牌时机=该角色自己的出牌阶段;③no_actor+
 * 群势力轴——发动权=其他群势力角色(活体,faction==='qun');④no_owner+F042 身份门
 * ——技主张角须以主公身份存活在场(identity==='lord' 主公局中公开,F015 三面投影;
 * 张角非主公局黄天整技禁用,affordance 同层缺席);⑤self_submit——我自己是主公
 * 张角则非「其他角色」。once 每交牌人每回合一次轴为 server 独占态,不镜像(二次
 * 提交引擎拒,❌ 操作失败如实反馈)。identity 缺省(旧 server 载荷)防御恒 false
 * ——affordance 缺席,引擎权威在局中照常判定。
 */
export function huangtianGiverEligible(ctx: HuangtianGiverContext): boolean {
  if (!ctx.isIdentityMode) return false;
  if (!ctx.isMyPlayPhase) return false;
  const me = ctx.players.find((p) => p.id === ctx.myId);
  if (!me || me.isDead || me.faction !== 'qun') return false;
  const lordZhangjiao = ctx.players.find(
    (p) => p.identity === 'lord' && p.heroId === 'zhangjiao' && !p.isDead,
  );
  if (!lordZhangjiao) return false;
  if (lordZhangjiao.id === ctx.myId) return false;
  return true;
}
