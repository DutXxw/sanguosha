import { describe, it, expect } from 'vitest';
import { Game, AutoResponseProvider } from '@sanguosha/engine';
import type { Card, PlayerConfig } from '@sanguosha/engine';
import { OfflineAIPlayer } from './game/OfflineAIPlayer.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { GameRoom } from './GameRoom.js';

/**
 * F007 批3:出牌阶段回合终止的驱动层消费(官方三-4 后半)。
 * 批 1 引擎把信号置位/判定环消费/防泄漏做完,出牌阶段面按设计留给驱动层
 * (engine Game.ts L74 注释:server GameRoom / offline 驱动)——本批补齐三条真实链路:
 * ① OfflineAIPlayer:AI 决斗反噬/刚烈自炸 → 换将后回合终止,新将不吃本回合剩余阶段
 * ② OfflineGameMode 人类轴:人类自炸 → 服务端驱动终止(不依赖客户端"过")
 * ③ GameRoom 在线轴:与 offline 双通道同构(家规)
 * 附带防线:信号待消费期间迟到动作拒绝 + 终止后非当前行动者 pass 防跨回合相位泄漏。
 */

const POOL = ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo', 'guanyu'];

function makeCard(
  id: string,
  name: string,
  type: 'basic' | 'trick' | 'equip',
  subType?: string,
  suit: 'spade' | 'heart' | 'club' | 'diamond' = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType } as any;
}

function pileOf(game: Game): { putBack(card: Card, onTop: boolean): void } {
  return (game as unknown as { cardPile: { putBack(card: Card, onTop: boolean): void } }).cardPile;
}

async function until(cond: () => boolean, ms = 2000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return cond();
}

function captureRoom() {
  const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
  const room = new GameRoom(
    'room_f007_t3',
    { mode: 'kof' }, // F008:编队/轮换行为面归 'kof'(原 1v1 轮换制)

    (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
    () => {},
  );
  return { room, toPlayer };
}

describe('F007 批3 ①:OfflineAIPlayer 决斗反噬自炸(真流)', () => {
  it('AI 出牌阶段自炸换将 → 回合终止直接进对方回合,新将不吃本回合弃牌阶段', async () => {
    // 替补 zhangjiao(maxHp=3)摸 4 张 → hand(4) > hp(3):若无回合终止,弃牌阶段
    // 必弃 1 张——hand.length===4 钉死「新将不吃本回合剩余阶段」官方三-4 后半
    const players: PlayerConfig[] = [
      { id: 'p0', name: '人类', heroId: 'liubei', faction: 'shu', lineup: ['liubei', 'caocao', 'sunquan'] },
      { id: 'p1', name: 'AI', heroId: 'zhaoyun', faction: 'wei', lineup: ['zhaoyun', 'zhangjiao', 'huatuo'] },
    ];
    const game = new Game({ players, mode: 'kof' }); // F008:轮换核随行为面迁 'kof'
    game.setResponseProvider(new AutoResponseProvider());
    game.start();

    // 推进到 AI 回合(p0 先手:出牌→弃牌→移交)
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getCurrentPlayer().id).toBe('p1');

    // 自炸局:p1 hp=1 手握唯一决斗(决斗目标先应答);p0 手里恰一张杀应答,
    // p1 无杀可还 → 反噬 1 伤致死 → 换将(zhangjiao)+ 信号置位
    const p1 = game.getPlayer('p1')!;
    const p0 = game.getPlayer('p0')!;
    p1.hp = 1;
    p1.hand = [makeCard('duel-1', '决斗', 'trick')];
    p0.hand = [makeCard('slash-1', '杀', 'basic')];
    // 牌堆顶压 4 张桃:zhangjiao 摸 4 张恰为手牌全部(满血不可出,排除继续出牌干扰)
    for (let i = 0; i < 4; i++) {
      pileOf(game).putBack(makeCard(`peach-${i}`, '桃', 'basic', undefined, 'heart', 5), true);
    }

    const ai = new OfflineAIPlayer('p1', game, { actionMs: 0, phaseMs: 0 });
    await ai.takeTurn();

    expect(game.getStatus()).toBe('running');
    expect(game.getCurrentPlayer().id).toBe('p0'); // 回合终止,直接进对方回合
    expect(game.getState().currentPhase).toBe('play');
    expect(p1.heroId).toBe('zhangjiao'); // 换将按 lineup 序自动上场
    expect(p1.lineupIndex).toBe(1);
    expect(p1.hp).toBe(3);
    expect(p1.hand.length).toBe(4); // RED 面:无终止时弃牌阶段必弃至 3
    expect(game.isTurnTerminationPending()).toBe(false); // 信号已被驱动层消费
  });

  it('对方回合阵亡(人类击杀 AI 将)→ AI 换将回合续,不触发终止信号', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '人类', heroId: 'liubei', faction: 'shu', lineup: ['liubei', 'caocao', 'sunquan'] },
      { id: 'p1', name: 'AI', heroId: 'zhaoyun', faction: 'wei', lineup: ['zhaoyun', 'zhangjiao', 'huatuo'] },
    ];
    const game = new Game({ players, mode: 'kof' }); // F008:轮换核随行为面迁 'kof'
    game.setResponseProvider(new AutoResponseProvider());
    game.start();

    // p0 回合中直接击杀 p1 当前将(engine 批 1 已证换将面;此处钉 AI 驱动层不误消费)
    game.killPlayer('p1', 'p0');
    expect(game.getCurrentPlayer().id).toBe('p0'); // 三-4 前半:对方回合继续
    expect(game.isTurnTerminationPending()).toBe(false);
    expect(game.getPlayer('p1')!.heroId).toBe('zhangjiao');

    // AI 下一回合正常驱动(换将后按序续战)
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getCurrentPlayer().id).toBe('p1');
    const ai = new OfflineAIPlayer('p1', game, { actionMs: 0, phaseMs: 0 });
    await ai.takeTurn();
    expect(game.getCurrentPlayer().id).toBe('p0'); // AI 回合正常完整走完
    expect(game.getStatus()).toBe('running');
  });
});

describe('F007 批3 ②:OfflineGameMode 人类自炸(offline 驱动层)', () => {
  function makeMode() {
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'liubei',
      // 替补 zhangjiao(maxHp=3):换将摸 4 张 → hand(4)>hp(3) 弃牌需求=1——
      // 钉死「"过"不得把新将带进弃牌阶段」面(maxHp=4 替补 req=0 自动移交会吞掉违规面)
      humanLineup: ['liubei', 'zhangjiao', 'caocao'],
      emitToHuman: () => {},
      mode: 'kof', // F008 批2:换将/自炸终止行为面归 'kof'(原 1v1 轮换制)
    });
    // 确定性应答桩:替换 game 上的 provider(AutoResponseProvider 同步应答,
    // 杀/闪/桃按手牌自动;OfflineGameMode 内部 SocketResponseProvider 的 hasPending 恒 false)
    mode.getGame().setResponseProvider(new AutoResponseProvider());
    mode.start();
    return mode;
  }

  it('人类出牌阶段自炸(决斗反噬)→ 服务端驱动回合终止,AI 回合自动开启', async () => {
    const mode = makeMode();
    await new Promise((r) => setTimeout(r, 60)); // 开局装配

    const game = mode.getGame();
    expect(game.getCurrentPlayer().id).toBe('human_1'); // 人类先手
    const human = game.getPlayer('human_1')!;
    const ai = game.getPlayer('ai_1')!;
    human.hp = 1;
    human.hand = [makeCard('duel-1', '决斗', 'trick')];
    ai.hand = [makeCard('slash-1', '杀', 'basic')]; // AI 应答杀,人类无杀 → 反噬致死

    const accepted = mode.handleHumanAction({
      type: 'playCard',
      cardId: 'duel-1',
      targetIds: ['ai_1'],
    });
    expect(accepted).toBe(true);

    // 换将发生 + 回合终止:当前行动者翻转为 AI(无需人类"过")——服务端驱动
    const flipped = until(() => game.getCurrentPlayer().id === 'ai_1');
    expect(await flipped).toBe(true);
    expect(human.heroId).toBe('zhangjiao');
    expect(game.isTurnTerminationPending()).toBe(false);
  });

  it('信号待消费期间迟到的出牌动作拒绝(零副作用防线)', async () => {
    const mode = makeMode();
    await new Promise((r) => setTimeout(r, 60));

    const game = mode.getGame();
    game.killPlayer('human_1'); // 直接置位(生产路径由动作链置位+消费;此处单测防线)
    expect(game.isTurnTerminationPending()).toBe(true);
    const handBefore = game.getPlayer('human_1')!.hand.length;

    const accepted = mode.handleHumanAction({
      type: 'playCard',
      cardId: 'whatever',
      targetIds: [],
    });
    expect(accepted).toBe(false); // RED:无防线时 true(动作被引擎受理)
    expect(game.getPlayer('human_1')!.hand.length).toBe(handBefore);
  });

  it('信号待消费期间"过"不进弃牌阶段,直接驱动回合终止', async () => {
    const mode = makeMode();
    await new Promise((r) => setTimeout(r, 60));

    const game = mode.getGame();
    game.killPlayer('human_1'); // 换将(caocao,hand=4)+ 信号置位
    expect(game.isTurnTerminationPending()).toBe(true);

    const accepted = mode.handleHumanAction({ type: 'pass' });
    expect(accepted).toBe(true);
    // 新将不吃本回合弃牌阶段(hand 4 保持),回合终止进 AI 回合
    const flipped = until(() => game.getCurrentPlayer().id === 'ai_1');
    expect(await flipped).toBe(true);
    expect(game.getPlayer('human_1')!.hand.length).toBe(4);
    expect(game.isTurnTerminationPending()).toBe(false);
  });

  it('终止后非当前行动者的迟到"过"拒绝(防跨回合相位泄漏)', async () => {
    const mode = makeMode();
    await new Promise((r) => setTimeout(r, 60));

    const game = mode.getGame();
    game.killPlayer('human_1');
    mode.handleHumanAction({ type: 'pass' }); // 消费信号,回合终止
    expect(await until(() => game.getCurrentPlayer().id === 'ai_1')).toBe(true);

    // 相位机已在 AI 回合(play 相位)——人类迟到"过"不得误终 AI 出牌阶段
    const accepted = mode.handleHumanAction({ type: 'pass' });
    expect(accepted).toBe(false); // RED:无防线时 true 且误终 AI 出牌阶段
    expect(game.getCurrentPlayer().id).toBe('ai_1');
    expect(game.getState().currentPhase).toBe('play');
  });
});

describe('F007 批3 ③:GameRoom 在线轴(与 offline 双通道同构)', () => {
  function setupRoom() {
    const { room, toPlayer } = captureRoom();
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    room.selectLineup('s1', ['liubei', 'caocao', 'sunquan']);
    room.selectLineup('s2', ['guanyu', 'zhangfei', 'zhaoyun']);
    room.setReady('s1', true);
    room.setReady('s2', true);
    return { room, toPlayer };
  }

  function getGame(room: GameRoom): Game {
    return (room as unknown as { game: Game }).game;
  }

  it('人类出牌阶段自炸(决斗反噬)→ 服务端驱动回合终止(在线同构)', async () => {
    const { room } = setupRoom();
    await new Promise((r) => setTimeout(r, 60)); // 开局装配
    const game = getGame(room);
    game.setResponseProvider(new AutoResponseProvider());

    expect(game.getCurrentPlayer().id).toBe('player_0'); // lord 座位 0 先手
    const p0 = game.getPlayer('player_0')!;
    const p1 = game.getPlayer('player_1')!;
    p0.hp = 1;
    p0.hand = [makeCard('duel-1', '决斗', 'trick')];
    p1.hand = [makeCard('slash-1', '杀', 'basic')];

    const accepted = room.handleAction('s1', {
      type: 'playCard',
      cardId: 'duel-1',
      targetIds: ['player_1'],
    } as never);
    expect(accepted).toBe(true);

    const flipped = until(() => game.getCurrentPlayer().id === 'player_1');
    expect(await flipped).toBe(true); // RED:无消费时 player_0 卡在出牌阶段
    expect(p0.heroId).toBe('caocao');
    expect(game.isTurnTerminationPending()).toBe(false);
  });

  it('信号待消费期间迟到的出牌动作拒绝(在线同构防线)', async () => {
    const { room } = setupRoom();
    await new Promise((r) => setTimeout(r, 60));
    const game = getGame(room);
    game.killPlayer('player_0');

    const accepted = room.handleAction('s1', {
      type: 'playCard',
      cardId: 'whatever',
      targetIds: [],
    } as never);
    expect(accepted).toBe(false); // RED:无防线时 true
  });
});
