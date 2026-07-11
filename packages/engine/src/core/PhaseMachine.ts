import type { Phase } from '@sanguosha/shared';
import { EventBus } from '../events/EventBus.js';

const PHASE_ORDER: Phase[] = ['prepare', 'judge', 'draw', 'play', 'discard', 'end'];

type PhaseState = 'idle' | 'running' | 'paused' | 'ended';

export class PhaseMachine {
  private currentPhase: Phase | null = null;
  private state: PhaseState = 'idle';
  private phaseIndex = 0;
  private eventBus: EventBus;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }

  start(): Phase {
    if (this.state !== 'idle') return this.currentPhase!;
    this.state = 'running';
    this.phaseIndex = 0;
    this.enterPhase(PHASE_ORDER[0]);
    return PHASE_ORDER[0];
  }

  nextPhase(): Phase | 'end' {
    if (this.state !== 'running' || this.currentPhase === null) {
      return 'end';
    }

    this.exitPhase(this.currentPhase);
    this.phaseIndex++;

    const next = PHASE_ORDER[this.phaseIndex];

    if (next === 'end') {
      this.enterPhase(next);
      this.exitPhase(next);
      this.state = 'ended';
      this.currentPhase = null;
      return 'end';
    }

    if (this.phaseIndex >= PHASE_ORDER.length) {
      this.state = 'ended';
      this.currentPhase = null;
      return 'end';
    }

    this.enterPhase(next);
    return next;
  }

  jumpTo(phase: Phase): void {
    if (this.state !== 'running') return;
    if (this.currentPhase) this.exitPhase(this.currentPhase);
    const idx = PHASE_ORDER.indexOf(phase);
    if (idx === -1) return;
    this.phaseIndex = idx;
    this.enterPhase(phase);
  }

  pause(): void {
    if (this.state === 'running') this.state = 'paused';
  }

  resume(): void {
    if (this.state === 'paused') this.state = 'running';
  }

  reset(): void {
    this.state = 'idle';
    this.currentPhase = null;
    this.phaseIndex = 0;
  }

  getCurrentPhase(): Phase | null {
    return this.currentPhase;
  }

  isRunning(): boolean {
    return this.state === 'running';
  }

  private enterPhase(phase: Phase): void {
    this.currentPhase = phase;
    const event = this.eventBus.emit('phaseStart', { phase });
    if (event.cancelled) {
      this.nextPhase();
    }
  }

  private exitPhase(phase: Phase): void {
    this.eventBus.emit('phaseEnd', { phase });
  }
}
