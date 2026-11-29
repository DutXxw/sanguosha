import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Card, Game } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';

/**
 * operator 实测 bug 修复批(2026-11-30 16:35 UTC 上报):「乐不思蜀判定似乎有点问题,
 * 刚刚判了个黑桃,对方还是出牌了」。
 *
 * 根因(调用链亲勘+分段插桩实证):
 * - 引擎面正确:handleDelayedTricks 乐不思蜀 settleSuccess=(c)=>c.suit!=='heart'
 *   → 黑桃命中 skipPlay=true → finishTurnSetup 收口 phaseMachine.jumpTo('discard')
 *   (插桩实证:AI 回合装配后相位已是 discard)。
 * - 断点①(引擎单点):Game.useCard 守卫清单(status==='finished'/存活/在手/canUseCard/
 *   激将拦截)无相位检查——非出牌阶段的主动出牌照常执行。
 * - 断点②(驱动层):OfflineAIPlayer.playPhase 循环顶无相位守卫——skipPlay 命中后
 *   相位已在 discard,decidePlayPhase 照跑生成出牌动作,useCard 照常放行(插桩实证:
 *   discard 相位下 AI 照常出无中生有持续吃堆顶)。
 * - 人类通道不受影响的真因=client UI 相位门是体验面(discard 相位无出牌入口),非
 *   引擎防线——operator 观察到的是「对方」(AI)出牌。在线轴无 AI 主动出牌驱动
 *   (GameRoom 零 takeTurn/decidePlayPhase,在线 AI 仅响应窗兜底 AutoResponseProvider),
 *   缺陷面=离线轴独有;引擎单点守卫连带保护在线人类通道(错相位 emit 的兜底)。
 * - 守卫零合法破坏面:闪/无懈/激将代出走 respondCard 独立通道,濒死桃走 askForPeach
 *   独立轴,useSkill 主动技已有 phase_gate(checkActorAxisGate)覆盖——主动出牌官方
 *   仅出牌阶段。
 *
 * 修法=双防线:①Game.useCard 相位守卫(引擎单点权威,同 status==='finished' 终局守卫
 * 先例:client UI 面板可绕过,引擎不可);②OfflineAIPlayer.playPhase 循环顶相位守卫
 * (驱动层效率:避免 decidePlayPhase 白跑 + useCard 拒绝后 20 轮无效迭代)。
 *
 * 布景稳化(红相调试实录):AI 出牌链会吃堆顶随机牌,可出性随机+动作链时长随机=
 * flake 根源——压顶垫底全用「闪」(canUseCard 恒 false,永不可出)灭掉全部随机源,
 * 修前 AI 出牌面收敛为确定性两钉(压顶无中生有 + 钉手无中生有)。
 */

function makeCard(
  id: string,
  name: string,
  type: 'basic' | 'trick' | 'equip',
  suit: 'spade' | 'heart' | 'club' | 'diamond' = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type } as any;
}

/** F007-turn-termination 同款确定性桩:牌堆顶访问(putBack 压顶,pop 取数组尾=最顶) */
function pileOf(game: Game) {
  return (game as unknown as { cardPile: { putBack(card: Card, onTop: boolean): void } })
    .cardPile;
}

const DODGE_PILE_FILL = 12;

/** judge-visibility 同款布景:kof 双人局,开局装配完成后返回 (mode, game) */
async function setupTwoPlayerRoom(): Promise<{ mode: OfflineGameMode; game: Game }> {
  vi.useFakeTimers();
  const mode = new OfflineGameMode({
    humanPlayerId: 'human_1',
    humanName: '玩家',
    humanHeroId: 'liubei',
    humanLineup: ['liubei', 'caocao', 'sunquan'], // AI=剩余池价值 top-3(prompt-timeout 同款夹具)
    emitToHuman: () => {}, // 覆写为内部 eventQueue,drainEvents 唯一出口
    mode: 'kof',
  });
  mode.start();
  await vi.advanceTimersByTimeAsync(100); // 开局装配(human 先手回合含摸牌,完成后压顶不被 human 吃)
  return { mode, game: mode.getGame() };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('乐不思蜀命中跳过出牌阶段:引擎相位守卫 + AI 驱动层守卫', () => {
  it('主钉:AI 被乐不思蜀命中(判定♠)→ 回合内零 cardUsed(RED:AI 照常出牌)', async () => {
    const { mode, game } = await setupTwoPlayerRoom();
    expect(game.getCurrentPlayer().id).toBe('human_1');

    // 夹具确定性:human 钉 [桃,闪](无无懈 → 判定/锦囊无懈窗零持牌快路径跳过,防
    // fake timers 下人类窗永不落定的装配卡死假红——judge-visibility 坑注释同源)
    const human = game.getPlayer('human_1')!;
    human.hand = [
      makeCard('h_peach', '桃', 'basic', 'heart', 5),
      makeCard('h_dodge', '闪', 'basic', 'club', 7),
    ];
    const ai = game.getPlayer('ai_1')!;
    ai.hand = [makeCard('a_wszy', '无中生有', 'trick', 'diamond', 8)];

    // 给 AI 挂乐不思蜀(♠=非红桃 → 判定命中 → skipPlay)
    ai.judgeCards.push(makeCard('j_le', '乐不思蜀', 'trick', 'spade', 6));

    // 牌堆顶确定性(后压者更顶,pop 取尾):判定抽 ♠杀(命中) → AI 摸 [无中生有,闪]
    // → 修前 AI 出无中生有再摸垫底闪(永不可出,出牌链确定性终止)。
    // 闪垫底灭掉随机源:AI 出牌链吃到的后续摸牌全部不可出,flake 根治(调试实录)
    for (let i = 0; i < DODGE_PILE_FILL; i++) {
      pileOf(game).putBack(makeCard(`fill_dodge_${i}`, '闪', 'basic', 'club', 3 + i), true);
    }
    pileOf(game).putBack(makeCard('draw_a', '闪', 'basic', 'heart', 2), true);
    pileOf(game).putBack(makeCard('draw_b', '无中生有', 'trick', 'heart', 9), true);
    pileOf(game).putBack(makeCard('judge_top', '杀', 'basic', 'spade', 4), true);

    // 人类 play pass → autoEnd discard(req=0) → endDiscardPhase.then(runAITurn)
    expect(mode.handleHumanAction({ type: 'pass' })).toBe(true);
    await vi.advanceTimersByTimeAsync(8000); // runAITurn 500 + 修前 AI 动作链(2 出牌×500)+相位间隔

    // 断言:AI 回合内零出牌。开局装配/人类 pass 零 cardUsed,本计数=纯 AI 回合面
    const events = mode.drainEvents();
    const cardUsedCount = events.filter((e) => e.event === 'cardUsed').length;
    expect(cardUsedCount).toBe(0);
    // 辅助断言:1 钉 + 2 摸 = 3 张,跳过出牌阶段直接弃牌(hp=4>3 零弃)
    expect(ai.hand.length).toBe(3);
  });

  it('引擎单点直钉:非 play 相位 useCard 拒绝,play 相位不受扰(RED:无守卫照常成功)', async () => {
    const { mode, game } = await setupTwoPlayerRoom();
    const human = game.getPlayer('human_1')!;
    human.hand = [makeCard('h_slash1', '杀', 'basic', 'club', 7)];
    // 钉 AI 手牌无闪 → 出杀响应窗零持牌快路径,provider 不挂窗(fake timers 零卡死面)
    game.getPlayer('ai_1')!.hand = [makeCard('a_peach', '桃', 'basic', 'heart', 5)];

    // GREEN 正相:play 相位合法出杀不受守卫误伤(响应窗推进兜底:有窗推窗,无窗即 resolve)
    const okP = game.useCard('human_1', 'h_slash1', ['ai_1']);
    await vi.advanceTimersByTimeAsync(2000);
    const ok = await okP;
    expect(ok.success).toBe(true);

    // 造非 play 相位:jumpTo('draw')(回退式,不触发 discard 相位的 autoEnd 自动推进
    // 链——endPlayPhase/jumpTo('discard') 的 phaseStart(discard) 同步 emit 会触发
    // autoEnd(req=0 自动过)同步启动 endDiscardPhase,断言窗被推走,调试实录两次踩坑)
    (game as unknown as { getPhaseMachine(): { jumpTo(p: string): void } })
      .getPhaseMachine()
      .jumpTo('draw');
    // 第二段用无中生有而非杀:杀有 slashUsedThisTurn 每回合计数面(第一张已置位),
    // 会遮蔽相位守卫的独立性(突变刀实录:砍守卫后杀计数仍拦→假阴性);无中生有
    // canUseCard 恒 true 且零计数/零目标窗,相位守卫=唯一拦截者
    human.hand = [makeCard('h_wszy2', '无中生有', 'trick', 'club', 8)];
    // 守卫在 useCard 同步段(async 体首个 await 前)零 timers 即拒绝,零挂死面
    const rejected = await game.useCard('human_1', 'h_wszy2', []);
    expect(rejected.success).toBe(false);
    // 零部分执行(V2-A 纪律):拒绝路径手牌不动
    expect(human.hand.length).toBe(1);
    void mode;
  });
});
