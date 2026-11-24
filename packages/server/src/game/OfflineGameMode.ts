import { Game } from '@sanguosha/engine';
import type { PlayerConfig, Player } from '@sanguosha/engine';
import { AutoResponseProvider, playerOwnsSkill, findSkillOwner, checkActorAxisGate } from '@sanguosha/engine';
import { HeroRegistry } from '@sanguosha/engine';
import { decideGuanxingRearrange, isEnemyOf } from '@sanguosha/engine';
import type { GuanxingNextContext } from '@sanguosha/engine';
import type { HeroDefinition } from '@sanguosha/shared';
import type { GameAction, GamePrompt, RoomConfig } from '@sanguosha/shared';
import { SocketResponseProvider } from '../SocketResponseProvider.js';
import { OfflineAIPlayer } from './OfflineAIPlayer.js';
import { attachGameLogRecorder } from './GameLogRecorder.js';
import { getLineupPool, validateLineup, synthLineup, pickAILineup } from './lineup.js';

/**
 * F004 观星 AI v2 + F048 v3:AI 观星窗响应决策(可测薄接线)。
 * 观星 prompt → 引擎智能留顶策略划分(判定保命优先,好牌留顶喂自己摸牌,延时锦囊沉底;
 * F048:game/mode 上下文注入 → next 轴生效——enemy 摸牌槽升序+残余沉底反资敌,
 * enemy 判定喂牌(乐不非红桃/闪电♠2-9/兵粮非♣),ally 保命喂牌);
 * 其余 prompt → null(回落 AutoResponseProvider 既有通道,杀/闪/桃响应行为不变)。
 * 无 game/mode 调用保持 v2 形状(向后兼容)。
 * 划分合法性由引擎权威校验(V2-A provider 不可信原则),策略输出非法也只是零副作用回落。
 */
export function aiGuanxingResponse(
  prompt: GamePrompt,
  aiPlayer: Player,
  game?: Game,
  mode?: OfflineGameMode['mode']
): { topIds: string[]; bottomIds: string[] } | null {
  if (prompt.type !== 'viewTopRearrange') return null;
  const next = game && mode ? resolveGuanxingNextContext(game, aiPlayer, mode) : undefined;
  return decideGuanxingRearrange({ viewed: prompt.cards ?? [], judgeCards: aiPlayer.judgeCards, next });
}

/**
 * F048:下家轴解析(座序下一存活玩家 + 相对阵营)。
 * 1v1/kof 双人零和局下家恒对手;identity-5/8 关系单源 isEnemyOf
 * (与 AIDecisionEngine.filterEnemies 委托同源,零镜像漂移)。
 */
function resolveGuanxingNextContext(
  game: Game,
  self: Player,
  mode: OfflineGameMode['mode']
): GuanxingNextContext | undefined {
  const alive = game.getAlivePlayers();
  if (alive.length < 2) return undefined;
  const idx = alive.findIndex((p) => p.id === self.id);
  if (idx === -1) return undefined;
  const nextPlayer = alive[(idx + 1) % alive.length];
  if (!nextPlayer || nextPlayer.id === self.id) return undefined;
  let relation: 'enemy' | 'ally';
  if (mode === '1v1' || mode === 'kof') {
    relation = 'enemy'; // 双人零和局,下家恒对手(不读 identity)
  } else {
    const aliveOthers = alive.filter((p) => p.id !== self.id);
    relation = isEnemyOf(self, nextPlayer, aliveOthers) ? 'enemy' : 'ally';
  }
  return { judgeCards: nextPlayer.judgeCards, relation };
}

interface OfflineGameConfig {
  humanPlayerId: string;
  humanName: string;
  humanHeroId: string;
  emitToHuman: (event: string, data: unknown) => void;
  mode?: 'identity-5' | 'identity-8' | '1v1' | 'kof';
  /** F008:'kof' 轮换局人类玩家有序编队;缺省=老客户端单选降级(服务端合成补齐)。'1v1' 单武将无视此字段 */
  humanLineup?: string[];
  /** 自定义武将定义列表（F003 AC-11），会被注册到 HeroRegistry 并传入 Game */
  customHeroes?: HeroDefinition[];
}

export class OfflineGameMode {
  private game: Game;
  private humanPlayerId: string;
  private responseProvider: SocketResponseProvider;
  private aiPlayers: Map<string, OfflineAIPlayer> = new Map();
  private emitToHuman: (event: string, data: unknown) => void;
  private eventQueue: { event: string; data: unknown }[] = [];
  private started = false;
  private mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';

  constructor(config: OfflineGameConfig) {
    this.humanPlayerId = config.humanPlayerId;
    this.mode = config.mode ?? 'identity-5';
    this.emitToHuman = (event, data) => {
      this.eventQueue.push({ event, data });
    };

    // F003 AC-11: 注册自定义武将到 HeroRegistry
    const heroRegistry = new HeroRegistry();
    const customHeroIds: string[] = [];
    if (config.customHeroes && config.customHeroes.length > 0) {
      for (const customHero of config.customHeroes) {
        heroRegistry.register(customHero);
        customHeroIds.push(customHero.id);
      }
    }

    const allHeroes = [
      'liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo',
      'guanyu', 'zhangfei', 'zhaoyun', 'zhugeliang', 'huangzhong',
      'simayi', 'xiahoudun', 'guojia', 'zhouyu', 'lusu', 'ganning',
      'lvbu', 'diaochan',
      ...customHeroIds, // 自定义武将也可被 AI 选用
    ];
    const allFactions = [
      'shu', 'wei', 'wu', 'qun', 'qun',
      'shu', 'shu', 'shu', 'shu', 'shu',
      'wei', 'wei', 'wei', 'wu', 'wu', 'wu',
      'qun', 'qun',
    ];

    // F008 批2:'kof'(三武将轮换)与 '1v1'(单挑归位)都是双人局;identity-5/8 维持 4/7 AI
    const aiCount = this.mode === 'identity-8' ? 7 : this.mode === 'identity-5' ? 4 : 1;
    const heroes: string[] = [];
    const factions: string[] = [];

    // F008:'kof' 编队解析(校验不过/缺省 → 合成降级,与 GameRoom selectHero 同源;
    // 原 F007 挂 '1v1' 的行为面整体搬 'kof'——mode 语义重整,机制零改动)。
    // AI 编队=剩余池价值 top-3(pickAILineup 单源)。'1v1' 单武将无编队。
    let humanLineup: string[] | undefined;
    let aiLineup: string[] | undefined;
    if (this.mode === 'kof') {
      const pool = getLineupPool(customHeroIds);
      humanLineup =
        (config.humanLineup && validateLineup(config.humanLineup, pool)) ||
        synthLineup(config.humanHeroId, pool);
      aiLineup = pickAILineup(pool, humanLineup!);
    }

    const humanIdx = allHeroes.indexOf(config.humanHeroId);
    if (humanIdx >= 0) {
      heroes.push(config.humanHeroId);
      factions.push(allFactions[humanIdx]);
      allHeroes.splice(humanIdx, 1);
      allFactions.splice(humanIdx, 1);
    } else {
      heroes.push(config.humanHeroId);
      factions.push('qun');
    }

    for (let i = 0; i < aiCount; i++) {
      heroes.push(allHeroes[i]);
      // 自定义武将的 faction 从定义里取，内置武将用 allFactions
      const factionIdx = customHeroIds.indexOf(allHeroes[i]);
      if (factionIdx >= 0 && config.customHeroes) {
        factions.push(config.customHeroes[factionIdx].faction);
      } else {
        factions.push(allFactions[i] ?? 'qun');
      }
    }

    const players: PlayerConfig[] = heroes.map((heroId, i) => ({
      id: i === 0 ? this.humanPlayerId : `ai_${i}`,
      name: i === 0 ? config.humanName : `AI ${i}`,
      heroId,
      faction: factions[i] as 'shu' | 'wei' | 'wu' | 'qun',
    }));

    // F008:'kof' 编队挂载(引擎 lineup[0] 权威覆盖 heroId——离线与在线同一引擎语义)
    if (this.mode === 'kof' && players.length >= 2) {
      players[0].lineup = humanLineup;
      players[1].lineup = aiLineup;
    }

    const autoProvider = new AutoResponseProvider();

    this.responseProvider = new SocketResponseProvider((playerId, prompt) => {
      if (playerId === this.humanPlayerId) {
        this.emitToHuman('game:prompt', prompt);
      } else {
        const aiPlayer = this.game.getPlayer(playerId);
        if (aiPlayer) {
          setTimeout(async () => {
            // F004 观星 AI v2 + F048 v3:观星窗走智能留顶策略(含阵营轴),其余 prompt 走既有 autoProvider 通道
            const rearrange = aiGuanxingResponse(prompt, aiPlayer, this.game, this.mode);
            if (rearrange) {
              this.responseProvider.handleResponse(playerId, {
                type: 'playCard',
                topIds: rearrange.topIds,
                bottomIds: rearrange.bottomIds,
              });
              return;
            }
            const response = await autoProvider.askForResponse(prompt, aiPlayer, this.game);
            // operator 6连:chooseFromRevealed/chooseFromZone 的 AI 应答携带 chosenCardId
            //(无 card 对象)——透传 cardId 供 SocketResponseProvider 选牌窗分支解析
            this.responseProvider.handleResponse(playerId, {
              type: response.type === 'none' && !response.chosenCardId && !response.suit ? 'pass' : 'playCard',
              cardId: response.card?.id ?? response.chosenCardId,
              // F032 批2:AI 转化应答透传(保守转化决策在 autoProvider,编组经此映射;
              // 与 GameRoom 在线轴同构)
              ...(response.asName ? { asName: response.asName } : {}),
              // 反间:chooseSuit AI 应答透传(均匀随机决策在 autoProvider,编组经此映射;
              // 与 GameRoom 在线轴同构)
              ...(response.suit ? { suit: response.suit } : {}),
            });
          }, 500);
        }
      }
    }, (playerId, reason) => {
      // operator 实测 bug(2026-09-04)根因修复:询问窗 30s 超时自动弃权原是客户端
      // 不可见事件——陈旧询问窗滞留,operator 在死窗可见下看到自己回合摸牌
      // ("闪询问时莫名摸 2"),迟到点击落穿成幽灵动作。显式下发,客户端据此清窗。
      // 仅人类窗(AI 窗走 autoProvider,无 UI 面可清)。
      if (playerId === this.humanPlayerId) {
        this.emitToHuman('game:promptClosed', { playerId, reason });
      }
    });

    this.game = new Game({ players, mode: this.mode }, heroRegistry);
    this.game.setResponseProvider(this.responseProvider);

    // F016 对局日志落盘(spec §What-2):离线局同样经本 server 进程,与在线
    // GameRoom 同构接线(spec 侦察增量——离线模式无 server 的顾虑不成立)。
    // env SANGUOSHA_GAME_LOG_DIR=off 时内部 no-op;落盘故障零抛出不伤对局。
    attachGameLogRecorder(this.game, {
      mode: this.mode,
      gameKey: this.humanPlayerId,
      players: players.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId, faction: p.faction })),
    });

    for (let i = 1; i < players.length; i++) {
      const aiId = players[i].id;
      this.aiPlayers.set(aiId, new OfflineAIPlayer(aiId, this.game, {
        // operator UX(2026-09-02):AI 每个动作落定即广播全量状态——旧流中间状态
        // 憋到回合末,hp/手牌数变化全程不可见;配合 pacing 间隔构成可读节奏
        onAction: () => this.broadcastGameState(),
      }));
    }

    this.setupEventListeners();
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    // V2-D:开局回合装配含判定阶段(异步),状态广播与 AI 推进随装配完成
    this.game.start().then(() => {
      this.broadcastGameState();
      this.runAITurn();
    }).catch((err) => {
      console.error(`[OfflineGameMode] game start failed:`, err);
    });
  }

  handleHumanAction(action: GameAction): boolean {
    if (this.responseProvider.hasPending(this.humanPlayerId)) {
      return this.responseProvider.handleResponse(this.humanPlayerId, action);
    }

    // 幽灵动作防线(2026-09-04 operator 实测「回合乱套」之二):无 pending 时到达的
    // 动作全是主动动作——询问窗超时自动弃权后陈旧窗的迟到点击/越序操作落到 switch,
    // 而引擎 useCard 不校验回合归属,非本方回合的出牌会被越序受理。一律拒绝零副作用。
    if (this.game.getCurrentPlayer().id !== this.humanPlayerId) return false;

    // 终局动作守卫(operator 实测 2026-09-05「胜利后还能继续出牌」):finished 后一切
    // 主动动作(pass/useSkill 等引擎未单点收口的通道)一律拒绝零副作用——终局常发生
    // 在胜者自己回合,上面的幽灵防线(非本方回合才拒)拦不住。引擎侧 useCard/
    // playerDiscard 已有单点守卫,此处是驱动层第二道防线(与在线轴同构,家规)。
    if (this.game.getStatus() === 'finished') return false;

    switch (action.type) {
      case 'playCard': {
        if (!action.cardId) return false;
        // F007 批3:换将信号待消费(上一动作自炸)→ 迟到的旧界面动作拒绝(零副作用)。
        // 正常路径信号已由触发自炸的动作链在 .then 中即时消费,此处仅防线。
        if (this.game.isTurnTerminationPending()) return false;
        // F001 #5: 透传显式转化出牌(丈八蛇矛两牌当杀)
        this.game.useCard(this.humanPlayerId, action.cardId, action.targetIds ?? [], {
          asName: action.asCardName,
          extraMaterialIds: action.materialCardIds,
        }).then(async (result) => {
          this.emitToHuman('game:actionResult', { action, success: result.success, result: result.result });
          // F007 批3(官方三-4 后半):己方回合出牌阶段自炸换将 → 驱动层消费信号,
          // 回合终止直接进对方回合;不消费则新将以旧回合身份继续出牌(违三-4)
          if (result.success && this.game.isTurnTerminationPending()) {
            await this.game.nextTurn();
          }
          this.broadcastGameState();
          if (result.success) {
            this.checkAITurn();
          }
        }).catch((err) => {
          this.emitToHuman('game:error', { action, error: 'unknown', message: err instanceof Error ? err.message : 'error' });
        });
        return true;
      }
      case 'discard': {
        if (!action.cardIds?.length) return false;
        // operator bug③:走引擎权威门禁(仅弃牌阶段+当前回合角色),非法时机零副作用并如实上报
        const discarded = this.game.playerDiscard(this.humanPlayerId, action.cardIds);
        if (discarded.length === 0) {
          this.emitToHuman('game:actionResult', { action, success: false });
          return false;
        }
        this.emitToHuman('game:actionResult', { action, success: true });
        this.broadcastGameState();
        // 体验优化①(BACKLOG 2026-08-29): 弃够(req=0)即自动移交下一回合,
        // 不等玩家再点一次"过"
        this.autoEndDiscardIfSettled();
        return true;
      }
      case 'useSkill': {
        if (!action.skillId) return false;
        // F007 批3:同 playCard 迟到动作防线
        if (this.game.isTurnTerminationPending()) return false;
        const resolver = this.game.getSkillResolver();
        const def = resolver.getSkill(action.skillId);
        if (!def) return false;
        const playerObj = this.game.getPlayer(this.humanPlayerId);
        if (!playerObj) return false;
        // F033(砚砚批2a 复审 OQ① 立案):归属门——action.skillId 直通客户端,
        // 不验持有权则恶意客户端可 invoke 他人 active 技(服务端权威缺口)。
        // V2-A 从逐 handler 自查演进为路由统一收口;playerOwnsSkill 单一真相源
        // (hero.skills ∪ addedSkills 动态轴),与在线轴(GameRoom)同构家规。
        // F043 actor 轴:他人代发通道——def.actor==='others' 时提交者(actor)≠技主
        // (holder),归属门 playerOwnsSkill 换 actor 资格统一门(engine 单点收口,
        // 与 GameRoom 同构);未声明技维持 V2-A 归属门原样(fail-closed)。
        if (def.actor !== 'others' && !playerOwnsSkill(this.game, playerObj, action.skillId)) {
          return false;
        }
        // F044 定案2(修单③,与 GameRoom 同构):useSkill 可手动发动集合
        // fail-closed——active ∪ zhu∧actor='others'(黄天先例)之外一律拒
        // (英姿/闭月面+咆哮/克己存量面一类收口)。拒=归属门同款 silent false。
        // F046 批1(修单①兑现,F044 OQ-③ 预留轴):判据扩 manual 轴——显式声明制
        // 哲学不变,未声明技判据等价(存量零破坏,f044 钉族+AC-8② 等价性钉守护)。
        const manualInvokable =
          def.type === 'active' || def.manual === true || (def.type === 'zhu' && def.actor === 'others');
        if (!manualInvokable) return false;
        let holderId = playerObj.id;
        let resolvePlayer = playerObj;
        const eventData: Record<string, unknown> = {
          // F044 定案1(与 GameRoom 同构):如实上报真实相位,权威单源留 engine
          phase: this.game.getPhaseMachine().getCurrentPhase(),
          targetIds: action.targetIds,
          cardIds: action.cardIds,
        };
        if (def.actor === 'others') {
          const owner = findSkillOwner(this.game, action.skillId);
          const gate = checkActorAxisGate(this.game, def, playerObj.id, owner);
          if (gate) {
            // 资格门拒绝如实上报(与 GameRoom 同构);拒绝码留 server 日志排查面。
            console.warn(`[OfflineGameMode] actor-axis gate rejected ${action.skillId}: ${gate}`);
            this.emitToHuman('game:actionResult', { action, success: false });
            return false;
          }
          holderId = owner!.id;
          resolvePlayer = owner!;
          eventData.source = playerObj.id;
          eventData.sourceFaction = playerObj.faction;
          eventData.target = owner!.id;
        }
        // F046 批1:势力代出交互技(factionPlay)手动通道分诊→Game 级窗链编排
        // (与 GameRoom 同构:扇出返回牌响应,与 resolve 语义不匹配,不进 effect)。
        // V2-A 验证集(manual 轴/相位 play/身份门/holder 活体/目标合法)引擎单点
        // 权威,拒=actionResult success:false 如实上报。
        if (def.interaction?.type === 'factionPlay') {
          Promise.resolve(this.game.activateFactionPlayManual(holderId, action.skillId, action.targetIds ?? []))
            .then(async (played) => {
              this.emitToHuman('game:actionResult', { action, success: played });
              if (played) {
                if (this.game.isTurnTerminationPending()) {
                  await this.game.nextTurn();
                  this.checkAITurn();
                }
                this.broadcastGameState();
              }
            })
            .catch((err) => {
              console.error(`[OfflineGameMode] factionPlay activation failed:`, err);
              this.emitToHuman('game:error', { action, error: 'unknown', message: err instanceof Error ? err.message : 'error' });
            });
          return true; // action 受理,结果异步如实上报(离间 async 链同款契约)
        }
        const triggerType = def.trigger?.split(':')[0] || 'phaseStart';
        const event = {
          type: triggerType as any,
          // operator bug④:透传 client 显式选牌(cost 弃牌类,如制衡多选)——引擎权威校验
          data: eventData,
          timestamp: Date.now(),
          cancelled: false,
        };
        // F042 批1:传 holderId+game——zhu 技身份门谓词在手动通道同点生效
        // (F043 actor 路径 holderId=技主张角,门语义不变;与 GameRoom 同构)
        if (resolver.canTrigger(action.skillId, event, holderId, this.game)) {
          // operator bug④:resolve 结果如实上报——cost 校验不过(未选牌/伪造 id)不再假成功
          // 甲·离间起 handler 可 async——同 GameRoom:.then 承接链落定后的真相
          Promise.resolve(resolver.resolve(action.skillId, this.game, resolvePlayer, event))
            .then(async (result) => {
              this.emitToHuman('game:actionResult', { action, success: result.executed });
              // F007 批3:技能链自伤致死(自定义武将面)同构消费——与 playCard 同款
              if (result.executed && this.game.isTurnTerminationPending()) {
                await this.game.nextTurn();
                this.checkAITurn();
              }
              this.broadcastGameState();
            })
            .catch((err) => {
              // P2b:与 useCard 路径对称的防漂保护(同 GameRoom 注释)
              console.error(`[OfflineGameMode] useSkill failed:`, err);
              this.emitToHuman('game:error', { action, error: 'unknown', message: err instanceof Error ? err.message : 'error' });
            });
          return true;
        }
        return false;
      }
      case 'declinePrompt':
        // F039 攒批(000464 收口注记#2):窗弃权专用语义,与在线轴 GameRoom 同构——
        // 无 pending 窗在位时的迟到/漏发弃权零副作用,永不误触 endPlayPhase。
        return false;
      case 'pass': {
        const phase = this.game.getPhaseMachine().getCurrentPhase();
        if (phase === 'play') {
          // F007 批3(官方三-4 后半):换将信号待消费 → "过"不得把新将带进弃牌
          // 阶段(新将摸4即全部补偿,不吃本回合剩余阶段),直接驱动回合终止
          if (this.game.isTurnTerminationPending()) {
            Promise.resolve(this.game.nextTurn())
              .then(() => {
                this.broadcastGameState();
                this.runAITurn();
              })
              .catch((err) => {
                console.error(`[OfflineGameMode] termination pass failed:`, err);
              });
            return true;
          }
          // F007 批3 防线:终止后相位机已在对方回合(同为 play 相位),非当前行动者
          // 的迟到"过"会误终对方出牌阶段(跨回合相位泄漏),拒绝
          if (this.game.getCurrentPlayer().id !== this.humanPlayerId) return false;
          this.game.endPlayPhase();
          this.broadcastGameState();
          // operator 实测 bug(2026-09-04)根因修复:此处原直调 runAITurn——同步快路径
          // 下 endPlayPhase 触发的 phaseStart(discard)→autoEnd 已同步装配完下一回合,
          // 本直调与 autoEnd 的 .then 双臂 500ms 定时器 → AI 并发两个 takeTurn,
          // 第二实例以空手牌 endPlayPhase 砍回合/跳过人类回合("回合乱套"根源)。
          // AI 推进唯一驱动=autoEnd/endDiscardPhase 的 .then,此处不再插手。

        } else if (phase === 'discard') {
          const req = this.game.getDiscardRequirement(this.humanPlayerId);
          if (req > 0) return false;
          // V2-D:回合装配(判定结算/闪电濒死链)完成后再广播+推进 AI,
          // 否则 AI 会在相位就绪前 takeTurn 而 no-op 卡死回合
          this.game.endDiscardPhase().then(() => {
            this.broadcastGameState();
            this.runAITurn();
          }).catch((err) => {
            console.error(`[OfflineGameMode] endDiscardPhase failed:`, err);
          });
        }
        return true;
      }
      default:
        return false;
    }
  }

  isStarted(): boolean {
    return this.started;
  }

  getGame(): Game {
    return this.game;
  }

  drainEvents(): { event: string; data: unknown }[] {
    const events = this.eventQueue;
    this.eventQueue = [];
    return events;
  }

  /**
   * F032 批6:出牌阶段可出性权威投影的时机门(viewer 私有面)——仅当人类是当前
   * 行动者且处于出牌阶段、对局进行中时,给出人类手牌的可出性集合(引擎单源
   * derivePlayableCardIds,本层零判面)。其余时机返回 undefined=字段缺席,
   * client 零置灰(向后兼容同构)。
   */
  private playableIdsForViewer(): string[] | undefined {
    if (this.game.getStatus() !== 'running') return undefined;
    if (this.game.getCurrentPlayer().id !== this.humanPlayerId) return undefined;
    if (this.game.getState().currentPhase !== 'play') return undefined;
    return this.game.derivePlayableCardIds(this.humanPlayerId);
  }

  getHumanState(): unknown {
    const state = this.game.getState();
    const playableIds = this.playableIdsForViewer();
    return {
      ...state,
      players: state.players.map((p) => ({
        ...p,
        // operator bug①:补发 client 形状的 equip 数组(engine 侧字段是 equipment 槽位对象)。
        // getHumanState(REST 轮询)与 broadcastGameState(事件流)两条下行通道都走此形状。
        equip: Object.values(p.equipment ?? {}).filter(Boolean),
        // F032 批6:viewer 私有可出性集合(仅挂 viewer 本人,时机门见 playableIdsForViewer)
        ...(p.id === this.humanPlayerId && playableIds ? { playableCardIds: playableIds } : {}),
        // F007 lineup 保密投影(官方二-4):AI 编队余量与顺序对人类不可见(同 GameRoom 在线面)
        lineup: p.id === this.humanPlayerId ? p.lineup : undefined,
        lineupIndex: p.id === this.humanPlayerId ? p.lineupIndex : undefined,
        hand: p.id === this.humanPlayerId ? p.hand : p.hand.map((c) => ({
          ...c,
          suit: 'spade' as const,
          number: 0,
          name: 'card_back',
          type: 'basic' as const,
        })),
      })),
      currentPlayerId: this.game.getCurrentPlayer().id,
      winner: this.game.getWinner(),
    };
  }

  /**
   * 体验优化①(BACKLOG 2026-08-29,operator 08-31 实测再次确认): 弃牌阶段无需弃
   * (手牌≤体力,官方语义本无动作)时自动结束弃牌阶段,省一次手动"过"。
   * 两个触发面:phaseStart(discard) 进入时 req=0 / discard action 弃够时。
   * 仅限人类回合——AI 回合由 OfflineAIPlayer.discardPhase 自行推进,此处介入
   * 会双重移交。防双跑:引擎 endDiscardPhase 相位门禁(非 discard 相位直接
   * return)天然兜底,玩家同帧 pass 与本自动推进竞态时后到者零副作用。
   */
  private autoEndDiscardIfSettled(): void {
    if (this.game.getCurrentPlayer().id !== this.humanPlayerId) return;
    if (this.game.getPhaseMachine().getCurrentPhase() !== 'discard') return;
    if (this.game.getDiscardRequirement(this.humanPlayerId) > 0) return;
    // V2-D 同理由:endDiscardPhase 异步含下一回合装配,广播+AI 推进随装配完成,
    // 否则 AI 会在相位就绪前 takeTurn 而 no-op 卡死回合
    this.game.endDiscardPhase().then(() => {
      this.broadcastGameState();
      this.runAITurn();
    }).catch((err) => {
      console.error(`[OfflineGameMode] auto endDiscardPhase failed:`, err);
    });
  }

  private setupEventListeners(): void {
    const bus = this.game.getEventBus();

    bus.on('gameStart', (event) => {
      this.emitToHuman('game:start', event.data);
    });

    bus.on('roundStart', (event) => {
      this.emitToHuman('game:roundStart', event.data);
    });

    bus.on('phaseStart', (event) => {
      this.emitToHuman('game:phaseStart', event.data);
      // F012 批A(体验优化⑬诉求①数量提示): req>0 合成 discardPrompt 上 wire
      // (B' 提示语义裸 emit,管家 001762 裁定——不挂 askForResponse,offline
      // case 'discard' 不经 provider 是两模式同构现状,挂窗=30s 超时假生命周期;
      // 形状与 GameRoom L564-570 同构,judgeAfter L441-446 同族修法先例)。
      // 仅人类回合(emitToHuman 定向+AI 弃牌由 OfflineAIPlayer.discardPhase 自行推进)。
      if (event.data.phase === 'discard') {
        const req = this.game.getDiscardRequirement(this.humanPlayerId);
        const current = this.game.getCurrentPlayer();
        if (current.id === this.humanPlayerId && req > 0) {
          this.emitToHuman('game:prompt', {
            type: 'discard' as const,
            message: `${current.name} 进入弃牌阶段，需要弃 ${req} 张牌`,
            minCards: req,
            maxCards: req,
            timeout: 30,
          });
        }
        // 体验优化①: 人类回合进入弃牌阶段且无需弃牌时,自动移交下一回合
        // (AI 回合方法内自查跳过,由 OfflineAIPlayer 自行推进)
        this.autoEndDiscardIfSettled();
      }
    });

    bus.on('cardUsed', (event) => {
      this.emitToHuman('game:cardUsed', event.data);
    });

    // F028:重铸事件上 wire(官方「重铸≠使用」无 cardUsed,独立事件面原样透传)
    bus.on('cardRecast', (event) => {
      this.emitToHuman('game:cardRecast', event.data);
    });

    bus.on('damageTaken', (event) => {
      this.emitToHuman('game:damage', event.data);
    });

    bus.on('healAfter', (event) => {
      this.emitToHuman('game:heal', event.data);
    });

    bus.on('drawAfter', (event) => {
      // F013 批A:server emit 单层脱敏——原样透传 {player, cards} 会把完整牌面
      // 发给人类 client(AI 摸牌同形,单机危害低但与在线泄漏面同构);动画与日志
      // 只需要 {player, count}。引擎 drawAfter 的 cards 不动(技能链经引擎层消费,
      // 不经 server emit 面)。与 GameRoom 在线通道同构(家规)。
      const { cards } = event.data as { cards: unknown[] };
      this.emitToHuman('game:draw', { player: event.data.player, count: cards.length });
    });

    bus.on('dieAfter', (event) => {
      this.emitToHuman('game:playerDied', event.data);
    });

    // 判定可见性批(operator 2026-09-05「没有判定阶段?判定牌没生效」上报):
    // judgeAfter 从未上 wire→判定阶段/结果零呈现(引擎机械正常,可观测性缺口,
    // promptClosed 同族修法)——与 GameRoom 在线通道同构(家规)
    bus.on('judgeAfter', (event) => {
      this.emitToHuman('game:judgeAfter', event.data);
    });

    // F036 批4b 修单(OQ②):skillTriggered 上 wire——client 记双雄授权态的唯一
    // 数据源(judgeColor 下行 →「当决斗」动态入口 affordance)。载荷公开面
    // (判定过程本就全场可见),与 GameRoom 在线通道同构(家规)
    bus.on('skillTriggered', (event) => {
      this.emitToHuman('game:skillTriggered', event.data);
    });

    // F007:换将事件(载荷全公开面,同 GameRoom——保密面在下行投影,不在事件)
    bus.on('heroReplaced', (event) => {
      this.emitToHuman('game:heroReplaced', event.data);
    });

    bus.on('gameOver', (event) => {
      this.emitToHuman('game:over', event.data);
      this.responseProvider.cancelAll();
    });
  }

  private broadcastGameState(): void {
    const state = this.game.getState();
    const playableIds = this.playableIdsForViewer();
    const playerState = {
      ...state,
      players: state.players.map((p) => ({
        ...p,
        // operator bug①:补发 client 形状的 equip 数组(engine 侧字段是 equipment 槽位对象)。
        // getHumanState(REST 轮询)与 broadcastGameState(事件流)两条下行通道都走此形状。
        equip: Object.values(p.equipment ?? {}).filter(Boolean),
        // F032 批6:viewer 私有可出性集合(仅挂 viewer 本人,时机门见 playableIdsForViewer)
        ...(p.id === this.humanPlayerId && playableIds ? { playableCardIds: playableIds } : {}),
        // F007 lineup 保密投影(官方二-4):AI 编队余量与顺序对人类不可见(同 GameRoom 在线面)
        lineup: p.id === this.humanPlayerId ? p.lineup : undefined,
        lineupIndex: p.id === this.humanPlayerId ? p.lineupIndex : undefined,
        hand: p.id === this.humanPlayerId ? p.hand : p.hand.map((c) => ({
          ...c,
          suit: 'spade' as const,
          number: 0,
          name: 'card_back',
          type: 'basic' as const,
        })),
      })),
      currentPlayerId: this.game.getCurrentPlayer().id,
      winner: this.game.getWinner(),
    };
    this.emitToHuman('game:state', playerState);
  }

  private runAITurn(): void {
    const currentPlayer = this.game.getCurrentPlayer();
    if (currentPlayer.id === this.humanPlayerId) return;
    if (this.game.getStatus() !== 'running') return;

    const ai = this.aiPlayers.get(currentPlayer.id);
    if (!ai) return;

    setTimeout(() => {
      ai.takeTurn().then(() => {
        this.broadcastGameState();
        this.runAITurn();
      }).catch((err) => {
        console.error(`[OfflineGameMode] AI turn failed:`, err);
      });
    }, 500);
  }

  private checkAITurn(): void {
    const currentPlayer = this.game.getCurrentPlayer();
    if (currentPlayer.id !== this.humanPlayerId) {
      this.runAITurn();
    }
  }
}
