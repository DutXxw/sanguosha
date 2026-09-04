import { describe, it, expect } from 'vitest';
import { GameRoom } from './GameRoom.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { STANDARD_HEROES } from '@sanguosha/engine';

/**
 * F007 批2:1v1 三武将轮换制 server 接线单测。
 * 面:编队池下发 / selectLineup 校验 / 老客户端 selectHero 合成降级 / 保密投影 /
 * offline 编队挂载与投影 / offline 老路径降级。
 * 轮换核引擎语义(engine 侧)见 packages/engine/test/f007-rotation.test.ts。
 */

const POOL = STANDARD_HEROES.map((h) => h.id);

function captureRoom(mode: '1v1' | 'identity-5') {
  const toPlayer: { socketId: string; event: string; data: Record<string, unknown> }[] = [];
  const toRoom: { event: string; data: Record<string, unknown> }[] = [];
  const room = new GameRoom(
    'room_f007',
    { mode },
    (socketId, event, data) => toPlayer.push({ socketId, event, data: data as Record<string, unknown> }),
    (event, data) => toRoom.push({ event, data: data as Record<string, unknown> }),
  );
  return { room, toPlayer, toRoom };
}

function eventsOf(log: { event: string; data: Record<string, unknown> }[], event: string) {
  return log.filter((e) => e.event === event).map((e) => e.data);
}

describe('F007 批2:GameRoom 1v1 编队接线', () => {
  it('1v1 房 heroChoices=全量池(选将窗从 roster 有序取3);identity 系维持 3 随机候选', () => {
    const v1 = captureRoom('1v1');
    v1.room.addPlayer('s1', 'A');
    const v1Choices = v1.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect((v1Choices.data.heroChoices as string[]).length).toBeGreaterThanOrEqual(POOL.length);

    const id5 = captureRoom('identity-5');
    id5.room.addPlayer('s1', 'A');
    const id5Choices = id5.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect(id5Choices.data.heroChoices as string[]).toHaveLength(3);
  });

  it('selectLineup 正路:有序编队落账,首发将亮面,广播不泄 lineup 明细', () => {
    const { room, toRoom } = captureRoom('1v1');
    room.addPlayer('s1', 'A');
    const lineup = [POOL[0], POOL[1], POOL[2]];
    expect(room.selectLineup('s1', lineup)).toBe(true);

    const players = (room as unknown as { players: { lineup?: string[]; heroId: string }[] }).players;
    expect(players[0].lineup).toEqual(lineup);
    expect(players[0].heroId).toBe(POOL[0]);

    const selected = eventsOf(toRoom, 'room:heroSelected');
    expect(selected).toHaveLength(1);
    expect(selected[0].heroId).toBe(POOL[0]);
    expect(selected[0].lineupSize).toBe(3);
    expect('lineup' in selected[0]).toBe(false); // 官方二-4:广播面不下发编队明细
  });

  it('selectLineup 校验:数量/重复/未知将/非1v1房 全拒且零副作用', () => {
    const { room } = captureRoom('1v1');
    room.addPlayer('s1', 'A');
    expect(room.selectLineup('s1', [POOL[0], POOL[1]])).toBe(false); // 数量
    expect(room.selectLineup('s1', [POOL[0], POOL[0], POOL[1]])).toBe(false); // 重复
    expect(room.selectLineup('s1', [POOL[0], POOL[1], 'no_such_hero'])).toBe(false); // 未知
    expect(room.selectLineup('s1', 'liubei')).toBe(false); // 形状
    const players = (room as unknown as { players: { lineup?: string[]; heroId: string }[] }).players;
    expect(players[0].lineup).toBeUndefined();
    expect(players[0].heroId).toBe('');

    const id5 = captureRoom('identity-5');
    id5.room.addPlayer('s1', 'A');
    expect(id5.room.selectLineup('s1', [POOL[0], POOL[1], POOL[2]])).toBe(false); // 非1v1
  });

  it('老客户端降级:1v1 selectHero 单选 → 服务端合成 3 将编队(所选将首发)', () => {
    const { room } = captureRoom('1v1');
    room.addPlayer('s1', 'A');
    room.selectHero('s1', POOL[0]);
    const players = (room as unknown as { players: { lineup?: string[]; heroId: string }[] }).players;
    expect(players[0].lineup).toHaveLength(3);
    expect(players[0].lineup![0]).toBe(POOL[0]);
    expect(new Set(players[0].lineup).size).toBe(3); // 互异
    expect(players[0].heroId).toBe(POOL[0]);
  });

  it('保密投影:开局广播本人可见自身编队,对手视图 lineup 剥离', async () => {
    const { room, toPlayer } = captureRoom('1v1');
    room.addPlayer('s1', 'A');
    room.addPlayer('s2', 'B');
    const l1 = [POOL[0], POOL[1], POOL[2]];
    const l2 = [POOL[3], POOL[4], POOL[5]];
    room.selectLineup('s1', l1);
    room.selectLineup('s2', l2);
    room.setReady('s1', true);
    room.setReady('s2', true);

    await new Promise((resolve) => setTimeout(resolve, 50)); // start 装配+广播

    const states = eventsOf(toPlayer, 'game:state');
    expect(states.length).toBeGreaterThanOrEqual(2);
    // 按接收方拆:toPlayer 记录 socketId——s1 的视图里 player_0(自己)带 lineup,player_1 剥离
    const s1States = toPlayer.filter((e) => e.socketId === 's1' && e.event === 'game:state');
    expect(s1States.length).toBeGreaterThan(0);
    const last1 = s1States[s1States.length - 1].data.players as { id: string; lineup?: string[] }[];
    expect(last1.find((p) => p.id === 'player_0')!.lineup).toEqual(l1);
    expect(last1.find((p) => p.id === 'player_1')!.lineup).toBeUndefined();

    const s2States = toPlayer.filter((e) => e.socketId === 's2' && e.event === 'game:state');
    expect(s2States.length).toBeGreaterThan(0);
    const last2 = s2States[s2States.length - 1].data.players as { id: string; lineup?: string[] }[];
    expect(last2.find((p) => p.id === 'player_1')!.lineup).toEqual(l2);
    expect(last2.find((p) => p.id === 'player_0')!.lineup).toBeUndefined();
  });
});

describe('F007 批2:OfflineGameMode 1v1 编队接线', () => {
  it('humanLineup 正路挂载+AI 编队占位(异于人类编队);投影面 AI 编队剥离', async () => {
    const lineup = [POOL[0], POOL[1], POOL[2]];
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: POOL[0],
      humanLineup: lineup,
      emitToHuman: () => {},
      mode: '1v1',
    });
    mode.start();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const game = mode.getGame();
    expect(game.getStatus()).toBe('running');
    expect(game.getPlayer('human_1')!.lineup).toEqual(lineup);
    const ai = game.getPlayer('ai_1')!;
    expect(ai.lineup).toHaveLength(3);
    expect(ai.lineup!.some((id) => lineup.includes(id))).toBe(false); // AI 编队不与人类重叠

    const state = mode.getHumanState() as { players: { id: string; lineup?: string[] }[] };
    expect(state.players.find((p) => p.id === 'human_1')!.lineup).toEqual(lineup);
    expect(state.players.find((p) => p.id === 'ai_1')!.lineup).toBeUndefined();
  });

  it('老路径降级:无 humanLineup → 合成编队(所选将首发),1v1 轮换即激活(先手-1在案)', async () => {
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: POOL[0],
      emitToHuman: () => {},
      mode: '1v1',
    });
    mode.start();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const game = mode.getGame();
    expect(game.getStatus()).toBe('running');
    const human = game.getPlayer('human_1')!;
    expect(human.lineup).toHaveLength(3);
    expect(human.lineup![0]).toBe(POOL[0]);
    // 先手-1(官方三-2)=轮换激活的接线实证:开局4张+首回合摸1=5
    expect(human.hand.length).toBe(5);
  });
});
