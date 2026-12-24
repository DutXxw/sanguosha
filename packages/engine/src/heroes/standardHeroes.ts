import type { HeroDefinition, SkillDefinition } from '@sanguosha/shared';

const liubei: HeroDefinition = {
  id: 'liubei',
  name: '刘备',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  isLord: true,
  skills: [
    {
      id: 'rende',
      name: '仁德',
      description: '出牌阶段，你可以将任意数量的手牌交给其他角色，每回合以此法给出两张牌后，你回复1点体力',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'giveCards', min: 1 }],
      effect: [
        {
          type: 'conditional',
          condition: 'givenCardsThisRound >= 2',
          // F018:官方「首次达到两张」——每回合至多回血一次(oncePerTurn 轴,
          // nextTurn 随 ONCE_PER_TURN_KEY 重置);targetFrom:'self'=回血恒指刘备
          // 本人(缺省 targetIds[0] 会错指受牌者)
          oncePerTurn: true,
          effect: { type: 'heal', value: 1, targetFrom: 'self' },
        },
      ],
    },
    {
      id: 'jijiang',
      name: '激将',
      description: '主公技，当你需要使用或打出杀时，你可以令其他蜀势力角色打出一张杀',
      type: 'zhu',
      // F046 批1(trigger 装饰化方案 i,绿相定案):trigger 改 phaseStart:play——
      // 自动链 isPhaseEvent 双门(Game.triggerSkills 只放行 passive/locked)天然跳过
      // zhu+cardUsed 载具失配,旧 cardUsed 自动链(伪广播)两面拆除;手动通道经 F044
      // 相位轴(如实上报)自然获得 play 相位门。f042 钉族载具已随批换相(门语义不变)。
      trigger: 'phaseStart:play',
      // F044 OQ-③ 预留轴兑现:主动面无杀入口(官方招牌场景)唯一可达通道
      manual: true,
      // 交互形状声明:扇出窗链编排走 Game 级(tryFactionPlayForResponse/
      // activateFactionPlayManual,spec 实勘注记——扇出返回牌响应,与 resolve 的
      // executed/事件语义不匹配,不进 SkillResolver effect)
      interaction: { type: 'factionPlay' },
      // effect 保留=faction/cardName 数据源(Game 编排读取;批2 护驾泛化同轴),
      // 执行面已拆除(旧广播桩 case 删除,applyEffect default no-op)
      // (filter{cardName,needPlay} 删除:needPlay 死装饰(spec 定案5 批1 兑现
      // jijiang 半边——phaseStart 载体无 cardName 轴,matchFilter 会恒拒手动入口)
      effect: [{ type: 'askFactionPlay', faction: 'shu', cardName: '杀' }],
    },
  ],
};

const caocao: HeroDefinition = {
  id: 'caocao',
  name: '曹操',
  faction: 'wei',
  maxHp: 4,
  gender: 'male',
  isLord: true,
  skills: [
    {
      id: 'jianxiong',
      name: '奸雄',
      description: '当你受到伤害后，你可以获得对你造成伤害的牌',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [{ type: 'gainDamageCard' }],
    },
    {
      id: 'hujia',
      name: '护驾',
      description: '主公技，当你需要使用或打出闪时，你可以令其他魏势力角色打出一张闪',
      type: 'zhu',
      // F046 批2(同构泛化,批1 jijiang 方案 i 手法):trigger 载具换相 phaseStart:play
      // +filter{cardName,needPlay} 删除(定案5 收尾)+interaction 声明 factionPlay——
      // f042 护驾钉族载具已随批换相(门语义不变)。
      // 勘误④(spec 批2 实勘注记,送审显式申报):不开 manual——护驾官方时机轴纯响应
      // (「当你需要使用或打出闪时」),play 相位无闪消费面(闪不可主动声明),手动入口
      // 无官方锚点;响应面资格走 token 感知入口(Game.findActivatableFactionPlay
      // neededToken 过滤,与 manual 轴解耦)。
      trigger: 'phaseStart:play',
      interaction: { type: 'factionPlay' },
      effect: [{ type: 'askFactionPlay', faction: 'wei', cardName: '闪' }],
    },
  ],
};

const jiecaocao: HeroDefinition = {
  id: 'jiecaocao',
  name: '界曹操',
  faction: 'wei',
  maxHp: 4,
  gender: 'male',
  isLord: true,
  skills: [
    {
      // F062:界奸雄官方一手(规则集 3.0 PDF 2026-12-24 亲读,身份模式·界限突破篇):
      // 「当你受到伤害后，你可选择一项：1．摸一张牌；2．获得造成此伤害的牌。」
      // 三态(不发动/摸牌/获得牌)非 DSL effect 可表达(刚烈先例:DSL 无 choose 分支)
      // →handler 注册(skills/jiecaocao.ts,放逐/节命 damageAfter 标准被动路由同构)。
      // id=jie 前缀新 id(jieguose 惯例:界版语义与标准不同不与标准 'jianxiong' 同 id
      // ——handler 注册表全局单例,同 id 会拦标准曹操的 DSL effect 路径造成污染)。
      id: 'jiejianxiong',
      name: '奸雄',
      description: '当你受到伤害后，你可选择一项：1．摸一张牌；2．获得造成此伤害的牌。',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [], // handler 注册(skills/jiecaocao.ts)
    },
    {
      // 界护驾:官方细则(同 PDF)「你可令其他魏势力角色选择是否打出【闪】(其打出的
      // 【闪】结算完毕后视为你使用／打出此【闪】)」——与标准护驾核心机制同构
      // (F046 factionPlay 势力代出已按官方口径官方化,代打牌面继承=askFactionPlay
      // 既有语义)→同 id 'hujia' 复用(liuli 逐字同 def 复用判据,F053 流离先例);
      // AI 开闸按 skillId='hujia' 命中(AIResponseProvider L196),界曹操零新增 AI 代码。
      id: 'hujia',
      name: '护驾',
      description:
        '主公技，当你需要使用／打出【闪】时，你可令其他魏势力角色选择是否打出【闪】（其打出的【闪】结算完毕后视为你使用／打出此【闪】）。',
      type: 'zhu',
      trigger: 'phaseStart:play',
      interaction: { type: 'factionPlay' },
      effect: [{ type: 'askFactionPlay', faction: 'wei', cardName: '闪' }],
    },
  ],
};

const sunquan: HeroDefinition = {
  id: 'sunquan',
  name: '孙权',
  faction: 'wu',
  maxHp: 4,
  gender: 'male',
  isLord: true,
  skills: [
    {
      id: 'zhiheng',
      name: '制衡',
      description: '出牌阶段限一次，你可以弃置任意数量的牌（手牌或装备区），然后摸等量的牌',
      type: 'active',
      trigger: 'phaseStart:play',
      // operator 6连:官方口径"弃置任意张牌"含装备区——cost.zones 放行,SkillResolver 校验同源
      cost: [{ type: 'discardCards', min: 1, zones: ['hand', 'equipment'] }],
      effect: [{ type: 'drawCards', count: 'equalDiscarded' }],
    },
    {
      id: 'jiuyuan',
      name: '救援',
      description: '主公技，当其他吴势力角色对你使用桃时，你额外回复1点体力',
      type: 'zhu',
      trigger: 'healAfter',
      filter: { sourceFaction: 'wu', notSelf: true },
      effect: [{ type: 'heal', value: 1 }],
    },
  ],
};

const zhangjiao: HeroDefinition = {
  id: 'zhangjiao',
  name: '张角',
  faction: 'qun',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'leiji',
      name: '雷击',
      description: '当你使用或打出闪时，你可以令一名其他角色进行判定，若结果为黑桃，你对该角色造成2点雷电伤害',
      type: 'passive',
      trigger: 'cardResolved',
      // F014:askTarget 交互标记——官方「你可以令一名其他角色进行判定」双决策点
      // (可选发动权+目标选择权)的声明面。带标记技不进 triggerSkills 自动结算链
      // (自动收集恒判座序第一活人=operator「无法选择目标」根因,12ae3a1 定性),
      // 由打出闪结算点显式询问(CardEffectResolver.noteDodgePlayed →
      // Game.triggerAskTargetSkills)。F001 #9 interaction 标记两例再抽象惯例。
      interaction: { type: 'askTarget' },
      // 张角②:selfSource=官方「当你使用或打出闪」——仅本人打出闪触发;
      // cardResolved(闪) 事件在打出路径(杀/万箭响应)补发(见 CardEffectResolver)
      filter: { cardName: '闪', selfSource: true },
      cost: [{ type: 'chooseTarget', count: 1 }],
      effect: [
        {
          type: 'judge',
          then: { suit: 'spade', effect: { type: 'damage', value: 2, element: 'thunder' } },
        },
      ],
    },
    {
      id: 'guidao',
      name: '鬼道',
      // 张角①:官方原文「打出一张黑色牌」——含装备区黑装备(旧文案误写「黑色手牌」)
      description: '当一名角色的判定牌生效前，你可以打出一张黑色牌代替之',
      type: 'passive',
      trigger: 'judgeBefore',
      // zones 轴:hand+equip(官方含装备区);鬼才官方限手牌不写 zones(默认 hand)
      cost: [{ type: 'playCard', filter: { color: 'black' }, zones: ['hand', 'equip'] }],
      effect: [{ type: 'replaceJudgeCard' }],
    },
    {
      id: 'huangtian',
      name: '黄天',
      description: '主公技，其他群势力角色的出牌阶段限一次，该角色可以将一张闪或闪电交给你',
      type: 'zhu',
      // F043:他人代发轴——发动权=其他群势力角色(六源零分歧,官方规则集3.0 seal);
      // filter sourceFaction/notSelf=actor 资格谓词(手动通道 actor 分支构造
      // source/sourceFaction/target 三键);giveCard 整体重写见 SkillResolver
      // (F042 注记#1 交牌人轴兑现);limitOncePerTurn 键绑 actor(每交牌人每
      // 出牌阶段一次,resolve onceSourceId 分支);资格统一门 checkActorAxisGate
      // (fail-closed+真实相位断言+zhu 技 1v1/kof 批2 前维持死技)。
      actor: 'others',
      limitOncePerTurn: true,
      trigger: 'phaseStart:play',
      filter: { sourceFaction: 'qun', notSelf: true },
      effect: [{ type: 'giveCard', filter: { cardNames: ['闪', '闪电'] } }],
    },
  ],
};

const huatuo: HeroDefinition = {
  id: 'huatuo',
  name: '华佗',
  faction: 'qun',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'qingnang',
      name: '青囊',
      description: '出牌阶段限一次，你可以弃置一张手牌，然后令一名已受伤角色回复1点体力',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'discardCards', min: 1, max: 1 }],
      // 华佗②:allowSelf 自救轴(官方「一名已受伤角色」含自己,旧通用路径无条件
      // 排除自己=受伤华佗不能自救);玩家显式目标走 resolveFromDefinition 预校验
      effect: [
        { type: 'chooseTarget', count: 1, filter: { injured: true }, allowSelf: true },
        { type: 'heal', value: 1 },
      ],
    },
    {
      id: 'jijiu',
      name: '急救',
      // 张角①同批:官方原文「将一张红色牌当桃使用」——红装可当桃(旧文案误写「红色手牌」)
      description: '你的回合外，你可以将一张红色牌当桃使用',
      type: 'passive',
      trigger: 'cardUsed',
      filter: { cardName: '桃', needPlay: true, outOfTurn: true },
      cost: [{ type: 'playCard', filter: { color: 'red' }, zones: ['hand', 'equip'] }],
      // F032 批2:急救仅「使用」轴(C2——濒死求桃窗,无打出轴),asNames 单轴
      // 同族统一;outOfTurn 轴(「你的回合外」)在响应窗授权推导中消费(skill.filter)。
      effect: [{ type: 'playAs', cardName: '桃', asNames: ['桃'] }],
    },
  ],
};

const guanyu: HeroDefinition = {
  id: 'guanyu',
  name: '关羽',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'wusheng',
      name: '武圣',
      description: '你可以将一张红色牌当杀使用或打出',
      type: 'active',
      trigger: 'phaseStart:play',
      // F056(官方同族普查批):zones 装备素材轴——官方 FAQ 多源一致(官网/fandom/
      // FAQ 打印版/爱奇艺,spec §二):装备区红色牌可武圣,例外「同时用到当前装备的
      // 红色装备效果时不可转」=引擎卸槽先序天然强制(素材先离区后结算,结算时点
      // 装备效果已不在场)。operator 000244「有些英雄…比如甘宁」=类例授权射程。
      cost: [{ type: 'playCard', filter: { color: 'red' }, zones: ['hand', 'equip'] }],
      // F032 批2:asNames=响应窗转化授权轴全集(官方「使用或打出」双语境)。
      // 单向技也显式声明单轴——同族 DSL 形态统一(spec 复审补正 a),响应窗授权
      // 推导(deriveTransformOptions)读 asNames,声明式自动结算通道仍读 cardName。
      effect: [{ type: 'playAs', cardName: '杀', asNames: ['杀'] }],
    },
  ],
};

const zhangfei: HeroDefinition = {
  id: 'zhangfei',
  name: '张飞',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'paoxiao',
      name: '咆哮',
      description: '出牌阶段，你可以使用任意数量的杀',
      type: 'locked',
      trigger: 'phaseStart:play',
      modify: { type: 'unlimitedSlash' },
    },
  ],
};

const zhaoyun: HeroDefinition = {
  id: 'zhaoyun',
  name: '赵云',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'longdan',
      name: '龙胆',
      description: '你可以将杀当闪，或闪当杀使用或打出',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'playCard' }],
      // F032 批2(spec 复审补正 a):asNames 双向声明——官方文本「将杀当闪,或闪
      // 当杀使用或打出」双轴,旧 DSL 单向(cardName:'杀')在响应窗授权推导下
      // 「杀当闪」方向(asName:'闪')将查无授权。trigger 保持 phaseStart:play:
      // 它只是声明式结算通道的时机装饰(triggerSkills 门禁下 active 技相位事件
      // 不自动结算),响应窗转化授权推导不读 trigger,故此声明不构成授权门。
      effect: [{ type: 'playAs', cardName: '杀', asNames: ['杀', '闪'] }],
    },
  ],
};

// F051 界限武将批1(2026-12-02):界赵云——BWIKI 一手口径(spec §官方口径):
// 龙胆与标准版逐字同(asNames 双向 DSL 零改动复制),升级全在二技涯角(显式驱动
// 触发技,流离家族形态:type 声明+零 trigger 零 effect,引擎链在 Game.tryYajiao)。
// 界/标准并存入库(F036/F039 名册先例=新增不移除)。
const jiezhaoyun: HeroDefinition = {
  id: 'jiezhaoyun',
  name: '界赵云',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'longdan',
      name: '龙胆',
      description: '你可以将杀当闪，或闪当杀使用或打出',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'playCard' }],
      // F032 批2 asNames 双向声明逐字继承(响应窗授权推导读 asNames,与标准
      // 赵云同判——authorizeTransform/deriveTransformOptions 零改动复用)
      effect: [{ type: 'playAs', cardName: '杀', asNames: ['杀', '闪'] }],
    },
    {
      id: 'yajiao',
      name: '涯角',
      description: '当你于回合外使用或打出手牌时，你可以展示牌堆顶的一张牌并将之交给一名角色，然后若这两张牌类别不同，你弃置一张牌',
      // 显式驱动触发技(F039 流离同款形态):type 声明供选将/registry,引擎链
      // 在 Game.tryYajiao(takeResponseCard 打出面 + askForPeach 手牌使用面双挂点)。
      // 零 trigger 零 effect=自动链/useSkill 通道零误触(F044 门判据下 silent 拒)。
      type: 'active',
    },
  ],
};

// F052 界限武将批2(2026-12-02):界关羽——BWIKI 一手口径(spec §官方口径,修改
// 记录页正式版文本为准):武圣①与标准版逐字同(零改动复制),②新增距离豁免轴
// (「你使用♦️【杀】无距离限制」);义绝批2 落批(F052 OQ 拆批,reviewer 000347 认可)。
// 界/标准并存入库(F036/F039 名册先例=新增不移除)。技能 id 同键先例(jie 版
// longdan 同款):武圣沿用 id 'wusheng',修饰器只在界版——标准关羽武圣零漂移。
const jieguanyu: HeroDefinition = {
  id: 'jieguanyu',
  name: '界关羽',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'wusheng',
      name: '武圣',
      description: '你可以将一张红色牌当杀使用或打出；你使用方片杀无距离限制',
      type: 'active',
      trigger: 'phaseStart:play',
      // F056:zones 装备素材轴与标准武圣同步(①文本逐字同判据;♦装转♦杀 suit 素材
      // 继承 C5 自然吃下方 modify 无距离限制,spec OQ3 记档)
      cost: [{ type: 'playCard', filter: { color: 'red' }, zones: ['hand', 'equip'] }],
      // F032 批2 asNames 单轴声明逐字继承(响应窗授权推导读 asNames,与标准关羽
      // 同判——authorizeTransform/deriveTransformOptions 零改动复用)
      effect: [{ type: 'playAs', cardName: '杀', asNames: ['杀'] }],
      // F052 武圣②加性段:同技承载 modify+effect 并存(首例,类型全 optional/
      // validate 宽松)——getActiveModifiers 只读 modify 字段,type 'active' 不参与
      // 修饰器推导(咆哮同机制新键),花色条件在消费点判(canUseCard 杀分支)。
      // 距离权威单点豁免,仅使用面(②文本「使用」不含打出,响应窗零触碰)。
      modify: { type: 'diamondSlashUnlimitedRange' },
    },
    {
      id: 'yijue',
      name: '义绝',
      description:
        '出牌阶段限一次，你可以弃置一张牌，令一名其他角色展示一张手牌。若此牌为红色，你获得此牌且你可以令其回复1点体力；若此牌为黑色，本回合：其所有非锁定技失效且不能使用或打出手牌、你使用♥️【杀】对其造成的伤害+1',
      type: 'active',
      trigger: 'phaseStart:play',
      limitOncePerTurn: true,
      // OQ5(勘正2):弃置区域含装备区,轴值 'equipment'(discardCards cost L105
      // 实锚;≠playCard cost 的 'equip')。自定义 handler 消费 cardIds 载荷,
      // cost 声明面=DSL 文档+AI canUseSkill 资格判读(双通道统一形态)。
      cost: [{ type: 'discardCards', min: 1, max: 1, zones: ['hand', 'equipment'] }],
    },
  ],
};

// F053 界限武将批3(2026-12-05):界大乔——BWIKI 一手口径(spec §官方口径;reviewer
// 000051 放行,OQ 裁定落面:OQ1 双分支均摸 1/OQ2 素材手牌 only)。国色界版「条件双
// 分支+摸牌交错」非声明式 effect 可表达→自定义 handler(skills/jieguose.ts,fanjian/
// yijue 同款骨架)。界/标准并存入库(名册先例=新增不移除)。国色界版必须新 id
// 'jieguose'(注册覆盖轴:同 id 复用会以 limitOncePerTurn 腐蚀标准大乔无限次——
// 行为超集判据不成立);流离同 id 同 def 覆盖无害(wusheng 逐字同判据)。
const jiedaqiao: HeroDefinition = {
  id: 'jiedaqiao',
  name: '界大乔',
  faction: 'wu',
  maxHp: 3,
  gender: 'female',
  skills: [
    {
      id: 'jieguose',
      name: '国色',
      description:
        '出牌阶段限一次，你可以选择一张♦️牌并选择一名其他角色，若其判定区有【乐不思蜀】，则你弃置此♦️牌并弃置其判定区里的【乐不思蜀】，否则你将此♦️牌当【乐不思蜀】对其使用。若如此做，你摸一张牌。',
      type: 'active',
      trigger: 'phaseStart:play',
      limitOncePerTurn: true,
      // OQ2(000051 裁定):素材=手牌 only(官方「一张牌」缺省手牌,标准 guose 同判;
      // cost 声明面=DSL 文档+AI canUseSkill 资格判读,义绝同款)。
      // 无 effect(B2 显式设计定案):不声明 playAs——声明式直连「♦→乐」对界大乔
      // fail-closed(AC-10 防绕行钉),转化走 handler 内 useCard+asName 权威通道。
      cost: [{ type: 'playCard', filter: { suit: 'diamond' } }],
    },
    {
      // 流离零改动继承:与标准大乔 liuli 逐字同 def(wusheng 同 id 复用判据);
      // 显式驱动在 CardEffectResolver.tryLiuliRedirect(按 heroId 查 def,
      // nit4c 失效门单源谓词在门——F053 AC-6 钉顺带回归面)。
      id: 'liuli',
      name: '流离',
      description: '当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】转移给你攻击范围内的一名其他角色',
      type: 'active',
    },
  ],
};

const zhugeLiang: HeroDefinition = {
  id: 'zhugeliang',
  name: '诸葛亮',
  faction: 'shu',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'guanxing',
      name: '观星',
      description: '回合开始时，你可以观看牌堆顶的X张牌（X为存活角色数且最多为5），将其中任意数量的牌以任意顺序放回牌堆顶，其余以任意顺序放回牌堆底',
      type: 'active',
      trigger: 'roundStart',
      // F001 #9:真实观星落地——结构化 interaction 标记驱动引擎询问窗,
      // 替换旧的 drawCards 占位 stub;引擎权威校验响应划分(F001-guanxing-design.md §2)
      interaction: { type: 'viewTopRearrange' },
    },
    {
      id: 'kongcheng',
      name: '空城',
      description: '锁定技，若你没有手牌，你不能成为杀或决斗的目标',
      type: 'locked',
      modify: { type: 'cannotBeTarget', condition: 'selfHandSize <= 0' },
    },
  ],
};

const huangzhong: HeroDefinition = {
  id: 'huangzhong',
  name: '黄忠',
  faction: 'shu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'liegong',
      name: '烈弓',
      description: '出牌阶段，当你使用杀指定一名目标角色后，你可以根据以下条件判断是否可以强制命中：若你的手牌数不小于该角色的手牌数，该角色不能使用闪',
      type: 'passive',
      trigger: 'cardTargeted',
      filter: { cardName: '杀' },
      modify: { type: 'forceHit', cardName: '杀', condition: 'selfHandSize >= targetHandSize' },
    },
  ],
};

const simayi: HeroDefinition = {
  id: 'simayi',
  name: '司马懿',
  faction: 'wei',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'guicai',
      name: '鬼才',
      description: '当一名角色的判定牌生效前，你可以打出一张手牌代替之',
      type: 'passive',
      trigger: 'judgeBefore',
      cost: [{ type: 'playCard' }],
      effect: [{ type: 'replaceJudgeCard' }],
    },
    {
      id: 'fankui',
      name: '反馈',
      description: '当你受到伤害后，你可以获得伤害来源的一张牌',
      type: 'passive',
      trigger: 'damageAfter',
      // 原错引 gainDamageCard(奸雄的"拿伤害牌")——与反馈"拿来源的牌"语义不符,
      // 且因 DamageInfo 原无 cardId 两技能同时失效;现独立 effect(v1 从来源手牌随机取)
      effect: [{ type: 'gainCardFromSource' }],
    },
  ],
};

const jiesimayi: HeroDefinition = {
  id: 'jiesimayi',
  name: '界司马懿',
  faction: 'wei',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      // F064:界鬼才官方一手(BWIKI 界司马懿页面 2026-12-24 直读+4399 OL/百度百科
      // 双源核对)「当一名角色的判定牌生效前，你可以打出一张牌代替之」——「一张牌」
      // 不限手牌(标准鬼才官方限手牌)→鬼道 zones 轴先例(F026 债3:装备区卸槽+
      // equipLost emit+前置守卫全现成),纯 DSL cost.zones 配置零新窗型零 Game 改动。
      // id=jie 前缀新 id(jieguose 惯例:zones 轴语义与标准不同不与标准 'guicai' 同 id
      // ——替换窗按 hero.skills 扫 replaceJudgeCard effect,同 id 会双触发污染)。
      id: 'jieguicai',
      name: '鬼才',
      description: '当一名角色的判定牌生效前，你可以打出一张牌代替之',
      type: 'passive',
      trigger: 'judgeBefore',
      cost: [{ type: 'playCard', zones: ['hand', 'equip'] }],
      effect: [{ type: 'replaceJudgeCard' }],
    },
    {
      // F064:界反馈官方一手同上「当你受到1点伤害后，你可以获得伤害来源的一张牌」
      // ——受每 1 点伤害各自可发动(对照标准反馈按伤害事件单发)→ per-point 循环
      // 非 DSL effect 可表达(刚烈先例 DSL 无循环分支)→handler 注册(skills/
      // jiesimayi.ts,界奸雄 damageAfter 标准被动路由同构);区选协议+前后门组全复用
      // Game.askZoneCardGain 单点(F059 收官面,零新窗型)。'jiefankui' 新 id 防
      // handler 注册表污染标准 'fankui' DSL 路径。
      id: 'jiefankui',
      name: '反馈',
      description: '当你受到1点伤害后，你可以获得伤害来源的一张牌',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [], // handler 注册(skills/jiesimayi.ts)
    },
  ],
};

const xiahoudun: HeroDefinition = {
  id: 'xiahoudun',
  name: '夏侯惇',
  faction: 'wei',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'ganglie',
      name: '刚烈',
      description: '当你受到伤害后，你可以判定：若结果不为红桃，伤害来源选择弃置两张手牌或受到1点伤害',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [
        {
          type: 'judge',
          // V2-H:官方口径=非红桃才生效(excludeSuit;原 then.suit:'heart' 反置)+
          // 反噬指向伤害来源(targetFrom;原 targetId 解析恒落持有者自己=自伤死循环)。
          // "弃2牌或受伤"二选一仍简化为固定受伤(DSL 无 choose 分支,随 DSL 演进收口)。
          then: { excludeSuit: 'heart', effect: { type: 'damage', value: 1, element: 'normal', targetFrom: 'damageSource' } },
        },
      ],
    },
  ],
};

const guojia: HeroDefinition = {
  id: 'guojia',
  name: '郭嘉',
  faction: 'wei',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'tiandu',
      name: '天妒',
      description: '当你的判定牌生效后，你可以获得之',
      type: 'passive',
      trigger: 'judgeAfter',
      // V2-G:补 effect——原 DSL 无 effect 且 judgeAfter 无监听,双重死零可达(V2-J)。
      // performJudge 统一入口后 judgeAfter 进 triggerSkills,经 gainJudgeCard 同步获得判定牌。
      effect: [{ type: 'gainJudgeCard' }],
    },
    {
      id: 'yiji',
      name: '遗计',
      description: '当你受到1点伤害后，你可以摸两张牌，然后交给任意角色',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [{ type: 'drawCards', count: 2 }],
    },
  ],
};

const zhouyu: HeroDefinition = {
  id: 'zhouyu',
  name: '周瑜',
  faction: 'wu',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'yingzi',
      name: '英姿',
      description: '摸牌阶段，你可以额外摸一张牌',
      type: 'locked',
      trigger: 'phaseStart:draw',
      effect: [{ type: 'drawCards', count: 1 }],
    },
    {
      id: 'fanjian',
      name: '反间',
      description: '出牌阶段限一次，你可以令一名其他角色选择一种花色，然后该角色获得你的一张手牌并展示之，若此牌的花色与其所选的花色不同，则你对其造成1点伤害',
      type: 'active',
      trigger: 'phaseStart:play',
      // F021:limitOncePerTurn 通用轴声明(resolve 入口统一门+成功路径自动占用)
      limitOncePerTurn: true,
      cost: [{ type: 'chooseTarget', count: 1 }],
    },
  ],
};

const lusu: HeroDefinition = {
  id: 'lusu',
  name: '鲁肃',
  faction: 'wu',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'haoshi',
      name: '好施',
      description: '摸牌阶段，你可以额外摸两张牌，然后若你的手牌数大于5，将一半的手牌交给手牌最少的角色',
      type: 'active',
      trigger: 'phaseStart:draw',
      effect: [{ type: 'drawCards', count: 2 }],
    },
    {
      id: 'dimeng',
      name: '缔盟',
      description: '出牌阶段限一次，你可以选择两名其他角色并弃置X张牌（X为这两名角色手牌数的差），然后令这两名角色交换手牌',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'chooseTarget', count: 2 }],
    },
  ],
};

const ganning: HeroDefinition = {
  id: 'ganning',
  name: '甘宁',
  faction: 'wu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'qixi',
      name: '奇袭',
      description: '你可以将一张黑色牌当过河拆桥使用',
      type: 'active',
      trigger: 'phaseStart:play',
      // F055(000244-①):zones 装备素材轴——官方「黑色牌」无区域限定(BWIKI 奇袭页
      // 一手 2026-12-09;合法性=operator 000244 定案+急救/解围同族先例,spec §一)。
      // 缺省 hand 的武圣/龙胆零迁移(authorizeTransform zones 缺省 ['hand'] 不变)。
      cost: [{ type: 'playCard', filter: { color: 'black' }, zones: ['hand', 'equip'] }],
      // F032 批3(spec scope cleanup):asNames 形态统一(武圣/急救同族先例)——
      // 官方「当过河拆桥使用」纯使用轴,主动出牌授权(prepareAsPlay 技能分支)
      // 与下发面(deriveHeroTransformAxes)读 asNames;cardName 保留=声明式通道
      // 旧形态回退兼容(authorizeTransform 双读)。
      effect: [{ type: 'playAs', cardName: '过河拆桥', asNames: ['过河拆桥'] }],
    },
  ],
};

// F054 界甘宁(界限武将批4):奇袭界版与标准版逐字同(BWIKI 双页交叉+reviewer 复采,
// 2026-12-05/06)→同 id `qixi` 同 def 零改动继承(F053 流离判据:注册覆盖=逐字同 def
// 无害;F053 反例警示仅约束「界版带新 limit 轴」情形,奇袭不涉)。
// 奋威=限定技+锦囊逐目标子集无效化新轴(现有无懈管线整卡布尔语义,CardEffectResolver
// resolve 锦囊位 doFenweiWindow 显式驱动)——spec: docs/features/F054-jie-ganning-fenwei.md
const jieganning: HeroDefinition = {
  id: 'jieganning',
  name: '界甘宁',
  faction: 'wu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      // 奇袭同 id 同 def(与标准甘宁逐字段深等,f054 AC-2 钉)——F032 asNames 统一形态
      id: 'qixi',
      name: '奇袭',
      description: '你可以将一张黑色牌当过河拆桥使用',
      type: 'active',
      trigger: 'phaseStart:play',
      // F055:zones 装备素材轴与标准甘宁同步(F054 AC-2 深等钉——两 def 逐字段同)
      cost: [{ type: 'playCard', filter: { color: 'black' }, zones: ['hand', 'equip'] }],
      effect: [{ type: 'playAs', cardName: '过河拆桥', asNames: ['过河拆桥'] }],
    },
    {
      // 奋威(涅槃三件套:passive+伪 trigger+limitOncePerGame):
      // 伪 trigger 'fenweiExplicitGate' 无 TimingEvent 同名(B4 勘正:v1 草名
      // 'trickTargeted' 与真实事件 cardTargeted 仅一词之差,passive 型会被自动链按名
      // 放行——f054 AC-7 自动链零触发钉守护);真实执行收口 CardEffectResolver.resolve
      // 锦囊位显式驱动窗 doFenweiWindow(OQ1 裁定:无懈窗先、奋威窗后,未抵消才开窗,
      // 前置债=F050 v3 逐目标无懈落地时翻官方序)。
      id: 'fenwei',
      name: '奋威',
      description: '限定技，当一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效',
      type: 'passive',
      trigger: 'fenweiExplicitGate',
      limitOncePerGame: true,
    },
  ],
};

const lvbu: HeroDefinition = {
  id: 'lvbu',
  name: '吕布',
  faction: 'qun',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'wushuang',
      name: '无双',
      description: '锁定技，你使用杀需要目标使用两张闪才能抵消；你使用决斗需要目标每次打出两张杀',
      type: 'locked',
      trigger: 'cardTargeted',
      filter: { cardName: '杀' },
      modify: { type: 'requireMultipleDodge', cardName: '杀' },
    },
  ],
};

const diaochan: HeroDefinition = {
  id: 'diaochan',
  name: '貂蝉',
  faction: 'qun',
  maxHp: 3,
  gender: 'female',
  skills: [
    {
      id: 'lijian',
      name: '离间',
      description: '出牌阶段限一次，你可以弃置一张牌并选择两名其他男性角色，然后令其中一名男性角色视为对另一名男性角色使用一张【决斗】',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'discardCards', min: 1, max: 1 }, { type: 'chooseTarget', count: 2, filter: { gender: 'male' } }],
    },
    {
      id: 'biyue',
      name: '闭月',
      description: '结束阶段开始时，你可以摸一张牌',
      type: 'passive',
      trigger: 'phaseStart:end',
      effect: [{ type: 'drawCards', count: 1 }],
    },
  ],
};

// F021 武将扩展第一批(吴势力三连)——选将原则见
// docs/features/F021-hero-expansion-batch1.md:零/最小引擎增量优先
const huanggai: HeroDefinition = {
  id: 'huanggai',
  name: '黄盖',
  faction: 'wu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'kuru',
      name: '苦肉',
      // 官方标准版口径(F021 review 002047 退回 P1-1:立项未做官方双源核实,
      // 旧「弃1牌+失1血」零收益废技,spec+实现一致地错——失血换摸牌才是本技)
      description: '出牌阶段限一次，你可以失去1点体力，然后摸两张牌',
      type: 'active',
      trigger: 'phaseStart:play',
      // F021:limitOncePerTurn 通用轴声明(离间/缔盟 handler 自查同键的声明式收口)
      limitOncePerTurn: true,
      // 「失去1点体力」以无来源伤害建模(V2-H),targetFrom:'self'(F018 轴)
      // 恒指发动者本人——1血苦肉走既有濒死链;无弃牌 cost
      effect: [
        { type: 'damage', value: 1, targetFrom: 'self' },
        { type: 'drawCards', count: 2 },
      ],
    },
  ],
};

const sunshangxiang: HeroDefinition = {
  id: 'sunshangxiang',
  name: '孙尚香',
  faction: 'wu',
  maxHp: 3,
  gender: 'female',
  skills: [
    {
      id: 'jieyin',
      name: '结姻',
      description: '出牌阶段限一次，你可以弃置两张手牌，选择一名已受伤的男性角色，你与其各回复1点体力',
      type: 'active',
      trigger: 'phaseStart:play',
      limitOncePerTurn: true,
      cost: [{ type: 'discardCards', min: 2, max: 2 }],
      // filter 双轴:gender(离间先例)+injured(青囊 allowSelf 受伤门同源);
      // 官方「一名男性角色」不含自己——allowSelf 缺省排除同款
      effect: [
        { type: 'chooseTarget', count: 1, filter: { gender: 'male', injured: true } },
        { type: 'heal', value: 1 },
        { type: 'heal', value: 1, targetFrom: 'self' },
      ],
    },
    // F026 债3:枭姬落地(装备失去事件面 equipLost)。官方口径(sanguosha.cn
    // hero-detail-25 亲读):「当你失去装备区里的一张牌时，你可以摸两张牌」。
    // v1「可以」自动必发(闭月家族先例留痕);官网玩法提示「主动替换装备…枭姬
    // 摸牌爆发」=替换触发实锤。持有者过滤在 canTrigger equipLost 分族
    // (damageAfter/judgeAfter 同构),触发面=f026-xiaoji.test.ts 分立路径钉。
    {
      id: 'xiaoji',
      name: '枭姬',
      description: '当你失去装备区里的一张牌时，你可以摸两张牌',
      type: 'passive',
      trigger: 'equipLost',
      effect: [{ type: 'drawCards', count: 2 }],
    },
  ],
};

// F026 批2:庞统(凤雏)——官方口径 sanguosha.cn hero-detail-36 一手亲读
// (reviewer 独立复核全中,spec claim ledger 在案)。3 血/蜀/男(reviewer note#1:
// 官网页未明示血量,标准口径 3 勾玉,AC 钉死)。
const pangtong: HeroDefinition = {
  id: 'pangtong',
  name: '庞统',
  faction: 'shu',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'lianhuan',
      name: '连环',
      description: '你可以将一张梅花手牌当【铁索连环】使用，或重铸一张梅花手牌',
      type: 'active',
      trigger: 'phaseStart:play',
      // cost 声明面(权威校验在 lianhuan.ts handler 同轴:恰一张梅花**手牌**);
      // 双模 client 按是否选目标分诊(skillTargeting lianhuan spec 同义):
      // 无目标=重铸(弃1梅花摸1),1-2 目标=转化当铁索连环
      cost: [{ type: 'discard', filter: { suit: 'club' }, min: 1, max: 1 }],
    },
    {
      id: 'nirvana',
      name: '涅槃',
      description:
        '限定技，当你处于濒死状态时，你可以弃置你的区域里的所有牌，然后复原你的武将牌，摸三张牌，将体力回复至3点',
      type: 'passive',
      // trigger 'enterDying' 无对应 TimingEvent(不进 EventBus 自动结算链)——
      // 真实执行收口 Game.askForPeach 濒死本人窗(OQ① 合并窗:自救桃/酒/涅槃并存);
      // 「复原武将牌」子句 v1 无翻面态条件空转(spec 显式声明非缩水,债2 落地后激活)
      trigger: 'enterDying',
      limitOncePerGame: true,
    },
  ],
};

const lvmeng: HeroDefinition = {
  id: 'lvmeng',
  name: '吕蒙',
  faction: 'wu',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'keji',
      name: '克己',
      description: '锁定技，若你未在出牌阶段内使用或打出过杀，你的弃牌阶段跳过',
      type: 'locked',
      // 运行时判定收口 Game.getDiscardRequirement(单一真相源,弃牌窗/结算同源);
      // 使用记录=slashUsedThisTurn(使用)+slashPlayedThisTurn(打出,F021 新增轴)
      trigger: 'phaseStart:play',
      modify: { type: 'skipDiscardIfNoSlash' },
    },
  ],
};

// F027:荀彧(魏/3血/男)——驱虎(限一次拼点)+节命(受伤令一名角色摸至X张)。
// 双官方源一手亲读(sanguosha.cn hero-detail-35 + x.sanguosha.com hero/36,
// reviewer 独立复核全中);执行面在 skills/xunyu.ts(Game.pindian 债5 机制单点)。
const xunyu: HeroDefinition = {
  id: 'xunyu',
  name: '荀彧',
  faction: 'wei',
  maxHp: 3,
  gender: 'male',
  skills: [
    {
      id: 'quihu',
      name: '驱虎',
      description: '出牌阶段限一次，你可以与一名体力值大于你的角色拼点。若你赢，该角色对其攻击范围内你选择的一名角色造成1点伤害；若你没赢，该角色对你造成1点伤害',
      type: 'active',
      trigger: 'phaseStart:play',
      // F021 限一次声明式轴(resolve 入口门+成功收口,handler 零手动标记);
      // 无 cost——拼点牌在效果面 Game.pindian 串行双选窗权威选出
      limitOncePerTurn: true,
      effect: [],
    },
    {
      id: 'jieming',
      name: '节命',
      description: '当你受到1点伤害后，你可以令一名角色将手牌摸至X张（X为其体力上限且最多为5）',
      type: 'passive',
      trigger: 'damageAfter',
      // 「每当」逐点(v1 裁定 1):N 点伤害=N 次窗;自动必发+目标=手牌最少存活角色
      // (官网玩法提示②「节命牌少的队友扩大收益」);执行面=自定义 handler
      // (动态 drawTo 补齐+目标策略,声明式 drawCards 恒值轴不可表达)
      effect: [],
    },
  ],
};

// F036 批4b:颜良文丑(群/4血/男)——双雄。官方口径 sanguosha.cn hero-detail-40 +
// BWIKI 双雄技能页双源亲读(spec claim ledger,reviewer 复核全中);现行经典版=判定+
// 异色当决斗,零拼点零翻面组件(呈报认知纠正在案)。执行面三件:①装配头部确认窗
// (Game.beginPlayerTurn 观星位之后 optionalConfirm 分诊,观星同位单点显式);
// ②performJudge 判定获牌(gainTo 改道单点,官方「你获得生效后的判定牌」);
// ③authorizeTransform 动态当决斗授权(extraState 登记读点——静态 playAs DSL 不可
// 表达「与判定结果颜色不同」动态条件,spec 设计注②授权单点纪律)。
// 「你可以」玩家可选窗(F034 纪律):AI 三 provider 对 optionalConfirm 窗一律不发动
// (AC-5 一致性钉)。「一张」=持续授权(留观③裁定翻转:登记本回合不清零,出牌后
// 不清零,自然上限=异色手牌数;nextTurn 边界清零)。
const yanliangwenchou: HeroDefinition = {
  id: 'yanliangwenchou',
  name: '颜良文丑',
  faction: 'qun',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'shuangxiong',
      name: '双雄',
      description: '摸牌阶段，你可以改为进行一次判定，你获得生效后的判定牌，然后本回合你可以将与判定结果颜色不同的一张手牌当【决斗】使用',
      type: 'active',
      // trigger 仅声明装饰(active 技不进 triggerSkills 自动链,phaseStart 双门禁
      // 跳过;观星 active+interaction 同构先例)——真实执行收口装配头部确认窗
      trigger: 'phaseStart:draw',
      // F036 批4b:optionalConfirm 交互标记——摸牌阶段「你可以改为」的玩家可选
      // 决策点声明面(观星 viewTopRearrange 同位再抽象)。effect 无 playAs 声明=
      // 静态转化轴不下发(deriveHeroTransformAxes 空,spec 批4b#6:动态轴走
      // extraState 登记授权,批注高亮动态下行面留观另立)
      interaction: { type: 'optionalConfirm' },
      effect: [],
    },
  ],
};

// F039 批5a-1:曹仁(界限突破)——operator 000475 一手贴文定案(spec 官方口径定案#1,
// 与摘要级佐证逐字吻合)。据守无 interaction 字段:全池「装配头部单分诊」护栏共存面
// (双雄 findInteractionSkill 不得误分诊)——结束阶段窗走 endDiscardPhase 显式驱动
// (Game.doJushouWindow),非装配头部交互技;无 trigger:出牌阶段误点 useSkill 经
// canTrigger(!def.trigger)=false 安全拒绝。解围 5a-2 随批追加。
const caoren: HeroDefinition = {
  id: 'caoren',
  name: '曹仁',
  faction: 'wei',
  maxHp: 4,
  gender: 'male',
  skills: [
    {
      id: 'jushou',
      name: '据守',
      description: '结束阶段，你可以翻面并摸四张牌，然后弃置一张手牌，若为装备牌，你改为使用之。',
      type: 'active',
      effect: [],
    },
    {
      id: 'jiewei',
      name: '解围',
      description: '你可以将装备区里的牌当【无懈可击】使用。当你从背面翻至正面时，你可以弃置一张牌，然后移动场上一张牌。',
      type: 'passive',
      // 转化轴声明(5a-2):装备区任意牌当【无懈可击】——playAs+cost zones:['equip']
      // 双声明=deriveTransformOptions 自动获得无懈窗素材选项(filter 驱动,Game R2
      // 「当无懈」通道注释兑现)+authorizeTransform zones 精确轴授权(materialZone
      // 位置声明判)。移动场上牌(5a-3)非 DSL 可表达,handler 随批另行落地。
      effect: [{ type: 'playAs', asNames: ['无懈可击'] }],
      cost: [{ type: 'playCard', zones: ['equip'] }],
    },
  ],
};

// F039 批5b(2026-09-18):大乔——国色(转化轴复用:方片牌当乐不思蜀)。
// operator 000475 一手贴文定案=方片牌(压过立项摘要级「红色牌」候选,双源 gate 版本分叉预警命中实证)。
// 奇袭同构 active transform(F032 批3 形态):授权(authorizeTransform suit 精确轴)/
// 下发(deriveTransformOptions)/声明通道(deriveSkillTransformAxes)三处同源;
// suit 单花色轴为 color 红/黑二值轴不可表达面的补全。
const daqiao: HeroDefinition = {
  id: 'daqiao',
  name: '大乔',
  faction: 'wu',
  maxHp: 3,
  gender: 'female',
  skills: [
    {
      id: 'guose',
      name: '国色',
      description: '你可以将一张方片牌当【乐不思蜀】使用',
      type: 'active',
      trigger: 'phaseStart:play',
      // F056(官方同族普查批):zones 装备素材轴——百度百科 FAQ 明示「大乔可以将
      // 自己面前的方片装备牌当【乐不思蜀】使用」+官网文本「一张方片牌」无区域限定
      //(spec §二;界国色不动=operator 000051 裁定 hand-only,见 F056 OQ1)
      cost: [{ type: 'playCard', filter: { suit: 'diamond' }, zones: ['hand', 'equip'] }],
      effect: [{ type: 'playAs', cardName: '乐不思蜀', asNames: ['乐不思蜀'] }],
    },
    {
      // F039 批5b-2:流离——据守同形态(type active+零 trigger/零 effect/零 interaction):
      // 杀单目标结算头部显式驱动(CardEffectResolver.tryLiuliRedirect),无 interaction=
      // 全池装配头部单分诊护栏共存面,误点 useSkill 经 canTrigger(!def.trigger) 安全拒。
      id: 'liuli',
      name: '流离',
      description: '当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】转移给你攻击范围内的一名其他角色',
      type: 'active',
    },
  ],
};

// F039 批5c(2026-09-21):曹丕——operator 000475 一手贴文(定案#4 scope 扩=放逐+行殇+颂威)。
// 三技驱动面三分(spec 定案#6/#7/#8):放逐=damageAfter 标准被动路由(handler 注册,节命同构);
// 行殇=killPlayer 显式拦截(dieAfter 后清牌前,零 trigger=误点 useSkill canTrigger 安全拒,
// dieAfter 不在 triggerSkills 挂载清单=零双发面);颂威=zhu 技 triggerSkills 跳过(:1931)
// →performJudge 显式驱动(零 trigger 同理),主公技身份门 v1 不做(池现状,OQ5)。
const caopi: HeroDefinition = {
  id: 'caopi',
  name: '曹丕',
  faction: 'wei',
  maxHp: 3,
  gender: 'male',
  isLord: true,
  skills: [
    {
      id: 'fangzhu',
      name: '放逐',
      description: '当你受到伤害后，你可以令一名其他角色翻面，并令其摸X张牌（X为你已损失体力值）。',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [], // handler 注册(skills/caopi.ts,节命同构)
    },
    {
      // 行殇:零 trigger/零 effect/零 interaction——killPlayer 同步拦截窗(Game.doXingshangWindow)
      id: 'xingshang',
      name: '行殇',
      description: '当其他角色死亡时，你可以获得其所有牌。',
      type: 'passive',
    },
    {
      // 颂威:零 trigger/零 effect/零 interaction——performJudge 显式驱动(Game.doSongweiWindow),
      // 决策权=判定者(其可令你摸一张牌),optionalConfirm 问判定者窗
      id: 'songwei',
      name: '颂威',
      description: '主公技，当其他魏势力角色的黑色判定牌生效后，其可以令你摸一张牌。',
      type: 'zhu',
    },
  ],
};

export const STANDARD_HEROES: HeroDefinition[] = [
  liubei,
  caocao,
  jiecaocao,
  sunquan,
  zhangjiao,
  huatuo,
  guanyu,
  zhangfei,
  zhaoyun,
  jiezhaoyun,
  jieguanyu,
  jiedaqiao,
  zhugeLiang,
  huangzhong,
  simayi,
  jiesimayi,
  xiahoudun,
  guojia,
  zhouyu,
  lusu,
  ganning,
  jieganning,
  lvbu,
  diaochan,
  huanggai,
  sunshangxiang,
  pangtong,
  lvmeng,
  xunyu,
  yanliangwenchou,
  caoren,
  daqiao,
  caopi,
];

export function getHeroById(id: string): HeroDefinition | undefined {
  return STANDARD_HEROES.find((h) => h.id === id);
}

/** F032 批3:出牌阶段转化 affordance 静态轴(client HeroInfo 下发面;授权面仍引擎唯一权威) */
export interface TransformAxis {
  /** 转化目标牌名(如'杀'/'闪'/'过河拆桥') */
  asName: string;
  /** 素材名轴(逆名轴 axes−asName,非空时素材牌名必须命中——批2a 同源哲学) */
  materialNames?: string[];
  /** 素材颜色约束(cost.filter 真源,如武圣 red/奇袭 black) */
  color?: string;
  /** F039 批5b:素材花色约束(cost.filter.suit 真源,如国色 diamond)——零污染缺省不挂 */
  suit?: string;
  /** F055:素材区轴(cost.zones 真源,如奇袭 ['hand','equip'])——仅含 'equip' 时下发
   *  (零污染:缺省 hand 技不挂字段,client 缺字段=hand-only 同判,批4-UI TransformOption
   *  .zones 同款纪律);本字段收编 F032 批3 送审边界申报「zones 装备素材轴不在静态摘要内」 */
  zones?: string[];
  /** 回合外限定技标记(急救「你的回合外」)——client 据回合语境过滤 affordance */
  outOfTurn?: boolean;
}

/**
 * F032 批3:单技能转化轴静态推导(HeroInfo skills[].transformAxes 下行单源)。
 * 与 Game.deriveTransformOptions(响应窗)/authorizeTransform(授权单点)同判同源:
 * asNames 轴全集(缺省回退 cardName)× 逆名轴 materialNames × cost 颜色轴 ×
 * outOfTurn 标记。纯函数无玩家/回合上下文——zones 装备素材轴(子块B)与 registry
 * 自定义武将不在静态摘要内(送审边界申报)。
 */
export function deriveSkillTransformAxes(skill: SkillDefinition): TransformAxis[] {
  const axes: TransformAxis[] = [];
  const seen = new Set<string>();
  for (const effect of skill.effect ?? []) {
    const record = effect as Record<string, unknown>;
    if (record.type !== 'playAs') continue;
    const skillAxes =
      (record.asNames as string[] | undefined) ?? (record.cardName ? [record.cardName as string] : []);
    const cost = skill.cost?.find((c) => (c as Record<string, unknown>).type === 'playCard') as
      | Record<string, unknown>
      | undefined;
    const color = (cost?.filter as Record<string, unknown> | undefined)?.color as string | undefined;
    const suit = (cost?.filter as Record<string, unknown> | undefined)?.suit as string | undefined;
    // F055:素材区轴(cost.zones 真源)——仅含 'equip' 时随轴下发(零污染缺省不挂)
    const zones = cost?.zones as string[] | undefined;
    for (const asName of skillAxes) {
      const key = `${skill.id}:${asName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const materialNames = skillAxes.filter((a) => a !== asName);
      axes.push({
        asName,
        ...(materialNames.length > 0 ? { materialNames } : {}),
        ...(color ? { color } : {}),
        ...(suit ? { suit } : {}), // F039 批5b:花色轴随轴下发(零污染,缺省不挂)
        ...(zones?.includes('equip') ? { zones } : {}), // F055:素材区轴(零污染缺省不挂)
        ...(skill.filter?.outOfTurn === true ? { outOfTurn: true } : {}),
      });
    }
  }
  return axes;
}

/**
 * F032 批3:武将转化轴静态推导(hero 级聚合,引擎测试/调试面)。
 */
export function deriveHeroTransformAxes(heroId: string): TransformAxis[] {
  const hero = getHeroById(heroId);
  if (!hero) return [];
  return hero.skills.flatMap((s) => deriveSkillTransformAxes(s));
}
