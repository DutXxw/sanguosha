import { Game } from '@sanguosha/engine';
import type { PlayerConfig, Player } from '@sanguosha/engine';
import { AutoResponseProvider } from '@sanguosha/engine';
import { HeroRegistry } from '@sanguosha/engine';
import { decideGuanxingRearrange } from '@sanguosha/engine';
import type { HeroDefinition } from '@sanguosha/shared';
import type { GameAction, GamePrompt, RoomConfig } from '@sanguosha/shared';
import { SocketResponseProvider } from '../SocketResponseProvider.js';
import { OfflineAIPlayer } from './OfflineAIPlayer.js';

/**
 * F004 观星 AI v2:AI 观星窗响应决策(可测薄接线)。
 * 观星 prompt → 引擎智能留顶策略划分(判定保命优先,好牌留顶喂自己摸牌,延时锦囊沉底);
 * 其余 prompt → null(回落 AutoResponseProvider 既有通道,杀/闪/桃响应行为不变)。
 * 划分合法性由引擎权威校验(V2-A provider 不可信原则),策略输出非法也只是零副作用回落。
 */
export function aiGuanxingResponse(
  prompt: GamePrompt,
  aiPlayer: Player
): { topIds: string[]; bottomIds: string[] } | null {
  if (prompt.type !== 'viewTopRearrange') return null;
  return decideGuanxingRearrange({ viewed: prompt.cards ?? [], judgeCards: aiPlayer.judgeCards });
}

interface OfflineGameConfig {
  humanPlayerId: string;
  humanName: string;
  humanHeroId: string;
  emitToHuman: (event: string, data: unknown) => void;
  mode?: 'identity-5' | 'identity-8' | '1v1';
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
  private mode: 'identity-5' | 'identity-8' | '1v1';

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

    const aiCount = this.mode === '1v1' ? 1 : this.mode === 'identity-8' ? 7 : 4;
    const heroes: string[] = [];
    const factions: string[] = [];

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

    const autoProvider = new AutoResponseProvider();

    this.responseProvider = new SocketResponseProvider((playerId, prompt) => {
      if (playerId === this.humanPlayerId) {
        this.emitToHuman('game:prompt', prompt);
      } else {
        const aiPlayer = this.game.getPlayer(playerId);
        if (aiPlayer) {
          setTimeout(async () => {
            // F004 观星 AI v2:观星窗走智能留顶策略,其余 prompt 走既有 autoProvider 通道
            const rearrange = aiGuanxingResponse(prompt, aiPlayer);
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
              type: response.type === 'none' && !response.chosenCardId ? 'pass' : 'playCard',
              cardId: response.card?.id ?? response.chosenCardId,
            });
          }, 500);
        }
      }
    });

    this.game = new Game({ players, mode: this.mode }, heroRegistry);
    this.game.setResponseProvider(this.responseProvider);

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

    switch (action.type) {
      case 'playCard': {
        if (!action.cardId) return false;
        // F001 #5: 透传显式转化出牌(丈八蛇矛两牌当杀)
        this.game.useCard(this.humanPlayerId, action.cardId, action.targetIds ?? [], {
          asName: action.asCardName,
          extraMaterialIds: action.materialCardIds,
        }).then((result) => {
          this.emitToHuman('game:actionResult', { action, success: result.success, result: result.result });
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
        return true;
      }
      case 'useSkill': {
        if (!action.skillId) return false;
        const resolver = this.game.getSkillResolver();
        const def = resolver.getSkill(action.skillId);
        if (!def) return false;
        const playerObj = this.game.getPlayer(this.humanPlayerId);
        if (!playerObj) return false;
        const triggerType = def.trigger?.split(':')[0] || 'phaseStart';
        const event = {
          type: triggerType as any,
          // operator bug④:透传 client 显式选牌(cost 弃牌类,如制衡多选)——引擎权威校验
          data: { phase: 'play', targetIds: action.targetIds, cardIds: action.cardIds },
          timestamp: Date.now(),
          cancelled: false,
        };
        if (resolver.canTrigger(action.skillId, event)) {
          // operator bug④:resolve 结果如实上报——cost 校验不过(未选牌/伪造 id)不再假成功
          // 甲·离间起 handler 可 async——同 GameRoom:.then 承接链落定后的真相
          Promise.resolve(resolver.resolve(action.skillId, this.game, playerObj, event))
            .then((result) => {
              this.emitToHuman('game:actionResult', { action, success: result.executed });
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
      case 'pass': {
        const phase = this.game.getPhaseMachine().getCurrentPhase();
        if (phase === 'play') {
          this.game.endPlayPhase();
          this.broadcastGameState();
          this.runAITurn();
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

  getHumanState(): unknown {
    const state = this.game.getState();
    return {
      ...state,
      players: state.players.map((p) => ({
        ...p,
        // operator bug①:补发 client 形状的 equip 数组(engine 侧字段是 equipment 槽位对象)。
        // getHumanState(REST 轮询)与 broadcastGameState(事件流)两条下行通道都走此形状。
        equip: Object.values(p.equipment ?? {}).filter(Boolean),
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
    });

    bus.on('cardUsed', (event) => {
      this.emitToHuman('game:cardUsed', event.data);
    });

    bus.on('damageTaken', (event) => {
      this.emitToHuman('game:damage', event.data);
    });

    bus.on('healAfter', (event) => {
      this.emitToHuman('game:heal', event.data);
    });

    bus.on('drawAfter', (event) => {
      this.emitToHuman('game:draw', event.data);
    });

    bus.on('dieAfter', (event) => {
      this.emitToHuman('game:playerDied', event.data);
    });

    bus.on('gameOver', (event) => {
      this.emitToHuman('game:over', event.data);
      this.responseProvider.cancelAll();
    });
  }

  private broadcastGameState(): void {
    const state = this.game.getState();
    const playerState = {
      ...state,
      players: state.players.map((p) => ({
        ...p,
        // operator bug①:补发 client 形状的 equip 数组(engine 侧字段是 equipment 槽位对象)。
        // getHumanState(REST 轮询)与 broadcastGameState(事件流)两条下行通道都走此形状。
        equip: Object.values(p.equipment ?? {}).filter(Boolean),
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
