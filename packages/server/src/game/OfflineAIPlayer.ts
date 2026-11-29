import { AIDecisionEngine, findSkillOwner, checkActorAxisGate } from '@sanguosha/engine';
import type { AIAction } from '@sanguosha/engine';
import type { Game } from '@sanguosha/engine';
import type { Card } from '@sanguosha/engine';
import type { GameEvent, TimingEvent } from '@sanguosha/engine';

/**
 * AI 行动节奏(2026-09-02 operator UX 反馈):
 * "ai的每步操作/每个阶段之间/每个动作之间都加一点点延时吧, 体验上会好很多"
 *
 * 现状盘点:AI 回合开始前 500ms(OfflineGameMode.runAITurn)与被动应答 500ms
 * (prompt 回调)已有,但回合内部零停顿——出牌循环/技能/弃牌瞬时爆发,且
 * game:state 全量广播憋到回合结束,玩家全程看不到 hp/手牌数变化。
 *
 * 交付:
 * - actionMs:每个动作(出牌/技能)落定后的间隔;phaseMs:出牌→弃牌阶段间隔
 * - onAction 钩子:每个动作落定即回调(OfflineGameMode 传 broadcastGameState,
 *   中间状态即时可见),与间隔一起构成"动作→看到→下一动作"的可读节奏
 * - 测试注入 {actionMs:0, phaseMs:0} 零拖慢;缺省值对齐既有 500ms 应答延时量级
 */
export interface AIPacingOptions {
  /** 每个动作(出牌/技能)落定后的间隔 ms(缺省 600) */
  actionMs?: number;
  /** 出牌阶段→弃牌阶段切换间隔 ms(缺省 800) */
  phaseMs?: number;
  /** 动作落定回调(缺省无;OfflineGameMode 传 broadcastGameState) */
  onAction?: (info: { playerId: string; action: 'playCard' | 'useSkill' }) => void;
}

const DEFAULT_ACTION_MS = 600;
const DEFAULT_PHASE_MS = 800;

export class OfflineAIPlayer {
  private playerId: string;
  private game: Game;
  private engine: AIDecisionEngine;
  private actionMs: number;
  private phaseMs: number;
  private onAction?: AIPacingOptions['onAction'];

  constructor(playerId: string, game: Game, options?: AIPacingOptions) {
    this.playerId = playerId;
    this.game = game;
    this.engine = new AIDecisionEngine(game);
    this.actionMs = options?.actionMs ?? DEFAULT_ACTION_MS;
    this.phaseMs = options?.phaseMs ?? DEFAULT_PHASE_MS;
    this.onAction = options?.onAction;
  }

  /** 观测点:缺省节奏值(测试/运维用) */
  getDefaultPacing(): { actionMs: number; phaseMs: number } {
    return { actionMs: DEFAULT_ACTION_MS, phaseMs: DEFAULT_PHASE_MS };
  }

  private pause(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async takeTurn(): Promise<void> {
    const player = this.game.getPlayer(this.playerId);
    if (!player || player.isDead) return;
    // 防线(2026-09-04 operator 实测「回合乱套」根因之二):驱动层若因双臂定时器
    // 并发调 takeTurn,第二实例会以旧相位/空手牌 endPlayPhase 砍掉当前回合——
    // 非当前行动者一律拒绝,回合归属唯一真相源在引擎
    if (this.game.getCurrentPlayer().id !== this.playerId) return;

    await this.playPhase();

    // 阶段间隔:出牌→弃牌的切换留出可感知的节奏
    await this.pause(this.phaseMs);

    const phase = this.game.getPhaseMachine().getCurrentPhase();
    if (phase === 'discard') {
      await this.discardPhase();
    }
  }

  private async playPhase(): Promise<void> {
    const player = this.game.getPlayer(this.playerId);
    if (!player || player.isDead) return;

    let maxIterations = 20;
    while (maxIterations-- > 0) {
      // operator 实测(2026-11-30)乐不思蜀命中修单②:skipPlay 命中时引擎已
      // jumpTo('discard'),驱动层不消费相位=decidePlayPhase 白跑+useCard 拒绝后
      // 20 轮无效迭代。循环顶相位守卫:非 play 相位直接移交(takeTurn 尾部既有
      // phase==='discard' 分支承接弃牌)。
      if (this.game.getPhaseMachine().getCurrentPhase() !== 'play') return;
      // F007 批3(官方三-4 后半):己方回合出牌阶段自炸换将(决斗反噬/刚烈反伤等)
      // → 引擎已置回合终止信号,驱动层在此消费:直接进对方回合,新将不吃本回合
      // 剩余阶段(摸4即全部补偿)。引擎 nextTurn 开头自清信号(批1防泄漏面)。
      // 检查点在循环顶:置位只发生在 await 动作链内(useCard/resolve),控制流必回环顶。
      if (this.game.isTurnTerminationPending()) {
        await this.game.nextTurn();
        return;
      }
      const action = this.engine.decidePlayPhase(player);

      if (action.type === 'endPhase') {
        this.game.endPlayPhase();
        return;
      }

      if (action.type === 'playCard' && action.cardId) {
        const card = player.hand.find((c) => c.id === action.cardId);
        if (!card) {
          this.game.endPlayPhase();
          return;
        }
        const result = await this.game.useCard(this.playerId, action.cardId, action.targetIds ?? []);
        // 动作节奏:先广播(钩子)再等待——状态可见与间隔构成可读节奏;
        // 失败动作零状态变更(V2-A 零部分执行),不广播不等待
        if (result.success) {
          this.onAction?.({ playerId: this.playerId, action: 'playCard' });
          await this.pause(this.actionMs);
        }
      } else if (action.type === 'useSkill' && action.skillId) {
        const resolver = this.game.getSkillResolver();
        const def = resolver.getSkill(action.skillId);
        if (!def) {
          this.game.endPlayPhase();
          return;
        }
        // F043 批3:actor 轴他人代发通道——镜像批1 human 通道 actor 分支
        // (OfflineGameMode 同构):def.actor==='others' 时提交者(actor)≠技主
        // (holder),findSkillOwner 单源找技主+checkActorAxisGate 统一资格门,
        // event 补 source/sourceFaction/target 三键(matchFilter 消费契约)。
        // 存量技(无 actor 轴)原路径逐字节不变(零迁移)。
        // F044 定案2(AI 同构,与 OfflineGameMode/GameRoom 三通道一致):手动
        // 发动集合 fail-closed——决策层预过滤应拦住非 active/黄天型技(同
        // actor-gate 先例),此处兜底静默跳过本动作继续循环不终止阶段(AI 无
        // UI 上报面);20 轮迭代上限兜底防挂死。
        const manualInvokable =
          def.type === 'active' || (def.type === 'zhu' && def.actor === 'others');
        let holderId = player.id;
        let resolvePlayer = player;
        const eventData: Record<string, unknown> = {
          // F044 定案1(三通道同构):如实上报真实相位,权威单源留 engine
          phase: this.game.getPhaseMachine().getCurrentPhase(),
          targetIds: action.targetIds,
          cardIds: action.cardIds,
        };
        let actorGated = false;
        if (def.actor === 'others') {
          const owner = findSkillOwner(this.game, action.skillId);
          const gate = checkActorAxisGate(this.game, def, player.id, owner);
          if (gate) {
            // 资格门拒绝:AI 决策层预过滤应拦住此面(资格轴单源复用同款),此处
            // 兜底跳过本动作继续循环不终止阶段(AI 无 UI 上报面,human 通道
            // 「拒+如实上报」的 AI 同构=拒+跳过;20 轮迭代上限兜底防挂死)
            console.warn(`[OfflineAIPlayer] actor-axis gate rejected ${action.skillId}: ${gate}`);
            actorGated = true;
          } else {
            holderId = owner!.id;
            resolvePlayer = owner!;
            eventData.source = player.id;
            eventData.sourceFaction = player.faction;
            eventData.target = owner!.id;
          }
        }
        if (!actorGated && manualInvokable) {
          // F046 批1:势力代出交互技(factionPlay)AI 手动通道分诊→Game 级窗链编排
          // (三通道同构,AI 侧 async 上下文直 await)。批1 AI 决策层不提案 jijiang
          // (激将 AI 轴=批3 OQ-C),本分支为通道对称面+防御性兜底。
          if (def.interaction?.type === 'factionPlay') {
            const played = await this.game.activateFactionPlayManual(holderId, action.skillId, action.targetIds ?? []);
            if (played) {
              this.onAction?.({ playerId: this.playerId, action: 'useSkill' });
              await this.pause(this.actionMs);
            }
            continue;
          }
          const triggerType = (def.trigger?.split(':')[0] || 'phaseStart') as TimingEvent;
          const event: GameEvent = {
            type: triggerType,
            data: eventData,
            timestamp: Date.now(),
            cancelled: false,
          };
          // F042 批1:传 holderId+game——zhu 技身份门谓词在 AI 手动通道同点生效
          // (F043 actor 路径 holderId=技主张角,门语义不变;与 GameRoom 同构)
          if (resolver.canTrigger(action.skillId, event, holderId, this.game)) {
            // 甲·离间起 resolve 可返回 Promise——AI 侧在 async 上下文,await 链落定
            const result = await resolver.resolve(action.skillId, this.game, resolvePlayer, event);
            if (result.executed) {
              this.onAction?.({ playerId: this.playerId, action: 'useSkill' });
              await this.pause(this.actionMs);
            }
          }
        }
      } else {
        this.game.endPlayPhase();
        return;
      }
    }
    // 迭代上限收口防线:若末次动作自炸置位,相位机已在对方回合(同为 play 相位),
    // 此处 endPlayPhase 会误终对方出牌阶段(跨回合相位泄漏)
    if (!this.game.isTurnTerminationPending()) {
      this.game.endPlayPhase();
    }
  }

  private async discardPhase(): Promise<void> {
    const player = this.game.getPlayer(this.playerId);
    if (!player) return;

    const action = this.engine.decideDiscardPhase(player);
    if (action.type === 'discard' && action.discardCardIds) {
      this.game.discardCards(this.playerId, action.discardCardIds);
    }
    // V2-D:回合移交含下一回合装配(判定结算),await 到装配完成再返回
    await this.game.endDiscardPhase();
  }
}
