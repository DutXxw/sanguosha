import type { ResponseProvider, CardResponse } from '@sanguosha/engine';
import type { Player, Card, Game } from '@sanguosha/engine';
import type { GamePrompt, GameAction } from '@sanguosha/shared';

interface PendingResponse {
  resolve: (response: CardResponse) => void;
  prompt: GamePrompt;
  playerId: string;
  timeout: NodeJS.Timeout | null;
}

export class SocketResponseProvider implements ResponseProvider {
  private pending = new Map<string, PendingResponse>();
  private emitPrompt: (playerId: string, prompt: GamePrompt) => void;

  constructor(emitPrompt: (playerId: string, prompt: GamePrompt) => void) {
    this.emitPrompt = emitPrompt;
  }

  async askForResponse(prompt: GamePrompt, player: Player, _game: Game): Promise<CardResponse> {
    return new Promise<CardResponse>((resolve) => {
      const timeoutMs = (prompt.timeout ?? 30) * 1000;

      const timeoutHandle = setTimeout(() => {
        this.pending.delete(player.id);
        resolve({ playerId: player.id, type: 'none' });
      }, timeoutMs);

      this.pending.set(player.id, {
        resolve,
        prompt,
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

    if (action.type === 'pass' || !action.cardId) {
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    const player = pending.prompt;
    let responseType: CardResponse['type'] = 'none';

    if (player.cardFilter?.types?.includes('dodge')) {
      responseType = 'dodge';
    } else if (player.cardFilter?.types?.includes('slash')) {
      responseType = 'slash';
    } else if (player.cardFilter?.types?.includes('peach')) {
      responseType = 'peach';
    } else if (player.cardFilter?.types?.includes('nullify')) {
      responseType = 'nullify';
    }

    const card: Card | undefined = action.cardId ? { id: action.cardId, name: '', suit: 'spade', number: 1, type: 'basic' } : undefined;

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
