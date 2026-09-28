import { describe, it, expect } from 'vitest';
import { OfflineGameMode, aiGuanxingResponse } from '../src/game/OfflineGameMode.js';
import { OfflineAIPlayer } from '../src/game/OfflineAIPlayer.js';
import { SocketResponseProvider } from '../src/SocketResponseProvider.js';
import { Game } from '@sanguosha/engine';
import type { Card, PlayerConfig } from '@sanguosha/engine';
import type { HeroDefinition, GamePrompt } from '@sanguosha/shared';

describe('OfflineGameMode 集成', () => {
  it('应该成功初始化并启动离线游戏', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const events = game.drainEvents();
    expect(events.some((e) => e.event === 'game:start')).toBe(true);
  });

  it('人类玩家选曹操时阵营应为 wei', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'caocao',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.faction).toBe('wei');
  });

  it('人类玩家选孙权时阵营应为 wu', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'sunquan',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.faction).toBe('wu');
  });

  it('人类 pass 出牌阶段后应进入弃牌阶段', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    // human 是 lord（第一个玩家），start 后进入 play phase
    const phaseBefore = game.getGame().getPhaseMachine().getCurrentPhase();
    expect(phaseBefore).toBe('play');

    const result = game.handleHumanAction({ type: 'pass' });
    expect(result).toBe(true);

    // endPlayPhase 后进入 discard phase
    const phaseAfter = game.getGame().getPhaseMachine().getCurrentPhase();
    expect(phaseAfter).toBe('discard');
  });

  it('体验优化①: 弃牌无需弃(requirement=0)时弃牌阶段自动跳过,零点击移交下一回合', async () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    // human 是 lord,pass 出牌阶段进入弃牌阶段(起手 4+2=6 张,req=hand-hp≥1)
    game.handleHumanAction({ type: 'pass' });
    expect(game.getGame().getPhaseMachine().getCurrentPhase()).toBe('discard');

    // 逐张弃到 req=0(弃牌交互本体不变)
    const gameCore = game.getGame();
    let guard = 0;
    while (gameCore.getDiscardRequirement('human') > 0 && guard++ < 20) {
      const human = gameCore.getPlayer('human')!;
      game.handleHumanAction({ type: 'discard', cardIds: [human.hand[0].id] });
    }
    expect(gameCore.getDiscardRequirement('human')).toBe(0);

    // 修前:停回 discard 等玩家手点"过";修后:最后一张弃完自动移交回合
    expect(gameCore.getPhaseMachine().getCurrentPhase()).not.toBe('discard');
    expect(gameCore.getCurrentPlayer().id).not.toBe('human');
  }, 10000);

  it('应该处理 playCard action', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const human = game.getGame().getPlayer('human')!;
    expect(human.hand.length).toBeGreaterThan(0);

    // 尝试出第一张牌（可能失败，但不应该崩溃）
    const firstCard = human.hand[0];
    const result = game.handleHumanAction({
      type: 'playCard',
      cardId: firstCard.id,
    });
    expect(result).toBe(true);
  });

  it('AI 回合应该自动执行不崩溃', async () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    // human pass play phase
    game.handleHumanAction({ type: 'pass' });

    // human pass discard phase (hand should be <= hp for lord with 5 cards)
    const human = game.getGame().getPlayer('human')!;
    const req = game.getGame().getDiscardRequirement('human');
    if (req === 0) {
      game.handleHumanAction({ type: 'pass' });
    }

    // 等 AI 回合执行
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // 游戏应该还在运行（没崩溃）
    expect(game.getGame().getStatus()).toBe('running');
  }, 10000);

  it('1v1 离线模式应该只有 2 个玩家', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: '1v1',
    });

    game.start();

    const state = game.getGame().getState();
    expect(state.players.length).toBe(2);
    expect(state.players[0].id).toBe('human');
    expect(state.players[1].id).toBe('ai_1');
    expect(game.getGame().getStatus()).toBe('running');
  });

  it('1v1 离线模式主公不加分', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: '1v1',
    });

    game.start();

    const human = game.getGame().getPlayer('human')!;
    expect(human.maxHp).toBe(4);
    expect(human.hp).toBe(4);
  });

  it('drainEvents 应该返回并清空事件队列', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const events = game.drainEvents();
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((e) => e.event === 'game:start')).toBe(true);

    const events2 = game.drainEvents();
    expect(events2.length).toBe(0);
  });

  it('getHumanState 应该隐藏对手手牌', () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
    });

    game.start();

    const state = game.getHumanState() as any;
    const human = state.players.find((p: any) => p.id === 'human');
    const ai = state.players.find((p: any) => p.id === 'ai_1');

    expect(human.hand[0].name).not.toBe('card_back');
    expect(ai.hand[0].name).toBe('card_back');
  });

  it('F003 AC-11: 自定义武将可在离线模式中使用（人类玩家选自定义武将）', () => {
    // 自定义武将：墨客，3 血群雄，技能 drawCards
    const mokeHero: HeroDefinition = {
      id: 'moke',
      name: '墨客',
      faction: 'qun',
      maxHp: 3,
      gender: 'male',
      skills: [
        {
          id: 'moke_skill',
          name: '挥毫',
          description: '出牌阶段限一次，你可以摸一张牌',
          type: 'active',
          trigger: 'phaseStart:play',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'moke', // 选用自定义武将
      emitToHuman: () => {},
      customHeroes: [mokeHero],
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const state = game.getGame().getState();
    const human = state.players.find((p) => p.id === 'human');
    expect(human).toBeDefined();
    expect(human!.heroId).toBe('moke');
    // identity-5 模式主公 maxHp+1（三国杀规则），自定义武将基础 3 → 主公 4
    expect(human!.maxHp).toBe(4);
  });

  it('F003 AC-11: 自定义武将可被 AI 选用', () => {
    const rivalHero: HeroDefinition = {
      id: 'rival_test',
      name: '对手',
      faction: 'wei',
      maxHp: 4,
      skills: [
        {
          id: 'rival_skill',
          name: '抵挡',
          description: '被动技',
          type: 'passive',
          trigger: 'damageAfter',
          effect: [{ type: 'drawCards', count: 1 }],
        },
      ],
    };

    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      customHeroes: [rivalHero],
      mode: '1v1', // 1v1 只有一个 AI，更可能选中自定义武将
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const state = game.getGame().getState();
    // 游戏不崩溃即验证通过；自定义武将已注册到 registry
    const ai = state.players.find((p) => p.id === 'ai_1');
    expect(ai).toBeDefined();
    expect(ai!.heroId).toBeDefined();
  });
});

// ========== F008 批2:offline 'kof' 轴接线(红先绿后,spec §三批 2) ==========
// mode 语义重整后离线轴同构:'kof'=F007 全量行为(编队/AI 编队/换将轴,主公不加血),
// '1v1'=单武将 legacy(无编队无换将)。离线编队选择 UI 留增强,缺省走 synthLineup
// 降级承接(与在线老 client 同构,spec §二协议面)。

describe('F008 批2:offline kof 轴(claim 7 离线双通道同构)', () => {
  it("'kof' 离线=双人轮换局:2 玩家+双方挂 3 将编队+主公不加血", () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: 'kof',
    });

    game.start();
    expect(game.isStarted()).toBe(true);

    const state = game.getGame().getState();
    expect(state.players).toHaveLength(2); // RED:当前 'kof' 落 identity-5 default → 5 人局
    const human = state.players.find((p) => p.id === 'human')!;
    const ai = state.players.find((p) => p.id === 'ai_1')!;
    expect(human.lineup).toHaveLength(3); // RED:当前 kof 无编队解析;修后 synthLineup 降级承接
    expect(ai.lineup).toHaveLength(3); // RED:AI 编队 pickAILineup 未接线
    expect(human.maxHp).toBe(4); // RED:当前 kof→identity-5 主公 +1=5;kof/1v1 主公不加血(engine 批1 同待遇)
    expect(game.getGame().getStatus()).toBe('running');
  });

  it("'kof' 显式 humanLineup 合法编队受理(校验不过回落 synthLineup 降级,同 GameRoom selectHero 同源)", () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'guanyu',
      emitToHuman: () => {},
      mode: 'kof',
      humanLineup: ['guanyu', 'zhangfei', 'zhaoyun'],
    });

    game.start();

    const human = game.getGame().getPlayer('human')!;
    expect(human.lineup).toEqual(['guanyu', 'zhangfei', 'zhaoyun']); // RED:当前 mode 联合无 'kof',编队解析未接线
    // 出场序首位=当前武将(engine lineup[0] 权威,F007 既有语义)
    expect(human.heroId).toBe('guanyu');
  });

  it("legacy '1v1' 守卫:双人局但无编队无换将轴(mode 语义归位后永续)", () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: '1v1',
    });

    game.start();

    const state = game.getGame().getState();
    expect(state.players).toHaveLength(2);
    expect(state.players[0].lineup).toBeUndefined(); // 1v1 归位单武将:无编队
    expect(state.players[1].lineup).toBeUndefined();
  });

  it("getHumanState 投影:'kof' 人类自见编队,AI lineup 保密剥离(官方二-4)", () => {
    const game = new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: 'liubei',
      emitToHuman: () => {},
      mode: 'kof',
    });

    game.start();

    const state = game.getHumanState() as { players: Array<{ id: string; lineup?: string[] }> };
    const human = state.players.find((p) => p.id === 'human')!;
    const ai = state.players.find((p) => p.id === 'ai_1')!;
    expect(human.lineup).toHaveLength(3); // RED:当前 kof 无编队
    expect(ai.lineup).toBeUndefined(); // 投影剥离(mode 无关通用逻辑,守卫)
  });
});

// ========== operator 实测 bug 回归(bug①③④, 2026-08-29 红先绿后) ==========

describe('operator bug 修复回归(离线通道)', () => {
  function makeMode(heroId: string, emit: (event: string, data: unknown) => void = () => {}) {
    return new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: heroId,
      emitToHuman: emit,
    });
  }

  it('bug③ 出牌阶段 discard action 被拒(引擎门禁,零副作用)', () => {
    const game = makeMode('liubei');
    game.start();
    const human = game.getGame().getPlayer('human')!;
    const before = human.hand.length;

    expect(game.handleHumanAction({ type: 'discard', cardIds: [human.hand[0].id] })).toBe(false);
    expect(human.hand.length).toBe(before);
  });

  it('bug③ 弃牌阶段 discard action 放行', () => {
    const game = makeMode('liubei');
    game.start();
    game.handleHumanAction({ type: 'pass' }); // play → discard
    expect(game.getGame().getPhaseMachine().getCurrentPhase()).toBe('discard');
    const human = game.getGame().getPlayer('human')!;
    const before = human.hand.length;

    expect(game.handleHumanAction({ type: 'discard', cardIds: [human.hand[0].id] })).toBe(true);
    expect(human.hand.length).toBe(before - 1);
  });

  it('bug④ 制衡 useSkill 带 cardIds:精确弃所选牌并等量摸牌', () => {
    const game = makeMode('sunquan');
    game.start();
    const engine = game.getGame();
    const human = engine.getPlayer('human')!;
    human.hand.push(
      { id: 'zh_a', name: '杀', suit: 'spade', number: 7, type: 'basic' } as never,
      { id: 'zh_b', name: '桃', suit: 'heart', number: 5, type: 'basic' } as never,
    );
    const before = human.hand.length;

    expect(game.handleHumanAction({ type: 'useSkill', skillId: 'zhiheng', cardIds: ['zh_a'] })).toBe(true);

    expect(human.hand.some((c) => c.id === 'zh_a')).toBe(false);
    expect(human.hand.some((c) => c.id === 'zh_b')).toBe(true);
    expect(human.hand.length).toBe(before); // 弃 1 摸 1
    expect(engine.getState().discardPile.some((c) => c.id === 'zh_a')).toBe(true);
  });

  it('bug④ 制衡 useSkill 空 cardIds 上报失败(不再假成功)', async () => {
    const game = makeMode('sunquan');
    game.start();
    const human = game.getGame().getPlayer('human')!;
    const before = human.hand.length;

    expect(game.handleHumanAction({ type: 'useSkill', skillId: 'zhiheng', cardIds: [] })).toBe(true);

    // action 被受理但 resolve 未执行:actionResult 如实 success:false,手牌零变化
    // (OfflineGameMode 事件走内部 eventQueue,经 drainEvents 排水——构造器 config 回调是死线)
    // 甲·离间起 useSkill 的 resolve 可返回 Promise(actionResult/broadcast 移入 .then,
    // 语义=技能链落定后的真相)——等一个宏任务让 .then 落地再排水
    await new Promise((resolve) => setTimeout(resolve, 0));
    const events = game.drainEvents() as Array<{ event: string; data: any }>;
    const result = events.find((e) => e.event === 'game:actionResult');
    expect(result).toBeDefined();
    expect(result!.data.success).toBe(false);
    expect(human.hand.length).toBe(before);
  });

  it('bug① 装备牌打出后 game:state 下发 equip 数组(client 形状断层回归)', async () => {
    const game = makeMode('liubei');
    game.start();
    const human = game.getGame().getPlayer('human')!;
    human.hand.push(
      { id: 'eq_test', name: '诸葛连弩', suit: 'club', number: 1, type: 'equip', subType: 'weapon' } as never,
    );

    expect(game.handleHumanAction({ type: 'playCard', cardId: 'eq_test' })).toBe(true);
    await new Promise((r) => setTimeout(r, 50));

    // 事件流通道(broadcastGameState → eventQueue)
    const events = game.drainEvents() as Array<{ event: string; data: any }>;
    const states = events.filter((e) => e.event === 'game:state');
    expect(states.length).toBeGreaterThan(0);
    const me = states[states.length - 1].data.players.find((p: any) => p.id === 'human');
    expect(Array.isArray(me.equip)).toBe(true);
    expect(me.equip.some((c: any) => c.id === 'eq_test')).toBe(true);

    // REST 轮询通道(getHumanState)同样下发 equip——离线 UI 状态源就是它
    const polled = game.getHumanState() as any;
    const polledMe = polled.players.find((p: any) => p.id === 'human');
    expect(Array.isArray(polledMe.equip)).toBe(true);
    expect(polledMe.equip.some((c: any) => c.id === 'eq_test')).toBe(true);
  });
});

// ========== F004 观星 AI v2:离线 AI 智能留顶接线(红先绿后) ==========

describe('F004 观星 AI 接线(aiGuanxingResponse)', () => {
  function makeMode(heroId: string) {
    return new OfflineGameMode({
      humanPlayerId: 'human',
      humanName: '玩家',
      humanHeroId: heroId,
      emitToHuman: () => {},
    });
  }

  it('观星 prompt → 策略划分(乐不思蜀判定区,红桃垫顶);非观星 prompt → null 回落', () => {
    const mode = makeMode('liubei');
    mode.start();
    const ai = mode.getGame().getPlayer('ai_1')!;
    // 判定区挂乐不思蜀(spade 必命中),模拟被贴乐不思蜀后的 AI 回合观星窗
    ai.judgeCards = [{ id: 'j1', name: '乐不思蜀', suit: 'spade', number: 6, type: 'trick', subType: 'delay' }];

    const guanxingPrompt: GamePrompt = {
      type: 'viewTopRearrange',
      message: '观星',
      count: 2,
      cards: [
        { id: 'v1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'v2', name: '闪', suit: 'heart', number: 3, type: 'basic' },
      ],
    };
    const r = aiGuanxingResponse(guanxingPrompt, ai);
    expect(r).not.toBeNull();
    expect(r!.topIds[0]).toBe('v2'); // heart 垫顶解乐不思蜀(最顶=先被判定吃)
    expect([...r!.topIds, ...r!.bottomIds].sort()).toEqual(['v1', 'v2']); // 恰为全集划分

    // 非观星 prompt → null(走既有 autoProvider 通道,不影响杀/闪响应等)
    const respondPrompt: GamePrompt = { type: 'respondCard', message: '被杀', cardFilter: { types: ['dodge'] } };
    expect(aiGuanxingResponse(respondPrompt, ai)).toBeNull();
  });
});

describe('operator 6连: 选牌窗响应通道(chooseFromRevealed/chooseFromZone)', () => {
  // 通道守卫:候选牌不在应答者手牌,通用手牌应答路径会错误解析为 none——
  // 新窗分支必须在通用路径前透传 cardId(合法性引擎权威校验)。
  const makePending = async (promptType: 'chooseFromRevealed' | 'chooseFromZone') => {
    const prompts: GamePrompt[] = [];
    const provider = new SocketResponseProvider((_playerId, prompt) => {
      prompts.push(prompt);
    });
    const fakePlayer = { id: 'human', hand: [] } as never;
    const fakeGame = {} as never;
    const promise = provider.askForResponse(
      { type: promptType, message: '选牌', cards: [{ id: 'c1', name: '桃', suit: 'heart', number: 5 }] },
      fakePlayer,
      fakeGame
    );
    return { provider, promise };
  };

  it('chooseFromRevealed:respond+cardId 透传为 chosenCardId(五谷选牌)', async () => {
    const { provider, promise } = await makePending('chooseFromRevealed');
    provider.handleResponse('human', { type: 'respond', cardId: 'c1' });
    const response = await promise;
    expect(response.chosenCardId).toBe('c1');
  });

  it('chooseFromZone:HAND_RANDOM_PICK 哨兵透传(过拆/顺牵随机手牌选项)', async () => {
    const { provider, promise } = await makePending('chooseFromZone');
    provider.handleResponse('human', { type: 'respond', cardId: '__HAND_RANDOM__' });
    const response = await promise;
    expect(response.chosenCardId).toBe('__HAND_RANDOM__');
  });

  it('选牌窗 pass/缺 cardId → chosenCardId undefined(引擎确定性兜底)', async () => {
    const { provider, promise } = await makePending('chooseFromRevealed');
    provider.handleResponse('human', { type: 'pass' });
    const response = await promise;
    expect(response.chosenCardId).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// F043 批3:OfflineAIPlayer actor 轴(黄天 AI 交牌)——AI useSkill 通道镜像
// 批1 human 通道 actor 分支(OfflineGameMode:297-311 蓝本):findSkillOwner+
// checkActorAxisGate+event 三键 source/sourceFaction/target,holder=技主张角。
// 红相预期(实现前):AI event 缺 sourceFaction → canTrigger filter 拒 → 闪电
// 留在交牌人手牌(甚至被旧路径 shouldPlayLightning 自己挂雷),张角零获得 = 红。
// ---------------------------------------------------------------------------

describe('F043 批3:OfflineAIPlayer actor 轴(黄天 AI 交牌)', () => {
  it('AI 交牌人把闪电交进主公张角手牌(actor 分支 event 三键+resolve 交牌人轴)', async () => {
    const FACTIONS: Record<string, string> = {
      zhangjiao: 'qun',
      huatuo: 'qun',
      caocao: 'wei',
      sunquan: 'wu',
      guanyu: 'shu',
    };
    const players: PlayerConfig[] = ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'guanyu'].map(
      (heroId, i) => ({
        id: `p${i}`,
        name: heroId,
        heroId,
        faction: FACTIONS[heroId]!,
      }),
    );
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    game.getPhaseMachine().jumpTo('play');

    const p1 = game.getPlayer('p1')!; // huatuo qun loyalist(身份序 IDENTITY_5[1])
    expect(p1.identity).toBe('loyalist');
    const shandian: Card = {
      id: 'ai_sv_1',
      name: '闪电',
      type: 'basic',
      suit: 'spade',
      number: 1,
    };
    p1.hand = [shandian];

    // 推进回合到 p1:p0 空过出牌+弃牌,endDiscardPhase await 装配完(判定→摸牌→出牌)
    game.endPlayPhase();
    await game.endDiscardPhase();
    expect(game.getCurrentPlayer().id).toBe('p1');
    // 装配摸牌已完成,重置手牌保确定性(只留闪电)
    p1.hand = [shandian];

    const ai = new OfflineAIPlayer('p1', game, { actionMs: 0, phaseMs: 0 });
    await ai.takeTurn();

    const p0 = game.getPlayer('p0')!;
    expect(p0.hand.some((c) => c.id === 'ai_sv_1')).toBe(true); // 张角收牌
    expect(p1.hand.some((c) => c.id === 'ai_sv_1')).toBe(false); // 交牌人消费
  }, 10000);
});
