import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

export type ResponseType = 'dodge' | 'peach' | 'slash' | 'nullify' | 'none';

export interface CardResponse {
  playerId: string;
  type: ResponseType;
  card?: Card;
  targetId?: string;
  cancelled?: boolean;
}

export interface BorrowSwordTargetResponse {
  targetId?: string;
  cancelled: boolean;
}

export interface ResponseProvider {
  askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse>;
}

export class AutoResponseProvider implements ResponseProvider {
  async askForResponse(prompt: GamePrompt, player: Player, _game: Game): Promise<CardResponse> {
    switch (prompt.type) {
      case 'respondCard': {
        if (prompt.cardFilter?.types?.includes('nullify')) {
          const nullifyIdx = player.hand.findIndex((c) => c.name === '无懈可击');
          if (nullifyIdx !== -1) {
            return { playerId: player.id, type: 'nullify', card: player.hand[nullifyIdx] };
          }
          return { playerId: player.id, type: 'none' };
        }
        if (prompt.cardFilter?.types?.includes('dodge')) {
          const dodgeIdx = player.hand.findIndex((c) => c.name === '闪');
          if (dodgeIdx !== -1) {
            return { playerId: player.id, type: 'dodge', card: player.hand[dodgeIdx] };
          }
        }
        if (prompt.cardFilter?.types?.includes('slash')) {
          const slashIdx = player.hand.findIndex((c) => c.name === '杀');
          if (slashIdx !== -1) {
            return { playerId: player.id, type: 'slash', card: player.hand[slashIdx] };
          }
        }
        if (prompt.cardFilter?.types?.includes('peach')) {
          const peachIdx = player.hand.findIndex((c) => c.name === '桃');
          if (peachIdx !== -1) {
            return { playerId: player.id, type: 'peach', card: player.hand[peachIdx] };
          }
        }
        return { playerId: player.id, type: 'none' };
      }
      case 'chooseTarget': {
        return { playerId: player.id, type: 'none' };
      }
      case 'playCard': {
        const hand = player.hand;
        if (hand.length === 0) {
          return { playerId: player.id, type: 'none' };
        }

        const slashIdx = hand.findIndex((c) => c.name === '杀');
        if (slashIdx !== -1) {
          const slash = hand[slashIdx];
          const aliveOpponents = _game.getAlivePlayers().filter((p) => p.id !== player.id);
          if (aliveOpponents.length > 0) {
            return { playerId: player.id, type: 'slash', card: slash, targetId: aliveOpponents[0].id };
          }
        }

        const equipIdx = hand.findIndex((c) => c.type === 'equip');
        if (equipIdx !== -1) {
          return { playerId: player.id, type: 'none', card: hand[equipIdx] };
        }

        return { playerId: player.id, type: 'none' };
      }
      default:
        return { playerId: player.id, type: 'none' };
    }
  }
}

export class ResponseManager {
  private provider: ResponseProvider;

  constructor(provider?: ResponseProvider) {
    this.provider = provider ?? new AutoResponseProvider();
  }

  setProvider(provider: ResponseProvider): void {
    this.provider = provider;
  }

  getProvider(): ResponseProvider {
    return this.provider;
  }

  async askForDodge(target: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${target.name} 被杀，是否使用闪？`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, target, game);
  }

  async askForSlashInDuel(attacker: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${attacker.name} 需要出杀应对决斗`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, attacker, game);
  }

  async askForSlashForBarbarian(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出杀应对南蛮入侵`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForDodgeForArrowRain(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出闪应对万箭齐发`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForPeachInDying(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 濒死，是否使用桃？`,
      cardFilter: { types: ['peach'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForNullify(
    player: Player,
    game: Game,
    targetPlayer: Player,
    sourcePlayer: Player
  ): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${sourcePlayer.name} 对 ${targetPlayer.name} 使用了锦囊牌，${player.name} 是否使用无懈可击？`,
      cardFilter: { types: ['nullify'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForBorrowSwordTarget(player: Player, game: Game): Promise<BorrowSwordTargetResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `${player.name} 被使用了借刀杀人，需攻击某一名其他玩家或交出武器`,
      minTargets: 1,
      maxTargets: 1,
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    return {
      targetId: response.card?.name === '杀' ? undefined : response.targetId,
      cancelled: response.type === 'none',
    };
  }

  async askForSlashForBorrowSword(player: Player, game: Game): Promise<CardResponse> {
    if (!player.equipment.weapon) {
      return { playerId: player.id, type: 'none' };
    }
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出杀回应${player.equipment.weapon.name}（借刀杀人）`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForBountifulHarvestChoice(
    player: Player,
    game: Game,
    revealedCards: Card[]
  ): Promise<{ card?: Card }> {
    if (revealedCards.length === 0) {
      return { card: undefined };
    }

    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name}, 请从以下${revealedCards.length}张牌中选择一张：\n${revealedCards.map((c, idx) => `${idx + 1}. ${c.suit[0].toUpperCase()}${c.number} ${c.name}`).join('\n')}`,
      cardFilter: { types: ['all'] as any },
      timeout: 30,
    };

    const response = await this.provider.askForResponse(prompt, player, game);
    
    if (response.type === 'respondCard' && response.card) {
      return { card: response.card };
    }

    const randomCard = revealedCards[Math.floor(Math.random() * revealedCards.length)];
    return { card: randomCard };
  }
}
