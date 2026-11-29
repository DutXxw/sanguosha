import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Game } from '@sanguosha/engine';
import type { PlayerConfig } from '@sanguosha/engine';
import { getHeroById, STANDARD_HEROES, AutoResponseProvider, HeroRegistry, playerOwnsSkill, findSkillOwner, checkActorAxisGate } from '@sanguosha/engine';
import { aiGuanxingResponse } from './game/OfflineGameMode.js';
import type { GameAction, GameEvent, RoomConfig } from '@sanguosha/shared';
import type { HeroDefinition } from '@sanguosha/shared';
import { SocketResponseProvider } from './SocketResponseProvider.js';
import { attachGameLogRecorder } from './game/GameLogRecorder.js';
import { getLineupPool, validateLineup, synthLineup, lineupFaction } from './game/lineup.js';

interface RoomPlayer {
  socketId: string;
  playerId: string;
  name: string;
  heroId: string;
  faction: string;
  ready: boolean;
  heroChoices: string[];
  disconnected: boolean;
  /**
   * F024:座位 bearer credential(randomUUID)——重连认领断线座位的唯一凭据。
   * name 在房间内公开可抄(广播面),name-only 认领=局中座位劫持作弊面;
   * token 只经 index.ts room:joined 单播达本人,永不进广播面/投影面。
   */
  token: string;
  /** F007:1v1 轮换制有序编队(官方二-4 对对战方保密——下行投影在 broadcastGameState) */
  lineup?: string[];
}

export class GameRoom {
  id: string;
  private config: RoomConfig;
  private players: RoomPlayer[] = [];
  /** F023 观战批1:socketId→name。不占座位不进 players 表——动作面天然惰性(spec §安全边界 2) */
  private spectators = new Map<string, string>();
  private game: Game | null = null;
  private responseProvider: SocketResponseProvider | null = null;
  private emitToPlayer: (socketId: string, event: string, data: unknown) => void;
  private emitToRoom: (event: string, data: unknown) => void;
  private heroRegistry: HeroRegistry;
  private customHeroIds: string[] = [];

  constructor(
    id: string,
    config: RoomConfig,
    emitToPlayer: (socketId: string, event: string, data: unknown) => void,
    emitToRoom: (event: string, data: unknown) => void,
    customHeroes?: HeroDefinition[],
  ) {
    this.id = id;
    this.config = config;
    this.emitToPlayer = emitToPlayer;
    this.emitToRoom = emitToRoom;

    // F003 AC-12: 注册自定义武将到 HeroRegistry
    this.heroRegistry = new HeroRegistry();
    if (customHeroes && customHeroes.length > 0) {
      for (const hero of customHeroes) {
        this.heroRegistry.register(hero);
        this.customHeroIds.push(hero.id);
      }
    }
  }

  addPlayer(socketId: string, name: string): boolean {
    // F006 P2 review 建议: 容量规则单一来源(getMaxPlayers),避免双份三元将来漂移
    const maxPlayers = this.getMaxPlayers();
    if (this.players.length >= maxPlayers) return false;
    if (this.game) return false;

    const idx = this.players.length;
    // F008:轮换编队池随行为面搬到 'kof'(从 roster 有序选 3,spec §二,不引入将池
    // draft);'1v1' 回归 legacy 单选池(3 随机候选,与身份系同路径)
    const heroChoices =
      this.config.mode === 'kof' ? getLineupPool(this.customHeroIds) : this.dealHeroChoices(3);

    this.players.push({
      socketId,
      playerId: `player_${idx}`,
      name,
      heroId: '',
      faction: 'qun',
      ready: false,
      heroChoices,
      disconnected: false,
      token: randomUUID(), // F024:座位凭据(随 room:joined 单播本人)
    });

    // F008 批4 前向兼容:仅 'kof' 房载荷带 mode(编队选将窗分流判定,P4 单一真相源);
    // '1v1' 房不带 mode 字段——新老 client 均回落单选老路径(双兼容,claim 3);
    // 身份系维持既有带 mode 行为(本就单选,字段仅作信息面)
    this.emitToPlayer(
      socketId,
      'room:heroChoices',
      this.config.mode === '1v1' ? { heroChoices } : { heroChoices, mode: this.config.mode },
    );

    this.emitToRoom('room:playerJoined', {
      playerId: `player_${idx}`,
      name,
      heroId: '',
      playerCount: this.players.length,
      maxPlayers,
    });

    return true;
  }

  private dealHeroChoices(count: number): string[] {
    // F003 AC-12: 选将池包含自定义武将
    const pool = [...STANDARD_HEROES.map((h) => h.id), ...this.customHeroIds];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  removePlayer(socketId: string): void {
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player) return;

    if (this.game) {
      // Game is running — mark as disconnected, don't remove
      player.disconnected = true;
      player.socketId = '';
      this.emitToRoom('room:playerDisconnected', {
        playerId: player.playerId,
        playerCount: this.players.filter((p) => !p.disconnected).length,
      });
      // F002 E2E: 出牌/弃牌阶段中途断线时也要挂上自动跳过，否则回合死锁等重连
      this.scheduleDisconnectedTurnSkip(player);
    } else {
      // Game not started — remove entirely
      const idx = this.players.indexOf(player);
      this.players.splice(idx, 1);
      this.emitToRoom('room:playerLeft', {
        playerId: player.playerId,
        playerCount: this.players.length,
      });
    }

    if (this.game && this.players.every((p) => p.disconnected)) {
      this.destroy();
    }
  }

  /**
   * F024:座位凭据三态重连。
   * - 'reconnected':name+token 双匹配,认领座位(广播 playerReconnected+全量投影)
   * - 'bad-token':有此断线座位但凭据缺失/不匹配 → index.ts 发 joinFailed 拒绝,
   *   座位保持 disconnected 原态(可被本人原 token 随后认领)
   * - 'no-seat':无此断线座位 → index.ts 回落 addPlayer 新入座路径(既有行为)
   * token 比对走 timingSafeEqual(等长前置守卫)——防时序侧信道逐字节猜凭据。
   * F025(留观① 收口):同名多断线时**遍历全部同名断线座位**,任一 token 匹配即
   * 认领该座——find 首匹配会让「本人 token 绑第二座位」在第一座位比对 false 而
   * 误拒;fail-closed 语义不变(全不匹配才 bad-token,无劫持增量)。
   */
  reconnectPlayer(
    socketId: string,
    name: string,
    token?: string,
  ): 'reconnected' | 'no-seat' | 'bad-token' {
    const candidates = this.players.filter((p) => p.disconnected && p.name === name);
    if (candidates.length === 0) return 'no-seat';
    const player = candidates.find((p) => this.tokenMatches(p.token, token));
    if (!player) return 'bad-token';

    player.socketId = socketId;
    player.disconnected = false;

    this.emitToRoom('room:playerReconnected', {
      playerId: player.playerId,
      name: player.name,
      playerCount: this.players.filter((p) => !p.disconnected).length,
    });

    // Send current game state to reconnected player
    this.broadcastGameState();

    return 'reconnected';
  }

  /** F024:座位凭据读取——index.ts 在 room:joined 单播时随载荷发本人 */
  getReconnectToken(socketId: string): string | undefined {
    return this.players.find((p) => p.socketId === socketId)?.token;
  }

  private tokenMatches(seatToken: string, presented: string | undefined): boolean {
    if (!presented) return false;
    const a = Buffer.from(seatToken, 'utf8');
    const b = Buffer.from(presented, 'utf8');
    if (a.length !== b.length) return false; // timingSafeEqual 要求等长
    return timingSafeEqual(a, b);
  }

  getReconnectablePlayers(): { playerId: string; name: string }[] {
    return this.players
      .filter((p) => p.disconnected)
      .map((p) => ({ playerId: p.playerId, name: p.name }));
  }

  setReady(socketId: string, ready: boolean): void {
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player) return;
    if (ready && !player.heroId) return;

    player.ready = ready;

    this.emitToRoom('room:playerReady', {
      playerId: player.playerId,
      ready,
    });

    if (this.players.length >= this.getMaxPlayers() && this.players.every((p) => p.ready)) {
      this.startGame();
    }
  }

  selectHero(socketId: string, heroId: string): void {
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player || this.game) return;
    if (!player.heroChoices.includes(heroId)) return;

    // F007 批3(review 批2 观察①收口):1v1 已有编队(selectLineup 正路或先行单选
    // 合成)→ 单选不再覆盖——防 synth 随机补将毁掉已选编队;heroId 亦不漂移
    // (开局引擎以 lineup[0] 权威覆盖,漂移 heroId 只会污染 room:heroSelected 广播面)
    if (player.lineup) return;

    player.heroId = heroId;
    // F003 AC-12: 自定义武将的 faction 从 registry 取
    const hero = getHeroById(heroId) ?? this.heroRegistry.getHero(heroId);
    player.faction = hero?.faction ?? 'qun';

    // F008:老 client 单选路径优雅降级随行为面搬 'kof'——单选 → 服务端补齐 2 名
    // 异将合成编队(F007 批2 兼容面机制原样平移);'1v1' 房纯单选正路,不合成
    if (this.config.mode === 'kof') {
      player.lineup = synthLineup(heroId, player.heroChoices);
    }

    this.emitToRoom('room:heroSelected', {
      playerId: player.playerId,
      heroId,
    });
  }

  /**
   * F007 批2:1v1 有序编队选择(官方二-3 固定顺序制)。仅 1v1 房、开局前可用;
   * 校验(恰3/互异/全在池)由 lineup 单源助手承担,非法零副作用。
   * 广播只发 heroId(首发将已亮面)+ 队伍规模,不下发 lineup 明细(官方二-4 保密)。
   */
  selectLineup(socketId: string, lineup: unknown): boolean {
    if (this.config.mode !== 'kof') return false; // F008:编队正路仅 'kof' 房受理
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player || this.game) return false;

    const valid = validateLineup(lineup, player.heroChoices);
    if (!valid) return false;

    player.lineup = valid;
    player.heroId = valid[0];
    player.faction = lineupFaction(valid[0]);

    this.emitToRoom('room:heroSelected', {
      playerId: player.playerId,
      heroId: valid[0],
      lineupSize: valid.length,
    });
    return true;
  }

  handleAction(socketId: string, action: GameAction): boolean {
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player || !this.game) return false;

    if (this.responseProvider?.hasPending(player.playerId)) {
      return this.responseProvider.handleResponse(player.playerId, action);
    }

    // 幽灵动作防线(2026-09-04,与 OfflineGameMode 同构,家规):无 pending 时到达的
    // 动作全是主动动作——询问窗超时自动弃权后陈旧窗的迟到点击落到 switch,引擎
    // useCard 不校验回合归属,非本方回合的出牌会被越序受理。一律拒绝零副作用。
    if (this.game && this.game.getCurrentPlayer().id !== player.playerId) return false;

    // 终局动作守卫(operator 实测 2026-09-05「胜利后还能继续出牌」):finished 后一切
    // 主动动作(pass/useSkill 等引擎未单点收口的通道)一律拒绝零副作用——终局常发生
    // 在胜者自己回合,上面的幽灵防线(非本方回合才拒)拦不住。引擎侧 useCard/
    // playerDiscard 已有单点守卫,此处是驱动层第二道防线(与离线轴同构,家规)。
    if (this.game && this.game.getStatus() === 'finished') return false;

    switch (action.type) {
      case 'playCard': {
        if (!action.cardId) return false;
        // F007 批3:换将信号待消费 → 迟到的旧界面动作拒绝(零副作用;正常路径信号
        // 已由触发自炸的动作链在 .then 中即时消费,此处仅防线)
        if (this.game.isTurnTerminationPending()) return false;
        // F001 #5: 透传显式转化出牌(丈八蛇矛两牌当杀)
        const game = this.game; // 回调内 this.game 收窄丢失,case 体内(收窄有效)先捕获
        game.useCard(player.playerId, action.cardId, action.targetIds ?? [], {
          asName: action.asCardName,
          extraMaterialIds: action.materialCardIds,
        }).then(async (result) => {
          this.emitToPlayer(socketId, 'game:actionResult', {
            action,
            success: result.success,
            result: result.result,
          });
          // F007 批3(官方三-4 后半):己方回合出牌阶段自炸换将 → 驱动层消费信号,
          // 回合终止直接进对方回合(在线轴与 offline 双通道同构,家规)
          if (result.success && game.isTurnTerminationPending()) {
            await game.nextTurn();
          }
          this.broadcastGameState();
        }).catch((err) => {
          console.error(`[GameRoom] useCard failed for player ${player.playerId}:`, err);
          this.emitToPlayer(socketId, 'game:error', {
            action,
            error: 'unknown',
            message: err instanceof Error ? err.message : 'Internal server error',
          });
        });
        return true;
      }
      case 'discard': {
        if (!action.cardIds?.length) return false;
        // operator bug③:走引擎权威门禁(仅弃牌阶段+当前回合角色),非法时机零副作用并如实上报
        const discarded = this.game.playerDiscard(player.playerId, action.cardIds);
        if (discarded.length === 0) {
          this.emitToPlayer(socketId, 'game:actionResult', { action, success: false });
          return false;
        }
        this.emitToPlayer(socketId, 'game:actionResult', { action, success: true });
        this.broadcastGameState();
        // 体验优化①(BACKLOG 2026-08-29): 弃够(req=0)即自动移交下一回合,
        // 不等玩家再点一次"过"
        this.autoEndDiscardIfSettled(player.playerId);
        return true;
      }
      case 'useSkill': {
        if (!action.skillId) return false;
        // F007 批3:同 playCard 迟到动作防线
        if (this.game.isTurnTerminationPending()) return false;
        const resolver = this.game.getSkillResolver();
        const def = resolver.getSkill(action.skillId);
        if (!def) return false;
        const playerObj = this.game.getPlayer(player.playerId);
        if (!playerObj) return false;
        // F033(砚砚批2a 复审 OQ① 立案):归属门——action.skillId 直通客户端,
        // 不验持有权则恶意客户端可 invoke 他人 active 技(服务端权威缺口)。
        // V2-A 从逐 handler 自查演进为路由统一收口;playerOwnsSkill 单一真相源
        // (hero.skills ∪ addedSkills 动态轴),与离线轴(OfflineGameMode)同构家规。
        // F043 actor 轴:他人代发通道——def.actor==='others' 时提交者(actor)≠技主
        // (holder),归属门 playerOwnsSkill 换 actor 资格统一门(engine 单点收口,
        // 与 OfflineGameMode 同构);未声明技维持 V2-A 归属门原样(fail-closed)。
        if (def.actor !== 'others' && !playerOwnsSkill(this.game, playerObj, action.skillId)) {
          return false;
        }
        // F044 定案2(修单③,砚砚 v2 放行 000709):useSkill 可手动发动集合
        // fail-closed——active 技 + zhu∧actor='others'(黄天先例)之外一律拒:
        // locked×5/passive×17/zhu 无 actor×4 全拒(英姿/闭月 F-B 修复新开面+
        // 咆哮/克己 F-A 存量已活面一类收口,非逐技修)。判据落通道层不改
        // canTrigger(语义层不设 type 白名单——黄天 actor 轴先例=白名单是
        // 通道入口职责)。拒=归属门同款 silent false(定案3)。
        // F046 批1(修单①兑现,F044 OQ-③ 预留轴):判据扩 manual 轴——显式声明制
        // 哲学不变,未声明技判据等价(存量零破坏,f044 钉族+AC-8② 等价性钉守护)。
        const manualInvokable =
          def.type === 'active' || def.manual === true || (def.type === 'zhu' && def.actor === 'others');
        if (!manualInvokable) return false;
        let holderId = playerObj.id;
        let resolvePlayer = playerObj;
        const eventData: Record<string, unknown> = {
          // F044 定案1:如实上报真实相位——canTrigger(SkillResolver)既有相位轴
          // 检查自此成为真权威(缺口纯通道谎报 input);谎报 'play' 使非出牌相位
          // 提交全数假匹配(摸牌相位制衡=绕过弃牌代价)。非相位 trigger 无 ':'
          // 段不查 phase,零影响。
          phase: this.game.getPhaseMachine().getCurrentPhase(),
          targetIds: action.targetIds,
          cardIds: action.cardIds,
        };
        if (def.actor === 'others') {
          const owner = findSkillOwner(this.game, action.skillId);
          const gate = checkActorAxisGate(this.game, def, playerObj.id, owner);
          if (gate) {
            // 资格门拒绝如实上报(canTrigger 拒走下方 success:false 同款 UX);
            // 拒绝码留 server 日志排查面(相位/身份局/持有者轴)。
            console.warn(`[GameRoom] actor-axis gate rejected ${action.skillId}: ${gate}`);
            this.emitToPlayer(socketId, 'game:actionResult', { action, success: false });
            return false;
          }
          holderId = owner!.id;
          resolvePlayer = owner!;
          eventData.source = playerObj.id;
          eventData.sourceFaction = playerObj.faction;
          eventData.target = owner!.id;
        }
        // F046 批1:势力代出交互技(factionPlay)手动通道分诊→Game 级窗链编排
        // (tryFactionPlayForResponse/activateFactionPlayManual,spec 实勘注记——
        // 扇出返回牌响应,与 resolve 的 executed/事件语义不匹配,不进 SkillResolver
        // effect)。V2-A 验证集(manual 轴/相位 play/身份门/holder 活体/目标合法)
        // 引擎单点权威,拒=actionResult success:false 如实上报。
        if (def.interaction?.type === 'factionPlay') {
          const game = this.game; // 回调内 this.game 收窄丢失,case 体内先捕获(离间同款)
          void Promise.resolve(game.activateFactionPlayManual(holderId, action.skillId, action.targetIds ?? []))
            .then(async (played) => {
              this.emitToPlayer(socketId, 'game:actionResult', { action, success: played });
              if (played) {
                // 技能链自伤致死同构消费(离间先例:链落定后真相)
                if (game.isTurnTerminationPending()) await game.nextTurn();
                this.broadcastGameState();
              }
            })
            .catch((err) => {
              console.error(`[GameRoom] factionPlay activation failed for player ${player.playerId}:`, err);
              this.emitToPlayer(socketId, 'game:error', {
                action,
                error: 'unknown',
                message: err instanceof Error ? err.message : 'Internal server error',
              });
            });
          return true; // action 受理,结果异步如实上报(甲·离间 async 链同款契约)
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
        // (F043 actor 路径 holderId=技主张角,门语义不变;黄天仍仅手动通道可达)
        if (resolver.canTrigger(action.skillId, event, holderId, this.game)) {
          // operator bug④:resolve 结果如实上报——cost 校验不过(未选牌/伪造 id)不再假成功
          // 甲·离间起 handler 可 async(强制视为使用的闪响应链)——resolve 返回 Promise。
          // 本方法契约保持同步 boolean(调用方含 server.test),actionResult/broadcast
          // 移入 .then:结果语义=技能链落定后的真相(比"弃牌瞬间"更准,引擎权威不变)。
          const game = this.game; // 回调内 this.game 收窄丢失,case 体内(收窄有效)先捕获
          Promise.resolve(resolver.resolve(action.skillId, game, resolvePlayer, event))
            .then(async (result) => {
              this.emitToPlayer(socketId, 'game:actionResult', {
                action,
                success: result.executed,
              });
              // F007 批3:技能链自伤致死(自定义武将面)同构消费——与 playCard 同款
              if (result.executed && game.isTurnTerminationPending()) {
                await game.nextTurn();
              }
              this.broadcastGameState();
            })
            .catch((err) => {
              // P2b:与 useCard 路径对称的防漂保护——provider 常规链不 reject
              // (超时/断连均 resolve none),但引擎链内潜在 throw 不得成为
              // 漂浮 rejection(Node ≥15 默认 crash 进程),优雅降级同 useCard。
              console.error(`[GameRoom] useSkill failed for player ${player.playerId}:`, err);
              this.emitToPlayer(socketId, 'game:error', {
                action,
                error: 'unknown',
                message: err instanceof Error ? err.message : 'Internal server error',
              });
            });
          return true;
        }
        return false;
      }
      case 'declinePrompt':
        // F039 攒批(000464 收口注记#2):窗弃权专用语义——无 pending 窗在位时的
        // 迟到/漏发弃权零副作用,永不误触 endPlayPhase(回合「过」=pass 专责)。
        // 显式 case 而非依赖 fallthrough:未来 switch 增改 case 时防线不丢。
        return false;
      case 'pass': {
        if (!this.game) return false;
        const currentPhase = this.game.getPhaseMachine().getCurrentPhase();

        if (currentPhase === 'play') {
          // F007 批3(官方三-4 后半):换将信号待消费 → "过"不进弃牌阶段,直接驱动
          // 回合终止(与 OfflineGameMode pass 分支同构)
          if (this.game.isTurnTerminationPending()) {
            Promise.resolve(this.game.nextTurn())
              .then(() => this.broadcastGameState())
              .catch((err) => {
                console.error(`[GameRoom] termination pass failed:`, err);
              });
            return true;
          }
          // F007 批3 防线:终止后相位机已在对方回合(同为 play 相位),非当前行动者
          // 的迟到"过"会误终对方出牌阶段(跨回合相位泄漏),拒绝
          if (this.game.getCurrentPlayer().id !== player.playerId) return false;
          this.game.endPlayPhase();
          this.broadcastGameState();
        } else if (currentPhase === 'discard') {
          const req = this.game.getDiscardRequirement(this.game.getCurrentPlayer().id);
          if (req > 0) return false;
          // V2-D:endDiscardPhase 异步推进下一回合(含判定结算/闪电濒死链),
          // 状态广播随装配完成,否则客户端先见 pre-draw/pre-judge 状态
          this.game.endDiscardPhase().then(() => {
            this.broadcastGameState();
          }).catch((err) => {
            console.error(`[GameRoom] endDiscardPhase failed:`, err);
          });
        } else {
          return false;
        }

        return true;
      }
      default:
        return false;
    }
  }

  /**
   * 体验优化①(BACKLOG 2026-08-29,operator 08-31 实测再次确认): 弃牌阶段无需弃
   * (手牌≤体力,官方语义本无动作)时自动结束弃牌阶段,省一次手动"过"。
   * 两个触发面:phaseStart(discard) 进入时 req=0 / discard action 弃够时。
   * 防双跑:引擎 endDiscardPhase 相位门禁(非 discard 相位直接 return)天然兜底——
   * 玩家同帧 pass 与本自动推进竞态时,后到者零副作用。
   */
  private autoEndDiscardIfSettled(playerId: string): void {
    if (!this.game) return;
    if (this.game.getCurrentPlayer().id !== playerId) return;
    if (this.game.getPhaseMachine().getCurrentPhase() !== 'discard') return;
    if (this.game.getDiscardRequirement(playerId) > 0) return;
    // V2-D 同理由:endDiscardPhase 异步含下一回合装配,广播随装配完成
    this.game.endDiscardPhase().then(() => {
      this.broadcastGameState();
    }).catch((err) => {
      console.error(`[GameRoom] auto endDiscardPhase failed:`, err);
    });
  }

  getPlayerCount(): number {
    return this.players.filter((p) => !p.disconnected).length;
  }

  /** F006 Phase 2: 房间模式供房间列表展示 */
  getMode(): string {
    return this.config.mode;
  }

  /** F006 Phase 2: 座位容量（原 getMinPlayers 改名公开——开局条件与容量上限同源） */
  getMaxPlayers(): number {
    return this.config.mode === 'identity-5' ? 5 : this.config.mode === 'identity-8' ? 8 : 2;
  }

  /** F006 Phase 2: 对局是否已开始 */
  hasStarted(): boolean {
    return this.game !== null;
  }

  getPlayers(): RoomPlayer[] {
    return this.players;
  }

  /**
   * F001 #5 可观察点:暴露运行中的引擎实例(对局诊断/E2E 布景——
   * 行动合法性 E2E 需开局后布置手牌/体力/牌堆顶,动作与响应全走 socket 协议)。
   * 注意返回的是**可变 Game 引用**(E2E 布景恰依赖可写性),非只读快照——
   * 生产零外部调用方,仅测试/诊断可写。返回 null=未开局。
   * 与 index.ts matchQueue 暴露同款"可观察点"先例,非业务入口。
   */
  getGame(): Game | null {
    return this.game;
  }

  /**
   * F023 观战批1(spec §What-2):观战挂载/卸载。观战者不占座位、不影响任何
   * 就绪/开局判定;对局中挂载即时收到蒙版投影(不等下一次变更,与重连同 UX)。
   */
  addSpectator(socketId: string, name: string): void {
    this.spectators.set(socketId, name);
    this.emitToRoom('room:spectatorJoined', { spectatorCount: this.spectators.size, name });
    if (this.game) this.broadcastGameState();
  }

  removeSpectator(socketId: string): void {
    if (!this.spectators.delete(socketId)) return;
    this.emitToRoom('room:spectatorLeft', { spectatorCount: this.spectators.size });
  }

  getSpectatorCount(): number {
    return this.spectators.size;
  }

  /**
   * F017 批2(spec §批2 What-1):调试变更后的全房状态重投影。broadcastGameState
   * 是唯一投影出口(身份/lineup/手牌蒙版规则全在内)——调试干预走同一出口,
   * 不旁路开新广播面;setHp 后全房立即可见,不等下一次玩家动作。
   */
  debugSyncState(): void {
    this.broadcastGameState();
  }

  getSocketId(playerId: string): string | undefined {
    return this.players.find((p) => p.playerId === playerId)?.socketId;
  }

  /**
   * F002 E2E: 断线玩家的回合自动跳过。
   * phaseStart 时已断线（开局即断）和中途断线两种场景共用此逻辑，
   * 保证断线不阻塞整个对局推进。1s 后若仍未重连则自动结束出牌/弃牌阶段。
   */
  private scheduleDisconnectedTurnSkip(player: RoomPlayer): void {
    if (!this.game || this.game.getStatus() !== 'running') return;
    const currentPlayer = this.game.getCurrentPlayer();
    if (!currentPlayer || currentPlayer.id !== player.playerId) return;

    const phase = this.game.getPhaseMachine().getCurrentPhase();

    if (phase === 'play') {
      setTimeout(() => {
        if (player.disconnected && this.game && this.game.getStatus() === 'running') {
          this.game.endPlayPhase();
          this.broadcastGameState();
        }
      }, 1000);
    } else if (phase === 'discard') {
      const req = this.game.getDiscardRequirement(currentPlayer.id);
      if (req > 0) {
        const toDiscard = currentPlayer.hand.slice(0, req).map((c) => c.id);
        this.game.discardCards(currentPlayer.id, toDiscard);
      }
      setTimeout(() => {
        if (player.disconnected && this.game && this.game.getStatus() === 'running') {
          // V2-D:回合装配异步完成后再广播(与 handleAction pass 分支同型)
          this.game.endDiscardPhase().then(() => {
            this.broadcastGameState();
          }).catch((err) => {
            console.error(`[GameRoom] disconnected skip endDiscardPhase failed:`, err);
          });
        }
      }, 1000);
    }
  }

  private startGame(): void {
    // F008:'kof' 房下发有序编队(引擎 lineup 状态激活轮换核:3灭才终局/换将/先手-1);
    // '1v1'/identity 系不带 lineup=legacy 单将面零改动
    const playerConfigs: PlayerConfig[] = this.players.map((p) => ({
      id: p.playerId,
      name: p.name,
      heroId: p.heroId,
      faction: p.faction as any,
      ...(this.config.mode === 'kof' ? { lineup: p.lineup } : {}),
    }));

    // F048 在线轴:mode 映射前置(provider 兜底闭包需引用;原声明在 provider 之后,
    // 闭包运行时虽已初始化,前置消除 TDZ 依赖可读性更佳)
    const gameMode =
      this.config.mode === 'kof'
        ? 'kof'
        : this.config.mode === '1v1'
          ? '1v1'
          : this.config.mode === 'identity-8'
            ? 'identity-8'
            : 'identity-5';

    const autoProvider = new AutoResponseProvider();
    const provider = new SocketResponseProvider((playerId, prompt) => {
      const socketId = this.getSocketId(playerId);
      if (socketId) {
        this.emitToPlayer(socketId, 'game:prompt', prompt);
      } else {
        if (!this.game) return; // flake 第4次观测同类守卫:弃房后不再补 AI 应答
        const player = this.game.getPlayer(playerId);
        if (player) {
          setTimeout(async () => {
            // 500ms 延迟窗内房间可能已 destroy(全员断线),静默跳过防 null 解引用
            if (!this.game) return;
            // F048 在线轴:断线兜底观星走 v3 阵营感知划分(spec §五.1 留痕工作块兑现;
            // 与 OfflineGameMode AI 分支逐字同构)。兜底修前走 autoProvider 观星 case=
            // type:'none'(ResponseManager 显式钉死「AI 不发动观星」)=pass 原序观星白瞎。
            // 划分合法性(恰为被查看集/无重复/无外来 ID)由引擎权威校验兜底。
            const rearrange = aiGuanxingResponse(prompt, player, this.game, gameMode);
            if (rearrange) {
              provider.handleResponse(playerId, {
                type: 'playCard',
                topIds: rearrange.topIds,
                bottomIds: rearrange.bottomIds,
              });
              return;
            }
            const response = await autoProvider.askForResponse(prompt, player, this.game!);
            // operator 6连:chooseFromRevealed/chooseFromZone 的 AI 应答携带 chosenCardId
            //(无 card 对象)——透传 cardId 供 SocketResponseProvider 选牌窗分支解析
            provider.handleResponse(playerId, {
              type: response.type === 'none' && !response.chosenCardId && !response.suit ? 'pass' : 'playCard',
              cardId: response.card?.id ?? response.chosenCardId,
              // F032 批2:AI 转化应答透传(保守转化决策在 autoProvider,编组经此映射)
              ...(response.asName ? { asName: response.asName } : {}),
              // 反间:chooseSuit AI 应答透传(均匀随机决策在 autoProvider,编组经此映射;
              // 与 OfflineGameMode 同构)
              ...(response.suit ? { suit: response.suit } : {}),
            });
          }, 500);
        }
      }
    }, (playerId, reason) => {
      // operator 实测 bug(2026-09-04)根因修复(在线轴与 offline 双通道同构,家规):
      // 询问窗 30s 超时自动弃权原是客户端不可见事件,陈旧询问窗滞留 → 误读+幽灵
      // 动作。显式下发给窗主 socket,客户端据此清窗。
      const socketId = this.getSocketId(playerId);
      if (socketId) {
        this.emitToPlayer(socketId, 'game:promptClosed', { playerId, reason });
      }
    });
    this.responseProvider = provider;

    // F003 AC-12: 传 heroRegistry 给 Game，支持自定义武将
    this.game = new Game({ players: playerConfigs, mode: gameMode }, this.heroRegistry);
    this.game.setResponseProvider(this.responseProvider);

    // F016 对局日志落盘(spec §What-2):EventBus 层原始事件落 JSONL,与
    // OfflineGameMode 同构(家规);env off 时 no-op,落盘故障零抛出不伤对局。
    attachGameLogRecorder(this.game, {
      mode: gameMode,
      gameKey: this.id,
      players: playerConfigs.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId, faction: p.faction })),
    });

    this.game.getEventBus().on('gameStart', (event) => {
      this.emitToRoom('game:start', event.data);
    });

    this.game.getEventBus().on('roundStart', (event) => {
      this.emitToRoom('game:roundStart', event.data);
    });

    this.game.getEventBus().on('phaseStart', (event) => {
      this.emitToRoom('game:phaseStart', event.data);

      // flake 第4次观测根因(2026-08-31 实锤):destroy() 置 null 后,本房仍在装配中的
      // start() 异步链会继续发 phaseStart → 此处 this.game! 裸奔 → 'game start failed'。
      // 弃房事件是发给已消亡房间的噪音,静默跳过。
      if (!this.game) return;
      const currentPlayer = this.game.getCurrentPlayer();
      const roomPlayer = this.players.find((p) => p.playerId === currentPlayer.id);

      if (roomPlayer?.disconnected) {
        this.scheduleDisconnectedTurnSkip(roomPlayer);
        return;
      }

      if (event.data.phase === 'discard') {
        const req = this.game!.getDiscardRequirement(currentPlayer.id);
        if (req > 0) {
          const discardPrompt = {
            type: 'discard' as const,
            message: `${currentPlayer.name} 进入弃牌阶段，需要弃 ${req} 张牌`,
            minCards: req,
            maxCards: req,
            timeout: 30,
          };
          // P2(review 729482e 复审处方): 弃牌窗 resolve(响应/超时)后接一次
          // autoEnd 自查——req=1 时唯一一张走 handleResponse 弃牌窗路径(直接
          // splice+resolve,无推进点),不接则残留手动"过";req>0 或超时未弃时
          // autoEnd 门禁自查 no-op,安全。天然覆盖"多张一次弃"未来缺口。
          this.responseProvider?.askForResponse(discardPrompt, currentPlayer, this.game!)
            ?.then(() => this.autoEndDiscardIfSettled(currentPlayer.id));
        } else {
          // 体验优化①: 无需弃牌时不发弃牌窗,直接自动移交下一回合
          this.autoEndDiscardIfSettled(currentPlayer.id);
        }
      }
    });

    this.game.getEventBus().on('cardUsed', (event) => {
      this.emitToRoom('game:cardUsed', event.data);
    });

    // F028:重铸事件上 wire(官方「重铸≠使用」无 cardUsed,独立事件面原样透传)
    this.game.getEventBus().on('cardRecast', (event) => {
      this.emitToRoom('game:cardRecast', event.data);
    });

    this.game.getEventBus().on('damageTaken', (event) => {
      this.emitToRoom('game:damage', event.data);
    });

    this.game.getEventBus().on('healAfter', (event) => {
      this.emitToRoom('game:heal', event.data);
    });

    this.game.getEventBus().on('drawAfter', (event) => {
      // F013 批A:server emit 单层脱敏——原样广播 {player, cards} 会把每个玩家
      // 的完整摸牌牌面发给房间全员(身份局作弊向量,F010 收官修掉的 game:state
      // 身份全量下发同族第二处);动画与日志只需要 {player, count}。引擎内部
      // 技能消费(遗计/好施)经引擎层,不经本 emit 面。与 OfflineGameMode 同构。
      const { cards } = event.data as { cards: unknown[] };
      this.emitToRoom('game:draw', { player: event.data.player, count: cards.length });
    });

    this.game.getEventBus().on('dieAfter', (event) => {
      this.emitToRoom('game:playerDied', event.data);
    });

    // 判定可见性批(operator 2026-09-05「没有判定阶段?判定牌没生效」上报):
    // judgeAfter 从未上 wire→判定阶段/结果对客户端零呈现(引擎判定机械正常,
    // 可观测性缺口,promptClosed 同族修法)。V2-D 装配化后 judge 相位不再进入,
    // 本事件即判定过程的唯一呈现面(载荷含最终判定牌面/命中与否)
    this.game.getEventBus().on('judgeAfter', (event) => {
      this.emitToRoom('game:judgeAfter', event.data);
    });

    // F036 批4b 修单(OQ② 复审裁定):skillTriggered 上 wire——client 记双雄授权态
    // 的唯一数据源(judgeColor 下行 → 人类玩家「当决斗」动态入口 affordance,发动
    // 日志可见性同载荷)。载荷公开面:判定过程本就全场可见(judgeAfter 同判),
    // judgeCardId/color 无保密轴。
    this.game.getEventBus().on('skillTriggered', (event) => {
      this.emitToRoom('game:skillTriggered', event.data);
    });

    // F007:换将事件载荷(playerId/prevHeroId/newHeroId/remaining)全公开面——
    // 阵亡与亮将本就全场可见,remaining 可由公开死亡数推导,不泄保密面
    this.game.getEventBus().on('heroReplaced', (event) => {
      this.emitToRoom('game:heroReplaced', event.data);
    });

    this.game.getEventBus().on('gameOver', (event) => {
      this.emitToRoom('game:over', event.data);
      this.responseProvider?.cancelAll();
    });

    // V2-D:开局回合装配含判定阶段(延时锦囊结算/闪电濒死链,异步),
    // 状态广播等装配完成,保证客户端见到的首个 state 已含回合摸牌与判定结果
    // flake #10 定位仪表(2026-09-04):「慢 vs 丢」判据。装配完成时长+送达计数一行日志——
    // 「丢」形态里只有 start() 拒绝原本有日志,挂起/断线误跳过均无痕迹。
    // 判读表(预注册,reviewer 三观察精化 2026-09-04):
    // 主判据「广播已发」= sent>0 且 skipped=0(与时长解绑,Gap A:时长只是「慢」轴辅助——
    //   时长≈死点时长才落「装配慢,预算再议」;广播已发而红仍在 → 丢在传输/客户端面);
    // skipped>0 → disconnected 误标真 bug 面;
    // 日志不在且无 failed → start() await 挂死,engine 装配真 bug 面;
    // failed 日志在 → 先看 err 归因(Gap C):装配错=拒绝面;then 内广播抛错≠装配面;
    // 已知盲区(Gap B):!this.game 守卫静默返回 {0,0} 可误读「未发」——开局点不可达,低风险留档。
    const startT0 = Date.now();
    // flake #11 侦察仪表(2026-09-04):装配逐环时间戳。挂点装于开局→start 解析/失败自卸,
    // 窗口=装配链本身(不逐回合刷屏);引擎侧钩子 startTraceHook 缺省 null=零痕迹。
    // 逐环判读表(预注册,配合下方汇总行读数):
    //   'start:entry' 之前即大 gap → 同步前缀被事件循环饥饿(资源竞争面,非引擎 bug);
    //   全环 gap 均 <5ms 但总时长≈测试预算 → await 尾部/微任务饥饿,同资源面;
    //   大 gap 落 'turn:guanxing' 或 'turn:finishSetup' 之后 → provider 询问窗未归(装配真等待面);
    //   大 gap 落其余相邻环对 → 该环 await 即挂点,按环名入账定位。
    //   补充读法(reviewer 8415ed3 review 记档,预注册):红复现时 stage 行断流 →
    //   最后一条 stage 行即挂起点(形态 4 的自然推论,数据自解释)。
    const game = this.game;
    game.startTraceHook = (stage) => {
      console.log(`[GameRoom] game ${this.id} start stage ${stage} at +${Date.now() - startT0}ms`);
    };
    game.start().then(() => {
      game.startTraceHook = null;
      const { sent, skipped } = this.broadcastGameState();
      console.log(
        `[GameRoom] game ${this.id} start assembly done in ${Date.now() - startT0}ms, state sent to ${sent} players (skipped ${skipped} disconnected)`,
      );
    }).catch((err) => {
      game.startTraceHook = null;
      console.error(`[GameRoom] game start failed after ${Date.now() - startT0}ms:`, err);
    });
  }

  private broadcastGameState(): { sent: number; skipped: number } {
    if (!this.game) return { sent: 0, skipped: 0 };

    const state = this.game.getState();
    // F023 退回 P1(牌序天眼收口):getState 顶层 cardPile=摸牌堆全量明序(engine
    // getState 是引擎测试播种面/录制面,不动),投影原样透传——F010 修身份轴时未覆盖
    // 牌堆轴,观战者(玩家同款 latent)开 console 即知全场接下来摸什么牌=报点作弊面。
    // 蒙在投影层:只发数量不发序。弃牌堆(discardPile)是官方公开信息,保留。
    const { cardPile, ...publicState } = state;
    const cardPileCount = cardPile.length;
    let sent = 0;
    let skipped = 0;

    for (const player of this.players) {
      if (player.disconnected) {
        skipped += 1;
        continue;
      }

      // F032 批6:出牌阶段可出性权威投影(引擎单源 derivePlayableCardIds,本层只做
      // 时机门)——viewer 是当前行动者且处于出牌阶段时,给 viewer 自己的 player 对象
      // 挂 playableCardIds;其余时机字段缺席=client 零置灰。仅 viewer 私有面,不对
      // 他人暴露(可出性集合依赖手牌构成,跨席位下发=手牌构成信息泄漏)。
      const myPlayWindow =
        this.game!.getStatus() === 'running' &&
        state.currentPhase === 'play' &&
        this.game!.getCurrentPlayer().id === player.playerId;
      const playableIds = myPlayWindow
        ? this.game!.derivePlayableCardIds(player.playerId)
        : undefined;

      const playerState = {
        ...publicState,
        cardPile: cardPileCount,
        players: state.players.map((p) => {
          const roomPlayer = this.players.find((rp) => rp.playerId === p.id);
          return {
            ...p,
            // 身份防作弊（方向A五人局实战验证抓到的 latent bug）：
            // 此前 getState 的 identity 全量下发，客户端 console 可看穿全场身份，
            // 而 game:start 只公开主公——两契约不一致。现对齐：自己可见自己的 +
            // 主公已公开 + 其余他人一律 unknown。手牌蒙版同理只遮他人。
            // F015:死亡者放开(官方阵亡即亮身份牌)——只加 isDead 一个放行条件,
            // 未死亡者防作弊面零扩张(identity8 e2e 幸存非主公 unknown 双向钉)
            identity:
              p.id === player.playerId || p.identity === 'lord' || p.isDead
                ? p.identity
                : ('unknown' as const),
            // F032 批6:viewer 私有可出性集合(仅当前行动者时机挂,见上方 myPlayWindow)
            ...(p.id === player.playerId && playableIds ? { playableCardIds: playableIds } : {}),
            // F007 lineup 保密投影(官方二-4):编队余量与顺序仅本人可见——对手视图
            // 剥离(当前将 heroId 已亮面公开,lineupIndex 可由公开死亡数推导但一并不发)
            lineup: p.id === player.playerId ? p.lineup : undefined,
            lineupIndex: p.id === player.playerId ? p.lineupIndex : undefined,
            hand: p.id === player.playerId ? p.hand : p.hand.map((c) => ({ ...c, suit: 'spade' as const, number: 0, name: 'card_back', type: 'basic' as const })),
            // operator bug①:字段/形状断层——engine 与本广播原有字段是 equipment(槽位对象),
            // client 读的是 equip(数组)→ 装备栏恒空。此处统一补发 client 形状(槽位卡平铺)。
            equip: Object.values(p.equipment ?? {}).filter(Boolean),
            disconnected: roomPlayer?.disconnected ?? false,
          };
        }),
        currentPlayerId: this.game!.getCurrentPlayer().id,
        winner: this.game!.getWinner(),
      };

      this.emitToPlayer(player.socketId, 'game:state', playerState);
      sent += 1;
    }

    // F023 观战投影(spec §安全边界 1):蒙版第三视角——全场手牌一律牌背(开天眼
    // 观战=多人局作弊面破口)、身份仅主公/阵亡可见、lineup 全剥离。与玩家投影
    // 同出口同方法:蒙版规则一处维护,不旁路开新广播面。
    if (this.spectators.size > 0) {
      const spectatorState = {
        ...publicState,
        cardPile: cardPileCount,
        players: state.players.map((p) => ({
          ...p,
          identity: p.identity === 'lord' || p.isDead ? p.identity : ('unknown' as const),
          lineup: undefined,
          lineupIndex: undefined,
          hand: p.hand.map((c) => ({ ...c, suit: 'spade' as const, number: 0, name: 'card_back', type: 'basic' as const })),
          equip: Object.values(p.equipment ?? {}).filter(Boolean),
          disconnected: this.players.find((rp) => rp.playerId === p.id)?.disconnected ?? false,
        })),
        currentPlayerId: this.game!.getCurrentPlayer().id,
        winner: this.game!.getWinner(),
      };
      for (const socketId of this.spectators.keys()) {
        this.emitToPlayer(socketId, 'game:state', spectatorState);
      }
    }

    return { sent, skipped };
  }

  private destroy(): void {
    this.responseProvider?.cancelAll();
    this.game = null;
  }
}
