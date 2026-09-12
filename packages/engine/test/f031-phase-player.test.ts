/**
 * F031 日志面:phaseStart/phaseEnd 载荷补主语(player 字段)——2026-09-12 红先绿后。
 * 根因(管家 CDP 受控实验实锤,BACKLOG L105):PhaseMachine.enterPhase/exitPhase
 * 只发 {phase},离线 poll/在线 socket 双通道原样转发 → 客户端阶段行恒无主语
 * (「📖  进入 准备 阶段」双空格)。客户端 formatPhaseLog 早已消费 d.player
 * (resolvePlayerLabel 主语槽),载荷缺字段是唯一缺口。
 * 修法:PhaseMachine 构造器加可选 getTurnPlayerId 回调(emit 时求值),
 * Game 装配时注入 () => getCurrentPlayer()?.id——additive 载荷扩展,
 * roundStart 事件 {round, player} 同构先例;triggerSkills 消费面只读
 * event.data.phase,零扰(全仓既有相位技能测试回归护航)。
 * client 开局批裸 playerId(playersRef 陈旧)= App.tsx 内部态同步,
 * jsdom 无 App 级挂载面,红绿证据走 CDP 受控实验(修复前后日志行对照)。
 */
import { describe, it, expect } from 'vitest';
import { Game, PhaseMachine } from '../src/index.js';
import { EventBus } from '../src/events/EventBus.js';

function makeGame(): Game {
  return new Game({
    players: [
      { id: 'p1', name: '玩家1', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '玩家2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '玩家3', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '玩家4', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '玩家5', heroId: 'huatuo', faction: 'qun' },
    ],
    mode: 'identity-5',
  });
}

describe('F031: PhaseMachine 相位事件主语字段', () => {
  it('红:独立 PhaseMachine 注入 getTurnPlayerId 后,phaseStart 载荷带 player', () => {
    const bus = new EventBus();
    const pm = new PhaseMachine(bus, () => 'p1');
    const seen: Array<Record<string, unknown>> = [];
    bus.on('phaseStart', (e) => seen.push({ ...e.data }));

    pm.start();
    expect(seen.length).toBeGreaterThan(0);
    for (const data of seen) {
      expect(data.player).toBe('p1');
    }
  });

  it('红:phaseEnd 载荷同带 player(双事件对称,阶段行收尾同需主语)', () => {
    const bus = new EventBus();
    const pm = new PhaseMachine(bus, () => 'p2');
    const seen: Array<Record<string, unknown>> = [];
    bus.on('phaseEnd', (e) => seen.push({ ...e.data }));

    pm.start();
    pm.nextPhase(); // prepare → judge
    expect(seen.length).toBeGreaterThan(0);
    for (const data of seen) {
      expect(data.player).toBe('p2');
    }
  });

  it('红:未注入回调时 player 为 undefined(向后兼容,零扰声明)', () => {
    const bus = new EventBus();
    const pm = new PhaseMachine(bus);
    const seen: Array<Record<string, unknown>> = [];
    bus.on('phaseStart', (e) => seen.push({ ...e.data }));

    pm.start();
    expect(seen.length).toBeGreaterThan(0);
    for (const data of seen) {
      expect(data.player).toBeUndefined();
    }
  });

  it('红:Game 装配后,真实对局流 phaseStart.player 恒=当前回合玩家(跨回合跟随)', async () => {
    const game = makeGame();
    const seen: Array<{ phase: unknown; player: unknown }> = [];
    game.getEventBus().on('phaseStart', (e) => {
      seen.push({ phase: e.data.phase, player: e.data.player });
    });

    await game.start();
    expect(seen.length).toBeGreaterThan(0);
    // 首回合:所有 phaseStart 的 player 均非空且=开局当前玩家
    const firstTurnPlayer = game.getCurrentPlayer().id;
    for (const s of seen) {
      expect(s.player).toBe(firstTurnPlayer);
      expect(s.phase).toBeTruthy();
    }
  });
});
