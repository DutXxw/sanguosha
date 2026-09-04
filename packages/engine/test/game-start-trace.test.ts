import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { PlayerConfig } from '../src/core/types.js';

function makePlayers(): PlayerConfig[] {
  return [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
}

/**
 * flake #11 侦察批:Game.startTraceHook 开局装配逐环时间戳契约。
 * 仪表本身零行为改动(缺省 null 零痕迹);本测试钉住两件事:
 * ①逐环 stage 按装配序完整出现(顺序文档化 await 链,自然红时判读表按环对读 gap);
 * ②钩子缺省关闭,装配行为不受影响。
 */
describe('Game.startTraceHook - 开局装配逐环时间戳(flake #11 侦察批)', () => {
  it('identity-5 无观星主公开局:逐环按装配序完整出现,判定区空走同步快路径', async () => {
    const game = new Game({ players: makePlayers(), mode: 'identity-5' });
    const stages: string[] = [];
    game.startTraceHook = (s) => stages.push(s);

    await game.start();

    const idx = (s: string) => stages.indexOf(s);
    expect(stages[0]).toBe('start:entry');
    expect(stages[stages.length - 1]).toBe('start:resolved');
    for (const s of [
      'start:gameStartEmitted',
      'start:dealt',
      'start:phaseMachineStarted',
      'turn:beginEntry',
      'turn:syncFastPath',
    ]) {
      expect(stages).toContain(s);
    }
    // 装配序:开局事件→发牌→相位机→回合装配→resolved;快路径不落观星/判定支
    expect(idx('start:gameStartEmitted')).toBeLessThan(idx('start:dealt'));
    expect(idx('start:dealt')).toBeLessThan(idx('start:phaseMachineStarted'));
    expect(idx('start:phaseMachineStarted')).toBeLessThan(idx('turn:beginEntry'));
    expect(idx('turn:beginEntry')).toBeLessThan(idx('start:resolved'));
    expect(stages).not.toContain('turn:guanxing');
    expect(stages).not.toContain('turn:finishSetup');
  });

  it('钩子缺省 null:零痕迹,装配行为不受影响', async () => {
    const game = new Game({ players: makePlayers(), mode: 'identity-5' });
    expect(game.startTraceHook).toBeNull();
    await expect(game.start()).resolves.toBeUndefined();
    expect(game.startTraceHook).toBeNull();
  });
});
