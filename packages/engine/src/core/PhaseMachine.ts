import type { Phase } from '@sanguosha/shared';
import { EventBus } from '../events/EventBus.js';

const PHASE_ORDER: Phase[] = ['prepare', 'judge', 'draw', 'play', 'discard', 'end'];

type PhaseState = 'idle' | 'running' | 'paused' | 'ended';

export class PhaseMachine {
  private currentPhase: Phase | null = null;
  private state: PhaseState = 'idle';
  private phaseIndex = 0;
  private eventBus: EventBus;
  /**
   * F031:回合所有者解析器(可选)——phaseStart/phaseEnd 载荷补 player 主语。
   * emit 时求值(非装配时快照):跨回合跟随当前玩家。additive 载荷扩展,
   * roundStart {round, player} 同构先例;未注入时 player=undefined 向后兼容。
   */
  private getTurnPlayerId?: () => string | undefined;

  constructor(eventBus: EventBus, getTurnPlayerId?: () => string | undefined) {
    this.eventBus = eventBus;
    this.getTurnPlayerId = getTurnPlayerId;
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
    // F031:载荷带 player 主语(客户端阶段行「📖 武将名 进入 X 阶段」的数据源)
    const event = this.eventBus.emit('phaseStart', { phase, player: this.getTurnPlayerId?.() });
    if (event.cancelled) {
      this.nextPhase();
    }
  }

  private exitPhase(phase: Phase): void {
    this.eventBus.emit('phaseEnd', { phase, player: this.getTurnPlayerId?.() });
  }
}
