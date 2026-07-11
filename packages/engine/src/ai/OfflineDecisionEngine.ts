import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { CardEffectResolver } from '../effects/CardEffectResolver.js';

export interface AIAction {
  type: 'playCard' | 'endPhase' | 'discard';
  cardId?: string;
  targetIds?: string[];
  discardCardIds?: string[];
}

export class OfflineDecisionEngine {
  private game: Game;
  private cardEffectResolver: CardEffectResolver;

  constructor(game: Game) {
    this.game = game;
    this.cardEffectResolver = game.getCardEffectResolver();
  }

  decidePlayPhase(player: Player): AIAction {
    const hand = player.hand;
    if (hand.length === 0) {
      return { type: 'endPhase' };
    }

    const sorted = this.sortByPriority(hand, player);
    for (const card of sorted) {
      const action = this.tryPlayCard(player, card);
      if (action) return action;
    }

    return { type: 'endPhase' };
  }

  decideDiscardPhase(player: Player): AIAction {
    const hand = player.hand;
    const discardCount = hand.length - player.hp;
    if (discardCount <= 0) {
      return { type: 'endPhase' };
    }

    const sorted = [...hand].sort((a, b) => this.cardValue(a) - this.cardValue(b));
    const discardIds = sorted.slice(0, discardCount).map((c) => c.id);

    return { type: 'discard', discardCardIds: discardIds };
  }

  runTurn(playerId: string): AIAction {
    const player = this.game.getPlayer(playerId);
    if (!player || player.isDead) return { type: 'endPhase' };

    const playAction = this.decidePlayPhase(player);
    if (playAction.type === 'playCard') {
      return playAction;
    }

    return this.decideDiscardPhase(player);
  }

  private sortByPriority(hand: Card[], player: Player): Card[] {
    const priority: Record<string, number> = {
      '杀': 5,
      '闪': 4,
      '桃': 3,
      '无中生有': 8,
      '过河拆桥': 7,
      '顺手牵羊': 7,
      '决斗': 6,
      '借刀杀人': 6,
      '南蛮入侵': 8,
      '万箭齐发': 8,
      '桃园结义': 4,
      '五谷丰登': 5,
      '无懈可击': 2,
      '闪电': 1,
      '乐不思蜀': 6,
    };

    return [...hand].sort((a, b) => {
      const pa = this.getEquipPriority(a, player);
      const pb = this.getEquipPriority(b, player);
      if (pa !== pb) return pb - pa;
      return (priority[b.name] ?? 0) - (priority[a.name] ?? 0);
    });
  }

  private getEquipPriority(card: Card, player: Player): number {
    if (card.type !== 'equip') return 0;
    const slot = this.getEquipSlot(card);
    if (!slot) return 9;
    const current = player.equipment[slot as keyof typeof player.equipment];
    return current ? 0 : 10;
  }

  private getEquipSlot(card: Card): string | undefined {
    switch (card.subType) {
      case 'weapon':
        return 'weapon';
      case 'armor':
        return 'armor';
      case 'horse+':
        return 'horsePlus';
      case 'horse-':
        return 'horseMinus';
      default:
        return undefined;
    }
  }

  private tryPlayCard(player: Player, card: Card): AIAction | null {
    const targets = this.findBestTargets(player, card);
    if (!this.cardEffectResolver.canUseCard(player, card, targets)) {
      return null;
    }

    return {
      type: 'playCard',
      cardId: card.id,
      targetIds: targets.map((t) => t.id),
    };
  }

  private findBestTargets(player: Player, card: Card): Player[] {
    const alive = this.game.getAlivePlayers().filter((p) => p.id !== player.id);

    switch (card.name) {
      case '杀': {
        const target = this.findWeakestEnemy(player, alive);
        return target ? [target] : [];
      }
      case '过河拆桥':
      case '顺手牵羊': {
        const target = this.findRichestEnemy(player, alive);
        return target ? [target] : [];
      }
      case '决斗':
      case '借刀杀人': {
        const target = this.findWeakestEnemy(player, alive);
        return target ? [target] : [];
      }
      case '乐不思蜀': {
        const target = this.findMostDangerousEnemy(player, alive);
        return target ? [target] : [];
      }
      case '闪电': {
        return [];
      }
      default:
        return [];
    }
  }

  private findWeakestEnemy(player: Player, others: Player[]): Player | undefined {
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => a.hp - b.hp)[0];
  }

  private findRichestEnemy(player: Player, others: Player[]): Player | undefined {
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => b.hand.length - a.hand.length)[0];
  }

  private findMostDangerousEnemy(player: Player, others: Player[]): Player | undefined {
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => b.hp - a.hp)[0];
  }

  private filterEnemies(player: Player, others: Player[]): Player[] {
    const myIdentity = player.identity;
    if (myIdentity === 'lord' || myIdentity === 'loyalist') {
      return others.filter((p) => p.identity === 'rebel' || p.identity === 'spy');
    }
    if (myIdentity === 'rebel') {
      return others.filter((p) => p.identity === 'lord' || p.identity === 'loyalist');
    }
    if (myIdentity === 'spy') {
      const lordAlive = others.some((p) => p.identity === 'lord');
      if (lordAlive) {
        return others.filter((p) => p.identity === 'lord');
      }
      return others.filter((p) => p.identity === 'loyalist' || p.identity === 'rebel');
    }
    return others;
  }

  private cardValue(card: Card): number {
    const values: Record<string, number> = {
      '杀': 10,
      '闪': 8,
      '桃': 9,
      '无中生有': 7,
      '过河拆桥': 5,
      '顺手牵羊': 6,
      '决斗': 4,
      '借刀杀人': 4,
      '南蛮入侵': 5,
      '万箭齐发': 5,
      '桃园结义': 3,
      '五谷丰登': 4,
      '无懈可击': 6,
      '闪电': 1,
      '乐不思蜀': 5,
    };
    if (card.type === 'equip') return 7;
    return values[card.name] ?? 2;
  }
}