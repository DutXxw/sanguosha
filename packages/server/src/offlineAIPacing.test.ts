/**
 * AI 行动节奏(2026-09-02 operator UX 反馈红先绿后):
 * "ai的每步操作/每个阶段之间/每个动作之间都加一点点延时吧, 体验上会好很多"
 *
 * 现状:AI 回合开始前 500ms(runAITurn)+被动应答 500ms(prompt 回调)已有,
 * 但回合内部(出牌循环/技能/阶段切换)零停顿瞬时爆发,且 game:state 全量
 * 广播憋到回合结束——AI 连出三张牌玩家全程看不到 hp/手牌数变化。
 *
 * 交付:OfflineAIPlayer 注入 pacing(actionMs/phaseMs)+onAction 钩子
 * (OfflineGameMode 传 broadcastGameState,动作落定即广播)。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '@sanguosha/engine';
import type { PlayerConfig } from '@sanguosha/engine';
import { OfflineAIPlayer } from './game/OfflineAIPlayer.js';

function makeTwoPlayerGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'ai_1', name: 'AI 1', heroId: 'caocao', faction: 'wei' },
    { id: 'ai_2', name: 'AI 2', heroId: 'liubei', faction: 'shu' },
  ];
  return new Game({ players, mode: '1v1' });
}

describe('AI 行动节奏——operator UX 反馈(2026-09-02 红先绿后)', () => {
  it('每个动作落定后触发 onAction 钩子,动作间真实拉开 pacing 间隔', async () => {
    const game = makeTwoPlayerGame();
    await game.start();
    const ai = game.getCurrentPlayer();
    expect(ai.id).toBe('ai_1');

    // 两张无中生有必可出(无目标交互),铺底动作数 ≥ 2;实抽补牌可能更多
    ai.hand = [
      { id: 'wz1', name: '无中生有', suit: 'heart', number: 7, type: 'trick' },
      { id: 'wz2', name: '无中生有', suit: 'heart', number: 8, type: 'trick' },
    ];

    const actions: string[] = [];
    const gaps: number[] = [];
    let lastAt = Date.now();
    const player = new OfflineAIPlayer('ai_1', game, {
      actionMs: 30,
      phaseMs: 30,
      onAction: (info) => {
        expect(info.playerId).toBe('ai_1');
        const now = Date.now();
        gaps.push(now - lastAt);
        lastAt = now;
        actions.push(info.action);
      },
    });

    const t0 = Date.now();
    await player.takeTurn();
    const elapsed = Date.now() - t0;

    // 动作数 ≥ 2(两张无中生有),每动作都有钩子
    expect(actions.length).toBeGreaterThanOrEqual(2);
    expect(actions.every((a) => a === 'playCard' || a === 'useSkill')).toBe(true);
    // 动作间真实等待:相邻动作间隔(首个动作前无 pause,不参与)最小值 ≥ actionMs
    // (容忍 1ms 调度误差)
    const minGap = Math.min(...gaps.slice(1));
    expect(minGap).toBeGreaterThanOrEqual(29);
    // 总时长覆盖动作间隔+阶段间隔(出牌→弃牌切换)
    expect(elapsed).toBeGreaterThanOrEqual(29 * (actions.length - 1) + 29);
  });

  it('pacing 缺省即生效(actionMs/phaseMs 有非零默认),onAction 可缺省', async () => {
    const game = makeTwoPlayerGame();
    await game.start();
    const ai = game.getCurrentPlayer();
    ai.hand = [
      { id: 'wz1', name: '无中生有', suit: 'heart', number: 7, type: 'trick' },
    ];

    // 不传 options:构造不炸,默认节奏存在(常量断言+行为侧由用例1覆盖)
    const player = new OfflineAIPlayer('ai_1', game);
    expect(player.getDefaultPacing().actionMs).toBeGreaterThan(0);
    expect(player.getDefaultPacing().phaseMs).toBeGreaterThan(0);
    // 单动作回合完整跑通(默认 pacing 下总时长 ≤ 10s 量级,不拖测试)。
    // 阈值 3000→10000(flake 第 6 次观测,2026-09-03 抓到用例名):本断言是
    // 墙钟敏感断言,紧接 engine 全量套件后的连跑资源竞争下实测 3804ms 贴边爆
    // (重跑即绿,签名与 BACKLOG 连跑竞争家族一致)。放宽到 10s 保留量级断言
    // 语义——防"注入延时误入缺省路径"的成倍放大回归仍会被此红线拦截。
    const t0 = Date.now();
    await player.takeTurn();
    expect(Date.now() - t0).toBeLessThan(10000);
  });
});
