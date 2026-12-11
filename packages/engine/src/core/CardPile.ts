import type { Card } from './types.js';

/** 弃堆入口单点用:沿 materialCard 链归底到实体(N-R2-1/000081 nit3,见 discard 注释) */
function materialize(c: Card): Card {
  while (c.materialCard) c = c.materialCard;
  return c;
}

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

  // N-R2-1(reviewer 判定书 000065 修单,000081 复审 nit3 归底):弃牌堆恒实体——
  // 入口单点沿 materialCard 链归底,按构造封闭全部入堆口(判定区三出口/死亡清场/
  // 行殇放弃/涅槃/界国色双弃/过拆/顺手/未来一切新口),不再依赖调用方逐口读
  // materialCard(出口靠读码枚举已三次漏口:R3→3 口,P 批→+6 口,本批再漏 5 口)。
  // 当前嵌套深度 ≤1 由类型不变式保证(authorizeTransform materialZone ∈ {hand,equip},
  // lianhuan 素材恒手牌;SkillResolver 虽支持 zones:'judge' cost 但 DSL 未开放
  // 判定区素材做转化),while 归底使未来若开放二层嵌套仍按构造正确。
  // reshuffleDiscard 并回牌堆的也恒是实体=虚拟乐不会被当真乐摸走。在区对象
  // (手牌/装备/判定区)不受扰=判定判/界国色 find/客户端显示零变化。
  discard(cards: Card[]): void {
    this.discardPile.push(...cards.map(materialize));
  }

  discardOne(card: Card): void {
    this.discardPile.push(materialize(card));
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

  /**
   * F017 调试模式(spec §What-1):指定牌按 cardIds 顺序压 drawPile 顶——
   * 下一次摸牌依次摸到 cardIds[0], cardIds[1]...(pop 取数组尾,故反序压入)。
   * 牌源限 drawPile/discardPile 公开区域(spec §Risk:手牌牌源批2 议);
   * 找不到的 id 如实落 missing,零副作用。
   */
  moveCardsToTop(cardIds: string[]): { ok: string[]; missing: string[] } {
    const ok: string[] = [];
    const missing: string[] = [];
    for (const cid of [...cardIds].reverse()) {
      let idx = this.drawPile.findIndex((c) => c.id === cid);
      if (idx !== -1) {
        const [card] = this.drawPile.splice(idx, 1);
        this.drawPile.push(card);
        ok.push(cid);
        continue;
      }
      idx = this.discardPile.findIndex((c) => c.id === cid);
      if (idx !== -1) {
        const [card] = this.discardPile.splice(idx, 1);
        this.drawPile.push(card);
        ok.push(cid);
        continue;
      }
      missing.push(cid);
    }
    // 反序压入后 ok 序已被倒转,还原为调用方 cardIds 顺序
    ok.reverse();
    return { ok, missing };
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
