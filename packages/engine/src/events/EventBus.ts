import type { Phase, Identity, Element, CardSuit, CardType, SkillType } from '@sanguosha/shared';

export type TimingEvent =
  | 'gameStart'
  | 'gameOver'
  | 'roundStart'
  | 'roundEnd'
  | 'turnSkipped' // F036 批4a:翻面跳回合事件面(官方「回合开始前翻回正面,然后跳过该回合」;载荷 player/flippedBack)
  | 'phaseStart'
  | 'phaseEnd'
  | 'playPhaseEnd'
  | 'cardUsed'
  | 'cardTargeted'
  | 'cardEffect'
  | 'cardResolved'
  | 'cardRecast' // F028:重铸独立事件面(官方「重铸≠使用」故不发 cardUsed,spec claim#2)
  | 'damageBefore'
  | 'damageTaken'
  | 'damageAfter'
  | 'healBefore'
  | 'healAfter'
  | 'dieBefore'
  | 'dieAfter'
  | 'heroReplaced'
  | 'drawBefore'
  | 'drawAfter'
  | 'discardBefore'
  | 'discardAfter'
  | 'equipBefore'
  | 'equipAfter'
  | 'equipLost' // F026 债3:装备失去事件面(枭姬「当你失去装备区里的一张牌时」)
  | 'judgeBefore'
  | 'judgeAfter'
  | 'skillTriggered'
  | 'skillResolved'
  | 'debugAction'; // F017 调试模式:确定性上帝干预落事件流(F016 日志接线,复盘证据链)

export interface GameEvent {
  type: TimingEvent;
  data: Record<string, unknown>;
  timestamp: number;
  cancelled: boolean;
}

export type EventHandler = (event: GameEvent) => void | boolean;

interface HandlerEntry {
  handler: EventHandler;
  priority: number;
  once: boolean;
}

export class EventBus {
  private handlers = new Map<string, HandlerEntry[]>();
  private history: GameEvent[] = [];
  private maxHistory = 1000;

  on(event: TimingEvent, handler: EventHandler, priority = 0): () => void {
    return this.addHandler(event, handler, priority, false);
  }

  once(event: TimingEvent, handler: EventHandler, priority = 0): () => void {
    return this.addHandler(event, handler, priority, true);
  }

  off(event: TimingEvent, handler: EventHandler): void {
    const entries = this.handlers.get(event);
    if (!entries) return;
    const idx = entries.findIndex((e) => e.handler === handler);
    if (idx !== -1) entries.splice(idx, 1);
  }

  emit(event: TimingEvent, data: Record<string, unknown> = {}): GameEvent {
    const gameEvent: GameEvent = {
      type: event,
      data,
      timestamp: Date.now(),
      cancelled: false,
    };

    const entries = this.handlers.get(event);
    if (entries) {
      const sorted = [...entries].sort((a, b) => b.priority - a.priority);
      const toRemove: number[] = [];

      for (let i = 0; i < sorted.length; i++) {
        if (gameEvent.cancelled) break;
        const entry = sorted[i];
        const result = entry.handler(gameEvent);
        if (result === false) {
          gameEvent.cancelled = true;
        }
        if (entry.once) {
          toRemove.push(i);
        }
      }

      for (let i = toRemove.length - 1; i >= 0; i--) {
        const entryIdx = entries.indexOf(sorted[toRemove[i]]);
        if (entryIdx !== -1) entries.splice(entryIdx, 1);
      }
    }

    this.history.push(gameEvent);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    return gameEvent;
  }

  getHistory(eventType?: TimingEvent): GameEvent[] {
    if (eventType) {
      return this.history.filter((e) => e.type === eventType);
    }
    return [...this.history];
  }

  clear(): void {
    this.handlers.clear();
    this.history = [];
  }

  private addHandler(
    event: TimingEvent,
    handler: EventHandler,
    priority: number,
    once: boolean,
  ): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, []);
    }
    const entry: HandlerEntry = { handler, priority, once };
    this.handlers.get(event)!.push(entry);

    return () => this.off(event, handler);
  }
}
