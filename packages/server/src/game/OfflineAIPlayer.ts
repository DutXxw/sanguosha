import { AIDecisionEngine } from '@sanguosha/engine';
import type { AIAction } from '@sanguosha/engine';
import type { Game } from '@sanguosha/engine';
import type { Card } from '@sanguosha/engine';
import type { GameEvent, TimingEvent } from '@sanguosha/engine';

export class OfflineAIPlayer {
  private playerId: string;
  private game: Game;
  private engine: AIDecisionEngine;

  constructor(playerId: string, game: Game) {
    this.playerId = playerId;
    this.game = game;
    this.engine = new AIDecisionEngine(game);
  }

  async takeTurn(): Promise<void> {
    const player = this.game.getPlayer(this.playerId);
    if (!player || player.isDead) return;

    await this.playPhase();
    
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
        await this.game.useCard(this.playerId, action.cardId, action.targetIds ?? []);
      } else if (action.type === 'useSkill' && action.skillId) {
        const resolver = this.game.getSkillResolver();
        const def = resolver.getSkill(action.skillId);
        if (!def) {
          this.game.endPlayPhase();
          return;
        }
        const triggerType = (def.trigger?.split(':')[0] || 'phaseStart') as TimingEvent;
        const event: GameEvent = {
          type: triggerType,
          data: { phase: 'play', targetIds: action.targetIds, cardIds: action.cardIds },
          timestamp: Date.now(),
          cancelled: false,
        };
        if (resolver.canTrigger(action.skillId, event)) {
          // 甲·离间起 resolve 可返回 Promise——AI 侧在 async 上下文,await 链落定
          await resolver.resolve(action.skillId, this.game, player, event);
        }
      } else {
        this.game.endPlayPhase();
        return;
      }
    }
    this.game.endPlayPhase();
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
