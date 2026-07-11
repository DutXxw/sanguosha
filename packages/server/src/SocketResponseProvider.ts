import type { ResponseProvider, CardResponse } from '@sanguosha/engine';
import type { Player, Card, Game } from '@sanguosha/engine';
import type { GamePrompt, GameAction } from '@sanguosha/shared';

interface PendingResponse {
  resolve: (response: CardResponse) => void;
  prompt: GamePrompt;
  game: Game;
  playerId: string;
  timeout: NodeJS.Timeout | null;
}

export class SocketResponseProvider implements ResponseProvider {
  private pending = new Map<string, PendingResponse>();
  private emitPrompt: (playerId: string, prompt: GamePrompt) => void;

  constructor(emitPrompt: (playerId: string, prompt: GamePrompt) => void) {
    this.emitPrompt = emitPrompt;
  }

  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
    return new Promise<CardResponse>((resolve) => {
      const timeoutMs = (prompt.timeout ?? 30) * 1000;

      const timeoutHandle = setTimeout(() => {
        this.pending.delete(player.id);
        resolve({ playerId: player.id, type: 'none' });
      }, timeoutMs);

      this.pending.set(player.id, {
        resolve,
        prompt,
        game,
        playerId: player.id,
        timeout: timeoutHandle,
      });

      this.emitPrompt(player.id, prompt);
    });
  }

  handleResponse(playerId: string, action: GameAction): boolean {
    const pending = this.pending.get(playerId);
    if (!pending) return false;

    if (pending.timeout) {
      clearTimeout(pending.timeout);
    }

    this.pending.delete(playerId);

    if (action.type === 'pass' || (!action.cardId && !action.cardIds?.length)) {
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    if (action.cardIds?.length && !action.cardId) {
      // Discard prompt response — discard the specified cards
      for (const cardId of action.cardIds) {
        const player = pending.game.getPlayer(playerId);
        if (player) {
          const idx = player.hand.findIndex((c) => c.id === cardId);
          if (idx !== -1) {
            player.hand.splice(idx, 1);
          }
        }
      }
      pending.game.discardCards(playerId, action.cardIds);
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    const prompt = pending.prompt;
    let responseType: CardResponse['type'] = 'none';

    if (prompt.cardFilter?.types?.includes('dodge')) {
      responseType = 'dodge';
    } else if (prompt.cardFilter?.types?.includes('slash')) {
      responseType = 'slash';
    } else if (prompt.cardFilter?.types?.includes('peach')) {
      responseType = 'peach';
    } else if (prompt.cardFilter?.types?.includes('nullify')) {
      responseType = 'nullify';
    }

    const player = pending.game.getPlayer(playerId);
    let card: Card | undefined = undefined;
    if (player) {
      card = player.hand.find((c) => c.id === action.cardId);
      if (!card) {
        const equipSlots = Object.values(player.equipment);
        for (const equip of equipSlots) {
          if (equip && equip.id === action.cardId) {
            card = equip;
            break;
          }
        }
      }
      if (!card) {
        card = player.judgeCards.find((c) => c.id === action.cardId);
      }
    }

    pending.resolve({
      playerId,
      type: responseType,
      card,
    });

    return true;
  }

  hasPending(playerId: string): boolean {
    return this.pending.has(playerId);
  }

  cancelAll(): void {
    for (const [id, pending] of this.pending) {
      if (pending.timeout) clearTimeout(pending.timeout);
      pending.resolve({ playerId: id, type: 'none' });
    }
    this.pending.clear();
  }
}
