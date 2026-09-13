import { describe, it, expect } from 'vitest';
import { GameRoom } from './GameRoom.js';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import { pickAILineup, AI_LINEUP_VALUES } from './game/lineup.js';
import { STANDARD_HEROES } from '@sanguosha/engine';

/**
 * F007 批2:三武将轮换制 server 接线单测。
 * F008 起轮换行为面 mode='kof'(原挂 '1v1',spec: docs/features/F008-mode-split-kof.md §二),
 * 本文件轮换面测试随之迁移;'1v1' 回归单武将单选(矩阵守卫见 f008-mode-split.test.ts)。
 * 面:编队池下发 / selectLineup 校验 / 老客户端 selectHero 合成降级 / 保密投影 /
 * offline 编队挂载与投影 / offline 老路径降级。
 * 批3 增面:AI 编队价值表策略(占位升级)/ selectHero 防覆盖(review 批2 观察①)。
 * 轮换核引擎语义(engine 侧)见 packages/engine/test/f007-rotation.test.ts;
 * 出牌阶段驱动层消费见 f007-turn-termination.test.ts。
 */

const POOL = STANDARD_HEROES.map((h) => h.id);

function captureRoom(mode: 'kof' | '1v1' | 'identity-5') {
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

describe('F007 批2:GameRoom KOF 编队接线(F008 起 mode=kof)', () => {
  it('KOF 房 heroChoices=全量池(选将窗从 roster 有序取3);identity 系维持 3 随机候选', () => {
    const kof = captureRoom('kof');
    kof.room.addPlayer('s1', 'A');
    const kofChoices = kof.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect((kofChoices.data.heroChoices as string[]).length).toBeGreaterThanOrEqual(POOL.length);

    const id5 = captureRoom('identity-5');
    id5.room.addPlayer('s1', 'A');
    const id5Choices = id5.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect(id5Choices.data.heroChoices as string[]).toHaveLength(3);
  });

  it('heroChoices 载荷带 mode(批4 client 选将 UI 分流判定:KOF=有序编队选,身份系=单选)——加性扩展,P4 单一真相源', () => {
    // 客户端不可靠 heroChoices.length>3 推断(mode 语义由 server 单源下发,P4)
    const kof = captureRoom('kof');
    kof.room.addPlayer('s1', 'A');
    const kofChoices = kof.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect(kofChoices.data.mode).toBe('kof'); // RED:批3 前载荷无 mode

    const id5 = captureRoom('identity-5');
    id5.room.addPlayer('s1', 'A');
    const id5Choices = id5.toPlayer.find((e) => e.event === 'room:heroChoices')!;
    expect(id5Choices.data.mode).toBe('identity-5');
  });

  it('selectLineup 正路:有序编队落账,首发将亮面,广播不泄 lineup 明细', () => {
    const { room, toRoom } = captureRoom('kof');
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

  it('selectLineup 校验:数量/重复/未知将/非KOF房 全拒且零副作用', () => {
    const { room } = captureRoom('kof');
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
    expect(id5.room.selectLineup('s1', [POOL[0], POOL[1], POOL[2]])).toBe(false); // 非KOF房
  });

  it('老客户端降级:KOF selectHero 单选 → 服务端合成 3 将编队(所选将首发)', () => {
    const { room } = captureRoom('kof');
    room.addPlayer('s1', 'A');
    room.selectHero('s1', POOL[0]);
    const players = (room as unknown as { players: { lineup?: string[]; heroId: string }[] }).players;
    expect(players[0].lineup).toHaveLength(3);
    expect(players[0].lineup![0]).toBe(POOL[0]);
    expect(new Set(players[0].lineup).size).toBe(3); // 互异
    expect(players[0].heroId).toBe(POOL[0]);
  });

  it('保密投影:开局广播本人可见自身编队,对手视图 lineup 剥离', async () => {
    const { room, toPlayer } = captureRoom('kof');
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

describe('F007 批2:OfflineGameMode kof 编队接线(F008 批2:轮换行为面随 mode 语义重整迁 kof)', () => {
  it('humanLineup 正路挂载+AI 编队占位(异于人类编队);投影面 AI 编队剥离', async () => {
    const lineup = [POOL[0], POOL[1], POOL[2]];
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: POOL[0],
      humanLineup: lineup,
      emitToHuman: () => {},
      mode: 'kof', // F008 批2:编队/轮换行为面归 'kof'(原 1v1 轮换制)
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

  it('老路径降级:无 humanLineup → 合成编队(所选将首发),kof 轮换即激活(先手-1在案)', async () => {
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: POOL[0],
      emitToHuman: () => {},
      mode: 'kof', // F008 批2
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

describe('F007 批3:AI 编队价值表策略(spec §二批内定——占位升级为价值 top-3)', () => {
  it('剩余池价值 top-3:价值降序出场,同分按池序稳定排序(确定性可测)', () => {
    // 人类取走价值最高三将(吕布8/张飞7/夏侯惇7)→ AI 拿次档:
    // 7 分组(孙权/吕蒙/颜良文丑,同分按池序 sunquan→lvmeng→yanliangwenchou)→ 前 3
    // (F021:吕蒙 7 分入组,挤掉 6 分组的 guanyu;F036 批4b:颜良文丑 7 分入组,
    // 挤掉 6 分组池序首 caocao——同一转正先例)
    const lineup = pickAILineup(POOL, ['lvbu', 'zhangfei', 'xiahoudun']);
    expect(lineup).toEqual(['sunquan', 'lvmeng', 'yanliangwenchou']);
  });

  it('排除面:人类编队将不入选;池不足 3 时按余量取(防御式)', () => {
    const lineup = pickAILineup(POOL, [POOL[0], POOL[1], POOL[2]]);
    expect(lineup).toHaveLength(3);
    expect(lineup.some((id) => [POOL[0], POOL[1], POOL[2]].includes(id))).toBe(false);
    const tiny = pickAILineup([POOL[0], POOL[1]], []);
    expect(tiny).toEqual([POOL[1], POOL[0]]); // 池不足 3 按余量取,价值降序仍保持(caocao 6 > liubei 4)
  });

  it('完整性护栏:标准将(21)漏定义价值即红(AI_WEAPON_VALUES 同范式)', () => {
    for (const hero of STANDARD_HEROES) {
      expect(AI_LINEUP_VALUES[hero.id]).toBeDefined();
    }
  });

  it('自定义武将保守兜底 DEFAULT_AI_HERO_VALUE(用户定义不可静态枚举,不入护栏)', () => {
    const lineup = pickAILineup(['my_custom', 'liubei', 'diaochan', 'lusu'], []);
    expect(lineup).toEqual(['my_custom', 'liubei', 'lusu']); // 兜底 4 分与 liubei 同分按池序
  });

  it('OfflineGameMode 接线:AI 编队=pickAILineup(剩余池)——人类取最高档时 AI 拿次档', async () => {
    const humanLineup = ['lvbu', 'zhangfei', 'xiahoudun'];
    const mode = new OfflineGameMode({
      humanPlayerId: 'human_1',
      humanName: '玩家',
      humanHeroId: 'lvbu',
      humanLineup,
      emitToHuman: () => {},
      mode: 'kof', // F008 批2
    });
    mode.start();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const ai = mode.getGame().getPlayer('ai_1')!;
    expect(ai.lineup).toEqual(['sunquan', 'lvmeng', 'yanliangwenchou']); // F021 吕蒙 7 分挤掉 6 分组 guanyu;F036 批4b 颜良文丑 7 分挤掉 6 分组池序首 caocao
    expect(ai.lineup!.some((id) => humanLineup.includes(id))).toBe(false);
  });
});

describe('F007 批3:selectHero 防覆盖(review 批2 观察①收口)', () => {
  it('selectLineup 正路后误发 selectHero:编队与首发将均不被覆盖/合成', () => {
    const { room, toRoom } = captureRoom('kof');
    room.addPlayer('s1', 'A');
    const lineup = [POOL[0], POOL[1], POOL[2]];
    room.selectLineup('s1', lineup);
    const broadcastsBefore = eventsOf(toRoom, 'room:heroSelected').length;

    room.selectHero('s1', POOL[5]); // 老路径迟到/误触

    const players = (room as unknown as { players: { lineup?: string[]; heroId: string }[] }).players;
    expect(players[0].lineup).toEqual(lineup); // RED:被 synth 随机补将覆盖
    expect(players[0].heroId).toBe(POOL[0]); // RED:被改写为 POOL[5]
    expect(eventsOf(toRoom, 'room:heroSelected').length).toBe(broadcastsBefore); // 无扰动
  });

  it('非 1v1 房 selectHero 行为零改动(lineup 恒不存在)', () => {
    const { room } = captureRoom('identity-5');
    room.addPlayer('s1', 'A');
    room.selectHero('s1', (room as unknown as { players: { heroChoices: string[] }[] }).players[0].heroChoices[0]);
    const players = (room as unknown as { players: { heroId: string; lineup?: string[] }[] }).players;
    expect(players[0].heroId).not.toBe('');
    expect(players[0].lineup).toBeUndefined();
  });
});
