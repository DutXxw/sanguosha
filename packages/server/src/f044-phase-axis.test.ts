import { describe, it, expect, vi } from 'vitest';
import type { Game } from '@sanguosha/engine';
import { STANDARD_HEROES } from '@sanguosha/engine';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { OfflineAIPlayer } from './game/OfflineAIPlayer.js';
import { GameRoom } from './GameRoom.js';

/**
 * F044 手动通道相位轴权威收口——2026-10-07 红先绿后。
 *
 * 立案(F043 spec 终审注记#1 → spec v2 砚砚放行 `000709`):三手动通道 event
 * 构造 `phase:'play'` 硬编码(GameRoom:358/OfflineGameMode:293/OfflineAIPlayer:128),
 * canTrigger(SkillResolver)虽是相位轴语义权威,却被通道谎报 input 骗过——摸牌
 * 相位提交制衡=绕过弃牌代价的服务端权威缺口。
 *
 * 批1 定案:①三通道如实上报 getCurrentPhase()(定案1,权威单源留 engine,零镜像)
 * ②type 门 fail-closed `active ∪ zhu∧actor='others'`(定案2,通道层职责——
 * 英姿/闭月 F-B 修复新开面+咆哮/克己 F-A 存量已活面一类收口,非逐技修)。
 *
 * 红绿账本(实勘 2026-10-07):
 * - 真红:AC-1 制衡双通道(谎报放行=作弊面复现)/AC-2b 咆哮(现状受理+假
 *   success:false actionResult,定案3 应归属门同款 silent false)/AC-4 好施
 *   (现状巧合拦=真实相位上报正向钉+复活面)/AC-5 AI 通道
 * - 绿钉(回归保护):AC-2a 英姿(现状巧合拦,修复新开面由 type 门收口)/
 *   AC-8 双雄(现状巧合拦;修后 type 门过+相位过→resolve F001 空 effect
 *   防御兜住——OQ-④ 砚砚裁定前提「假成功空执行」在现码不成立,防御自
 *   fa637d6 F001 即在位,本钉落为回归保护,实勘注记见 spec OQ-④)
 *
 * 红绿账本(实勘 2026-10-07):真红=AC-1/AC-2b/AC-4/AC-5;绿钉=AC-2a/AC-8。
 */

type Emitted = { event: string; data: unknown };

function makeMode(
  humanHeroId: string,
  lineup: string[],
  customHeroes?: ReturnType<typeof pickCustomHero>[],
) {
  return new OfflineGameMode({
    humanPlayerId: 'human_1',
    humanName: '玩家',
    humanHeroId,
    humanLineup: lineup,
    emitToHuman: () => {},
    mode: 'kof',
    ...(customHeroes && customHeroes.length > 0 ? { customHeroes } : {}),
  });
}

/** AC-8 专用:颜良文丑不在 kof 默认池,走 F003 customHeroes 通道注册 */
function pickCustomHero(heroId: string) {
  const def = STANDARD_HEROES.find((h) => h.id === heroId);
  if (!def) throw new Error(`hero not found: ${heroId}`);
  return def;
}

async function startHumanPlayPhase(mode: OfflineGameMode): Promise<Game> {
  vi.useFakeTimers();
  mode.start();
  await vi.advanceTimersByTimeAsync(100); // 开局装配 → human 出牌阶段
  return (mode as unknown as { game: Game }).game;
}

/**
 * 跳到摸牌相位并排空装配噪音(受控相位驱动,PhaseMachine.jumpTo 公开 API)。
 *
 * 实勘(2026-10-07,首轮红跑发现):jumpTo 触发真实 F036 摸牌装配流——
 * 分诊窗(shuangxiong optionalConfirm)自动确认→判定牌入手(+1)/普通装配
 * 摸 2,异步落在跳相后数十 ms 内。基线快照必须在噪音排空后取,否则 AC-4
 * 出「装配摸 2 凑数」假绿、AC-8 出环境翻红。
 */
async function jumpToDraw(game: Game): Promise<void> {
  game.getPhaseMachine().jumpTo('draw');
  await vi.advanceTimersByTimeAsync(150); // 装配/分诊窗自动流落定
}

function actionResults(events: Emitted[]) {
  return events.filter(
    (e): e is { event: string; data: Record<string, unknown> } => e.event === 'game:actionResult',
  );
}

describe('F044 AC-1 相位拒绝轴:摸牌相位提交制衡(双通道)', () => {
  it('离线轴:摸牌相位 useSkill{zhiheng} → 拒+零状态(RED:现状谎报放行真执行)', async () => {
    const mode = makeMode('sunquan', ['sunquan', 'caocao', 'liubei']);
    const game = await startHumanPlayPhase(mode);
    await jumpToDraw(game);
    mode.drainEvents(); // 清装配/跳相噪音
    const human = game.getPlayer('human_1')!;
    const cardId = human.hand[0].id;

    const accepted = mode.handleHumanAction({
      type: 'useSkill',
      skillId: 'zhiheng',
      cardIds: [cardId],
    } as never);
    await vi.advanceTimersByTimeAsync(50); // resolve 异步链落定

    expect(accepted).toBe(false);
    // 零状态钉:制衡 cost(弃牌)未发生
    expect(human.hand.some((c) => c.id === cardId)).toBe(true);
    // 如实拒绝:无 success:true 的 actionResult(现状=真执行 success:true)
    expect(actionResults(mode.drainEvents()).some((e) => e.data.success === true)).toBe(false);
  });

  it('在线轴同构:GameRoom 摸牌相位提交制衡 → 拒+零状态(RED:现状真执行)', async () => {
    vi.useFakeTimers();
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f044_phase',
      { mode: 'kof' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['sunquan', 'caocao', 'liubei']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    await vi.advanceTimersByTimeAsync(100);
    const game = (room as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('player_0');
    game.getPhaseMachine().jumpTo('draw');
    await vi.advanceTimersByTimeAsync(150); // 装配/分诊窗自动流落定(同 offline 轴)
    toPlayer.length = 0; // 清装配/跳相噪音
    const human = game.getPlayer('player_0')!;
    const cardId = human.hand[0].id;

    const accepted = room.handleAction('s1', {
      type: 'useSkill',
      skillId: 'zhiheng',
      cardIds: [cardId],
    } as never);
    await vi.advanceTimersByTimeAsync(50);

    expect(accepted).toBe(false);
    expect(human.hand.some((c) => c.id === cardId)).toBe(true);
    expect(toPlayer.some((e) => e.event === 'game:actionResult' && e.data.success === true)).toBe(false);
  });
});

describe('F044 AC-2 type 拒绝轴:手动集合 fail-closed', () => {
  it('AC-2a 英姿(locked+draw):摸牌相位手动提交 → 拒+零摸牌(绿钉:F-B 修复新开面收口)', async () => {
    const mode = makeMode('zhouyu', ['zhouyu', 'caocao', 'sunquan']);
    const game = await startHumanPlayPhase(mode);
    await jumpToDraw(game);
    mode.drainEvents();
    const human = game.getPlayer('human_1')!;
    const before = human.hand.length;

    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'yingzi' } as never);
    await vi.advanceTimersByTimeAsync(50);

    expect(accepted).toBe(false);
    expect(human.hand.length).toBe(before); // 零摸牌(知悉2:零状态断言形态)
    const results = actionResults(mode.drainEvents());
    expect(results.some((e) => e.data.success === true)).toBe(false);
  });

  it('AC-2b 咆哮(locked+play,F-A 存量已活面):出牌相位手动提交 → silent 拒(RED:现状受理+假 success:false)', async () => {
    const mode = makeMode('zhangfei', ['zhangfei', 'caocao', 'sunquan']);
    const game = await startHumanPlayPhase(mode);
    mode.drainEvents();
    const human = game.getPlayer('human_1')!;
    const before = human.hand.length;

    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'paoxiao' } as never);
    await vi.advanceTimersByTimeAsync(50);

    // 定案3:type 拒=归属门同款 silent false——受理面(return true)+假 success:false
    // actionResult 都是现状缺陷(锁定技语义外通道,空 effect resolve 假上报)
    expect(accepted).toBe(false);
    expect(human.hand.length).toBe(before);
    expect(actionResults(mode.drainEvents()).length).toBe(0);
  });

  it('AC-2 在线轴同构绿钉(砚砚批1 终审突变发现收官补钉):GameRoom locked 技提交 → silent 拒+零事件零状态', async () => {
    // 突变反向发现(砚砚 000724):砍 GameRoom type 门 → 既有钉族全绿——
    // AC-2a/2b 双钉都在 OfflineGameMode 通道,在线生产主通道的 type 门零钉
    // 守护。本钉=同构锁定:砍在线门必红。
    vi.useFakeTimers();
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f044_typegate',
      { mode: 'kof' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      () => {},
    );
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['zhangfei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhaoyun', 'liubei']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    await vi.advanceTimersByTimeAsync(100);
    const game = (room as unknown as { game: Game }).game;
    expect(game.getCurrentPlayer().id).toBe('player_0');
    toPlayer.length = 0; // 清装配噪音
    const human = game.getPlayer('player_0')!;
    const before = human.hand.length;

    const accepted = room.handleAction('s1', { type: 'useSkill', skillId: 'paoxiao' } as never);
    await vi.advanceTimersByTimeAsync(50);

    expect(accepted).toBe(false);
    expect(human.hand.length).toBe(before);
    expect(toPlayer.some((e) => e.event === 'game:actionResult')).toBe(false); // silent
    expect(toPlayer.some((e) => e.event === 'game:skillTriggered')).toBe(false); // 零触发
  });
});

describe('F044 AC-4 真实相位上报钉:好施复活面(正向)', () => {
  it('摸牌相位 useSkill{haoshi}(active+draw) → 受理+真执行+2(RED:现状巧合拦)', async () => {
    const mode = makeMode('lusu', ['lusu', 'caocao', 'sunquan']);
    const game = await startHumanPlayPhase(mode);
    await jumpToDraw(game);
    mode.drainEvents();
    const human = game.getPlayer('human_1')!;
    const before = human.hand.length;

    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'haoshi' } as never);
    await vi.advanceTimersByTimeAsync(50);

    // 真实相位上报的正向钉:draw 技在 draw 相位合法过 canTrigger(现状谎报
    // 'play'≠'draw' 巧合拒)。OQ-⑤ 复活面:手动通道成好施唯一可达路径。
    expect(accepted).toBe(true);
    expect(human.hand.length).toBe(before + 2);
    expect(actionResults(mode.drainEvents()).some((e) => e.data.success === true)).toBe(true);
  });
});

describe('F044 AC-8 双雄空 effect 面(OQ-④ 实勘注记)', () => {
  it('弃权分诊窗后摸牌相位手动提交 useSkill{shuangxiong} → 零判定零摸牌+无假成功(绿钉:F001 空 effect 防御回归保护)', async () => {
    // 实勘(探针 f044-probe,首轮红跑):颜良文丑开局装配头部即挂双雄
    // optionalConfirm 窗(30s),handleHumanAction:215 窗在位时动作全路由
    // responseProvider——直接提交会被消费成窗的确认应答(判定+1),不走手动
    // 通道。先 declinePrompt 弃权,装配自然落 play,再跳 draw 测纯手动通道。
    const ylw = pickCustomHero('yanliangwenchou');
    const mode = makeMode('yanliangwenchou', ['yanliangwenchou', 'caocao', 'sunquan'], [ylw]);
    vi.useFakeTimers();
    mode.start();
    await vi.advanceTimersByTimeAsync(100); // 装配头部 → 双雄分诊窗 pending
    mode.handleHumanAction({ type: 'declinePrompt' } as never); // 弃权=正常摸牌
    await vi.advanceTimersByTimeAsync(150); // 装配恢复:摸 2 → play
    const game = (mode as unknown as { game: Game }).game;
    await jumpToDraw(game);
    mode.drainEvents();
    const human = game.getPlayer('human_1')!;
    const before = human.hand.length;

    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'shuangxiong' } as never);
    await vi.advanceTimersByTimeAsync(50);

    // 修后路径:type 门过(active)+真实相位过(draw=draw)→ resolve →
    // effect:[](空)→ F001 既有防御 executed:false(砚砚 OQ-④ 担心的
    // 「假成功空执行」不成立)。钉=回归保护:窗弃权后手动重提交永不假成功。
    expect(human.hand.length).toBe(before);
    const results = actionResults(mode.drainEvents());
    expect(results.some((e) => e.data.success === true)).toBe(false);
    expect(accepted === false || results.length > 0).toBe(true); // 两条拒绝 UX 面其一
  });
});

describe('F044 AC-5 AI 通道兜底钉:非 play 相位提案跳过', () => {
  it('AI 决策注入摸牌相位 useSkill 提案 → 拒+跳过循环不挂死+零状态(RED:现状真执行)', async () => {
    const mode = makeMode('sunquan', ['sunquan', 'caocao', 'liubei']);
    const game = await startHumanPlayPhase(mode);
    await jumpToDraw(game);
    mode.drainEvents();
    const human = game.getPlayer('human_1')!;
    const cardId = human.hand[0].id;

    // 决策层预过滤假设被绕过的兜底面:直接注入 useSkill 提案(通道门是
    // 服务端权威最后防线,决策层漂移不得放大为状态变更)
    const ai = new OfflineAIPlayer('human_1', game, { actionMs: 0, phaseMs: 0 });
    const stubAction = { type: 'useSkill', skillId: 'zhiheng', cardIds: [cardId] };
    (ai as unknown as { engine: { decidePlayPhase: () => unknown } }).engine = {
      decidePlayPhase: () => stubAction,
    };

    // 不挂死钉:循环在 20 轮上限收口,playPhase 必须返回
    await (ai as unknown as { playPhase(): Promise<void> }).playPhase();

    expect(human.hand.some((c) => c.id === cardId)).toBe(true); // cost 零执行
    expect(game.getPhaseMachine().getCurrentPhase()).toBe('draw'); // 相位不被误终
  });
});
