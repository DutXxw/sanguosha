import type { ResponseProvider, CardResponse } from '../effects/ResponseManager.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import { AIDecisionEngine } from './AIDecisionEngine.js';

export class OfflineAIProvider implements ResponseProvider {
  private engine: AIDecisionEngine;

  constructor(game: Game) {
    this.engine = new AIDecisionEngine(game);
  }

  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
    const { cardFilter } = prompt;
    if (!cardFilter?.types?.length) {
      return { playerId: player.id, type: 'none' };
    }

    const hand = player.hand;
    for (const requestedType of cardFilter.types) {
      const cardName = this.typeToCardName(requestedType);
      const card = hand.find((c) => c.name === cardName);
      if (card) {
        return { playerId: player.id, type: requestedType as any, card };
      }
    }

    // F010 批2:火攻弃牌窗(types:['all']+suits 同花色轴)——同花色手牌即弃
    //(与 AutoResponseProvider 同策略;types 循环对 'all' 无名可配,天然不冲突)。
    if (cardFilter.suits?.length) {
      const suitCard = hand.find((c) => c.suit === cardFilter.suits![0]);
      if (suitCard) {
        return { playerId: player.id, type: 'none', card: suitCard };
      }
    }

    return { playerId: player.id, type: 'none' };
  }

  decidePlayPhase(player: Player) {
    return this.engine.decidePlayPhase(player);
  }

  decideDiscardPhase(player: Player) {
    return this.engine.decideDiscardPhase(player);
  }

  private typeToCardName(type: string): string {
    switch (type) {
      case 'dodge':
        return '闪';
      case 'peach':
        return '桃';
      case 'slash':
        return '杀';
      default:
        return type;
    }
  }

  static createForPlayer(playerId: string, game: Game): OfflineAIProvider {
    return new OfflineAIProvider(game);
  }
}