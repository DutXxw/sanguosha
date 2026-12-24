import type { Identity, Phase, SkillDefinition, GamePrompt, TransformOption } from '@sanguosha/shared';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import { EventBus } from '../events/EventBus.js';
import { PhaseMachine } from '../core/PhaseMachine.js';
import { CardPile } from '../core/CardPile.js';
import { CardEffectResolver } from '../effects/CardEffectResolver.js';
import type { UseAsOptions } from '../effects/CardEffectResolver.js';
import { deriveFenweiDesignatedTargets } from '../effects/CardEffectResolver.js';
import { ResponseManager, AutoResponseProvider } from '../effects/ResponseManager.js';
import type { ResponseProvider } from '../effects/ResponseManager.js';
import { registerLijianHandler } from '../skills/lijian.js';
import { registerDimengHandler } from '../skills/dimeng.js';
import { registerFanjianHandler } from '../skills/fanjian.js';
import { registerLianhuanHandler, nirvanaAvailable, NIRVANA_SKILL_ID } from '../skills/lianhuan.js';
import { registerXunyuHandlers } from '../skills/xunyu.js';
import { registerCaopiHandlers } from '../skills/caopi.js';
import { registerJiecaocaoHandlers } from '../skills/jiecaocao.js';
import { registerJiesimayiHandlers } from '../skills/jiesimayi.js';
import { registerJieguoseHandler } from '../skills/jieguose.js';
import {
  registerYijueHandler,
  isYijueHandLocked,
  isSkillInvalidated,
  yijueSkillDisabledKey,
  yijueHandLockedKey,
  YIJUE_BONUS_PAIRS_KEY,
} from '../skills/yijue.js';
import { ONCE_PER_TURN_KEY, markOncePerGame, isOncePerGameUsed } from '../skills/SkillResolver.js';
import { SkillResolver } from '../skills/SkillResolver.js';
import { STANDARD_HEROES, getHeroById } from '../heroes/standardHeroes.js';
import { heroDisplayNameOf } from './heroDisplayName.js';
import type { Card, Player, GameState, DamageInfo, HealInfo, PerformJudgeResult, PlayerConfig } from '../core/types.js';
import { createStandardDeck, getCardTemplateByName } from '../cards/standardDeck.js';
import type { HeroRegistry } from '../heroes/HeroRegistry.js';

const IDENTITY_5: Identity[] = ['lord', 'loyalist', 'rebel', 'rebel', 'spy'];
const IDENTITY_8: Identity[] = ['lord', 'loyalist', 'loyalist', 'rebel', 'rebel', 'rebel', 'rebel', 'spy'];
const IDENTITY_1V1: Identity[] = ['lord', 'rebel'];

/** F054 奋威技 id(doFenweiWindow/doFenwei 资格面+消耗键共用;lianhuan NIRVANA_SKILL_ID 同款惯例) */
const FENWEI_SKILL_ID = 'fenwei';

/**
 * V2-F:cardFilter.types 语义 token → 应答牌名。响应询问的 filter 用语义 token
 * ('dodge'/'slash'/'peach'/'nullify')而非 CardType,校验时映射回牌名比对。
 */
const RESPONSE_TOKEN_TO_NAME: Record<string, string> = {
  dodge: '闪',
  slash: '杀',
  peach: '桃',
  nullify: '无懈可击',
};

/**
 * V2-F:应答牌与询问过滤匹配判定。types 为空 = 不设限(防御性);
 * 'all' token 放行任意牌;其余 token 按名映射或 CardType 直等;suits 约束存在时一并校验。
 */
function cardMatchesResponseFilter(card: Card, filter: { types?: string[]; suits?: string[] } | undefined): boolean {
  const types = filter?.types ?? [];
  // V2-F 残留收口:types 为空不再 early return——suits-only 约束仍须校验(与 'all' 分支对齐)
  if (types.length === 0) return !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  if (types.includes('all')) return !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  const typeOk = types.some((t) => card.name === RESPONSE_TOKEN_TO_NAME[t] || card.type === t);
  const suitOk = !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  return typeOk && suitOk;
}

export type GameStatus = 'waiting' | 'running' | 'paused' | 'finished';

interface GameConfig {
  players: PlayerConfig[];
  /** F008:'kof'=F007 三武将轮换独立命名;'1v1' 回归单武将对决(两者共用 1v1 身份表) */
  mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';
  shuffleIdentities?: boolean;
  heroRegistry?: import('../heroes/HeroRegistry.js').HeroRegistry;
}

export class Game {
  private eventBus: EventBus;
  private phaseMachine: PhaseMachine;
  private cardPile: CardPile;
  private cardEffectResolver: CardEffectResolver;
  private responseManager: ResponseManager;
  private skillResolver: SkillResolver;
  private players: Player[];
  private currentTurnIndex = 0;
  private roundNumber = 1;
  private status: GameStatus = 'waiting';
  private winner: Identity | null = null;
  private extraState: Record<string, unknown> = {};
  private heroRegistry?: HeroRegistry;
  /** 奸雄类"待获得伤害牌"登记:cardId → claimantId(见 claimDamageCard/discardToPile) */
  private damageCardClaims = new Map<string, string>();
  private mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';

  /** F042 批1:mode 只读面——SkillResolver.canTrigger 身份门谓词(game 第4参)消费,
   * 替代既往 game 实例在 resolver 侧不可达只能逐点内联的困局 */
  getMode(): 'identity-5' | 'identity-8' | '1v1' | 'kof' {
    return this.mode;
  }
  // F007 轮换制:己方回合阵亡换将后的回合终止信号(官方三-4 后半)。延迟信号而非就地
  // nextTurn——死亡可能发生在异步链中(闪电判定环/刚烈反噬/决斗),就地换回合会在链中途
  // 重置相位机。消费点:finishTurnSetup(判定环真流)、nextTurn(防跨回合泄漏);
  // 出牌阶段面由驱动层(server GameRoom 批 2 / offline AI 批 3)经 isTurnTerminationPending 消费。
  private pendingTurnTermination = false;
  // F007 平衡条款:先手(座位序第 1 位)首个回合摸牌-1(官方三-2)。beginPlayerTurn 自增,
  // 值 1 = 开局首个回合装配。
  private turnsBegun = 0;
  // V2-G:异步技能链跟踪。DSL judge 效果(刚烈/雷击)经 performJudge 走异步替换询问窗,
  // 而 EventBus 监听是同步上下文——链以 fire-and-forget 启动、tracked 进此队列,
  // 由 damage()/useCard() 终点 drain,保证 await 调用方观察到链式副作用全部落定(测试确定性)。
  // N-F058-R2(R2a/R2b trace 修订):splice 队列语义原样保留——splice 不只防双消费,
  // 还是链内 drain(damage() L1826)「不自见执行中自身链」的机制(settled 制实测 L1/R2a
  // /R2b 自等死锁 timeout)。并发盲区改由 liveChains 观察账本补:链登记时同步入账本,
  // 落定(settled 标记)才出账——链外评估点(drainAllChainsSettled)借它等到被并发
  // drain 实例 splice 走的在途链落定,守卫不再读中途态。
  private pendingSkillChains: Promise<unknown>[] = [];
  private liveChains: { promise: Promise<unknown>; settled: boolean }[] = [];

  constructor(config: GameConfig, heroRegistry?: HeroRegistry) {
    this.heroRegistry = heroRegistry;
    this.mode = config.mode;
    this.eventBus = new EventBus();
    // F031:相位事件主语注入——phaseStart/phaseEnd 载荷带当前回合玩家 id,
    // 客户端阶段行武将名化(resolvePlayerLabel)的数据源;emit 时求值跨回合跟随。
    this.phaseMachine = new PhaseMachine(this.eventBus, () => this.getCurrentPlayer()?.id);
    this.cardPile = new CardPile(createStandardDeck());
    this.responseManager = new ResponseManager(new AutoResponseProvider());
    this.cardEffectResolver = new CardEffectResolver(this, this.responseManager);
    this.skillResolver = new SkillResolver();

    for (const hero of STANDARD_HEROES) {
      for (const skill of hero.skills) {
        this.skillResolver.register(skill);
      }
    }

    if (heroRegistry) {
      for (const hero of heroRegistry.getAll()) {
        for (const skill of hero.skills) {
          this.skillResolver.register(skill);
        }
      }
    }

    // 甲·离间:声明式 def 无法表达"强制视为使用"(applyCost.chooseTarget 只验候选
    // 不收集目标)——自定义 handler 统一在构造器注册(自定义武将同名技能同样收编)
    registerLijianHandler(this.skillResolver);

    // 乙·缔盟:动态成本 X=两名目标手牌数之差,声明式 cost DSL 无此表达——同上注册
    registerDimengHandler(this.skillResolver);

    // 反间:「选花色×获牌×异色致伤」交错交互流非声明式 effect 可表达——同上注册
    registerFanjianHandler(this.skillResolver);

    // F026 批2:连环双模(重铸/转化)——转化须过 CardEffectResolver 真结算链
    // (无懈窗/横置/入堆继承),声明式 playAs 通道为通知面不落效果,自定义注册
    registerLianhuanHandler(this.skillResolver);
    registerXunyuHandlers(this.skillResolver);

    // F039 批5c:曹丕放逐——damageAfter 标准被动路由(节命同构,handler 注册面)
    registerCaopiHandlers(this.skillResolver);
    registerJiecaocaoHandlers(this.skillResolver);
    // F064:界司马懿界反馈——damageAfter 标准被动路由(界奸雄同构,handler 注册面;
    // per-point 循环复用 askZoneCardGain 单点,零新窗型)
    registerJiesimayiHandlers(this.skillResolver);

    // F052 批2:义绝——「弃置→展示→红/黑双分支」交错交互流非声明式 effect 可表达
    // (fanjian 同款骨架注册;黑牌三态消费点见 canTrigger/useCard/takeResponseCard/
    // askForPeach/resolveSlashSingleTarget 五处钩注)
    registerYijueHandler(this.skillResolver);
    // F053 国色界版(界大乔):条件双分支 handler(fanjian/yijue 同款骨架注册;
    // 转化走 useCard+asName 权威通道,双弃走 discardCards 三区单点)
    registerJieguoseHandler(this.skillResolver);

    this.eventBus.on('damageAfter', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('cardResolved', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('healAfter', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('judgeBefore', (event) => {
      this.triggerSkills(event);
    });
    // V2-G:judgeAfter 进 triggerSkills(天妒可达的前提)——canTrigger 侧按 owner 过滤,
    // 仅判定者本人技能可触发(V2-H holder 过滤模式同源)。
    this.eventBus.on('judgeAfter', (event) => {
      this.triggerSkills(event);
    });
    // 2026-09-05 闭月批:phaseStart/phaseEnd 挂载——phase 触发型技能(闭月
    // phaseStart:end/英姿 phaseStart:draw)在真实对局流中可达的前提。此前构造器
    // 只挂五事件(damageAfter/cardResolved/healAfter/judgeBefore/judgeAfter),
    // 一切 phase 触发型技能静默不触发(operator 实测「貂蝉的闭月没有生效」根因;
    // 与 V2-D 判定锦囊「监听改显式调用」同构的可达性缺口族)。手动技门禁与相位
    // 归属过滤(P1)收在 triggerSkills 分发点,本挂载点全量分发。
    this.eventBus.on('phaseStart', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('phaseEnd', (event) => {
      this.triggerSkills(event);
    });

    // F026 债3:equipLost 挂载——枭姬可达的前提(闭月 phase 挂载同族教训:事件面
    // 不挂载则触发型技能静默不触发)。持有者过滤收 canTrigger 分族模式
    // (damageAfter「被打者本人」/judgeAfter「判定者本人」同构)。
    this.eventBus.on('equipLost', (event) => {
      this.triggerSkills(event);
    });

    // V2-D:延时锦囊结算的驱动从 phaseStart:'judge' 事件监听改为回合装配显式调用
    // (beginPlayerTurn → handleDelayedTricks)。原监听在真实对局流中永不触发——
    // beginPlayerTurn 直接 jumpTo('play') 跳过 judge 相位,延时锦囊实际只在
    // 测试手动 emit 时才结算(可达性缺口,随本修一并闭合)。

    // 身份分配默认按座位序（不洗牌）：seat0=lord、主公先行——server 侧 identity5/8 两份
    // E2E 视角矩阵的确定性断言以此为前提（integration.identity{5,8}.e2e.test.ts）。
    // 将来若启用 shuffleIdentities，先回去把矩阵断言改成序无关不变量，否则护栏按设计地红。
    // F008:'kof' 与 '1v1' 同待遇 1v1 身份表(两方对抗);身份系表不变
    const identityTable =
      config.mode === '1v1' || config.mode === 'kof'
        ? IDENTITY_1V1
        : config.mode === 'identity-8'
          ? IDENTITY_8
          : IDENTITY_5;
    const identities = config.shuffleIdentities ? shuffleArray([...identityTable]) : [...identityTable];

    const lordIndex = identities.indexOf('lord');
    this.currentTurnIndex = lordIndex;

    this.players = config.players.map((p, index) => {
      // F007 轮换制:提供 lineup = 首发将取 lineup[0](OQ3:1v1 直接升级为轮换制;
      // 引擎层 lineup 缺省=legacy 行为,既有 1v1 测试面零改动,批 2 接线后全量轮换)
      const lineup = p.lineup && p.lineup.length > 0 ? [...p.lineup] : undefined;
      const heroId = lineup ? lineup[0] : p.heroId;
      const hero = getHeroById(heroId) ?? this.heroRegistry?.getHero(heroId);
      const maxHp = hero?.maxHp ?? 4;
      return {
        ...p,
        heroId,
        identity: identities[index],
        gender: hero?.gender ?? 'male',
        hp: maxHp,
        maxHp,
        hand: [],
        equipment: {},
        judgeCards: [],
        isDead: false,
        isChained: false,
        isTurnedOver: false,
        lineup,
        lineupIndex: lineup ? 0 : undefined,
      };
    });
  }

  setResponseProvider(provider: ResponseProvider): void {
    this.responseManager.setProvider(provider);
  }

  /**
   * flake #11 侦察(2026-09-04):开局装配逐环时间戳钩子。null=关闭(生产/测试缺省,
   * 引擎零 console 噪音);仅 server 侧 GameRoom 开局窗注入,start 解析/失败自卸——
   * 窗口=装配链本身,不逐回合刷屏。判读表预注册于 GameRoom 装配仪表注释,
   * 自然红时按逐环 gap 定位挂点(资源饥饿 vs 询问窗未归 vs 特定环 await 挂起)。
   */
  startTraceHook: ((stage: string) => void) | null = null;

  /**
   * V2-G:登记异步技能链(DSL judge 效果的 performJudge 闭包/技能伤害 promise)。
   * SkillResolver 在同步 resolve 中启动异步链后调用;drainPendingChains 在
   * damage()/useCard() 终点消费,链内新产生的伤害 promise 会被下一轮 snapshot 捕获。
   */
  trackPendingChain(p: Promise<unknown>): void {
    this.pendingSkillChains.push(p);
    const entry = { promise: p, settled: false };
    // settled 经 finally 翻转;catch 吞 wrapper 链 rejection 噪音,原始 p 的
    // rejection 语义由各 await 点的 Promise.all 原样保留(与 splice 制一致)。
    // F061 旁录②:同一回调内同步 indexOf+splice 出账——settled entry 不再滞留
    // 在册等 drainAllChainsSettled 的 filter(一局不经过两处链外评估点则永久
    // 累积,内存卫生债)。标记与出账同一同步回调块=原子;drainAllChainsSettled
    // 的 filter 保留为防御性双保险(幂等共存),账本等待语义(R2a/R2b 账本腿)
    // 不变:在册者皆未落定,splice 只移除已落定项。
    p.finally(() => {
      entry.settled = true;
      const i = this.liveChains.indexOf(entry);
      if (i >= 0) this.liveChains.splice(i, 1);
    }).catch(() => {});
    this.liveChains.push(entry);
  }

  /**
   * V2-G:链内/终点 drain——damage() 内层与 useCard() 终点消费。
   * N-F058-R2(R2a trace 修订):**单快照不追迟到链**。旧 while 再迭代有自等死锁
   * 潜伏隐患:链 C 挂起于自身 damage() L1826 内层 drain 等 [A,B] 时,其 promise 可
   * 被 B 的续体(applyEffect damage-case)mid-flight 注册进同一队列;[A,B] 落定后
   * 再迭代 splice 到 C 自己 → await 自己 → 永久挂起(旧 splice 时序靠微任务排程
   * 运气绕开,R2a deep-drain 时序位移实证炸出)。单快照语义:本 drain 只等启动时
   * 已在队列的链;迟到链由 drainAllChainsSettled 账本腿(链外,无自等风险)或终点
   * drain 消费——副作用不丢,仅观察时点后移。
   */
  async drainPendingChains(): Promise<void> {
    const snapshot = this.pendingSkillChains.splice(0);
    await Promise.all(snapshot);
  }

  /**
   * N-F058-R2:链外评估点专用 deep drain——resolveSlashSingleTarget 武器后处理/
   * 无双第二闪门(官方时序:插入结算完全落定后才回到原杀事件流,守卫读真实终态)。
   * ①plain drain 单快照消费注册队列(链内不自见不变量随单快照天然成立:本 drain
   * 只见启动时队列,无再迭代自等);②liveChains 账本等到全部在途链落定——含被
   * 并发 drain 实例 splice 走的(R2a/R2b 根因:铁索传导链被 damage() 内层 splice
   * 走后,旧 drain 在 L1003 读到空队列提前返回,守卫读中途态)与 plain drain 不追
   * 的迟到链。仅限链外上下文调用(链内自等=死锁);无在途链时零开销。
   */
  async drainAllChainsSettled(): Promise<void> {
    for (;;) {
      await this.drainPendingChains();
      this.liveChains = this.liveChains.filter((e) => !e.settled);
      if (this.liveChains.length === 0) break;
      await Promise.all(this.liveChains.map((e) => e.promise));
    }
  }

  // V2-D:async 化——返回 Promise 供 server 侧在回合装配(含判定结算/闪电濒死链)
  // 完成后再广播状态;同步前缀保持原时序,无延时锦囊时对调用方可观察行为不变。
  async start(): Promise<void> {
    this.startTraceHook?.('start:entry');
    if (this.status !== 'waiting') return;

    this.status = 'running';
    this.eventBus.emit('gameStart', {
      mode: this.mode,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        identity: p.identity === 'lord' ? 'lord' : 'unknown',
      })),
    });
    this.startTraceHook?.('start:gameStartEmitted');

    const lord = this.getCurrentPlayer();
    // F008:'kof' 与 '1v1' 同待遇——主公不加血(两方对抗无身份加成)
    if (this.mode !== '1v1' && this.mode !== 'kof') {
      lord.hp = lord.maxHp + 1;
      lord.maxHp += 1;
    }

    this.drawCards(lord.id, 4);

    for (const player of this.players) {
      if (player.identity !== 'lord') {
        this.drawCards(player.id, 4);
      }
    }
    this.startTraceHook?.('start:dealt');

    this.eventBus.emit('roundStart', { round: 1, player: this.getCurrentPlayer().id });
    this.phaseMachine.start();
    this.startTraceHook?.('start:phaseMachineStarted');
    await this.beginPlayerTurn();
    this.startTraceHook?.('start:resolved');
  }

  endPlayPhase(): void {
    if (this.status !== 'running') return;
    if (this.phaseMachine.getCurrentPhase() !== 'play') return;

    this.phaseMachine.nextPhase();
  }

  // V2-D:async 化——nextTurn 的回合装配(判定结算/闪电濒死链)完成后再 resolve,
  // server 侧广播与 AI 推进随完成触发;弃牌逻辑本身保持同步前缀。
  async endDiscardPhase(): Promise<void> {
    if (this.status !== 'running') return;
    if (this.phaseMachine.getCurrentPhase() !== 'discard') return;

    const currentPlayer = this.getCurrentPlayer();
    // F021:弃牌需求改走 getDiscardRequirement 单一真相源(克己收口在此生效,
    // 弃牌窗与结算面不再各算各的——旧实现两处重复 hand-hp,克己会漏结算面)
    const excess = this.getDiscardRequirement(currentPlayer.id);
    if (excess > 0) {
      const toDiscard = currentPlayer.hand.slice(0, excess);
      this.discardCards(currentPlayer.id, toDiscard.map((c) => c.id));
    }

    this.phaseMachine.nextPhase();
    // F039 批5a-1:据守窗(discard→end 移交后、回合移交前)。phaseStart/phaseEnd
    // 自动链双门禁只放行 passive/locked+回合主,主动技窗走显式驱动——双雄
    // finishTurnSetup 分诊同形态(时序=官方「结束阶段」,窗在弃牌结算后弹出)。
    // V2-D 同步前缀契约:无据守技时零 await 注入(endDiscardPhase 存量未 await
    // 调用方与同步断言依赖原同步推进语义——effects/e2e 回合推进族实测钉),
    // 技能存在才进入异步段。
    if (
      this.status === 'running' &&
      !currentPlayer.isDead &&
      this.findHeroSkill(currentPlayer, 'jushou')
    ) {
      await this.doJushouWindow(currentPlayer);
    }
    const next = this.nextTurn();
    if (next) await next;
  }

  getDiscardRequirement(playerId: string): number {
    const player = this.getPlayer(playerId);
    if (!player) return 0;
    // F021 克己(锁定 modify 'skipDiscardIfNoSlash'):本回合未使用/打出过杀则
    // 弃牌需求为 0(弃牌窗询问面与 endDiscardPhase 结算面同源收口,单一真相源;
    // getActiveModifiers 同时覆盖标准+自定义武将,F003 天然兼容)
    const modifiers = this.skillResolver.getActiveModifiers(this, player, 'skipDiscardIfNoSlash');
    if (modifiers.length > 0) {
      // F021 review 退回 P1-2:杀计数 per-player 前缀化(旧全局单值会把他人在本回合
      // 打出/使用的杀记到吕蒙头上——决斗响应/离间强制出杀均误阻断克己)
      const used = (this.getExtraState(`slashUsedThisTurn_${playerId}`) as number) || 0;
      const played = (this.getExtraState(`slashPlayedThisTurn_${playerId}`) as number) || 0;
      if (used === 0 && played === 0) return 0;
    }
    return Math.max(0, player.hand.length - player.hp);
  }

  // V2-D:回合移交可能触发下一回合的判定结算(异步),故返回值透传回合装配
  // 的 Promise;无延时锦囊时下一回合装配全同步,调用方可观察行为不变。
  nextTurn(): void | Promise<void> {
    if (this.status !== 'running') return;

    // F007:回合移交即清回合终止信号——防出牌阶段自炸换将的信号跨回合泄漏
    // (误终止下一无关回合的装配)
    this.pendingTurnTermination = false;

    const prevPlayer = this.getCurrentPlayer();
    this.eventBus.emit('roundEnd', { player: prevPlayer.id, round: this.roundNumber });

    this.setExtraState('slashUsedThisTurn', 0);
    // F021 克己:打出杀轴(slashUsedThisTurn 同构,nextTurn 同位清零)
    this.setExtraState('slashPlayedThisTurn', 0);
    // F021 review 退回 P1-2:per-player 杀计数随回合边界清零(givenCards_${p.id}
    // 同构——全局旧键保留清零兼容历史状态,消费面已全量迁 per-player)
    for (const p of this.players) {
      this.setExtraState(`slashUsedThisTurn_${p.id}`, 0);
      this.setExtraState(`slashPlayedThisTurn_${p.id}`, 0);
    }
    // F010 M1:酒限一次门+待消费增益随回合边界清理(slashUsedThisTurn 同构先例;
    // 双轴生命周期见 CardEffectResolver.resolveWine 注释)
    this.setExtraState('wineUsedThisTurn', 0);
    this.setExtraState('wineBonusPending', 0);
    // 甲·离间:通用"出牌阶段限一次"态随回合移交重置(制衡等后续限一次技能同源复用)
    this.setExtraState(ONCE_PER_TURN_KEY, new Set<string>());
    // F018 仁德:累计给出牌数随回合边界清零(官方「每回合以此法给出两张」)——
    // 旧实现从不清理,上回合累计污染下回合「首次达到两张」回血判定
    for (const p of this.players) {
      this.setExtraState(`givenCards_${p.id}`, 0);
    }
    // F036 批4b:双雄异色当决斗登记随回合边界清零(slashUsedThisTurn/givenCards
    // per-player 族同位)。「持续授权」指本回合内出牌后不清零(留观③裁定翻转),
    // 回合边界必清防跨回合泄漏(givenCards 同款坑记)
    for (const p of this.players) {
      this.setExtraState(`shuangxiongJudgeColor_${p.id}`, 0);
    }
    // F052 义绝黑牌三态随回合边界清理(官方「本回合」持续时间,勘正1 修改记录页
    // 正式版口径;per-player 双态+pair 加成集合三键同位复位)
    for (const p of this.players) {
      this.setExtraState(yijueSkillDisabledKey(p.id), false);
      this.setExtraState(yijueHandLockedKey(p.id), false);
    }
    this.setExtraState(YIJUE_BONUS_PAIRS_KEY, undefined);

    const nextIndex = this.findNextAlivePlayer(this.currentTurnIndex);
    if (nextIndex === this.currentTurnIndex) {
      const survivor = this.getCurrentPlayer();
      this.endGame(survivor.identity);
      return;
    }

    this.currentTurnIndex = nextIndex;
    if (this.currentTurnIndex === this.players.findIndex((p) => p.identity === 'lord')) {
      this.roundNumber++;
    }

    const currentPlayer = this.getCurrentPlayer();
    this.eventBus.emit('roundStart', { round: this.roundNumber, player: currentPlayer.id });
    this.phaseMachine.reset();
    this.phaseMachine.start();
    return this.beginPlayerTurn();
  }

  /**
   * V2-L:回合装配 = 判定(延时锦囊结算) → 摸牌 → 出牌(官方相位序,与 PhaseMachine
   * PHASE_ORDER 声明序对齐)。设计案:docs/features/F001-V2L-phase-order-design.md §3.1。
   * 无延时锦囊回合保持 V2-D 同步前缀纪律(判定空转,摸牌+跳转全同步零微任务);
   * 有延时锦囊时返回 Promise,由调用方(start/nextTurn)透传给上层 await。
   * 旧序"摸牌先于判定"的偏离根因:旧装配在乐不思蜀命中时就地 jumpTo('discard'),
   * 若摸牌在其后会被吞掉、弃牌计数缺牌——现跳转统一收口到摸牌之后,约束消失。
   *
   * F001 #9:装配序头部(判定/摸牌之前)按结构化 interaction 标记发起观星窗
   * (方案 B 单点显式,设计案 §2)——观星完成后的堆顶即本回合判定牌,堆底重排
   * 影响摸牌序,这是观星官方战略价值,V2-L 官方序前置保障该序可达。
   */
  private beginPlayerTurn(): void | Promise<void> {
    const currentPlayer = this.getCurrentPlayer();
    this.turnsBegun++; // F007 先手-1 门禁的回合计数(值 1 = 开局首个回合装配)
    // F036 批4a 债2收口:官方「武将牌已经背面朝上的角色于其回合开始前翻回正面,
    // 然后跳过该回合」(源3 BWIKI 翻面概念页,留观②已销案)。拦截位=回合装配头部
    // (turnsBegun 自增之后、观星/相位分诊之前,reviewer 设计注①裁定):跳过回合
    // 仍占回合位——turnsBegun 已自增=「回合发生但无阶段」,currentTurnIndex 与
    // lord 环 round++ 已在外层 nextTurn 结算;判定/摸牌/出牌/弃牌零相位,延时
    // 锦囊留存(judgeCards 不动,待其下个真实回合结算)。续下家经 nextTurn 递归
    // 天然收敛:每名背面朝上角色到达回合即翻正,全桌翻面最多一圈全翻回,递归
    // 深度上界=存活玩家数(理论不可达,spec 坑记)。
    if (currentPlayer.isTurnedOver) {
      currentPlayer.isTurnedOver = false;
      this.eventBus.emit('turnSkipped', { player: currentPlayer.id, flippedBack: true });
      this.startTraceHook?.('turn:turnedOverSkip');
      // F039 批5a-3:解围(b)窗(官方「当你从背面翻至正面时」时点=翻回正面后、
      // 回合跳过前)。同步前缀契约:仅当翻回者持解围技+有手牌+场上存在合法移动面
      // 才进异步段(他将/无牌/无移动面=零 await 注入,原同步跳过流零扰动——
      // f036-turnover-turnflow 族同步语义实测钉)
      if (
        this.status === 'running' &&
        !currentPlayer.isDead &&
        this.findHeroSkill(currentPlayer, 'jiewei') &&
        currentPlayer.hand.length > 0 &&
        this.hasJieweiMoveFace()
      ) {
        const jieweiWindow = this.doJieweiFlipbackWindow(currentPlayer);
        return jieweiWindow.then(() => this.nextTurn());
      }
      return this.nextTurn();
    }
    this.startTraceHook?.('turn:beginEntry');
    const guanxingSkill = this.findInteractionSkill(currentPlayer, 'viewTopRearrange');
    if (guanxingSkill) {
      // 观星路径含 askForGuanxing 询问窗——此环对若出现大 gap = provider 未归
      this.startTraceHook?.('turn:guanxing');
      return this.doGuanxingThenSetup(currentPlayer, guanxingSkill);
    }
    // F036 批4b 修单(OQ① 复审裁定):双雄分诊自装配头部移入 finishTurnSetup
    // 摸牌决策点(handleDelayedTricks 之后+!skipDraw 门内)——(a)官方序修正:
    // PHASE_ORDER=judge 先于 draw,双雄是「摸牌阶段开始时」替换技,判定区非空时
    // 延时锦囊结算先于双雄窗;(b)skipDraw 门:兵粮寸断命中=摸牌阶段被跳过,
    // 「摸牌阶段开始时」时机不存在,窗不弹(惩罚不被绕过)。观星留装配头部不动
    // (观星=准备阶段技,装配头部是其正确位,reviewer 明示勿连坐)。
    // 快径唯一豁免条件=判定区空且无双雄技——有则走异步装配让摸牌决策点门禁裁决。
    if (currentPlayer.judgeCards.length === 0 && !this.findInteractionSkill(currentPlayer, 'optionalConfirm')) {
      this.startTraceHook?.('turn:syncFastPath');
      this.enterDrawPhaseAndDraw(currentPlayer);
      this.phaseMachine.jumpTo('play');
      return;
    }
    // 判定区非空路径含 handleDelayedTricks(无懈窗/performJudge)——同为大 gap 候选
    this.startTraceHook?.('turn:finishSetup');
    return this.finishTurnSetup(currentPlayer);
  }

  /** F001 #9:按结构化 interaction 标记查找技能(非 skill id 硬编码,两例再抽象惯例;F014 扩 askTarget 轴;F036 批4b 扩 optionalConfirm 轴) */
  private findInteractionSkill(player: Player, type: 'viewTopRearrange' | 'askTarget' | 'optionalConfirm'): SkillDefinition | undefined {
    const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
    return hero?.skills.find((s) => s.interaction?.type === type);
  }

  /**
   * F014:askTarget 交互标记技显式询问链(雷击官方「你可以令一名其他角色进行判定」
   * 双决策点兑现)。由打出闪结算点(CardEffectResolver.noteDodgePlayed)驱动,逐
   * 存活持有者:canTrigger 复用(filter/cardName/selfSource 单源真相)→
   * askForSkillTarget(askForJudgeReplace 同族,通道不含规则)→ targetIds 引擎
   * 权威校验(数量/活体/≠自己,provider 不可信 V2-A)→ 放弃/超时/非法=零副作用
   * 不发动 → 合法则预填 event.data.targetIds 复用声明式链(chooseTarget cost 对
   * 显式目标不覆盖 + judge effect 读 targetIds[0] + trackPendingChain 全现成)。
   * 不在 triggerSkills 自动链内(分发点门禁同批摘除,配对落地——管家 001811 观察①)。
   */
  async triggerAskTargetSkills(event: import('../events/EventBus.js').GameEvent): Promise<void> {
    for (const player of this.getAlivePlayers()) {
      const skill = this.findInteractionSkill(player, 'askTarget');
      if (!skill || player.isDead) continue;
      // F042 批1:第4参传 this——canTrigger 身份门谓词消费(zhu 技与本链零交集时零影响)
      if (!this.skillResolver.canTrigger(skill.id, event, player.id, this)) continue;
      const chooseCost = skill.cost?.find((c) => c.type === 'chooseTarget') as
        | { count?: number }
        | undefined;
      const count = chooseCost?.count ?? 1;
      const resp = await this.responseManager.askForSkillTarget(player, this, {
        skillName: skill.name,
        count,
      });
      const targetIds = resp.targetIds ?? [];
      if (targetIds.length !== count) continue; // 放弃/超时/缺省=不发动(官方「你可以」)
      const targetsValid = targetIds.every((id) => {
        if (id === player.id) return false; // 「一名其他角色」自指门
        const target = this.getPlayer(id);
        return !!target && !target.isDead;
      });
      if (!targetsValid) continue; // 非法目标零副作用(V2-A provider 不可信)
      event.data.targetIds = targetIds;
      await this.skillResolver.resolve(skill.id, this, player, event);
    }
  }

  /**
   * F059 反馈区选(operator 000094 直达「要让玩家自己选要获取对方手牌还是装备牌」
   * =兑现 F001 时代反馈批挂账[BACKLOG 锚点 2026-09-04「官方可选手牌/装备区的选择
   * 交互挂账」]):官方语义「获得其一张牌」=手牌(随机,隐藏信息 HAND_RANDOM_PICK
   * 哨兵)/装备区(点名自选,PromptCardView 可见下发)。窗协议复用 askForZoneRemoval
   * (顺手牵羊 V2-E 区选族,type 'chooseFromZone',三 provider 已应答同款窗零新增;
   * Auto 策略:装备区>随机手牌)。判定区不在反馈可达面(operator 范围手牌/装备;
   * 官方裁定采信后再开,留观)。
   * P3a 同款纪律:点名只认可见区(装备)——手牌是隐藏信息,哨兵之外的手牌 id 一律
   * 不信(恶意客户端不可借窗点名指定手牌)。无应答/非法=fallback 随机(手牌优先,
   * v1 auto 语义保底,既有测试零迁移)。来源死亡/两区皆空=调用方前置挡(本方法
   * 同门:空=undefined 零副作用)。
   * 拿走装备 emit equipLost(F026 债3 同款「失去装备区里的牌」事实单发)。
   * 返回拿到的牌(undefined=无可得)。
   */
  async askZoneCardGain(player: Player, source: Player): Promise<Card | undefined> {
    // N-F059-1 前置门(reviewer r7 判定书):濒死未救回(hp<=0,官方 Wei FAQ 页面级
    // 一手「司马懿濒死时是否可以发动【反馈】?不能,除非被救回」——被救回路径走
    // damage() 存活侧 damageAfter,hp>=1 自然放行=F1c 不误伤)/已死/来源死/非运行局
    // 不开窗。F060 根因修后 enterDyingState 致死路径已不再 emit damageAfter,本门
    // 保留=纵深(N-F058-G M-G1 教训:异步窗等待期中途态不可信,砍断「窗口挂起 ×
    // killPlayer 罚弃/清场」竞态残余面:崩溃/尸体留牌/终局剥夺)。
    if (!this.fankuiGainGateOpen(player, source)) return undefined;
    const slots = (['weapon', 'armor', 'horsePlus', 'horseMinus'] as const).filter(
      (s) => source.equipment[s] !== undefined,
    );
    const hasHand = source.hand.length > 0;
    if (!hasHand && slots.length === 0) return undefined;
    const visible = slots.map((slot): import('@sanguosha/shared').PromptCardView => {
      const card = source.equipment[slot]!;
      return {
        id: card.id,
        name: card.name,
        suit: card.suit,
        number: card.number,
        type: card.type,
        subType: card.subType,
        zone: 'equipment',
      };
    });
    const { chosenCardId } = await this.responseManager.askForZoneRemoval(player, this, {
      targetName: heroDisplayNameOf(source, this),
      verb: '反馈',
      visible,
      allowHandPick: hasHand,
    });
    // N-F059-1 后置门+活态重算:await 期间盘面可变(致死竞态/装备离槽/手牌清空/
    // 终局),不信任 await 前快照——实时重查同一门组、按实时 hand/liveSlots 重做
    // 决策归一,两区皆空直接零副作用返回;绝不向手牌推 undefined、绝不索引 undefined。
    if (!this.fankuiGainGateOpen(player, source)) return undefined;
    const liveSlots = (['weapon', 'armor', 'horsePlus', 'horseMinus'] as const).filter(
      (s) => source.equipment[s] !== undefined,
    );
    const liveHasHand = source.hand.length > 0;
    if (!liveHasHand && liveSlots.length === 0) return undefined;
    // 决策归一:①点名装备(只认可见区,以实时槽位校验)/②哨兵随机手牌/③无应答·非法 fallback
    let pickSlot: (typeof liveSlots)[number] | undefined;
    let randomHand = false;
    if (chosenCardId === HAND_RANDOM_PICK && liveHasHand) {
      randomHand = true;
    } else if (chosenCardId) {
      pickSlot = liveSlots.find((s) => source.equipment[s]?.id === chosenCardId);
    }
    if (!pickSlot && !randomHand) {
      if (liveHasHand) randomHand = true;
      else pickSlot = liveSlots[0];
    }
    if (randomHand) {
      const [taken] = source.hand.splice(Math.floor(Math.random() * source.hand.length), 1);
      player.hand.push(taken);
      return taken;
    }
    const slot = pickSlot!;
    const card = source.equipment[slot]!;
    source.equipment[slot] = undefined as never;
    player.hand.push(card);
    this.getEventBus().emit('equipLost', {
      player: source.id,
      cardId: card.id,
      cardName: card.name,
      slot,
    });
    return card;
  }

  /**
   * N-F059-1 门组(reviewer r7 探针 F1a 族/F2 族验收锚):反馈可得牌仅当
   * 局进行中 + 玩家存活且非濒死 + 来源存活。开窗前/应答返回后同一谓词复用
   * (单源,防两处门漂移)。
   */
  private fankuiGainGateOpen(player: Player, source: Player): boolean {
    return this.status === 'running' && !player.isDead && player.hp > 0 && !source.isDead;
  }

  /**
   * F001 #9 观星流程:X=min(存活角色数,5,牌堆余量),X===0 静默跳过;
   * peek 不 draw → 等待 provider 响应 → 引擎权威校验划分 → 通过则重排,
   * 不发动(cancelled/无划分)或非法响应(外来 ID/重复/不构成划分)→ 零副作用原样回落
   * (V2-A provider 不可信原则:不 crash 不卡窗)。完成后继续原回合装配序。
   */
  private async doGuanxingThenSetup(player: Player, skill: SkillDefinition): Promise<void> {
    const aliveCount = this.getAlivePlayers().length;
    const x = Math.min(aliveCount, 5, this.cardPile.drawPileSize());
    if (x > 0) {
      // peek 顶 X 张(不 draw);prompt/UI 序=最顶在前,故 reverse(peek 数组序末位=最顶)
      const viewed = this.cardPile.removeTop(x);
      const resp = await this.responseManager.askForGuanxing(player, this, [...viewed].reverse(), skill.name);
      if (this.status === 'running') {
        const tops = resp.topIds ?? [];
        const bottoms = resp.bottomIds ?? [];
        const all = [...tops, ...bottoms];
        const viewedIds = new Set(viewed.map((c) => c.id));
        const isValid =
          all.length === viewed.length &&
          new Set(all).size === all.length &&
          all.every((id) => viewedIds.has(id));
        if (isValid) {
          // 顶组逆序压回(队首=最顶先被判定吃);底组顺序 unshift(队首=底组先被摸)
          for (let i = tops.length - 1; i >= 0; i--) {
            this.cardPile.putBack(viewed.find((c) => c.id === tops[i])!, true);
          }
          for (const id of bottoms) {
            this.cardPile.putBack(viewed.find((c) => c.id === id)!, false);
          }
        } else {
          // 不发动/非法划分 → 原样放回原位(removeTop 与压回之间无其他堆操作,零副作用)
          for (const card of viewed) {
            this.cardPile.putBack(card, true);
          }
        }
      }
    }
    if (this.status !== 'running') return;
    if (player.judgeCards.length === 0) {
      this.enterDrawPhaseAndDraw(player);
      this.phaseMachine.jumpTo('play');
      return;
    }
    await this.finishTurnSetup(player);
  }

  /**
   * F036 批4b 修单重构(原 doShuangxiongThenSetup 收缩):双雄「确认+判定+获牌+
   * 登记授权」纯决策面,返回是否发动;摸牌/相位跳转移交 finishTurnSetup 决策点
   * (分诊移位=OQ① 裁定:时序+skipDraw 门一次修正)。askForSkillConfirm 二选一
   * 表态窗 → 发动:performJudge 判定+获牌(gainTo 改道单点,AC-3)→ extraState
   * 登记判定颜色(shuangxiongJudgeColor_${playerId},本回合持续授权——出牌后不清零
   * =留观③裁定翻转,nextTurn 边界清零;authorizeTransform 动态分支消费,spec 设计
   * 注②)。放弃/超时/伪造 skillId/判定取消(牌堆全空)=返回 false,调用方正常摸牌
   * 零副作用(V2-A provider 不可信 fail-closed,skillId 恰为该技由本层权威复检,
   * SocketResponseProvider listed 过滤仅编组层纵深)。
   * skillTriggered 事件带 judgeColor 下行面(消费方=server game:skillTriggered
   * 转发→client 授权态→「当决斗」动态入口 affordance,OQ② 修单面)。
   */
  private async doShuangxiongConfirm(player: Player, skill: SkillDefinition): Promise<boolean> {
    const resp = await this.responseManager.askForSkillConfirm(player, this, {
      skillId: skill.id,
      skillName: skill.name,
    });
    if (this.status !== 'running' || resp.skillId !== skill.id) return false;
    const judge = await this.performJudge({ ownerId: player.id, source: skill.id, gainTo: player.id });
    if (!judge.judgeCard) return false; // 判定取消(牌堆全空)=不发动,零副作用
    const color =
      judge.judgeCard.suit === 'heart' || judge.judgeCard.suit === 'diamond' ? 'red' : 'black';
    this.setExtraState(`shuangxiongJudgeColor_${player.id}`, color);
    this.eventBus.emit('skillTriggered', {
      skillId: skill.id,
      skillName: skill.name,
      player: player.id,
      judgeCardId: judge.judgeCard.id,
      judgeColor: color,
    });
    return true;
  }

  // ═══ F046 批1:激将/护驾 势力代出窗链编排(Game 级) ═══
  // spec: docs/features/F046-jijiang-hujia-faction-play.md 定案1-8 + 批1 红相前置实勘注记。
  // 编排形状(spec 实勘定案):窗链走 Game 级编排、不进 SkillResolver effect——扇出窗链
  // 返回牌响应,与 resolve 的 executed/事件语义不匹配。三入口:
  //   ① 响应面 tryFactionPlayForResponse:决斗/南蛮/借刀三 ask 点问持技者自身前调用
  //     (发动窗 optionalConfirm→扇出窗 respondCard title:'激将');
  //   ② 主动面手动入口 activateFactionPlayManual:无杀招牌场景 useSkill{jijiang,targetIds},
  //     发起即发动(无 confirm 窗,v2 定案7),V2-A 验证集全过才进扇出;
  //   ③ 主动面声明拦截 tryFactionPlayDeclaration:useCard 杀声明点前置 confirm,
  //     代出成功=拦截替代(原声明不落),拒绝/未出=原路径零变化(两路汇一窗零双发,定案8)。
  // 虚拟消费纪律:代出牌真牌单源(takeResponseCard 离手落堆)后经 resolveVirtualSlash
  // 结算归持有者,不伪造牌(gainDamageCard 弃牌堆同 id 状态分裂教训在案)。

  /** 扇出窗 cardFilter token 映射(批1 杀;批2 护驾闪同构复用) */
  private static readonly FACTION_PLAY_TOKEN: Record<string, string> = {
    杀: 'slash',
    闪: 'dodge',
  };

  /**
   * 持技者可激活的势力代出技查找(token 感知+交互形状+canTrigger 激活谓词单源)。
   * 批2 泛化缝①修复(spec 批2 实勘注记):neededToken 过滤——闪窗只认代出闪的技
   * (hujia),杀窗只认代出杀的技(jijiang),防激将在闪窗误激活(蜀代出杀被当闪消费)。
   * 激活谓词复用 canTrigger(合成 phaseStart 事件带真实相位):zhu 身份门(F042 谓词,
   * identity 局仅主公)+trigger 相位匹配(play)一次收口,f042 钉族守护同一谓词。
   * manual 轴不在本查找(manual=useSkill 通道资格轴,F044 门+activateFactionPlayManual
   * 双检职责归通道;响应/拦截面资格=token 匹配与 manual 无关——hujia 勘误④不开 manual)。
   * 候选活体在场检查=窗有界前置(OQ-D 裁定:身份局主公+蜀活体在场,防 confirm 空窗)。
   */
  private findActivatableFactionPlay(holder: Player, neededToken: string): SkillDefinition | null {
    if (this.status !== 'running' || holder.isDead) return null;
    const hero = getHeroById(holder.heroId) ?? this.heroRegistry?.getHero(holder.heroId);
    if (!hero) return null;
    const phase = this.phaseMachine.getCurrentPhase();
    const synthetic: import('../events/EventBus.js').GameEvent = {
      type: 'phaseStart',
      data: { phase },
      timestamp: Date.now(),
      cancelled: false,
    };
    for (const skill of hero.skills) {
      if (skill.interaction?.type !== 'factionPlay') continue;
      const effect = skill.effect?.[0] as Record<string, unknown> | undefined;
      const faction = effect?.faction as string | undefined;
      if (!faction) continue; // DSL 数据源缺失 fail-closed
      const cardName = (effect?.cardName as string | undefined) ?? '杀';
      if (Game.FACTION_PLAY_TOKEN[cardName] !== neededToken) continue; // token 失配门(泛化缝①)
      if (!this.skillResolver.canTrigger(skill.id, synthetic, holder.id, this)) continue;
      const candidates = this.getAlivePlayers().filter((p) => {
        if (p.id === holder.id) return false;
        if (p.faction === faction) return true;
        const h = getHeroById(p.heroId) ?? this.heroRegistry?.getHero(p.heroId);
        return h?.faction === faction;
      });
      if (candidates.length === 0) continue; // 无代出候选=不询问(触发有界)
      return skill;
    }
    return null;
  }

  /**
   * 扇出窗链:代出候选按行动顺序(自持有者下家起)依次询问,首家打出即止(官方
   * 「依次选择是否打出,若有角色打出此杀,视为你使用/打出」)。代出窗=respondCard+
   * title 结构化分流(F027 拼点先例;AI provider 批1 对该 title 一律拒绝=保守纪律,
   * 策略批3 OQ-C)。真牌单源:应答牌经 takeResponseCard 离手落堆后返回牌对象,
   * 伪造 id/错名=未出继续问下家(V2-A provider 不可信)。
   */
  private async runFactionPlayFanout(
    def: SkillDefinition,
    holder: Player,
  ): Promise<{ card: Card; actorId: string } | null> {
    const effect = def.effect?.[0] as Record<string, unknown> | undefined;
    const faction = effect?.faction as string | undefined;
    const cardName = (effect?.cardName as string | undefined) ?? '杀';
    if (!faction) return null;
    const token = Game.FACTION_PLAY_TOKEN[cardName];
    if (!token) return null; // 未映射代出牌名 fail-closed(批2 护驾扩表)

    // 候选序=行动顺序:自持有者下一位存活座次起顺时针环绕(官方「按行动顺序依次」)
    const ordered: Player[] = [];
    const alive = this.getAlivePlayers();
    const startIdx = alive.findIndex((p) => p.id === holder.id);
    for (let i = 1; i <= alive.length; i++) {
      const p = alive[(startIdx + i) % alive.length];
      if (p.id === holder.id) break; // 环绕一周
      if (p.faction === faction) { ordered.push(p); continue; }
      const h = getHeroById(p.heroId) ?? this.heroRegistry?.getHero(p.heroId);
      if (h?.faction === faction) ordered.push(p);
    }

    for (const actor of ordered) {
      const prompt: GamePrompt = {
        type: 'respondCard',
        title: def.name,
        message: `${heroDisplayNameOf(holder, this)} 发动【${def.name}】，${heroDisplayNameOf(actor, this)} 是否打出一张【${cardName}】？`,
        cardFilter: { types: [token] },
        timeout: 30,
      };
      const response = await this.responseManager.getProvider().askForResponse(prompt, actor, this);
      if (!response.card) continue; // 拒绝/超时=问下家
      const taken = await this.takeResponseCard(actor.id, response.card.id, { types: [token] });
      if (!taken) continue; // 伪造/错名=未出,继续问下家(V2-A)
      this.eventBus.emit('skillTriggered', {
        skillId: def.id,
        skillName: def.name,
        player: holder.id, // holder 轴=发动者(F043 giveCard 双轴先例)
        actor: actor.id, // actor 轴=代出者
        cardPlayed: taken.id,
        faction,
        cardName,
      });
      return { card: taken, actorId: actor.id };
    }
    return null; // 全员未出=未发动(官方「全员未出杀=未发动」)
  }

  /**
   * 响应面入口(杀/闪 ask 点调用):持技者被问杀/闪时,先走发动窗+扇出。
   * neededToken 声明本次询问的牌轴('slash'/'dodge'),token 感知入口据此筛技
   * (泛化缝①)。返回代出真牌(已离手落堆,调用方继续既有结算流),null=未发动
   * →调用方回退自身询问窗(AC-4 回退轴:全员未出=未发动,自身路径零变化)。
   */
  async tryFactionPlayForResponse(askedPlayerId: string, neededToken: string): Promise<Card | null> {
    const holder = this.getPlayer(askedPlayerId);
    if (!holder) return null;
    const def = this.findActivatableFactionPlay(holder, neededToken);
    if (!def) return null;
    // 发动决策窗(F034「你可以」纪律,optionalConfirm 独立窗型;三 AI provider
    // default 不发动=保守天然,与双雄/涅槃同族)
    const resp = await this.responseManager.askForSkillConfirm(holder, this, {
      skillId: def.id,
      skillName: def.name,
    });
    if (this.status !== 'running' || resp.skillId !== def.id) return null;
    const fan = await this.runFactionPlayFanout(def, holder);
    return fan?.card ?? null;
  }

  /**
   * 主动面手动入口(无杀招牌场景):useSkill{jijiang,targetIds} 发起即发动(无
   * confirm 窗,v2 定案7——官方「你可以发动」的决策即发起动作本身)。V2-A 验证集
   * (spec 修单①显式):manual 轴+interaction 形状+相位轴/身份门(canTrigger 单源)+
   * holder 活体+目标合法(canUseCard 虚拟杀轴单源:自指/距离/每回合限一次/空城)。
   * 任意一轴不过= silent false(零副作用,fail-closed)。
   */
  async activateFactionPlayManual(holderId: string, skillId: string, targetIds: string[]): Promise<boolean> {
    if (this.status !== 'running') return false;
    const holder = this.getPlayer(holderId);
    if (!holder || holder.isDead) return false;
    const def = this.skillResolver.getSkill(skillId);
    if (!def) return false;
    if (def.manual !== true || def.interaction?.type !== 'factionPlay') return false;
    const phase = this.phaseMachine.getCurrentPhase();
    const synthetic: import('../events/EventBus.js').GameEvent = {
      type: 'phaseStart',
      data: { phase },
      timestamp: Date.now(),
      cancelled: false,
    };
    if (!this.skillResolver.canTrigger(skillId, synthetic, holder.id, this)) return false;
    const targets = targetIds
      .map((id) => this.getPlayer(id))
      .filter((p): p is Player => p !== undefined && !p.isDead);
    // 目标合法性单源 canUseCard(虚拟杀判据载体,只读不改牌面):
    // 限一次(slashUsed)/自指禁令/射程/空城 全走既有杀轴,零新机械
    const virtualProbe: Card = { id: `faction_play_probe_${skillId}`, name: '杀', type: 'basic', suit: 'spade', number: 0 };
    if (!this.cardEffectResolver.canUseCard(holder, virtualProbe, targets)) return false;
    const fan = await this.runFactionPlayFanout(def, holder);
    if (!fan) return false; // 全员未出=未发动,零状态变化(AC-4)
    await this.cardEffectResolver.resolveVirtualSlash(holder, fan.card, targets);
    await this.drainPendingChains();
    return true;
  }

  /**
   * 主动面声明拦截(有杀):useCard 杀声明点前置调用。代出成功=拦截替代
   * (原声明不落,自己的杀留手,两路汇一窗零双发——定案8,AC-8③);拒绝发动或
   * 扇出全员未出=false→调用方走原路径零变化(AC-4)。
   */
  private async tryFactionPlayDeclaration(holder: Player, targets: Player[]): Promise<boolean> {
    // 杀声明拦截固定杀轴(token 感知:hujia 代出闪在此天然失配排除,泛化缝①)
    const def = this.findActivatableFactionPlay(holder, 'slash');
    if (!def) return false;
    const resp = await this.responseManager.askForSkillConfirm(holder, this, {
      skillId: def.id,
      skillName: def.name,
    });
    if (this.status !== 'running' || resp.skillId !== def.id) return false;
    const fan = await this.runFactionPlayFanout(def, holder);
    if (!fan) return false;
    await this.cardEffectResolver.resolveVirtualSlash(holder, fan.card, targets);
    return true;
  }

  /**
   * F039 批5a-1 据守(界曹仁):结束阶段显式驱动窗(endDiscardPhase 内 discard→end
   * 移交后、回合移交前)。官方口径(operator 000475 一手贴文,spec 官方口径定案#1):
   * 「结束阶段，你可以翻面并摸四张牌，然后弃置一张手牌，若为装备牌，你改为使用之。」
   * 三态纪律沿双雄(AC 同款):skillId 恰为该技由本层权威复检,放弃/超时/伪造=零副作用
   * (V2-A provider 不可信 fail-closed);AI 三 provider 对 optionalConfirm 无 cardFilter
   * 早退=一律不发动(F034 保守纪律)。发动=翻面置位(isTurnedOver=true——据守语义是
   * 「翻面至背面」,非 turnOver effect 的 toggle;下回合 beginPlayerTurn 头部翻回正面
   * +turnSkipped 跳过=F036 批4a 回合流首个真实消费者,spec AC-e)+摸四(drawCards 单点
   * 管线全事件链)+强制弃牌窗(手牌恒≥4 非空;缺省/非法兜底首张=引擎权威,反间给牌
   * 同款);选中装备牌改走 useCard 装备链(「改为使用之」——同槽旧装经 discardCards
   * 入弃牌堆,equipAfter 全事件链,非弃置语义)。
   */
  /** F039 批5a-1:英雄技能按 id 直查(registry 双源回退,findInteractionSkill 同形态) */
  private findHeroSkill(player: Player, skillId: string): SkillDefinition | undefined {
    const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
    return hero?.skills.find((s) => s.id === skillId);
  }

  /** F039 批5b-2:终局门禁只读取(surface for effect 层窗链,如流离转移窗;status 本体仍私有) */
  get isRunning(): boolean {
    return this.status === 'running';
  }

  private async doJushouWindow(player: Player): Promise<void> {
    const skill = this.findHeroSkill(player, 'jushou');
    if (!skill) return;
    const resp = await this.responseManager.askForSkillConfirm(player, this, {
      skillId: skill.id,
      skillName: skill.name,
      hint: '（放弃则正常结束回合）',
    });
    if (this.status !== 'running' || resp.skillId !== skill.id) return;

    // 翻面(置位至背面)——下回合 beginPlayerTurn 翻回+turnSkipped 跳过(AC-e)
    player.isTurnedOver = true;
    // 摸四
    this.drawCards(player.id, 4);
    this.eventBus.emit('skillTriggered', {
      skillId: skill.id,
      skillName: skill.name,
      player: player.id,
      turnedOver: player.isTurnedOver,
    });

    // 强制弃牌窗(摸四后手牌≥4 非空;非法/缺省兜底首张)
    const { discardCard } = await this.responseManager.askForJushouDiscard(player, this);
    if (!discardCard) return; // 防御(手牌空理论不可达)
    if (discardCard.type === 'equip') {
      // 「若为装备牌，你改为使用之」——useCard 装备链(同槽替换旧装入弃牌堆);
      // useCard 相位守卫(2026-11-30 修单)的显式豁免点:官方例外语义见 UseAsOptions
      await this.useCard(player.id, discardCard.id, [], { allowOutsidePlayPhase: true });
    } else {
      this.discardCards(player.id, [discardCard.id]);
    }
  }

  /**
   * F054 奋威:限定技「锦囊逐目标子集无效化」显式驱动窗(涅槃三件套第 3 件——
   * passive+伪 trigger fenweiExplicitGate+limitOncePerGame 的执行收口;
   * CardEffectResolver.resolve 锦囊位在无懈窗后调用,OQ1 裁定:无懈窗先、奋威窗后,
   * 未抵消才进本窗=限定技不白耗;前置债=F050 v3 逐目标无懈落地时翻官方序)。
   * spec: docs/features/F054-jie-ganning-fenwei.md(v1.1)。流程(先验后变):
   * ①「指定目标集」派生(deriveFenweiDesignatedTargets,B1 勘正:不可读 ctx.targets,
   *   AOE 该字段恒空);派生集 <2 不开窗(官方「指定至少两个目标」,B1② 残局钉);
   * ②资格面:存活 holder 逐个(座序)——持有 fenwei(heroHasSkill 同源双源查形)+
   *   未失效(isSkillInvalidated 单源谓词,F052 nit-a 家族)+未消耗(isOncePerGameUsed);
   * ③窗询问(chooseTarget 通道 min=1/max=n——B2 勘正:v1「minTargets=0 空选=放弃」
   *   在 client 三处挂载门 minTargets>0 下窗不渲染,人类只剩超时弃权;改 min1/maxn 后
   *   窗天然挂载,放弃走既有 pass/超时通道);candidateTargetIds 下发(B2:GamePrompt
   *   加性字段,client 点选面收窄到派生集,镜像 AC-8)。
   * ④权威校验(AC-8,V2-A provider 不可信):response 全量 ⊆ 派生集且目标存活,
   *   越界(全量/部分)=fail-closed 视为放弃——不消耗不生效。
   * ⑤消耗+可见日志(B3):skillTriggered 带 trickName+skippedIds;逐分支跳过另有
   *   分支端 cardEffect fenwei 标记(藤甲 negated 同款)。
   * @returns 被跳过目标 id 并集(空=零发动,调用方不写 ctx.fenweiSkippedIds)。
   */
  async doFenweiWindow(source: Player, card: Card, ctxTargets: Player[]): Promise<string[]> {
    const designated = deriveFenweiDesignatedTargets(
      card.name,
      source.id,
      this.getAlivePlayers().map((p) => p.id),
      ctxTargets.map((t) => t.id),
    );
    if (designated.length < 2) return []; // B1:派生集 <2 不开窗
    const skipped = new Set<string>();
    for (const holder of this.getAlivePlayers()) {
      const def =
        getHeroById(holder.heroId)?.skills.find((s) => s.id === FENWEI_SKILL_ID) ??
        this.getHeroRegistry()?.getHero(holder.heroId)?.skills.find((s) => s.id === FENWEI_SKILL_ID);
      if (!def) continue; // 持有面=hero.skills(heroHasSkill 同源;addedSkills 轴无 fenwei 授予面)
      if (isSkillInvalidated(this, holder.id, def)) continue; // 义绝封技单源谓词(F052 nit-a 家族)
      if (isOncePerGameUsed(this, holder.id, FENWEI_SKILL_ID)) continue;
      const resp = await this.responseManager.askForFenweiTargets(holder, this, {
        trickName: card.name,
        candidateTargetIds: designated,
      });
      const picked = resp.targetIds ?? [];
      if (picked.length === 0) continue; // pass/超时=放弃不消耗(B2)
      // AC-8 权威校验(all-or-nothing):任一越界/非活体=整 response 视为放弃
      const valid = picked.every((id) => designated.includes(id)) &&
        picked.every((id) => {
          const t = this.getPlayer(id);
          return !!t && !t.isDead;
        });
      if (!valid) continue;
      markOncePerGame(this, holder.id, FENWEI_SKILL_ID);
      const unique = [...new Set(picked)];
      unique.forEach((id) => skipped.add(id));
      // B3 可见日志:发动即宣告(「发动奋威,令【某牌】对 X 无效」的引擎面;逐分支
      // 跳过另有 cardEffect fenwei 标记供 client 渲染)
      this.eventBus.emit('skillTriggered', {
        skillId: FENWEI_SKILL_ID,
        skillName: def.name,
        player: holder.id,
        trickName: card.name,
        skippedIds: unique,
      });
    }
    return [...skipped];
  }

  /** F039 批5a-3:解围(b)入口门禁——场上存在至少一张可合法移动的牌(有源必有合法目的地:延时锦囊有非同名判定区角色/装备有对应空槽角色,均非原持有者) */
  private hasJieweiMoveFace(): boolean {
    const alive = this.getAlivePlayers();
    for (const owner of alive) {
      for (const jc of owner.judgeCards) {
        if (alive.some((d) => d.id !== owner.id && !d.judgeCards.some((c) => c.name === jc.name))) {
          return true;
        }
      }
      for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
        const eq = owner.equipment[slot];
        if (eq && alive.some((d) => d.id !== owner.id && !d.equipment[slot])) {
          return true;
        }
      }
    }
    return false;
  }

  /** F039 批5a-3:场上可移动牌清单(存活角色判定区+装备区平铺,带 owner/zone 标注) */
  private deriveFieldCards(): Array<{ card: Card; ownerId: string; ownerName: string; zone: 'judge' | 'equip' }> {
    const out: Array<{ card: Card; ownerId: string; ownerName: string; zone: 'judge' | 'equip' }> = [];
    for (const p of this.getAlivePlayers()) {
      for (const jc of p.judgeCards) {
        out.push({ card: jc, ownerId: p.id, ownerName: heroDisplayNameOf(p, this), zone: 'judge' });
      }
      for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
        const eq = p.equipment[slot];
        if (eq) {
          out.push({ card: eq, ownerId: p.id, ownerName: heroDisplayNameOf(p, this), zone: 'equip' });
        }
      }
    }
    return out;
  }

  /** F039 批5a-3:移动目的地合法性(引擎权威单点)——存活+非原持有者+延时锦囊同名判定区门(v1)=canUseCard 同判/装备对应槽空(v1 不做替换破坏语义) */
  private isValidMoveDestination(card: Card, zone: 'judge' | 'equip', ownerId: string, destId: string): boolean {
    const dest = this.getPlayer(destId);
    if (!dest || dest.isDead || destId === ownerId) return false;
    if (zone === 'judge') {
      return !dest.judgeCards.some((c) => c.name === card.name);
    }
    for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
      if (card.subType === slot) return !dest.equipment[slot];
    }
    return false;
  }

  /** F039 批5a-3:场上牌移动原语(验证先行调用;延时锦囊判定区搬迁/装备卸槽落空槽,恰移动一次) */
  private moveFieldCard(ownerId: string, destId: string, card: Card, zone: 'judge' | 'equip'): boolean {
    const owner = this.getPlayer(ownerId);
    const dest = this.getPlayer(destId);
    if (!owner || !dest) return false;
    if (zone === 'judge') {
      const idx = owner.judgeCards.findIndex((c) => c.id === card.id);
      if (idx === -1) return false;
      owner.judgeCards.splice(idx, 1);
      dest.judgeCards.push(card);
      return true;
    }
    for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
      if (card.subType === slot && !dest.equipment[slot]) {
        const unequipped = this.unequipCard(owner, card.id);
        if (!unequipped) return false;
        dest.equipment[slot] = unequipped;
        return true;
      }
    }
    return false;
  }

  /**
   * F039 批5a-3 解围(b)(界曹仁):翻回正面时点窗(beginPlayerTurn 翻面拦截位内,
   * turnSkipped 后、nextTurn 前)。官方口径(operator 000475 一手贴文,spec 官方口径
   * 定案#1):「当你从背面翻至正面时，你可以弃置一张牌，然后移动场上一张牌。」
   * 窗链=确认→弃牌窗(v1 手牌,强制,非法兜底首张=反间给牌同款)→源牌窗(候选=全场
   * 判定区+装备区,消息带 owner/zone 列表=观星 listing 先例)→目的地窗(chooseTarget,
   * 合法性引擎权威复检)。V2-A fail-closed:源牌/目的地伪造或非法=移动跳过(弃牌
   * 代价保留,不循环重问);入口门禁=有解围技+有手牌+场上存在合法移动面
   * (hasJieweiMoveFace),门禁不过=零窗零副作用。回合仍跳过(turnSkipped 已发),
   * 窗后 nextTurn 续下家。
   */
  private async doJieweiFlipbackWindow(player: Player): Promise<void> {
    const skill = this.findHeroSkill(player, 'jiewei');
    if (!skill) return;
    const resp = await this.responseManager.askForSkillConfirm(player, this, {
      skillId: skill.id,
      skillName: skill.name,
      hint: '（放弃则正常跳过回合）',
    });
    if (this.status !== 'running' || resp.skillId !== skill.id) return;

    // 强制弃牌窗(入口门禁已查手牌非空;非法/缺省兜底首张)
    const { discardCard } = await this.responseManager.askForJieweiDiscard(player, this);
    if (discardCard) {
      this.discardCards(player.id, [discardCard.id]);
    }

    // 源牌窗(候选=全场判定区+装备区)
    const candidates = this.deriveFieldCards();
    if (candidates.length === 0) return; // 防御(入口门禁后场面变动理论不可达)
    const source = await this.responseManager.askForJieweiFieldCard(player, this, candidates);
    if (!source.card || !source.zone || !source.ownerId) {
      return; // 伪造/缺省=移动跳过(V2-A fail-closed,弃牌代价保留)
    }

    // 目的地窗+引擎权威复检(000249 漏迁补钉 reviewer 实证:ownerName 走英雄名显示
    // 单源——间接站点(变量中转)逃过模板行普查,唯此一处;getPlayer 可缺省时保底
    // 空串,V2-A 下游 isValidMoveDestination 继续兜非法 id)
    const ownerPlayer = this.getPlayer(source.ownerId);
    const ownerName = ownerPlayer ? heroDisplayNameOf(ownerPlayer, this) : '';
    const destResp = await this.responseManager.askForJieweiMoveTarget(player, this, {
      cardName: source.card.name,
      ownerName,
    });
    const destId = (destResp.targetIds && destResp.targetIds[0]) || destResp.targetId;
    if (
      !destId ||
      !this.isValidMoveDestination(source.card, source.zone, source.ownerId, destId)
    ) {
      return; // 非法目的地=移动跳过(V2-A fail-closed,弃牌代价保留)
    }
    const moved = this.moveFieldCard(source.ownerId, destId, source.card, source.zone);
    if (moved) {
      this.eventBus.emit('skillTriggered', {
        skillId: skill.id,
        skillName: skill.name,
        player: player.id,
        movedCardId: source.card.id,
        movedCardName: source.card.name,
        fromPlayer: source.ownerId,
        toPlayer: destId,
      });
    }
  }

  private async finishTurnSetup(currentPlayer: Player): Promise<void> {
    // 判定阶段:乐不思蜀命中跳过出牌(skipPlay);兵粮寸断命中跳过摸牌(skipDraw,军争口径)
    const { skipPlay, skipDraw } = await this.handleDelayedTricks();
    if (this.status !== 'running') return; // 闪电致死可能已终局
    if (currentPlayer.isDead || this.pendingTurnTermination) {
      // 判定阶段死亡:非轮换=isDead(闪电,回合移交下家);
      // F007 轮换=官方三-4 后半:己方回合阵亡换将 → 当前回合终止,直接进入对方回合
      // (新武将不吃本回合剩余阶段,换将摸 4 即全部补偿——信号在此消费)
      this.pendingTurnTermination = false;
      const next = this.nextTurn();
      if (next) await next;
      return;
    }
    // F036 批4b 修单(OQ①):双雄分诊=摸牌决策点(handleDelayedTricks 后、摸牌前)。
    // !skipDraw 门=兵粮命中时「摸牌阶段开始时」时机不存在,窗不弹。发动=跳正常摸牌
    // (官方「改为进行一次判定」,判定获牌即补偿);放弃/超时/非法=零副作用正常摸牌
    // (V2-A provider 不可信,F034「你可以」可选纪律)。
    let shuangxiongActivated = false;
    if (!skipDraw) {
      const shuangxiongSkill = this.findInteractionSkill(currentPlayer, 'optionalConfirm');
      if (shuangxiongSkill) {
        this.startTraceHook?.('turn:shuangxiongConfirm');
        shuangxiongActivated = await this.doShuangxiongConfirm(currentPlayer, shuangxiongSkill);
        if (this.status !== 'running') return; // 判定链终局防御(与头部检查同族)
      }
    }
    if (!skipDraw && !shuangxiongActivated) {
      this.enterDrawPhaseAndDraw(currentPlayer);
    }
    this.phaseMachine.jumpTo(skipPlay ? 'discard' : 'play');
  }

  /**
   * 2026-09-14 operator 实测「周瑜的英姿没生效」根因修:真实对局流进入摸牌相位。
   * 英姿=phaseStart:draw 事件触发技,事件唯一来源=PhaseMachine 进入 draw 相位——
   * 而装配流此前摸牌是 drawCards() 直调+jumpTo('play') 收口,draw 相位从不进入,
   * 事件零发射=英姿死代码(与 V2-D 判定锦囊同族可达性缺口;2026-09-05 闭月批修了
   * 监听挂载面,事件源面漏网,既有测试全靠手动 jumpTo('draw') 驱动=检测器盲区)。
   * 本单点=三条装配路径(快径/观星/finishTurnSetup)统一收口:jumpTo('draw') 发
   * phaseStart:draw(phase 触发技在真实流可达)→ drawPhaseCount() 摸牌。
   * 调用纪律:仅「摸牌阶段真实发生」时进入——skipDraw(兵粮命中)/双雄发动(改为
   * 判定)不调本方法,官方「跳过摸牌阶段」=时机整体不存在,英姿不触发(红钉在案)。
   * 事件面影响:exitPhase('prepare')/'draw' 的 phaseEnd 多发——phaseEnd 触发技全
   * 池为零(2026-09-14 亲查),无技能副作用;client「进入摸牌阶段」日志行新增=免费
   * 可观测性(与判定可见性批同方向)。
   */
  private enterDrawPhaseAndDraw(player: Player): void {
    this.phaseMachine.jumpTo('draw');
    this.drawCards(player.id, this.drawPhaseCount());
  }

  drawCards(playerId: string, count: number): Card[] {
    const player = this.getPlayer(playerId);
    if (!player || player.isDead) return [];

    this.eventBus.emit('drawBefore', { player: playerId, count });
    const cards = this.cardPile.draw(count);
    player.hand.push(...cards);
    this.eventBus.emit('drawAfter', { player: playerId, cards });

    return cards;
  }

  /**
   * F017 调试模式(spec §What-1):指定发牌——cardIds 顺序压 drawPile 顶,
   * 后续摸牌(开局/摸牌阶段/技能)经 drawCards 单点管线依次摸到,全事件链
   * 零 bypass。牌源限公开区域(CardPile.moveCardsToTop),missing 如实返回。
   */
  debugDealTop(cardIds: string[]): { ok: string[]; missing: string[] } {
    const result = this.cardPile.moveCardsToTop(cardIds);
    this.eventBus.emit('debugAction', { cmd: 'dealTop', args: { cardIds }, result });
    return result;
  }

  /**
   * F017 调试模式(spec §What-1):直改血量(钳制 0..maxHp)——不走 damage/heal
   * 事件链(调血=上帝干预,伪装成伤害会触发濒死/技能连锁,违背调试确定性诉求)。
   * 玩家不存在返回 null;0 血不自动触发濒死链(如实落 debugAction 供复盘)。
   */
  debugSetHp(playerId: string, hp: number): number | null {
    const player = this.getPlayer(playerId);
    if (!player) return null;
    const applied = Math.max(0, Math.min(player.maxHp, Math.round(hp)));
    player.hp = applied;
    this.eventBus.emit('debugAction', {
      cmd: 'setHp',
      args: { playerId, hp },
      result: { applied },
    });
    return applied;
  }

  discardCards(playerId: string, cardIds: string[]): Card[] {
    const player = this.getPlayer(playerId);
    if (!player) return [];

    this.eventBus.emit('discardBefore', { player: playerId, cards: cardIds });
    const discarded: Card[] = [];
    for (const cardId of cardIds) {
      const handIdx = player.hand.findIndex((c) => c.id === cardId);
      if (handIdx !== -1) {
        const [card] = player.hand.splice(handIdx, 1);
        discarded.push(card);
        continue;
      }
      for (const [slot, equip] of Object.entries(player.equipment)) {
        if (equip && equip.id === cardId) {
          discarded.push(equip);
          (player.equipment as Record<string, Card | undefined>)[slot] = undefined;
          // F026 债3:装备失去唯一咽喉点——替换旧装(resolveEquip)/过拆/主动弃置/
          // 主公罚弃全经 discardCards。死亡清场直走 cardPile.discardOne 绕行
          // (killPlayer)=官方「死亡时点不再发动技能」零 emit(f026-xiaoji ⑤钉)。
          this.eventBus.emit('equipLost', {
            player: playerId,
            cardId: equip.id,
            cardName: equip.name,
            slot,
          });
          break;
        }
      }
      const judgeIdx = player.judgeCards.findIndex((c) => c.id === cardId);
      if (judgeIdx !== -1) {
        const [card] = player.judgeCards.splice(judgeIdx, 1);
        discarded.push(card);
      }
    }
    this.cardPile.discard(discarded);
    this.eventBus.emit('discardAfter', { player: playerId, cards: discarded });
    return discarded;
  }

  /**
   * operator bug③:玩家主动弃牌唯一入口(协议面)。仅弃牌阶段、且当前回合角色可弃——
   * 官方规则"只有在弃牌阶段才需要/可以弃牌"。内部结算(超额自动弃/装备替换/响应消耗/
   * 技能 cost)一律直走 discardCards 不受此门禁。非法时机零副作用返回 []
   * (协议层不可信,引擎单点权威,V2-A 原则)。
   */
  playerDiscard(playerId: string, cardIds: string[]): Card[] {
    if (this.status !== 'running') return [];
    if (this.phaseMachine.getCurrentPhase() !== 'discard') return [];
    if (this.getCurrentPlayer().id !== playerId) return [];
    // F012 批A(OQ3 引擎单点,管家 001762 更优解):超选权威拒绝——operator
    // 诉求③「不能弃比需弃数量多的牌」的引擎侧防线;req 现查同文件单源,
    // 返回 [] 走两模式 case 'discard' 既有 failed 路径(server 零新增)。
    // 欠选不拒(部分弃=既有语义,推进靠 autoEnd 门禁,client 确认门禁===req)。
    if (cardIds.length > this.getDiscardRequirement(playerId)) return [];
    return this.discardCards(playerId, cardIds);
  }

  /**
   * F001 #7/O1: 已离手卡牌直入弃牌堆(不走三区查找)。
   * 打出的主卡在 useCard/playPhaseLoop 已 splice 离手,三区查无此 id,
   * discardCards 会静默 no-op——主卡落账必须走此直入堆路径。
   */
  discardToPile(card: Card): void {
    this.cardPile.discardOne(card);
    // 奸雄类"获得伤害牌"挂起移交(operator 第四单):claim 在 SkillResolver 结算
    // damageAfter 时登记(此时主卡仍在结算流中、未入堆);本方法是消耗型主卡
    // 落账单一收口,入堆后立即结算 claim——牌移入 claimant 手牌,不滞留弃牌堆。
    const claimantId = this.damageCardClaims.get(card.id);
    if (claimantId) {
      this.damageCardClaims.delete(card.id);
      const [claimed] = this.cardPile.removeFromDiscard([card.id]);
      if (claimed) {
        const claimant = this.getPlayer(claimantId);
        if (claimant && !claimant.isDead) {
          claimant.hand.push(claimed);
        } else {
          this.cardPile.discardOne(claimed); // claimant 死亡/不存在:回退入堆
        }
      }
    }
  }

  /**
   * 奸雄/反馈类技能登记"待获得的伤害牌"。生命周期=登记即短命:登记后主卡一旦
   * discardToPile 落账即移交并删除;若主卡永不落账(结算异常),claim 随对局废弃,
   * 不泄漏到下一局(Game 实例每局新建)。
   *
   * N-F062-1(先写优先):同一张牌的多名 claimant **先写优先**——已有登记时不覆盖。
   * 哨兵前提「奸雄=曹操专属、武将每局唯一」被界曹操入库(`23d0d4b`)打破:双曹操
   * 异 hero 可同局(GameRoom 选将池=全 STANDARD_HEROES),南蛮/万箭/铁索传导同牌
   * 到两名持有者时后写覆盖先写=后者抢牌(r11 A1/A2/A4 实证)。官方一手:先结算者
   * 于 damageAfter 时点即时获得(L4179/L4998/L14281「获得此牌,此牌须继续对其余
   * 目标结算」),牌已被前者拿走则后者不能获得(L5019「不在处理区里,不能发动」)
   * ——一张实体牌只有一个归属,first-wins 即官方语义,无需 claimantId[] 化。
   * 后到的 claim 落空=官方「不能发动」no-op(标准 DSL 侧零改动);界 handler 侧
   * 由窗2 前可执行性检查(见 jiecaocao.ts)在开窗前拦截。
   */
  claimDamageCard(cardId: string, claimantId: string): void {
    if (!this.damageCardClaims.has(cardId)) {
      this.damageCardClaims.set(cardId, claimantId);
    }
  }

  /**
   * N-F062-1 只读 getter:「获得造成此伤害的牌」选项的可执行性检查面——
   * claim 已被他人登记时,该牌在落账时将移交给他人,本角色的获得项不可执行
   * (规则集 §5.25 L4461 选择权条款)。界奸雄窗2 前据此跳过二选一窗直接摸牌。
   */
  getDamageCardClaimant(cardId: string): string | undefined {
    return this.damageCardClaims.get(cardId);
  }

  /**
   * V2-F:CardResponse 消费单点权威收口。应答牌必须 (a) 真在应答者手牌
   * (b) 名匹配询问 cardFilter——两轴都过才离手入弃牌堆并返回被消耗的牌;
   * 任一不过返回 undefined(零副作用,真牌不误耗),消费方按"未出牌"分支处理。
   * 伪造 id / 错名牌应答在此一刀切失效——provider 层不可信,引擎层单点权威(V2-A 原则)。
   *
   * F032 批2:轴2 未过时增 asName 转化通道(显式可选参,真名路径零扰动)——
   * 素材牌经 authorizeTransform 逐轴授权后构造虚拟牌按 asName 结算。授权不成立
   * (无技能/轴不符/cost 不满足/伪造)一律 undefined fail-closed,与错名牌同语义。
   * 克己记账保持在函数内单点:转化打出杀与真名打出杀同单点计数(F021 官方
   * 「打出一张杀」含转化牌),禁调用方分散补记账(R1)。
   * F058(青龙追杀=完整再使用,spec §三记账迁移):+opts.recordSlashPlay(缺省
   * true,全部既有调用面零扰动)——追杀素材消耗显式关掉 F021 打出轴记录:追杀经
   * 内层 resolveSlash 尾部 slashUsedThisTurn_(使用轴,per-player)记账,不双记
   * (克己 F021 判定=使用+打出双轴,追杀入使用轴 ✓ 官方「未使用或打出杀」语义)。
   */
  async takeResponseCard(
    playerId: string,
    cardId: string,
    filter: { types?: string[]; suits?: string[] } | undefined,
    asName?: string,
    opts?: { recordSlashPlay?: boolean },
  ): Promise<Card | undefined> {
    if (!cardId) return undefined;
    const player = this.getPlayer(playerId);
    if (!player) return undefined;
    // F039 批5a-2 解围:素材区双查——手牌优先(原轴1语义零扰动),查无才查装备区
    //(zones:['equip'] 限定技素材域;装备素材真名匹配不可达,走 asName 转化轴)。
    // 两区查无=伪造 id,维持轴1 undefined 零副作用。
    let material: Card | undefined = player.hand.find((c) => c.id === cardId);
    let materialZone: 'hand' | 'equip' = 'hand';
    if (!material) {
      for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
        if (player.equipment[slot]?.id === cardId) {
          material = player.equipment[slot];
          materialZone = 'equip';
          break;
        }
      }
      if (!material) return undefined; // 轴1:伪造 id / 手牌装备区皆无
    }
    // F052 义绝封手牌轴(钩点②):手牌源打出/响应拒(「不能使用或打出手牌」的
    // 打出面;装备素材轴不受扰—— Zones 精确轴授权装备素材照常,F051 涯角
    // hand 分支同位语义)。轴1 伪造 id 校验序不变,本 gate 在素材定位后。
    if (materialZone === 'hand' && isYijueHandLocked(this, playerId)) return undefined;
    let consumed: Card | undefined;
    // F055 同族修单(H1):真名轴 hand 限定——装备素材经本通道只可达转化轴(asName
    // +authorizeTransform zones gate)。F039 批5a-2 装备区查找为解围 transform 开,
    // 无条件作用于全部响应窗:['all']+suits 通配窗(火攻弃牌窗 cardFilter L800)旧码
    // 真名放行装备区同花色牌=官方「弃置一张手牌」违反;且 unequipCard 只卸槽不弃堆、
    // 火攻调用方仅以真值消费返回值=牌体出游戏成 limbo(规则+数据完整性双违反)。
    // 装备真名应答不存在合法面(闪/杀/无懈/代出 token 窗装备名恒不匹配;鬼道判定
    // 替换走专用路径不经本通道)→ 原 equip 真名分支随之删除(f055-response-window-axis A1/A2 红)。
    if (materialZone === 'hand' && cardMatchesResponseFilter(material, filter)) {
      // 轴2 真名通过 → 原路零扰动(asName 存在也被忽略,真名优先)
      const removed = this.discardCards(playerId, [cardId]);
      consumed = removed.length > 0 ? removed[0] : undefined;
    } else {
      // 轴2 未过 → F032 批2 转化通道:无 asName 或授权不成立=无效按放弃
      if (!asName) return undefined;
      // F055 同族修单(H2①):transform 仅具名请求窗——与下发面 deriveTransformOptions
      // 分诊谓词同源同判(types 非空且非 'all',C4 真牌语义红线['all'] 通配窗
      // (火攻弃牌/鬼才替换)与无 filter 窗(拼点)不注入,授权面镜像补口——旧码
      // 伪造 asName 可在此类窗顶替真牌约束)。火攻调用点不透传 asName(L1136 三参
      // 形态=C4 正确形状)是主防线,本 gate 是单点契约完备。
      if (!filter?.types?.length || filter.types.includes('all')) return undefined;
      const authorized = this.authorizeTransform(player, material, asName, materialZone);
      if (!authorized) return undefined;
      // F055 同族修单(H2②):授权虚拟牌对窗 filter 复检——name 轴=asName 重组天然
      // 满足(RESPONSE_TOKEN_TO_NAME 映射),suits/types 轴绑定素材继承 suit;
      // named+suits 未来窗的同族轴洞防御钉(当前无 named+suits 调用面)。
      if (!cardMatchesResponseFilter(authorized, filter)) return undefined;
      consumed = authorized;
      if (materialZone === 'hand') {
        this.discardCards(playerId, [cardId]); // 素材离手入堆(消耗真名素材)
      } else {
        const unequipped = this.unequipCard(player, cardId);
        if (unequipped) this.cardPile.discardOne(unequipped); // 装备素材卸槽入堆
      }
    }
    // F021 克己轴:决斗/南蛮「打出一张杀」权威单点(takeResponseCard types:['slash']
    // 三处调用全走此通道,V2-F 校验通过=真打出),与 slashUsedThisTurn(使用轴,
    // resolveSlash 单点)同构,nextTurn 同位清零
    // F021 review 退回 P1-2:按响应者记账(per-player 前缀)——决斗/南蛮是他人
    // 在吕蒙回合内打出杀的场景,全局单值会把打出记到吕蒙头上误阻断克己
    // F032 批2:asName 转化路径同经此单点(转化打出杀=官方打出一张杀,不双记不漏记)
    // F058:追杀路径显式 opts.recordSlashPlay=false 关账(追杀素材消耗入使用轴,
    // resolveSlash 单点,不双记打出轴——spec §三记账迁移,验权单点 V2-F 三 gate 不动)
    if (consumed && filter?.types?.includes('slash') && (opts?.recordSlashPlay ?? true)) {
      this.setExtraState(
        `slashPlayedThisTurn_${playerId}`,
        ((this.getExtraState(`slashPlayedThisTurn_${playerId}`) as number) || 0) + 1,
      );
    }
    // F051 涯角打出面挂点(显式驱动,流离家族):六窗单源——闪/杀(决斗/南蛮)/
    // 无懈/过拆弃牌/faction 代出真牌离手皆「打出手牌」;装备素材轴(materialZone
    // ='equip')不触发(官方「手牌」语义)。awaited 后返回=嵌套窗(无懈窗既有形态)。
    if (consumed && materialZone === 'hand') {
      await this.tryYajiao(player, consumed);
    }
    return consumed;
  }

  /**
   * F051 涯角:界赵云于回合外使用/打出手牌时(可选)展示牌堆顶一张并交给一名
   * 角色(含自己——BWIKI 缺省语义「一名角色」OQ1 定案);该牌与触发手牌类别
   * 不同→涯角主弃置一张手牌(官方义务弃:强制窗兜底首张=据守/反间纪律;手牌空
   * 自然豁免)。双挂点:①takeResponseCard 尾部(打出面,六窗单源);②askForPeach
   * 手牌分支(使用面:濒死窗真桃/酒/急救转化素材离手;装备素材轴不触发)。
   * 非界赵云局首行短路零开销;嵌套窗=无懈窗既有形态。AI 轴:optionalConfirm
   * 三 provider default 不发动=保守天然(F034 同族),智能策略留档(spec OQ2)。
   */
  async tryYajiao(actor: Player, playedCard: Card): Promise<void> {
    const hero = getHeroById(actor.heroId) ?? this.heroRegistry?.getHero(actor.heroId);
    if (!hero?.skills.some((s) => s.id === 'yajiao')) return;
    if (this.status !== 'running' || actor.isDead) return;
    if (this.getCurrentPlayer()?.id === actor.id) return; // 回合外门(outOfTurn)
    const resp = await this.responseManager.askForSkillConfirm(actor, this, {
      skillId: 'yajiao',
      skillName: '涯角',
      hint: `（触发牌【${playedCard.name}】：展示牌堆顶一张并交给一名角色）`,
    });
    if (this.status !== 'running' || resp.skillId !== 'yajiao') return;
    const flipped = this.cardPile.removeTop(1)[0];
    if (!flipped) return; // 堆空链终止(fail-closed v1 边界)
    const targetResp = await this.responseManager.askForYajiaoTarget(actor, this, flipped.name);
    const submitted = targetResp.targetIds;
    const target =
      Array.isArray(submitted) && submitted.length === 1 ? this.getPlayer(submitted[0]) : undefined;
    if (!target || target.isDead) return; // 目标权威校验 fail-closed(伪造/超时零副作用)
    target.hand.push(flipped); // 翻出的牌自堆顶移交目标手牌(展示已公开)
    this.eventBus.emit('skillTriggered', {
      skillId: 'yajiao',
      skillName: '涯角',
      player: actor.id,
      target: target.id,
      data: {
        playedCardId: playedCard.id,
        flippedCardId: flipped.id,
        flippedCardName: flipped.name,
      },
    });
    // 类别比对(CardType 三枚举):异→强制弃一张(官方「你弃置一张牌」义务弃;
    // 手牌空豁免短路=窗不下发)
    if (flipped.type !== playedCard.type && actor.hand.length > 0) {
      const discardResp = await this.responseManager.askForYajiaoDiscard(
        actor,
        this,
        flipped.name,
        playedCard.name,
      );
      const chosen = discardResp.chosenCardId
        ? actor.hand.find((c) => c.id === discardResp.chosenCardId)
        : undefined;
      const toDiscard = chosen ?? actor.hand[0];
      const idx = actor.hand.findIndex((c) => c.id === toDiscard.id);
      if (idx >= 0) {
        actor.hand.splice(idx, 1);
        this.cardPile.discardOne(toDiscard);
      }
    }
  }

  /**
   * F032 批3 子块B:装备素材卸槽单点(恰离区一次,槽位置空;入堆由调用方
   * cardPile.discardOne 落账)。四槽位查找,查无返回 undefined(零副作用)。
   */
  private unequipCard(player: Player, cardId: string): Card | undefined {
    const eq = player.equipment;
    for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
      if (eq[slot]?.id === cardId) {
        const card = eq[slot]!;
        eq[slot] = undefined;
        return card;
      }
    }
    return undefined;
  }

  /**
   * F032 批2:响应窗转化授权单点(C3 转化源技能特定,禁全局白名单泛化)。
   * 授权轴:①玩家技能 S 的 playAs 轴全集(effect.asNames,缺省回退 cardName——
   * 单向技显式声明单轴为同族统一形态)含 asName;②素材满足 S 的 cost 逐轴
   * (颜色 filter.color=V2-C 真源;zones 含 hand——本通道素材限手牌,急救红装
   * 当桃 equip 素材留批3);③outOfTurn 轴(skill.filter,急救「你的回合外」)
   * 拦截自家回合。不读 trigger——响应窗转化不属相位流,phaseStart:play 声明
   * 不得构成授权门(spec 复审补正 a)。授权成立返回虚拟牌(C5:name/type/subType
   * 按目标牌库模板 getCardTemplateByName——元素不随素材转移,suit/number/id 继承
   * 素材);不成立返回 undefined。
   *
   * F032 批3:private → public——prepareAsPlay 技能授权分支(CardEffectResolver)
   * 与响应窗(takeResponseCard/askForPeach)共用同一授权单点,不复制判式;public 化
   * 与 takeResponseCard/deriveTransformOptions 既有公共权威面同构。
   */
  authorizeTransform(
    player: Player,
    material: Card,
    asName: string,
    materialZone: 'hand' | 'equip' = 'hand',
    handlerTransformSkill?: string,
  ): Card | undefined {
    const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
    if (!hero) return undefined;
    // F053:handler 归属显式授权分支(UseAsOptions.handlerTransformSkill 透传)——
    // 自定义 handler 内部转化(国色界版「♦→乐不思蜀」)的技能归属授权。客户端通道
    // (playCard{asCardName}/响应窗)不可达本参数,三参形态对无 playAs 声明技恒
    // undefined=AC-10 防绕行语义不破(限一次/分支/摸牌仅可经 handler)。归属校验
    // =持有+失效单源谓词(nit4b 纪律:授权面判失效,locked 豁免在谓词内);素材
    // 轴校验已在 handler 先验(cost∈手牌♦/目标/限一次),此处不重复判轴。
    if (handlerTransformSkill !== undefined) {
      // F053 修单-3(review 000102 P3 实锤:归属轴原无作用域——任意持有技×任意
      // 花色×任意名全放行,防线只剩注释纪律):作用域护栏=归属轴只认已注册自定义
      // handler 的技(SkillResolver.hasCustomHandler,id 名副其实),非 handler 技
      // 经 handlerTransformSkill 形参一律 fail-closed(与三参无 playAs 声明同形)。
      // 新增使用面必须 handler 内部调用并注明技能归属。[nit4d 措辞统一:形参按位序
      // 第 5(materialZone 默认参排第 4),统一写形参名免歧义]
      if (!this.skillResolver.hasCustomHandler(handlerTransformSkill)) return undefined;
      const attributed = hero.skills.find((s) => s.id === handlerTransformSkill);
      if (!attributed || isSkillInvalidated(this, player.id, attributed)) return undefined;
      const template = getCardTemplateByName(asName);
      return {
        ...material,
        name: asName,
        type: template?.type ?? 'basic',
        subType: template?.subType,
        materialCard: material, // §7.6:虚拟牌携带实体素材,持久区/预虚拟化出口回归实体
      };
    }
    for (const skill of hero.skills) {
      // F052 nit4b:失效轴 × playAs 授权单点——非锁定技失效期整技不可用(官方「所有
      // 非锁定技失效」),与 canTrigger 失效 gate 同形(locked 豁免)。急救/解围等显式
      // 驱动窗不经 canTrigger,授权单点即其唯一失效收口(下发面 deriveTransformOptions
      // 同源补口,授权不成立的面不下发);批2「显式驱动窗唯涅槃可达」前提废止
      // (reviewer G1 探针实锤,spec 记档)。nit4c:判定迁单源谓词 isSkillInvalidated。
      if (isSkillInvalidated(this, player.id, skill)) continue;
      for (const effect of skill.effect ?? []) {
        const record = effect as Record<string, unknown>;
        if (record.type !== 'playAs') continue;
        const axes = (record.asNames as string[] | undefined) ?? (record.cardName ? [record.cardName as string] : []);
        if (!axes.includes(asName)) continue;
        // F032 批2a(operator 000092):素材名轴——逆名轴(axes−asName)非空时素材名必须命中
        // (龙胆当闪素材限真杀,桃/无懈不得充数);单轴技(武圣/急救)逆集空=颜色轴同族不变。
        // 与 deriveTransformOptions 下行 materialNames / 声明通道素材过滤三处同源。
        const inverseAxes = axes.filter((a) => a !== asName);
        if (inverseAxes.length > 0 && !inverseAxes.includes(material.name)) continue;
        const cost = skill.cost?.find((c) => (c as Record<string, unknown>).type === 'playCard') as
          | Record<string, unknown>
          | undefined;
        const costFilter = cost?.filter as Record<string, unknown> | undefined;
        if (costFilter?.color === 'red' && !(material.suit === 'heart' || material.suit === 'diamond')) continue;
        if (costFilter?.color === 'black' && !(material.suit === 'spade' || material.suit === 'club')) continue;
        // F039 批5b:suit 精确轴(国色「方片牌」)——color 轴(红/黑二值)表达不了单花色,
        // 随花色声明精确门;与 deriveTransformOptions 下行/deriveSkillTransformAxes 声明通道三处同源
        if (typeof costFilter?.suit === 'string' && material.suit !== costFilter.suit) continue;
        // F032 批3 子块B:zones 精确轴——按调用方声明的素材所在区(materialZone
        // 参数,缺省 hand)对 zones 判定,授权面不猜素材位置(prepareAsPlay 双调用
        // 时点 canUseCard/resolve 之间素材会离手,按位置判会误拒第二次调用)。旧码
        // 只看 zones 声明含 'hand'(装备素材全放行,消费面 hand 门兜底未暴露);子块B
        // 打开装备消耗路径后此轴收紧:急救(zones=['hand','equip'])红装当桃成立,
        // 缺省 ['hand'] 技装备素材拒——现池真英雄仅龙胆(名轴惰性,本刀对它不可
        // 观测=N-F056-1 假绿陷阱,负面钉检测器已迁测试内合成技);武圣/奇袭 F056
        // 已挂 zones ['hand','equip'] 不在此列
        const zones = (cost?.zones as string[] | undefined) ?? ['hand'];
        if (!zones.includes(materialZone)) continue;
        // outOfTurn 轴:与 deriveTransformOptions 双路同源(下发面与授权面同判)
        if (skill.filter?.outOfTurn === true && this.getCurrentPlayer()?.id === player.id) continue;
        // F032 批3:虚拟牌 name/type/subType 按目标牌库模板(批2 硬编码 basic——
        // 奇袭当过拆为 trick,若硬编码 basic 则 resolve 的无懈窗分支按 type 短路
        // =转化过拆不无懈窗偏差);suit/number/id 继承素材(C5 同批2)
        const template = getCardTemplateByName(asName);
        return {
          ...material,
          name: asName,
          type: template?.type ?? 'basic',
          subType: template?.subType,
          materialCard: material, // §7.6:虚拟牌携带实体素材,持久区/预虚拟化出口回归实体
        };
      }
    }
    // F036 批4b:动态当决斗授权(双雄,主设计点)——静态 playAs DSL 不可表达
    // 「与判定结果颜色不同」动态条件,授权并入本单点(spec 设计注②,批3 public 化
    // 单点先例:响应窗/出牌阶段/未来消费零分叉)。登记读 extraState per-player 键
    // (装配头确认窗发动成功写入):无登记=不可;同色=不可;异色=虚拟决斗授权。
    // 「一张」=持续授权(留观③裁定翻转:登记本回合不清零,出牌后不清零,自然上限
    // =异色手牌数;nextTurn 边界清)。武圣「一张红色牌」引擎持续授权先例同判(句式
    // 同构应同判,spec 三证据①)。interaction 标记查技(非 skill id 硬编码,观星/
    // 雷击再抽象惯例);asName+键名共同绑定双雄语义(当前池唯一 optionalConfirm 技)。
    // 素材域=手牌(官方「与判定结果颜色不同的一张手牌」)。F055 回审修单批(B3a,
    // reviewer 000266 探针实证):旧注释「useCard 通道 card 恒从 hand 取,materialZone
    // 缺省 hand 即对」前提被 F055 素材双查打破——装备区素材可达本分支授权(静态循环
    // zones 轴有判,动态分支漏),伪造 useCard(装备牌,{asName:'决斗'}) 越权消耗装备。
    // materialZone gate 与静态循环 zones 轴同判同源。
    const confirmSkill = hero.skills.find((s) => s.interaction?.type === 'optionalConfirm');
    // F052 nit4b:双雄动态授权同单点同根——失效态非锁定技动态面同拒(locked 豁免同形)。
    // 双雄 effect 空=静态循环 gate 零命中,动态登记授权分支必须独立补口,授权单点零旁路。
    // nit4c:判定迁单源谓词(locked 豁免在谓词内,下j 钉)。
    const confirmBlocked = confirmSkill !== undefined && isSkillInvalidated(this, player.id, confirmSkill);
    if (confirmSkill && asName === '决斗' && !confirmBlocked && materialZone === 'hand') {
      const judgeColor = this.getExtraState(`shuangxiongJudgeColor_${player.id}`);
      if (typeof judgeColor === 'string') {
        const materialColor =
          material.suit === 'heart' || material.suit === 'diamond' ? 'red' : 'black';
        if (materialColor !== judgeColor) {
          const template = getCardTemplateByName(asName);
          return {
            ...material,
            name: asName,
            type: template?.type ?? 'basic',
            subType: template?.subType,
            materialCard: material, // §7.6:虚拟牌携带实体素材,持久区/预虚拟化出口回归实体
          };
        }
      }
    }
    return undefined;
  }

  /**
   * F032 批2:响应窗转化素材选项推导(AC-5 窗型分诊,prompt 下行单源)。
   * filter 驱动而非窗型白名单(R2 未来「当无懈」技能自动获得通道):仅具名请求窗
   * (types 非空且非 'all')有转化语义——拼点窗(无 filter,C4 真牌语义红线)与
   * ['all'] 通配窗(鬼才替换/火攻弃牌)天然不分诊;无懈窗无标准转化技天然空集。
   * 轴匹配=虚拟牌(asName, C5 形态)过 cardMatchesResponseFilter 同轴判定;颜色轴
   * 随选项下发(cost.filter 真源),client 高亮素材面与授权单点同源消费。
   */
  deriveTransformOptions(playerId: string, filter: { types?: string[]; suits?: string[] } | undefined): TransformOption[] {
    const types = filter?.types ?? [];
    if (types.length === 0 || types.includes('all')) return [];
    const player = this.getPlayer(playerId);
    if (!player) return [];
    const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
    if (!hero) return [];
    const isOwnTurn = this.getCurrentPlayer()?.id === player.id;
    const options: TransformOption[] = [];
    const seen = new Set<string>();
    for (const skill of hero.skills) {
      // F052 nit4b:失效轴下发面同源补口(授权不成立的面不下发,authorizeTransform 同判)
      // nit4c:判定迁单源谓词 isSkillInvalidated。
      if (isSkillInvalidated(this, player.id, skill)) continue;
      for (const effect of skill.effect ?? []) {
        const record = effect as Record<string, unknown>;
        if (record.type !== 'playAs') continue;
        // outOfTurn 轴:与 authorizeTransform 同源(授权不成立的面不下发)
        if (skill.filter?.outOfTurn === true && isOwnTurn) continue;
        const axes = (record.asNames as string[] | undefined) ?? (record.cardName ? [record.cardName as string] : []);
        const cost = skill.cost?.find((c) => (c as Record<string, unknown>).type === 'playCard') as
          | Record<string, unknown>
          | undefined;
        const color = (cost?.filter as Record<string, unknown> | undefined)?.color as string | undefined;
        const suit = (cost?.filter as Record<string, unknown> | undefined)?.suit as string | undefined;
        for (const asName of axes) {
          // 虚拟牌按窗 filter 同轴匹配(C5 形态;name 轴映射回牌名比对)
          const virtualMatches = cardMatchesResponseFilter(
            { id: `__transform_${asName}`, name: asName, suit: 'spade', number: 0, type: 'basic' },
            filter,
          );
          if (!virtualMatches) continue;
          const key = `${skill.id}:${asName}`;
          if (seen.has(key)) continue;
          seen.add(key);
          // F032 批2a:素材名轴随选项下发(与 authorizeTransform 逆轴同判同源),
          // client 徽章/AI 素材选择同源消费;单轴技逆集空=不挂字段(零污染)
          const materialNames = axes.filter((a) => a !== asName);
          // F032 批4:zones 素材区轴随选项下发(cost.zones 真源)——仅含 'equip'
          // 时挂字段(零污染:缺省 hand 技形状零变化,f032-b2 AC-5 精确形状即护栏);
          // 装备素材选牌的授权信息源,与 authorizeTransform materialZone 轴同判同源
          const zones = (cost?.zones as string[] | undefined) ?? ['hand'];
          options.push({
            skillId: skill.id,
            skillName: skill.name,
            asName,
            ...(materialNames.length > 0 ? { materialNames } : {}),
            ...(color ? { color } : {}),
            ...(suit ? { suit } : {}), // F039 批5b:花色轴随选项下发(零污染,缺省不挂)
            ...(zones.includes('equip') ? { zones } : {}),
          });
        }
      }
    }
    return options;
  }

  /**
   * F032 批6:出牌阶段可出性权威投影(存在量词语义,deriveTransformOptions 同族
   * 命名先例)——实现在 CardEffectResolver.derivePlayableCardIds(canUseCard 单源
   * 所在,存在量词包装零新增规则)。消费方:server 投影层随 viewer 状态下行,
   * 时机门(当前行动者+出牌阶段)是 server 职责,本面 player-scoped 不设限。
   */
  derivePlayableCardIds(playerId: string): string[] {
    const player = this.getPlayer(playerId);
    if (!player) return [];
    return this.getCardEffectResolver().derivePlayableCardIds(player);
  }

  async damage(info: DamageInfo): Promise<boolean> {
    // V2-H 余留② R1(砚砚复审):终局后伤害结算单点切断——死亡路径 damageAfter 前移后,
    // 刚烈等 fire-and-forget 反噬链经 drainPendingChains 落在已 finished 棋盘上,可把
    // 主公反噬致死并经 checkVictory 翻转 winner,还会对已终局对局发濒死求桃 prompt。
    // 正常流中 finished 只出现在末次 killPlayer 之后,本守卫零误伤。
    if (this.status === 'finished') return false;
    const target = this.getPlayer(info.target);
    if (!target || target.isDead) return false;

    const event = this.eventBus.emit('damageBefore', {
      source: info.source,
      target: info.target,
      amount: info.amount,
      element: info.element,
    });
    if (event.cancelled) return false;

    // F010 批3:连环状态快照须在扣血前取——死亡路径 killPlayer 会重置 isChained,
    // 传导触发判定若用结算后的字段会漏掉"劈死横置起点"的官方传导场景。
    const originChained = target.isChained;

    // F010 批3 藤甲轴(M4):佩戴者受到的火焰伤害+1。挂 damage() 内单点——火攻 fire/
    // 火杀(subType 轴)/闪电链路/连环传导 fire 全部天然覆盖;逐节点独立生效(传导
    // 广播到每个节点再过本轴,官方"传导伤害对节点仍是一次受到的火焰伤害")。
    // 批3 review B2 修复:官方 FAQ——青釭剑「使用【杀】无视防具,不发动 +1 伤害的
    // 效果」→ 来源持青釭剑的杀伤害压制 +1,三条件收窄:①非 derived(传导伤害对
    // 节点=独立新结算,不受来源武器压制,官方"传导伤害相对独立");②cardName 轴只
    // 认【杀】(火攻/AOE 火伤不受青釭剑影响,照常 +1);③来源存活可达(source 缺省
    // 的无主伤害不压制)。
    const qinggangSuppressesBonus =
      !info.derived &&
      info.cardName === '杀' &&
      info.source !== undefined &&
      this.getPlayer(info.source)?.equipment.weapon?.name === '青釭剑';
    const vineArmorBonus =
      target.equipment.armor?.name === '藤甲' &&
      info.element === 'fire' &&
      !qinggangSuppressesBonus
        ? 1
        : 0;
    const dealtAmount = info.amount + vineArmorBonus;

    target.hp -= dealtAmount;
    // damageTaken/damageAfter 载荷携带实际伤害额(含藤甲+1)——官方"受到 X 点伤害后"
    // 技能按实际伤害响应;damageBefore 保持声明额(技能干预在防具轴之前)。
    this.eventBus.emit('damageTaken', { ...info, amount: dealtAmount });

    // F060:死亡路径标记——true=无人救死亡,KOF 换将/常规死亡;该路径不再发
    // damageAfter(官方 flow/death:死者不得发动全族「受到伤害后」技)
    let diedInDying = false;

    if (target.hp <= 0) {
      diedInDying = await this.enterDyingState(target.id, info.source);
    }

    // F060:存活/救活路径在此 emit damageAfter(濒死被桃救回=「除非被救回」官方
    // FAQ 口径,四技照常发动,D5 对照护栏);死亡路径由 diedInDying 短路跳过。
    if (!diedInDying) {
      this.eventBus.emit('damageAfter', { ...info, amount: dealtAmount });
    }
    // V2-G:damageAfter 链(刚烈判定→替换窗→反噬)tracked,等落定再返回——
    // 调用方 await damage() 即观察到全部链式副作用(判定牌随机面已收敛为真牌面)
    await this.drainPendingChains();

    // F010 批3 连环传导轴(M3):横置角色受到属性伤害(fire/thunder)→ 向其余横置角色
    // 逐节点广播同来源同渠道同属性同额伤害 → 结算后全体解除。挂 damage() 尾部单点:
    // 闪电 thunder(V2-D 正规链 L1148)/火攻 fire(批2)/未来属性杀天然覆盖,勿在
    // resolveSlash 等调用方重复挂。derived 门=单次广播防 A-B-C 环递归(spec Risk 表);
    // 触发时点在起点伤害完全结算(濒死响应/技能链落定)之后——官方逐节点顺序语义
    // (管家 001655 观察+BWIKI 官方传导定义原文佐证)。
    if (!info.derived && originChained && (info.element === 'fire' || info.element === 'thunder')) {
      await this.resolveChainDamage(target, { ...info, amount: dealtAmount });
    }
    return true;
  }

  /**
   * F010 批3:连环传导单次广播。起点(含死亡路径)伤害结算完成后,按座次顺序
   * (官方"逆时针依次"的引擎对应)对其余横置角色逐个走完整 damage() 链——
   * 逐节点含濒死挂点(途中濒死先响应桃再继续传导,管家 001655 观察轴);
   * derived=true 不再触发二次传导;全员结算后统一解除连环(spec Risk 表定案
   * "触发即全体结算后全体重置")。
   */
  private async resolveChainDamage(origin: Player, payload: DamageInfo): Promise<void> {
    const chainedOthers = this.getAlivePlayers().filter((p) => p.isChained && p.id !== origin.id);
    for (const node of chainedOthers) {
      if (node.isDead) continue; // 传导途中死亡边界(链式反噬等极端路径)
      await this.damage({ ...payload, target: node.id, derived: true });
    }
    origin.isChained = false;
    for (const node of chainedOthers) node.isChained = false;
  }

  /**
   * F027 债5:拼点——发起方与目标各选 1 张手牌揭示,点数大者赢;点数相同=发起方
   * 没赢(官方规则集口径,边界红测钉)。拼点牌双双置入弃牌堆(揭示后统一落账,
   * discardCards 咽喉单点,reviewer OQ③ 倾向;官方拼点牌置入弃牌堆非弃置,重铸
   * 同族坑记在案)。串行双选窗与官方「同时亮牌」结果等价:双私有选择无交互
   * (spec 定案)。AI 应答:title='拼点' 结构化窗标识(F010 先例),三 provider 按此
   * 分流选最大点数。
   * 前提:双方存活且手牌≥1(0 手牌不可发起/不可被发起)——不满足返回 null。
   */
  async pindian(initiatorId: string, targetId: string): Promise<{ initiatorWins: boolean } | null> {
    const initiator = this.getPlayer(initiatorId);
    const target = this.getPlayer(targetId);
    if (!initiator || !target || initiator.isDead || target.isDead) return null;
    if (initiator.hand.length === 0 || target.hand.length === 0) return null;

    const pickPindianCard = async (responder: Player): Promise<Card | null> => {
      const prompt: GamePrompt = {
        type: 'respondCard',
        message: `${heroDisplayNameOf(responder, this)} 请选择一张手牌作为拼点牌`,
        title: '拼点',
      };
      const response = await this.responseManager.getProvider().askForResponse(prompt, responder, this);
      // V2-A provider 不可信:应答牌必须真实在应答者手中(askForPeach 同款权威校验)
      if (response.type !== 'respondCard' || !response.card) return null;
      return responder.hand.find((c) => c.id === response.card!.id) ?? null;
    };

    const initiatorCard = await pickPindianCard(initiator);
    if (!initiatorCard) return null;
    const targetCard = await pickPindianCard(target);
    if (!targetCard) return null;

    // 揭示:点数大者赢,相同=发起方没赢(边界:严格大于)
    const initiatorWins = initiatorCard.number > targetCard.number;
    this.eventBus.emit('skillTriggered', {
      skillId: 'pindian',
      skillName: '拼点',
      player: initiatorId,
      targetIds: [targetId],
      data: {
        initiatorCardId: initiatorCard.id,
        initiatorNumber: initiatorCard.number,
        targetCardId: targetCard.id,
        targetNumber: targetCard.number,
        initiatorWins,
      },
    });

    // 揭示后统一落账:拼点牌离手置入弃牌堆(discardCards=真实落账咽喉单点)
    this.discardCards(initiatorId, [initiatorCard.id]);
    this.discardCards(targetId, [targetCard.id]);
    return { initiatorWins };
  }

  heal(info: HealInfo): boolean {
    const target = this.getPlayer(info.target);
    if (!target || target.isDead || target.hp >= target.maxHp) return false;

    const event = this.eventBus.emit('healBefore', { ...info });
    if (event.cancelled) return false;

    const actualAmount = Math.min(info.amount, target.maxHp - target.hp);
    target.hp += actualAmount;
    this.eventBus.emit('healAfter', { ...info, amount: actualAmount });
    return true;
  }

  async killPlayer(playerId: string, killerId?: string): Promise<void> {
    const player = this.getPlayer(playerId);
    if (!player) return;

    this.eventBus.emit('dieBefore', { player: playerId, killer: killerId });
    player.isDead = true;
    // F010 批3:官方死亡=武将牌重置——横置/翻面随死亡解除(传导快照在 damage()
    // 扣血前取,死亡起点的传导触发不受本重置影响)
    player.isChained = false;
    player.isTurnedOver = false;
    // F015:阵亡即亮身份牌——dieAfter 附真实 identity=官方唯一合法泄漏点。
    // killPlayer 是唯一死亡出口(KOF 换将同经此),附载即全出口覆盖;
    // 呈现门禁(KOF/1v1 不呈现)在 client 层,引擎只保数据完整性。
    this.eventBus.emit('dieAfter', { player: playerId, killer: killerId, identity: player.identity });

    // F039 批5c:行殇——dieAfter 后、清牌前同步拦截(OQ2 定案#6:emit 时三区牌均在
    // 身,现成拦截窗)。V2-D 同步前缀契约(据守 endDiscardPhase 同款):**同步预查持有
    // 人存在才进异步段**——无行殇局零 await 注入(await 表达式本身即微任务边界),
    // 原同步清算路径逐字保持;唯一非 test 调用点 enterDyingState 已随本批改 await。
    if (
      this.status === 'running' &&
      this.getAlivePlayers().some((p) => p.id !== playerId && !!this.findHeroSkill(p, 'xingshang'))
    ) {
      await this.doXingshangWindow(player);
    }

    this.discardCards(playerId, player.hand.map((c) => c.id));

    for (const key of Object.keys(player.equipment)) {
      const equip = player.equipment[key as keyof typeof player.equipment];
      if (equip) {
        this.cardPile.discardOne(equip);
      }
    }
    player.equipment = {};

    this.cardPile.discard(player.judgeCards);
    player.judgeCards = [];

    // F001 #3 击杀奖励(官方死亡结算末步=奖惩,清场之后、胜负判定之前):
    // - 任何角色杀死反贼 → 凶手立即摸三张牌(无来源/自杀不结算)
    // - 主公杀死忠臣 → 主公弃置所有手牌和已装备的牌(官方奖惩口径不含判定区——
    //   判定区是悬置结算区,乐不思蜀/闪电不随惩罚清除;死亡清场才含判定区,复审 R1 定案)
    // F007 批2 裁定(review 2026-09-04):轮换面免奖惩——「杀反贼摸3」是身份局语义
    // (阵亡=出局→奖励凶手),轮换制阵亡≠出局,杀替补前将白摸3的通胀破坏官方换将制
    // 平衡初衷;官方 OL 规则页无奖惩条款。门禁=阵亡者 lineup 存在(该将属轮换面)。
    const rotationDeath = (player.lineup?.length ?? 0) > 0;
    const killer = killerId && killerId !== playerId ? this.getPlayer(killerId) : undefined;
    if (killer && !killer.isDead && !rotationDeath) {
      if (player.identity === 'rebel') {
        this.drawCards(killer.id, 3);
      } else if (killer.identity === 'lord' && player.identity === 'loyalist') {
        this.discardCards(killer.id, [
          ...killer.hand.map((c) => c.id),
          ...Object.values(killer.equipment)
            .filter((c): c is Card => !!c)
            .map((c) => c.id),
        ]);
      }
    }

    // F007 轮换制(官方三-3):lineup 未耗尽 → 换将上场,不终局。复活使 isDead 翻回
    // false,checkVictory 的存活判定天然实现「3 将全灭才 endGame」——胜负判定无需分支。
    const replaced = this.tryReplaceHero(player);
    if (replaced && this.status === 'running' && this.getCurrentPlayer().id === playerId) {
      // 官方三-4 后半:己方回合阵亡(被闪电、刚烈等)→ 换将后当前回合终止,直接进入
      // 对方回合。置延迟信号由回合装配/驱动层在异步链落定后消费(见字段注释)。
      this.pendingTurnTermination = true;
    }

    this.checkVictory();
  }

  /**
   * F039 批5c:行殇——死者三区牌(手牌+装备区+判定区,OQ2 定案=官方通行口径)夺入
   * 行殇持有者手牌。dieAfter emit 后、清牌前同步拦截(此时三区牌均在身);放弃/超时/
   * 终局=照常入堆(消耗语义,V2-A 纵深:skillId 权威复检)。死亡夺牌不发 equipLost
   * (死亡时点不再发动技能=:888 死亡纪律同款)。KOF 换将阵亡同经 killPlayer=可夺
   * (v1 定案:官方换将制收牌技先例)。
   * V2-D 同步前缀契约:无持有者/死者本人即持有者=零 await 注入,同步清算路径零扰动。
   */
  private async doXingshangWindow(dead: Player): Promise<void> {
    // F052 nit4c 失效轴入口门(G5)+nit4d nitc-c 多座择优(000112 回审 nit):find 条件
    // 折入单源谓词——首座持有者失效期跳过找下一位,而非整窗放弃(名册同将多座可达,
    // 下k 钉);谓词=键名+locked 豁免唯一收口(「所有非锁定技失效」)。
    const holder = this.getAlivePlayers().find((p) => {
      if (p.id === dead.id) return false;
      const skill = this.findHeroSkill(p, 'xingshang');
      return !!skill && !isSkillInvalidated(this, p.id, skill);
    });
    if (!holder) return;

    // 夺取三区(先离区再询问——放弃时统一入堆,避免与后续清牌双重处理)
    // N-R2-1(Q3):判定区牌出区归实体——行殇获得的是实体牌(♦杀),虚拟乐到手可
    // 当真乐再使用=放大面(顺手牵羊出口同族)。手牌/装备槽恒实体,map 无害。
    const seized: Card[] = [...dead.hand];
    for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
      const eq = dead.equipment[slot];
      if (eq) seized.push(eq);
    }
    seized.push(...dead.judgeCards.map((c) => c.materialCard ?? c));
    dead.hand = [];
    dead.equipment = {};
    dead.judgeCards = [];

    const resp = await this.responseManager.askForSkillConfirm(holder, this, {
      skillId: 'xingshang',
      skillName: '行殇',
      hint: `（确认后获得 ${heroDisplayNameOf(dead, this)} 的所有牌，共 ${seized.length} 张；放弃则照常置入弃牌堆）`,
    });
    if (this.status !== 'running' || resp.skillId !== 'xingshang') {
      this.cardPile.discard(seized);
      return;
    }
    holder.hand.push(...seized);
    this.eventBus.emit('skillTriggered', {
      skillId: 'xingshang',
      skillName: '行殇',
      player: holder.id,
      data: { deadId: dead.id, deadName: dead.name, count: seized.length },
    });
  }

  /**
   * F007 换将上场(官方三-3 逐字:展示下一位出场武将,体力补满,立刻摸4张;
   * 弃三区已由 killPlayer 完成)。lineup 耗尽返回 false(isDead 保持 true →
   * checkVictory 正常终局)。事件载荷:playerId/prevHeroId/newHeroId/remaining(剩余数)。
   */
  private tryReplaceHero(player: Player): boolean {
    const lineup = player.lineup;
    if (!lineup || player.lineupIndex === undefined) return false;
    const nextIdx = player.lineupIndex + 1;
    if (nextIdx >= lineup.length) return false;

    const prevHeroId = player.heroId;
    const nextHeroId = lineup[nextIdx];
    const hero = getHeroById(nextHeroId) ?? this.heroRegistry?.getHero(nextHeroId);
    player.lineupIndex = nextIdx;
    player.heroId = nextHeroId;
    player.maxHp = hero?.maxHp ?? 4;
    player.hp = player.maxHp;
    player.gender = hero?.gender ?? 'male';
    player.isDead = false;
    player.isChained = false;
    player.isTurnedOver = false;

    this.eventBus.emit('heroReplaced', {
      playerId: player.id,
      prevHeroId,
      newHeroId: nextHeroId,
      remaining: lineup.length - nextIdx - 1,
    });
    this.drawCards(player.id, 4);
    return true;
  }

  /** F007:回合终止信号观察口——server GameRoom(批 2)/offline AI(批 3)驱动层消费 */
  isTurnTerminationPending(): boolean {
    return this.pendingTurnTermination;
  }

  /**
   * F007 平衡条款:先手首个回合摸牌-1(官方三-2;先手=座位序第 1 位,review 批 1 微决策
   * 裁定记档 spec §二)。摸牌阶段单源门禁——beginPlayerTurn 三条装配路径(同步快径/
   * 观星/finishTurnSetup)统一取此处,禁止散落硬编码 2。
   */
  private drawPhaseCount(): number {
    const isFirstTurn = this.turnsBegun <= 1;
    return this.isRotationActive() && isFirstTurn ? 1 : 2;
  }

  private isRotationActive(): boolean {
    return this.players.some((p) => (p.lineup?.length ?? 0) > 1);
  }

  getState(): GameState {
    return {
      players: this.players.map((p) => ({ ...p })),
      currentTurnIndex: this.currentTurnIndex,
      currentPhase: this.phaseMachine.getCurrentPhase() || 'end',
      cardPile: this.cardPile.getDrawPile() as Card[],
      discardPile: this.cardPile.getDiscardPile() as Card[],
      roundNumber: this.roundNumber,
      extraState: this.extraState,
    };
  }

  getCurrentPlayer(): Player {
    return this.players[this.currentTurnIndex];
  }

  getPlayer(playerId: string): Player | undefined {
    return this.players.find((p) => p.id === playerId);
  }

  getAlivePlayers(): Player[] {
    return this.players.filter((p) => !p.isDead);
  }

  getPlayersByIdentity(identity: Identity): Player[] {
    return this.players.filter((p) => p.identity === identity && !p.isDead);
  }

  getStatus(): GameStatus {
    return this.status;
  }

  getWinner(): Identity | null {
    return this.winner;
  }

  getEventBus(): EventBus {
    return this.eventBus;
  }

  getSkillResolver(): SkillResolver {
    return this.skillResolver;
  }

  getResponseManager(): ResponseManager {
    return this.responseManager;
  }

  getHeroRegistry(): HeroRegistry | undefined {
    return this.heroRegistry;
  }

  getDiscardPile(): readonly Card[] {
    return this.cardPile.getDiscardPile();
  }

  removeFromDiscard(cardIds: string[]): Card[] {
    return this.cardPile.removeFromDiscard(cardIds);
  }

  getCardEffectResolver(): CardEffectResolver {
    return this.cardEffectResolver;
  }

  getPhaseMachine(): PhaseMachine {
    return this.phaseMachine;
  }

  getExtraState(key: string): unknown {
    return this.extraState[key];
  }

  setExtraState(key: string, value: unknown): void {
    this.extraState[key] = value;
  }

  async useCard(
    playerId: string,
    cardId: string,
    targetIds: string[] = [],
    opts?: UseAsOptions,
  ): Promise<{ success: boolean; result?: unknown }> {
    // operator 实测(2026-09-05):胜利后仍能继续出牌——终局动作守卫(引擎单点权威,
    // 对齐 playerDiscard 既有 `status !== 'running'` 门禁;client 胜利面板是体验面,
    // 面板可绕过,引擎不可)
    if (this.status === 'finished') return { success: false };
    // operator 实测(2026-11-30):乐不思蜀判定命中后 AI 仍出牌——skipPlay 信号引擎侧
    // 正确(handleDelayedTricks → jumpTo('discard')),断点=useCard 无相位守卫,驱动层
    // decidePlayPhase 生成的动作被照常执行。主动出牌官方仅出牌阶段(闪/无懈/激将代出
    // 走 respondCard 独立通道,濒死桃走 askForPeach 独立轴,useSkill 有 phase_gate);
    // 唯一官方例外=据守「弃装备牌改为使用之」(doJushouWindow 走 opts.allowOutsidePlayPhase
    // 显式豁免轴,官方语义出处见 UseAsOptions 注释)。引擎单点权威(对齐上方 status
    // 守卫先例:client UI 相位门是体验面可绕过,引擎不可)。
    if (this.phaseMachine.getCurrentPhase() !== 'play' && !opts?.allowOutsidePlayPhase) {
      return { success: false };
    }
    const player = this.getPlayer(playerId);
    if (!player || player.isDead) return { success: false };

    // F055(000244-①):素材区双查——手牌优先(原轴1语义零扰动,据守手牌装备牌路径
    // 不受扰),查无才查装备区四槽(takeResponseCard F039 批5a-2 同构)。两区查无=
    // 伪造 id,维持零副作用拒。materialZone 按查找位置声明(引擎权威,client 无需
    // 传/伪造无效),透传 canUseCard→resolve→prepareAsPlay→authorizeTransform zones
    // 轴判(「授权面不猜位置」纪律——canUseCard/resolve 双调用时点素材会离手)。
    let card: Card | undefined = player.hand.find((c) => c.id === cardId);
    let materialZone: 'hand' | 'equip' = 'hand';
    if (!card) {
      for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
        if (player.equipment[slot]?.id === cardId) {
          card = player.equipment[slot];
          materialZone = 'equip';
          break;
        }
      }
      if (!card) return { success: false }; // 轴1:伪造 id / 手牌装备区皆无
    }

    // F055 回审修单批(B2,reviewer 000266 探针实证):装备区素材真名使用拒——官方
    // 「使用」恒手牌语义,装备区牌只能经 asName 转化轴(授权合法性由 canUseCard→
    // prepareAsPlay→authorizeTransform zones 轴判,静态循环+F055 修单后动态分支同判)。
    // 旧码放行的 mechanics=consume 分支 unequip→discardOne 后 resolve 装备分支(keeper
    // 换区)又把同一对象装回槽位:牌仍装备+弃堆复制,连发 N 次=N 份复制(伪造 playCard
    // 装备无限复制洞,家族最重一级)。据守「弃手牌若为装备牌改为使用之」不受扰——素材
    // 在手,双查 hand 命中优先,本 gate 只拦 equip 槽来源。
    if (materialZone === 'equip' && !opts?.asName) {
      return { success: false };
    }

    // F052 义绝封手牌轴(钩点①):手牌源使用一律拒——含 asName 转化(武圣/龙胆族=
    // 「使用手牌」语义);装备区效果/弃牌面/判定不受扰(spec 三钩点设计)。势力代出
    // 虚拟探针不经济入口不受扰。F055:gate zone 感知(takeResponseCard L1301 同款)
    // ——封手语义只锁手牌,装备区素材(奇袭黑装当过拆)照常(zones 声明轴授权)。
    if (materialZone === 'hand' && isYijueHandLocked(this, playerId)) return { success: false };

    const targets = targetIds.map((id) => this.getPlayer(id)).filter((p): p is Player => p !== undefined);

    const resolvedOpts = { ...opts, materialZone };
    if (!this.cardEffectResolver.canUseCard(player, card, targets, resolvedOpts)) {
      return { success: false };
    }

    // F056 回审修单(C2,reviewer 000039 探针实证):官方 FAQ「若同时用到当前装备
    // 的红色装备效果时，不可把这张装备牌当【杀】来使用或打出」——通用形态=卸槽
    // 模拟重验(该装备不在场时此使用即不合法 → 拒):连弩已用杀后自身当第2杀(次数
    // 轴 P5)/麒麟弓自身当杀打射程外(距离轴 P5c)/赤兔自身当杀越距离,同族全覆盖
    // (N-R2-1 nit② 勘正:过河拆桥 canUseCard maxDist=Infinity 不依赖黑马,原例
    // 「黑马自身当过拆越距离」不准)。手牌素材不触发(弓只提供射程、不当素材=P5d
    // 对照钉);响应窗不经 useCard 零触碰(杀/闪应答无次数射程依赖)。canUseCard
    // 纯读(getExtraState/equipment/isInRange),模拟重验零副作用,槽位还原后再走
    // 消耗分支。N-R2-1 nit①:还原入 try/finally——canUseCard 若抛异常,槽位也必
    // 还原(吃牌级后果防御:装备永久蒸发不可接受)。
    if (materialZone === 'equip' && opts?.asName) {
      const slot = (['weapon', 'armor', 'horsePlus', 'horseMinus'] as const).find(
        (s) => player.equipment[s]?.id === cardId,
      );
      if (slot) {
        player.equipment[slot] = undefined as never;
        let legalWithoutEquip: boolean;
        try {
          legalWithoutEquip = this.cardEffectResolver.canUseCard(player, card, targets, resolvedOpts);
        } finally {
          player.equipment[slot] = card;
        }
        if (!legalWithoutEquip) return { success: false };
      }
    }

    // F046 批1:主动面声明拦截(有杀)——杀声明先过激将发动窗,代出成功=拦截替代
    // (原声明不落:自己的杀留手、使用计数记虚拟杀),拒绝/全员未出=原路径零变化
    // (AC-4;两路汇一窗零双发——拦截发生时手动入口不可达,定案8/AC-8③)。
    // canUseCard 已过=目标轴与限一次对虚拟杀同判(同持有者同目标同名)。
    const effectiveName = opts?.asName ?? card.name;
    if (effectiveName === '杀') {
      const intercepted = await this.tryFactionPlayDeclaration(player, targets);
      if (intercepted) {
        await this.drainPendingChains();
        return { success: true, result: { factionPlayed: true } };
      }
    }

    // F055:消耗分支按声明区——hand 原路 splice;equip 卸槽(F032 批3 子块B 同构:
    // 槽位置空,恰离区一次不双耗 R1)。
    // F055 回审修单批(B1,reviewer 000266 探针实证):卸槽不落堆——正常结算与被无懈
    // 抵消两路,resolve 中央 discardToPile(虚拟牌)都会入堆恰一次,此处 discardOne
    // 与之双写=弃牌堆同 id 两条(equip 原型+trick 虚牌)。手牌对照(存量行为)=恰
    // 1 条虚牌;修后 equip 路同构(卡牌身份经 id 继承,虚拟牌=素材的唯一弃堆形态)。
    if (materialZone === 'hand') {
      const cardIdx = player.hand.findIndex((c) => c.id === cardId);
      player.hand.splice(cardIdx, 1);
    } else {
      this.unequipCard(player, cardId);
    }

    const ctx = {
      source: player,
      card,
      targets,
      responses: [],
    };

    const result = await this.cardEffectResolver.resolve(ctx, resolvedOpts) as any;
    // V2-G:cardResolved 链(雷击判定等)tracked,出牌调用终点统一 drain
    await this.drainPendingChains();
    return { success: true, result };
  }

  /**
   * V2-G:判定族统一入口(设计案 docs/features/F001-V2G-judge-flow-design.md §2)。
   * 真抽牌堆顶 → judgeBefore(任意角色判定可触发,鬼才/鬼道) → 替换询问窗 →
   * success = settleSuccess?.(最终判定牌) → judgeAfter(仅 owner 本人技能可触发,
   * 天妒经 gainJudgeCard 同步获得并置 gained 标记则免入堆) → 判定牌入弃牌堆。
   * 旧三套实现(Game.judge 随机花色占位/延时锦囊真牌面无 judgeAfter/八卦阵 payload
   * 缺字段)全部迁此;替换询问窗口径=官方(后手可反制,每技能每判定至多一次)。
   * 牌堆+弃牌堆全空 → 判定取消(judgeCard null),空抽守卫同层保留(洗牌不扩本批)。
   */
  async performJudge(opts: {
    ownerId: string;
    source: string;
    settleSuccess?: (card: Card) => boolean;
    /** F036 批4b:双雄获牌改道——判定牌生效后入手(官方「你获得生效后的判定牌」);
     * 与天妒 gained 标记互斥(gained 优先,防双获),单点收尾防双入弃堆 */
    gainTo?: string;
  }): Promise<PerformJudgeResult> {
    const owner = this.getPlayer(opts.ownerId);
    if (!owner) return { judgeCard: null };

    let judgeCard = this.cardPile.draw(1)[0];
    if (!judgeCard) return { judgeCard: null };

    this.eventBus.emit('judgeBefore', { owner: opts.ownerId, source: opts.source, judgeCard });

    // 替换询问窗(官方口径,砚砚 Q3 裁定):起点=当前回合角色按座位序;替换后新判定牌
    // 仍可被后续未发动者再替换(每技能每判定至多一次,后手可反制——司马换红桃躲乐,
    // 张角再换黑桃);实现=循环不 break + 已发动 set,直至一整轮无替换发生。
    const fired = new Set<string>();
    // 颜色谓词(鬼道=黑/鬼才=任意):cost.filter.color → 花色判定。
    // 前置守卫与响应后轴2校验共用同一口径,单一真相源。
    const matchesJudgeColor = (card: Card, color?: string): boolean =>
      !color ||
      (color === 'black'
        ? card.suit === 'spade' || card.suit === 'club'
        : card.suit === 'heart' || card.suit === 'diamond');
    let replacedInPass = true;
    while (replacedInPass) {
      replacedInPass = false;
      let cursor = this.currentTurnIndex;
      for (let i = 0; i < this.players.length; i++) {
        const candidate = this.players[cursor];
        cursor = (cursor + 1) % this.players.length;
        if (candidate.isDead) continue;
        // F060 纵深守卫(N-F058-G M-G1 同构):替换窗逐个 await,等待期中途断局
        // (并行链终局)后不再开后续改判窗——终局后零新增玩家决策面/零手牌消耗
        if (this.status !== 'running') {
          replacedInPass = false;
          break;
        }
        const hero = getHeroById(candidate.heroId) ?? this.heroRegistry?.getHero(candidate.heroId);
        if (!hero) continue;
        for (const skill of hero.skills) {
          if (!skill.effect?.some((e) => (e as Record<string, unknown>).type === 'replaceJudgeCard')) continue;
          const key = `${candidate.id}:${skill.id}`;
          if (fired.has(key)) continue; // 每技能每判定至多一次
          // V2-G 余留①(server prompt 打磨):询问发起前的前置守卫——候选区无任何
          // 满足颜色约束的牌(鬼才空手/鬼道全红且无黑装备)则整窗无可行动作,不发无效 prompt。
          // 窗内 candidate 候选区单调只减(替换仅消耗自己牌,无获得来源),守卫安全;
          // 跳过不加 fired(语义=未发动;while 由 replacedInPass 驱动,重复检查零风险)。
          // 张角①:zones 轴——官方鬼道「黑色牌」含装备区,鬼才官方限手牌(缺省 hand 零波及)。
          const playCost = skill.cost?.find((c) => (c as Record<string, unknown>).type === 'playCard') as
            | { filter?: { color?: string }; zones?: string[] }
            | undefined;
          const costColor = playCost?.filter?.color;
          const zones = playCost?.zones ?? ['hand'];
          const collectCandidates = (): Card[] => {
            const pool: Card[] = [];
            if (zones.includes('hand')) pool.push(...candidate.hand);
            if (zones.includes('equip')) {
              pool.push(...Object.values(candidate.equipment).filter((c): c is Card => !!c));
            }
            return pool;
          };
          if (!collectCandidates().some((c) => matchesJudgeColor(c, costColor))) continue;
          const resp = await this.responseManager.askForJudgeReplace(candidate, this, judgeCard, skill.name);
          const offered = resp.card;
          const pool = collectCandidates();
          const offeredCard = offered ? pool.find((c) => c.id === offered.id) : undefined;
          if (!offeredCard) continue; // 轴1:伪造 id/不在候选区(手牌或装备区) → 不替换(provider 层不可信,V2-A 原则)
          // 轴2:颜色约束源自技能 cost.filter(鬼道=黑/鬼才=任意),与前置守卫同口径
          if (!matchesJudgeColor(offeredCard, costColor)) continue;
          // 扣牌:替换牌本体继续作为判定牌存活(不入弃牌堆)——手牌 splice 原语义
          // 零变化;装备区牌卸槽(不可走 discardCards,会把判定牌提前入堆)
          const handIdx = candidate.hand.findIndex((c) => c.id === offeredCard.id);
          if (handIdx !== -1) {
            candidate.hand.splice(handIdx, 1);
          } else {
            for (const [slot, equip] of Object.entries(candidate.equipment)) {
              if (equip && equip.id === offeredCard.id) {
                (candidate.equipment as Record<string, Card | undefined>)[slot] = undefined;
                // F026 债3:鬼道以装备区黑牌改判=「失去装备区里的牌」(此路径不可走
                // discardCards——会把被替换判定牌提前入堆,既有注释约定),独立 emit
                this.eventBus.emit('equipLost', {
                  player: candidate.id,
                  cardId: equip.id,
                  cardName: equip.name,
                  slot,
                });
                break;
              }
            }
          }
          this.cardPile.discardOne(judgeCard); // 被替换下的判定牌入弃牌堆
          judgeCard = offeredCard;
          fired.add(key);
          this.eventBus.emit('skillTriggered', {
            skillId: skill.id,
            skillName: skill.name,
            player: candidate.id,
            source: opts.source,
            replacedCard: offeredCard.id,
          });
          replacedInPass = true;
        }
      }
    }

    const success = opts.settleSuccess?.(judgeCard);
    const afterEvent = this.eventBus.emit('judgeAfter', {
      owner: opts.ownerId,
      source: opts.source,
      judgeCard,
      success,
    });
    // F039 批5c:颂威——judgeAfter 后显式驱动(定案#8:zhu 技 triggerSkills 跳过 :1931,
    // 事件路由不可达)。黑色=最终生效牌口径(鬼道替换已在上方 settleSuccess 前收敛);
    // 零颂威局纯同步门=零 await 注入(performJudge 本身异步链,无同步前缀风险)。
    await this.doSongweiWindow(opts.ownerId, judgeCard);
    // 天妒(gainJudgeCard,同步 resolve)获得判定牌则免入堆;F036 批4b:双雄获牌
    // 改道(gainTo)=生效后入手(单点收尾,天妒 gained 优先互斥防双获/防双入弃堆);
    // 其余判定牌入弃牌堆
    if (!afterEvent.data.gained) {
      const gainer = opts.gainTo ? this.getPlayer(opts.gainTo) : undefined;
      if (gainer && !gainer.isDead) {
        gainer.hand.push(judgeCard);
      } else {
        this.cardPile.discardOne(judgeCard);
      }
    }
    return { judgeCard, success };
  }

  /**
   * F039 批5c:颂威——其他魏势力角色黑色判定牌生效后,判定者可令曹丕摸一张牌。
   * performJudge 显式驱动(zhu 技 triggerSkills 跳过 :1931,定案#8)。门禁五轴:
   * 持有者存活≠判定者/判定者存活/判定者势力魏(p.faction)/最终生效牌黑色(spade|club
   * =matchesJudgeColor 口径)/终局门。决策权=判定者(「其可以令你摸一张牌」),
   * optionalConfirm 问判定者——窗协议不含归属校验(client 按 promptQueue[0].type
   * 通用渲染),AI 三 provider default 早退=不授予(F034)。主公技身份门 v1 不做
   * (护驾/救援/黄天池现状均不消费 isLord,OQ5=v2 另批)。
   */
  private async doSongweiWindow(ownerId: string, judgeCard: Card): Promise<void> {
    if (this.status !== 'running') return;
    // F052 nit4c 失效轴入口门(G4)+nit4d nitc-c 多座择优:find 条件折入单源谓词
    // (行殇 doXingshangWindow 同形同注;identity-5 下 F042 身份门单主公不变量使
    // 多座择优不可观测,折入仍为零行为差——全失效=无 holder=零窗,语义等价)。
    const holder = this.getAlivePlayers().find((p) => {
      if (p.id === ownerId) return false;
      const skill = this.findHeroSkill(p, 'songwei');
      return !!skill && !isSkillInvalidated(this, p.id, skill);
    });
    if (!holder) return;
    // F042 批1:主公技身份门——颂威显式驱动不经 canTrigger(spec 驱动面三类第三类,
    // 定案#8),同谓词轴收本方法。identity-5/8 中非主公曹丕零窗;1v1/kof 批1 维持现状,
    // 批2 官方口径 gate 后随 canTrigger 谓词同批扩展。
    if (
      (this.mode === 'identity-5' || this.mode === 'identity-8') &&
      holder.identity !== 'lord'
    ) {
      return;
    }
    const owner = this.getPlayer(ownerId);
    if (!owner || owner.isDead) return;
    if (owner.faction !== 'wei') return;
    if (judgeCard.suit !== 'spade' && judgeCard.suit !== 'club') return;

    const resp = await this.responseManager.askForSkillConfirm(owner, this, {
      skillId: 'songwei',
      skillName: '颂威',
      hint: `（确认后 ${heroDisplayNameOf(holder, this)} 摸一张牌；放弃则不授予）`,
      granteeName: heroDisplayNameOf(holder, this), // 攒批注记#1:技主显形——「是否令曹丕发动」而非「是否发动」;000249 同批英雄名化
    });
    if (this.status !== 'running' || resp.skillId !== 'songwei') return;
    this.drawCards(holder.id, 1);
    this.eventBus.emit('skillTriggered', {
      skillId: 'songwei',
      skillName: '颂威',
      player: holder.id,
      target: owner.id,
      data: { grantedBy: owner.id, judgeCardId: judgeCard.id, judgeCardName: judgeCard.name },
    });
  }

  /**
   * F060:返回值=true=无人救死亡(KOF 换将/常规死亡),damage() 据此跳过存活侧
   * damageAfter emit——官方流序(gltjk rule/principle):体力≤0 先插濒死结算,无人救
   * 插入死亡结算,濒死/死亡结算完毕才回到伤害事件的「受到伤害后」时点;死者此时已
   * 离场失效,flow/death 明示「死亡角色于死亡结算中，不能发动任何于此结算流程中未
   * 列举的技能」→ 全族 damageAfter 技(奸雄/反馈/刚烈/遗计/节命/放逐)致死一律不发,
   * 仅被救回存活时经 damage() 存活侧正常触发。旧 V2-H 余留② 前移 emit(死亡确认后
   * killPlayer 清牌前)系未走 F218 的历史假前提,已随 F060 根因修移除。
   */
  private async enterDyingState(playerId: string, killerId?: string): Promise<boolean> {
    const dying = this.getPlayer(playerId);
    if (!dying) return false;

    // F001 #4 濒死链升级(经典规则口径):从当前回合角色开始按行动顺序,
    // 每名存活角色依次获得一次使用桃的机会;一轮后仍未脱离濒死则重新询问。
    // 每个应答者都过 askForPeach 同一 V2-A 收口——询问面扩大≠校验放松。
    while (dying.hp <= 0) {
      const askOrder: Player[] = [];
      let cursor = this.currentTurnIndex;
      for (let i = 0; i < this.players.length; i++) {
        const candidate = this.players[cursor];
        if (!candidate.isDead) askOrder.push(candidate);
        cursor = (cursor + 1) % this.players.length;
      }

      let saved = false;
      for (const responder of askOrder) {
        saved = await this.askForPeach(responder.id, playerId);
        if (saved) break;
      }

      if (!saved) {
        // F060 根因修(F218 双一手口径):无人救死亡分支**不再 emit damageAfter**——
        // gltjk 规则集3.0 flow/death「死亡角色于死亡结算中，不能发动任何于此结算流程
        // 中未列举的技能」+ rule/principle「濒死结算完毕再继续结算伤害事件」:死者已在
        // 到达「受到伤害后」时点之前死亡离场,全族 damageAfter 技(奸雄/反馈/刚烈/遗计/
        // 节命/放逐)一律不得发动;仅被救回存活时经 damage() 存活侧正常触发(D5 对照)。
        // 旧 V2-H 余留② `8615d82`「官方遗计对致死伤害仍触发」=未走 F218 的历史假前提,
        // 全族致死误发竞态 r8 实证 8 红(D1a-D6)。保留 return true:damage() 的
        // if(!diedInDying) 据此跳过存活侧 emit,同步保护常规死亡与 KOF 换将路径。
        await this.killPlayer(playerId, killerId);
        return true;
      }
    }
    return false;
  }

  private async askForPeach(responderId: string, dyingId: string): Promise<boolean> {
    const responder = this.getPlayer(responderId);
    const dying = this.getPlayer(dyingId);
    if (!responder || responder.isDead || !dying) return false;

    // F026 批2(OQ① 合并窗定案):仅濒死者本人窗扩"发动涅槃"选项——自救桃/酒/涅槃
    // 并存同窗(官方=濒死者本人表态位),他人窗零变化。资格单源 nirvanaAvailable
    // (持有+限定技未消耗+未被义绝失效[nit4b]),下发与执行双路同源,已耗不询(AC-4②)。
    const nirvanaOption =
      responderId === dyingId && nirvanaAvailable(this, dying)
        ? [{ skillId: NIRVANA_SKILL_ID, skillName: '涅槃' }]
        : undefined;

    const response = await this.responseManager.askForPeachInDying(responder, dying, this, {
      skillOptions: nirvanaOption,
    });
    // F001 V2-A 收口(#4 升级后仍单点权威):救命的桃必须真实在"应答者"手中。
    // 原实现对不在手的卡(idx===-1)跳过扣牌但仍 heal+return true,
    // 配合 server provider 跨区找卡可构成濒死无限白嫖链。
    // F010 M1 语义②:酒当桃自救扩轴——官方"对自己使用"=仅濒死者本人可酒救
    //(他人窗无 wine 轴+引擎权威双保险,桩/恶意 provider 在他人窗回酒同样被拒);
    // 不受 wineUsedThisTurn 限一次门约束(管家 review O-b 定案:自救独立轴)。
    // card 判空前置:应答 none/无牌响应的 card=undefined,须先挡(peach 同款短路序)。
    // F032 批2(OQ4 并批):急救转化轴——asName:桃 经 authorizeTransform 逐轴授权
    // (技能持有+cost color=red+素材在手+outOfTurn「你的回合外」),授权不成立按
    // 无效应答走原死亡流(V2-A fail-closed,与非急救玩家伪造 asName 同语义)。
    const handIdx = response.card
      ? responder.hand.findIndex((c) => c.id === response.card!.id)
      : -1;
    // F032 批3 子块B:素材区随位置声明(hand 命中=hand,否则 equip)——authorizeTransform
    // 按调用方声明判 zones 轴,不猜位置(prepareAsPlay 双调用时点教训同源)
    const peachLike =
      response.card !== undefined &&
      (response.card.name === '桃' ||
        (response.card.name === '酒' && responderId === dyingId) ||
        (response.asName === '桃' &&
          this.authorizeTransform(
            responder,
            response.card,
            '桃',
            handIdx >= 0 ? 'hand' : 'equip',
          ) !== undefined));
    if (response.type === 'peach' && response.card && peachLike) {
      if (handIdx >= 0 && !isYijueHandLocked(this, responderId)) {
        responder.hand.splice(handIdx, 1);
        this.cardPile.discardOne(response.card);
        // F051 涯角使用面挂点:濒死窗手牌真桃/酒/急救转化素材离手=「使用手牌」;
        // 装备素材分支(下方 unequipCard)不触发(官方「手牌」语义)
        await this.tryYajiao(responder, response.card);
        this.heal({ source: responderId, target: dyingId, amount: 1 });
        return true;
      }
      // F052 义绝封手牌轴(钩点③):封手者手牌源桃/酒/转化自救拒——按无效应答
      // 走原死亡流(V2-A fail-closed);装备素材分支(下方 unequipCard)不受扰,
      // 封手语义只锁手牌(spec 三钩点设计)
      // F032 批3 子块B:装备素材消耗路径(急救红装当桃,zones 精确轴授权已过)——
      // 卸槽入堆(槽位置空+cardPile 落账,恰离区一次不双耗 R1);hand 有牌必然命中
      // 上分支,真名桃/酒路径零扰动
      const unequipped = this.unequipCard(responder, response.card.id);
      if (unequipped) {
        this.cardPile.discardOne(unequipped);
        this.heal({ source: responderId, target: dyingId, amount: 1 });
        return true;
      }
    }

    // F026 批2:涅槃执行面——skillId 应答权威校验(本人窗/恰涅槃技能/资格复检,
    // 伪造 skillId 一律无效应答走原死亡流,AC-4⑤)。官方流序:弃置区域里所有牌
    //(手牌+装备区+判定区,discardCards 三区单点)→ 复原武将牌(v1 无翻面态条件
    // 空转,spec 显式声明非缩水)→ 摸三张 → 体力回复至3点(3-hp 差值,heal 封顶
    // maxHp 天然保守)。
    if (
      response.skillId === NIRVANA_SKILL_ID &&
      responderId === dyingId &&
      nirvanaAvailable(this, dying)
    ) {
      const zoneIds = [
        ...dying.hand.map((c) => c.id),
        ...Object.values(dying.equipment)
          .filter((c): c is Card => !!c)
          .map((c) => c.id),
        ...dying.judgeCards.map((c) => c.id),
      ];
      this.discardCards(dyingId, zoneIds);
      this.heal({ source: dyingId, target: dyingId, amount: 3 - dying.hp });
      this.drawCards(dyingId, 3);
      markOncePerGame(this, dyingId, NIRVANA_SKILL_ID);
      this.eventBus.emit('skillTriggered', {
        skillId: NIRVANA_SKILL_ID,
        skillName: '涅槃',
        player: dyingId,
        cardsDiscarded: zoneIds.length,
      });
      return true; // 濒死脱离:hp=3>0,enterDyingState while 环自然退出
    }

    return false;
  }

  private checkVictory(): void {
    // V2-H 余留② R1 防御双保险:winner 已定局后不再重判(endGame 幂等保护,
    // 防终局后任何路径再次 endGame 覆盖 winner)
    if (this.status === 'finished') return;
    const lordAlive = this.players.some((p) => p.identity === 'lord' && !p.isDead);
    const rebelsAlive = this.players.some((p) => p.identity === 'rebel' && !p.isDead);

    // F008:'kof' 与 '1v1' 共用两方胜负判定——kof 的「3 灭才终局」由复活保
    // isDead=false 的换将机制天然实现(lineup 耗尽才真亡),零机制改动(spec 核心洞察)
    if (this.mode === '1v1' || this.mode === 'kof') {
      if (!lordAlive) {
        this.endGame('rebel');
        return;
      }
      if (!rebelsAlive) {
        this.endGame('lord');
        return;
      }
      return;
    }

    const spyAlive = this.players.some((p) => p.identity === 'spy' && !p.isDead);
    const loyalistsAlive = this.players.some((p) => p.identity === 'loyalist' && !p.isDead);

    if (!lordAlive) {
      if (spyAlive && !rebelsAlive && !loyalistsAlive) {
        this.endGame('spy');
      } else {
        this.endGame('rebel');
      }
      return;
    }

    if (!rebelsAlive && !spyAlive) {
      this.endGame('lord');
    }
  }

  private endGame(winner: Identity): void {
    this.status = 'finished';
    this.winner = winner;
    this.eventBus.emit('gameOver', { winner });
  }

  private findNextAlivePlayer(currentIndex: number): number {
    let nextIndex = (currentIndex + 1) % this.players.length;
    while (this.players[nextIndex].isDead && nextIndex !== currentIndex) {
      nextIndex = (nextIndex + 1) % this.players.length;
    }
    return nextIndex;
  }

  private triggerSkills(event: import('../events/EventBus.js').GameEvent): void {
    // 2026-09-05 闭月批:phase 事件面双门禁——①手动技门禁(只放行 passive/locked)
    // +②相位归属过滤(P1,砚砚 review 退回修:谁的相位谁触发)。
    // ①active/zhu 等手动技(仁德/制衡/离间/缔盟/好施/黄天…)的 trigger 字段仅是
    //   时机装饰,真实发动走手动通道(handleHumanAction useSkill);不门禁则挂载后
    //   phaseStart:play 全族被自动结算(自动弃牌+自动选目标=行为灾难)。zhu/
    //   awakening 相位技如需自动触发需另行设计通道(官方未见先例,显式优于隐式)。
    // ②PhaseMachine 事件 data 无玩家身份,不过滤则任何玩家相位推进触发全场同名
    //   被动技(英姿=每圈在每人摸牌阶段+1,闭月同放大)——官方 phase 触发技均为
    //   自己相位的语义(英姿=自己的摸牌阶段,闭月=自己的结束阶段)。phaseOwnerId
    //   为 undefined 不触发任何人=安全默认——`?.` 防的是 players 空/越界的运行时
    //   边角(签名非可选,非「终局/回合间隙」机制,砚砚 review nit 修正);
    //   将来若有「他人相位」例外技(官方未见),走显式 filter 逃生舱(filter.anyTarget 同款哲学)。
    // 双门禁收在事件分发点而非 canTrigger:手动通道(OfflineGameMode/OfflineAIPlayer
    // useSkill 前置)复用 canTrigger 做 trigger 匹配校验,门禁放 canTrigger 会把
    // 手动发动一并拦死(server offline.test 制衡 2 红实证);亦不触碰既有五事件
    // 在线触发链(救援 zhu/healAfter、鬼才/鬼道跨人判定等)。
    const isPhaseEvent = event.type === 'phaseStart' || event.type === 'phaseEnd';
    const phaseOwnerId = isPhaseEvent ? this.getCurrentPlayer()?.id : undefined;
    for (const player of this.players) {
      if (player.isDead) continue;
      const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
      if (!hero) continue;
      for (const skill of hero.skills) {
        if (isPhaseEvent && skill.type !== 'passive' && skill.type !== 'locked') continue;
        if (isPhaseEvent && player.id !== phaseOwnerId) continue;
        // F014:askTarget 交互标记技(雷击)不在自动链结算——自动 resolve 会绕过
        // 官方「你可以令一名其他角色」的双决策点(可选发动权+目标选择权,
        // applyCost chooseTarget 自动收集恒判座序第一活人=operator「无法选择
        // 目标」根因,12ae3a1 定性)。改由打出闪结算点显式询问
        // (CardEffectResolver.noteDodgePlayed → triggerAskTargetSkills)。
        // 与询问 hook 配对落地(同批),中间态=双结算或零结算(管家 001811 观察①)。
        if (skill.interaction?.type === 'askTarget') continue;
        // F036 批4b:optionalConfirm 交互标记技(双雄)不在自动链——「你可以」确认
        // 窗由装配头部显式询问(F014 askTarget 同款门禁同构;active 技已被 phase
        // 双门禁跳过,本行为语义显式防御,未来 type 演进不漂移)
        if (skill.interaction?.type === 'optionalConfirm') continue;
        // V2-H:传入持有者 id——canTrigger 据此对 damageAfter 族做"被打者本人"过滤
        // F042 批1:第4参传 this——zhu 技身份门(激将/护驾/救援事件路由可达的唯一门禁面,
        // phase 双门禁 :2051 不拦 cardUsed/healAfter 自动链,spec 机制面盘点)
        if (this.skillResolver.canTrigger(skill.id, event, player.id, this)) {
          // 甲·离间起 resolve 可返回 Promise(async handler)——本分发上下文是同步
          // EventBus 回调,fire-and-forget 链 trackPendingChain 跟踪,由
          // damage()/useCard() 终点 drain(V2-K await 闭环同族)
          const pending = this.skillResolver.resolve(skill.id, this, player, event);
          if (pending && typeof (pending as Promise<unknown>).then === 'function') {
            this.trackPendingChain(pending as Promise<unknown>);
          }
        }
      }
    }
  }

  /**
   * 判定阶段:延时锦囊结算。V2-D 起为公开 async 方法——由回合装配
   * (beginPlayerTurn → finishTurnSetup)显式驱动并 await,测试亦直调以确定性等待。
   */
  /**
   * V2-L:返回乐不思蜀命中标记(skipPlay),跳转不再就地发生——官方序下判定后摸牌
   * 仍要发生,统一由回合装配(finishTurnSetup)摸牌后收口 jumpTo('discard')。
   * 丁·兵粮寸断:命中标记扩为 { skipPlay, skipDraw }——兵粮命中(非♣)跳过的是
   * 摸牌阶段(军争口径),同样由回合装配收口(命中则不摸牌)。
   */
  async handleDelayedTricks(): Promise<{ skipPlay: boolean; skipDraw: boolean }> {
    const player = this.getCurrentPlayer();
    let skipPlay = false;
    let skipDraw = false;

    for (let i = player.judgeCards.length - 1; i >= 0; i--) {
      // 闪电致死时 killPlayer 已清空判定区,余下结算无意义,直接终止
      if (player.isDead) break;
      // F007:换将复活后 isDead 翻回 false,原守卫失效——此时 player.judgeCards 已被
      // killPlayer 换新数组,继续索引会踩 undefined;且回合已判定终止,不再结算余牌
      if (this.pendingTurnTermination) break;

      const card = player.judgeCards[i];
      const isLightning = card.name === '闪电';

      // F001 §七 判定阶段无懈窗(官方标准版FAQ逐字,claim ledger §7.1 全一手):
      // 「要对延时类锦囊使用【无懈可击】,必须在被影响角色判定阶段翻开判定牌之前」
      // ——窗挂逐牌层而非 performJudge(技能判定不可无懈,§7.3坑①);skipPlayerId=null
      // 全员可表态含受害者自救(官方口径5,§7.3坑③);复用 respondCard+nullify 既有
      // 通道,协议/三 provider/AI 零改动(§7.2侦察收窄)。零持牌者由 checkNullify
      // 既有快路径跳过,零 prompt(红6护栏)。
      const nullified = await this
        .getCardEffectResolver()
        .checkNullify(player, [player], {
          skipPlayerId: null,
          judgeTrickName: card.name,
          // F049:判定窗根上下文(source=target=受害者;引擎不跟踪置入者,知悉级
          // 记档防误读——v1 规则不用 source 轴)
          rootCtx: { trickName: card.name, sourcePlayerId: player.id, targetPlayerId: player.id },
        });
      if (nullified) {
        player.judgeCards.splice(i, 1);
        if (isLightning) {
          // 官方口径2:「若它被抵消,则将它直接移动到下家的判定区里(而不是判定后
          // 再移动)」+「【闪电】不会被弃置,而是继续传递给下家」——不判定、同名跳过
          // 移动、不弃置(§7.3坑②)。同名跳过语义与轮转路径单源(moveLightningToNext)。
          this.moveLightningToNext(card, player);
        } else {
          // 官方口径3:乐被抵消=效果抵消即弃置,不判定,skip 标记不落(§7.3坑⑤);
          // 兵粮同构(无懈通用规则+乐同构,§7.1 兵粮条)。
          // §7.6(P2/P2b):判定区出口回归实体素材牌(转化虚拟乐=实体♦杀)
        this.cardPile.discard([card.materialCard ?? card]);
        }
        continue;
      }

      // V2-G:判定走统一入口 performJudge(真抽牌堆顶/judgeBefore/替换窗/judgeAfter/天妒)。
      // success 语义:闪电=♠2-9 命中;兵粮寸断=非♣命中(♣无效);乐不思蜀=非红桃命中(跳弃牌)。
      // 牌堆耗尽 → 判定取消(空抽守卫同层保留,洗牌机制不扩本批)。
      const judge = await this.performJudge({
        ownerId: player.id,
        source: card.name,
        settleSuccess: isLightning
          ? (c) => c.suit === 'spade' && c.number >= 2 && c.number <= 9
          : card.name === '兵粮寸断'
            ? (c) => c.suit !== 'club'
            : (c) => c.suit !== 'heart',
      });
      if (!judge.judgeCard) continue;

      if (isLightning) {
        if (judge.success) {
          // V2-D:走正规 damage 链 → hp≤0 进入濒死链,按座位序求桃可救(官方口径)。
          // V2-H:来源缺省(官方闪电无来源)——killPlayer 无 killerId 口径不变,
          // 击杀奖励同样不结算。
          // F061:透传 cardId/cardName——官方 FAQ 一手(爱奇艺 OL 魏国 FAQ)
          // 「曹操中闪电可将【闪电】收入手牌」,闪电=造成伤害的牌,奸雄 gainDamageCard
          // 按 cardId 认领(damageAfter 时点牌仍在判定区结算流中→claim 挂起,下方
          // discardToPile 单一收口移交;死亡路径 F060 后不发 damageAfter,零 claim 零扰动)
          await this.damage({ target: player.id, amount: 3, element: 'thunder', cardId: card.id, cardName: card.name });
          // 命中即入堆;若死亡,killPlayer 清判定区时已入堆——补账前查位防双重入堆
          const idx = player.judgeCards.indexOf(card);
          if (idx !== -1) {
            player.judgeCards.splice(idx, 1);
            // F001 #7-O1 sweep: 已离判定区的牌三区查无,discardCards 会静默 no-op——直入堆
            // §7.6(P2/P2b):判定区出口回归实体素材牌(转化虚拟乐=实体♦杀)
            // F061:落账收口改走 discardToPile(与 useCard 中央落账同口)——奸雄 claim
            // 在此移交;无 claim 时 cardPile.discardOne 与原 cardPile.discard([x]) 逐位
            // 等价(同为 push(materialize)),零事件流变化
            this.discardToPile(card.materialCard ?? card);
          }
        } else {
          player.judgeCards.splice(i, 1);
          // F001 延时锦囊审计(F218 source-audit,官方标准版FAQ逐字):「如果上一个
          // 【闪电】判定结束之后下家(按照行动顺序)的判定区里已经有【闪电】,那么
          // 直接跳过下家传给再下一家」——同名限制覆盖移动路径,与置入路径
          // (canUseCard 同名校验)同构,双雷不叠。移动逻辑单源于 moveLightningToNext
          // (§7.2-3:轮转/被无懈直移双触发点共享)。
          this.moveLightningToNext(card, player);
        }
      } else {
        // 乐不思蜀:非红桃 → 跳过出牌阶段;兵粮寸断:非♣ → 跳过摸牌阶段(军争口径)。
        // 落标记不就地跳转(V2-L 口径),由回合装配统一收口。
        if (card.name === '乐不思蜀' && judge.success) {
          skipPlay = true;
        }
        if (card.name === '兵粮寸断' && judge.success) {
          skipDraw = true;
        }
        player.judgeCards.splice(i, 1);
        // F001 #7-O1 sweep: 同闪电,直入堆
        // §7.6(P2/P2b):判定区出口回归实体素材牌(转化虚拟乐=实体♦杀)
        this.cardPile.discard([card.materialCard ?? card]);
      }
    }
    return { skipPlay, skipDraw };
  }

  /**
   * F001 §七:闪电移动单源(§7.2-3)——判定未中轮转 + 判定阶段被无懈直接移动,
   * 双触发点共享同一实现。同名跳过语义出处:dd64c77(F218 source-audit,官方
   * 标准版FAQ逐字「下家的判定区里已经有【闪电】,那么直接跳过下家传给再下一家」)。
   * 牌堆闪电≤2 → 遍历必终止;自回环守卫兜底不变量破防(未来EX扩堆)。
   */
  private moveLightningToNext(card: Card, fromPlayer: Player): void {
    const selfIdx = this.players.indexOf(fromPlayer);
    let nextPlayerIdx = this.findNextAlivePlayer(selfIdx);
    while (
      nextPlayerIdx !== selfIdx &&
      this.players[nextPlayerIdx].judgeCards.some((c) => c.name === '闪电')
    ) {
      nextPlayerIdx = this.findNextAlivePlayer(nextPlayerIdx);
    }
    this.players[nextPlayerIdx].judgeCards.push(card);
  }
}

function shuffleArray<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}