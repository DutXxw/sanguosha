import type { Card } from './types.js';

export class CardPile {
  private drawPile: Card[] = [];
  private discardPile: Card[] = [];

  constructor(deck: Card[]) {
    this.drawPile = [...deck];
    this.shuffle();
  }

  draw(count: number = 1): Card[] {
    const cards: Card[] = [];
    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.reshuffleDiscard();
      }
      const card = this.drawPile.pop();
      if (card) cards.push(card);
    }
    return cards;
  }

  discard(cards: Card[]): void {
    this.discardPile.push(...cards);
  }

  discardOne(card: Card): void {
    this.discardPile.push(card);
  }

  peek(count: number = 1): Card[] {
    return this.drawPile.slice(-count);
  }

  /** F001 #9 观星:从堆顶(数组尾)移除 N 张并返回,供顶/底两组重排后压回 */
  removeTop(count: number): Card[] {
    return this.drawPile.splice(Math.max(0, this.drawPile.length - count));
  }

  putBack(card: Card, onTop: boolean = true): void {
    if (onTop) {
      this.drawPile.push(card);
    } else {
      this.drawPile.unshift(card);
    }
  }

  isEmpty(): boolean {
    return this.drawPile.length === 0 && this.discardPile.length === 0;
  }

  drawPileSize(): number {
    return this.drawPile.length;
  }

  discardPileSize(): number {
    return this.discardPile.length;
  }

  getDrawPile(): readonly Card[] {
    return this.drawPile;
  }

  getDiscardPile(): readonly Card[] {
    return this.discardPile;
  }

  removeFromDiscard(cardIds: string[]): Card[] {
    const removed: Card[] = [];
    for (const cid of cardIds) {
      const idx = this.discardPile.findIndex((c) => c.id === cid);
      if (idx !== -1) {
        removed.push(...this.discardPile.splice(idx, 1));
      }
    }
    return removed;
  }

  private reshuffleDiscard(): void {
    this.drawPile = this.discardPile;
    this.discardPile = [];
    this.shuffle();
  }

  private shuffle(): void {
    for (let i = this.drawPile.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.drawPile[i], this.drawPile[j]] = [this.drawPile[j], this.drawPile[i]];
    }
  }
}
