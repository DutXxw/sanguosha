import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

export type ResponseType = 'dodge' | 'peach' | 'slash' | 'nullify' | 'none';

export interface CardResponse {
  playerId: string;
  type: ResponseType;
  card?: Card;
}

export interface ResponseProvider {
  askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse>;
}

export class AutoResponseProvider implements ResponseProvider {
  async askForResponse(prompt: GamePrompt, player: Player, _game: Game): Promise<CardResponse> {
    switch (prompt.type) {
      case 'respondCard': {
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
}
