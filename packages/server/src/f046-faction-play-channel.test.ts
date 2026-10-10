/**
 * F046 批1:势力代出交互链——手动通道三通道钉(server 层)
 * spec: docs/features/F046-jijiang-hujia-faction-play.md 修单①(F044 OQ-③ manual 轴兑现)
 *
 * 通道职责面(F044 家风:判据落通道层):F044 门判据扩 `active ∪ manual ∪ zhu∧actor='others'`
 * + factionPlay 交互技分诊→Game 级窗链编排(resolve 语义不匹配)。本文件钉:
 *   - AC-8① 端到端:无杀 play 相位 useSkill{jijiang,targetIds} → 受理(扩展判据放行)
 *     → 异步 actionResult success:true → 虚拟杀落原选目标(离线通道 OfflineGameMode;
 *     在线 GameRoom 主通道由本文件「在线轴补钉」describe 承接——批1 终审突变发现
 *     全量绿≠守护(F044 收官同款教训):砍 GameRoom 门 manual 轴,离线 3 钉全绿)
 *   - AC-8② 通道等价性:manual 轴外技(zhu 无 actor 的救援/passive 奸雄)play 相位
 *     useSkill 恒拒——判据扩展只加 manual 声明技,存量零放宽(fail-closed 回归)
 * 红先绿后:实现前 useSkill{jijiang} 被 F044 门拒(判据无 manual 轴)=本文件红。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';
import type { Card, Player, Game } from '@sanguosha/engine';
import type { GamePrompt } from '@sanguosha/shared';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 7): Card {
  return { id, name, suit, number, type } as Card;
}

/** 录制+脚本 provider:脚本命中走脚本,否则 'none'(离线通道默认 provider 注入面同款) */
function makeScriptedProvider(script: (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined) {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const scripted = script(prompt, player);
      if (scripted) return { playerId: player.id, ...scripted };
      return { playerId: player.id, type: 'none' as const };
    },
  };
}

/** 离线身份局:human=刘备(主公,无杀),ai_1 改造为蜀活体(代出候选),ai_4=射程内目标 */
function makeOfflineFactionMode() {
  const mode = new OfflineGameMode({
    humanPlayerId: 'human',
    humanName: '刘备玩家',
    humanHeroId: 'liubei',
    emitToHuman: () => {},
  });
  mode.start();
  const game = mode.getGame();
  const human = game.getPlayer('human')!;
  const gySlash = makeCard('gy_slash', '杀', 'basic');
  // 池序离线局无蜀 AI(human 取走刘备后 AI=曹操/孙权/张角/华佗)——测试级 mutation
  // 补蜀活体(引擎测试同款手法):ai_1 关羽化(代出候选)
  const ai1 = game.getPlayer('ai_1')!;
  ai1.heroId = 'guanyu';
  ai1.faction = 'shu';
  ai1.hand = [gySlash];
  human.hand = []; // 无杀——招牌场景
  game.getPhaseMachine().jumpTo('play');
  return { mode, game, human, ai1, gySlash };
}

const drain = async () => new Promise((resolve) => setTimeout(resolve, 0));

describe('F046 批1 手动通道(离线轴):F044 门 manual 轴扩展', () => {
  it('AC-8① 端到端:无杀 play 相位 useSkill{jijiang}→受理+异步 success:true→虚拟杀落原选目标', async () => {
    const { mode, game, ai1, gySlash } = makeOfflineFactionMode();
    const ai4 = game.getPlayer('ai_4')!;
    ai4.hand = [];
    const ai4HpBefore = ai4.hp;
    // 脚本:蜀活体代出窗(title '激将')应答杀(离线默认 AI provider 批1 对该窗拒绝=保守,
    // 端到端成功路径须脚本注入——离线 UI 人类通道同理由)
    game.setResponseProvider(
      makeScriptedProvider((prompt, player) => {
        if (prompt.type === 'respondCard' && prompt.title === '激将' && player.id === 'ai_1') {
          return { type: 'slash', card: gySlash };
        }
        return undefined;
      }) as never,
    );

    // 受理=扩展判据放行(实现前 F044 门拒 zhu 无 actor 技=红相面)
    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'jijiang', targetIds: ['ai_4'] });
    expect(accepted).toBe(true);

    await drain();
    const events = mode.drainEvents() as Array<{ event: string; data: { success?: boolean } }>;
    const result = events.find((e) => e.event === 'game:actionResult');
    expect(result).toBeDefined();
    expect(result!.data.success).toBe(true);
    // 虚拟杀按声明目标结算:ai_4 吃 1 伤,代出者真牌离手,使用计数记刘备名下
    expect(ai4.hp).toBe(ai4HpBefore - 1);
    expect(ai1.hand).toHaveLength(0);
    expect(game.getExtraState('slashUsedThisTurn_human')).toBe(1);
  });

  it('AC-8② 通道等价性:manual 轴外技 play 相位 useSkill 恒拒(zhu 无 actor 救援+passive 奸雄)', () => {
    const { mode } = makeOfflineFactionMode();
    // 救援(zhu,无 actor,未声明 manual)——判据扩展前拒,扩展后仍拒(只加 manual 声明技)
    expect(mode.handleHumanAction({ type: 'useSkill', skillId: 'jiuyuan', targetIds: [] })).toBe(false);
    // 奸雄(passive)——存量 fail-closed 面原样
    expect(mode.handleHumanAction({ type: 'useSkill', skillId: 'jianxiong', targetIds: [] })).toBe(false);
  });

  it('AC-8④ 通道相位轴:非 play 相位 useSkill{jijiang} 拒(canTrigger 相位匹配,F044 轴复用)', async () => {
    const { mode, game } = makeOfflineFactionMode();
    game.getPhaseMachine().jumpTo('draw');
    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'jijiang', targetIds: ['ai_4'] });
    // 受理面(F044 判据放行)但异步激活被引擎相位轴拒——actionResult success:false 如实上报
    expect(accepted).toBe(true);
    await drain();
    const events = mode.drainEvents() as Array<{ event: string; data: { success?: boolean } }>;
    const result = events.find((e) => e.event === 'game:actionResult');
    expect(result!.data.success).toBe(false);
  });
});

/**
 * 在线轴补钉(批1 终审补钉,F044 收官同款教训):GameRoom 在线生产主通道的
 * manual 轴门+factionPlay 分诊此前零钉守护——批1 终审突变抽验(砍 GameRoom 门
 * `def.manual === true`)离线 3 钉全绿,在线门被砍会静默掉在线玩家手动入口。
 * 本 describe 同构锁定:砍门/砍分诊必红。
 */
describe('F046 批1 在线轴补钉:GameRoom 主通道 manual 轴+factionPlay 分诊', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * 在线 identity-5 房:座位0=lord(F008 身份表按座位分配先例)。将池为随机下发
   * (dealHeroChoices Math.random),测试级 mutation 定向(离线轴 ai_1 关羽化同款
   * 手法)后走 selectHero 正路——faction 由 registry 权威落,不旁路。
   */
  function makeOnlineFactionRoom(lordHero: 'liubei' | 'caocao') {
    vi.useFakeTimers();
    const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
    const room = new GameRoom(
      'room_f046_online',
      { mode: 'identity-5' },
      (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
      () => {},
    );
    for (let i = 1; i <= 5; i++) room.addPlayer(`s${i}`, `P${i}`);
    const players = (
      room as unknown as { players: Array<{ socketId: string; heroChoices: string[] }> }
    ).players;
    const wants: Record<string, string[]> = {
      s1: [lordHero, 'guanyu', 'zhangfei'],
      s2: ['guanyu', 'zhangfei', 'liubei'],
      s3: ['caocao', 'sunquan', 'huatuo'],
      s4: ['sunquan', 'huatuo', 'caocao'],
      s5: ['huatuo', 'caocao', 'sunquan'],
    };
    for (const p of players) p.heroChoices = wants[p.socketId]!;
    for (const [sid, choices] of Object.entries(wants)) room.selectHero(sid, choices[0]!);
    for (let i = 1; i <= 5; i++) room.setReady(`s${i}`, true);
    return { room, toPlayer };
  }

  async function startOnlineGame(room: GameRoom): Promise<Game> {
    await vi.advanceTimersByTimeAsync(100); // 开局调度窗(F044 在线钉先例同款)
    const game = (room as unknown as { game: Game }).game;
    expect(game).not.toBeNull();
    expect(game!.getCurrentPlayer().id).toBe('player_0'); // lord=座位0
    game!.getPhaseMachine().jumpTo('play');
    return game!;
  }

  it('在线正钉:无杀 play 相位 useSkill{jijiang}→受理+异步 success:true→虚拟杀落目标', async () => {
    const { room, toPlayer } = makeOnlineFactionRoom('liubei');
    const game = await startOnlineGame(room);
    toPlayer.length = 0; // 清装配噪音
    const lord = game.getPlayer('player_0')!;
    const gySlash = makeCard('gy_slash_online', '杀', 'basic');
    // 池序在线局无蜀候选(lord 取走刘备后全魏吴群)——测试级 mutation 补蜀活体
    const guanyu = game.getPlayer('player_1')!;
    guanyu.faction = 'shu';
    guanyu.hand = [gySlash];
    lord.hand = []; // 无杀——招牌场景
    const target = game.getPlayer('player_4')!;
    target.hand = [];
    const targetHpBefore = target.hp;
    // 脚本注入同离线轴先例:蜀活体代出窗应答杀(批1 默认 provider 对该窗保守拒绝)
    game.setResponseProvider(
      makeScriptedProvider((prompt, player) => {
        if (prompt.type === 'respondCard' && prompt.title === '激将' && player.id === 'player_1') {
          return { type: 'slash', card: gySlash };
        }
        return undefined;
      }) as never,
    );

    // 受理=GameRoom 门 manual 轴放行(砍门突变此断言必红);分诊=factionPlay
    // 进 Game 级窗链(砍分诊突变走常规 resolve no-op,success 必非 true)
    const accepted = room.handleAction('s1', {
      type: 'useSkill',
      skillId: 'jijiang',
      targetIds: ['player_4'],
    } as never);
    expect(accepted).toBe(true);
    await vi.advanceTimersByTimeAsync(50);

    const result = toPlayer.find((e) => e.socketId === 's1' && e.event === 'game:actionResult');
    expect(result).toBeDefined();
    expect(result!.data.success).toBe(true);
    // 虚拟杀按声明目标结算:目标吃 1 伤,代出者真牌离手,holder 手牌零变化
    expect(target.hp).toBe(targetHpBefore - 1);
    expect(guanyu.hand).toHaveLength(0);
    expect(lord.hand).toHaveLength(0);
  });

  it('在线负钉:manual 轴外技 owner 提交仍拒(passive 奸雄+zhu 护驾勘误④不开 manual)', async () => {
    // lord=曹操:两负钉技的 owner=提交者=当值玩家——拒因唯一落在 manual 门
    // (奸雄=passive 类型拒;护驾=勘误④永不开 manual——批1 哨兵预期「批2 开闸翻红」
    // 按实勘收窄为**永久边界钉**:护驾官方时机轴纯响应,play 相位无闪消费面,手动
    // 入口无官方锚点;响应面资格走 token 感知入口与 manual 解耦,本钉守护 manual
    // 轴不回流,fail-closed 回归面)
    const { room, toPlayer } = makeOnlineFactionRoom('caocao');
    await startOnlineGame(room);
    toPlayer.length = 0;

    expect(room.handleAction('s1', { type: 'useSkill', skillId: 'jianxiong', targetIds: [] } as never)).toBe(false);
    expect(room.handleAction('s1', { type: 'useSkill', skillId: 'hujia', targetIds: [] } as never)).toBe(false);
    await vi.advanceTimersByTimeAsync(50);

    // silent 拒(F044 定案3 同款):零 actionResult 零触发
    expect(toPlayer.some((e) => e.event === 'game:actionResult')).toBe(false);
    expect(toPlayer.some((e) => e.event === 'game:skillTriggered')).toBe(false);
  });
});
