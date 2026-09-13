/**
 * operator 实测(2026-09-05 02:19,BACKLOG):「貂蝉的闭月没有生效」。
 * 根因(管家族观察命中:触发型技能链路系统性缺口,与奸雄 payload 断层同族):
 * Game 构造器 triggerSkills 只挂 damageAfter/cardResolved/healAfter/judgeBefore/
 * judgeAfter 五事件——phaseStart/phaseEnd 从未挂载,一切 phase 触发型技能
 * (闭月 phaseEnd:discard/英姿 phaseStart:draw)在真实对局流中静默不触发
 * (与 V2-D 判定锦囊「监听改显式调用」可达性缺口同构)。
 *
 * 本批三修:①挂载 phaseStart/phaseEnd → triggerSkills;②triggerSkills 加
 * active/limited 门禁——手动技(离间/反间/缔盟/好施 trigger 仅是时机装饰,
 * 靠 useSkill 手动通道)不可被自动触发,防挂载后 phaseStart:play 全族乱发;
 * ③闭月建模纠正:type active→passive(官方「结束阶段开始时你可以摸一张牌」
 * 是触发技非主动技,无玩家点击语义)+trigger 对齐官方口径 phaseStart:end。
 *
 * 语义留观:v1 无可选询问窗基建,「你可以」自动必发(先生效,精细化留后,
 * 与 AI v1 不发动观星留痕同款哲学)。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function twoPlayerGame(heroA: string, heroB: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: 'A', heroId: heroA, faction: 'shu' },
    { id: 'p1', name: 'B', heroId: heroB, faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 3 人局布景(P1 相位归属轴,砚砚 review `48d6092` 退回):seat0=lord 先行,current=p0 */
function threePlayerGame(heroIds: [string, string, string]): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: 'A', heroId: heroIds[0], faction: 'shu' },
    { id: 'p1', name: 'B', heroId: heroIds[1], faction: 'wu' },
    { id: 'p2', name: 'C', heroId: heroIds[2], faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 推进当前玩家的弃牌相位到结束相位(闭月官方触发点=结束阶段开始时) */
function advanceToDiscardEnd(game: Game): void {
  game.getPhaseMachine().jumpTo('discard');
  game.getPhaseMachine().nextPhase(); // discard exitPhase(phaseEnd:discard 旧口径) → enterPhase(end)(phaseStart:end 新口径)
}

describe('闭月真流(operator 实测:没生效)', () => {
  it('RED:结束阶段开始时貂蝉自动摸1(旧码 phaseStart/phaseEnd 未挂载,静默不触发)', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const before = diaochan.hand.length;

    advanceToDiscardEnd(game);

    expect(diaochan.hand.length).toBe(before + 1);
  });

  it('end 相位终态单次语义:进入后机器 ended,二次推进 no-op 不重复摸牌', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const before = diaochan.hand.length;

    advanceToDiscardEnd(game);
    expect(diaochan.hand.length).toBe(before + 1);

    // PhaseMachine.nextPhase 对 end 是终态分支(enterPhase(end) 后立即
    // exitPhase + state='ended'),后续 jumpTo/nextPhase 被状态守卫拦为
    // no-op——闭月至多摸一次,引擎结构上不存在重复触发面
    advanceToDiscardEnd(game);
    expect(diaochan.hand.length).toBe(before + 1);
    expect(game.getPhaseMachine().isRunning()).toBe(false);
  });
});

describe('phase 事件面手动技门禁(挂载后 active/zhu 不被自动触发)', () => {
  it('好施(active/phaseStart:draw/无 cost)不被自动摸牌——门禁首拦直钉(突变检测器)', () => {
    // 好施无 cost,effect 直通 resolveFromDefinition:门禁删掉即自动+2,
    // 是门禁语义的有效突变检测器(handler 轴校验兜不了底)
    const game = twoPlayerGame('lusu', 'caocao');
    const lusu = game.getPlayer('p0')!;
    const before = lusu.hand.length;

    game.getPhaseMachine().jumpTo('draw'); // emit phaseStart{draw}

    expect(lusu.hand.length).toBe(before); // 门禁在:好施不自动发
  });

  it('离间(active/带 cost)不被自动结算——挂载后 phaseStart:play 零行为痕迹', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const handBefore = [...diaochan.hand.map((c) => c.id)];
    const others = game.getAlivePlayers().filter((p) => p.id !== 'p0');

    // 挂载后 phaseStart:play 会派发给 triggerSkills——离间若被自动 resolve,
    // 会自动弃牌+自动选男性目标强制决斗(行为灾难);双保险:canTrigger 门禁
    // 首拦,handler 五轴校验兜底(自动触发无目标输入,目标轴必拒)
    game.getPhaseMachine().jumpTo('play');

    expect(diaochan.hand.map((c) => c.id)).toEqual(handBefore); // 零弃牌
    for (const p of others) {
      expect(p.isDead).toBe(false); // 无强制决斗结算痕迹
    }
  });
});

// P1 相位归属过滤(砚砚 review `48d6092` 退回修):PhaseMachine 事件 data 无玩家
// 身份,挂载后任何玩家相位推进都会触发全场同名被动技——周瑜在别人摸牌阶段也摸
// (每圈+4)、貂蝉在别人结束阶段也摸。归属轴此前零覆盖(既有用例全 2 人局且
// 持有者=当前玩家),红先绿后补轴。
describe('P1 相位归属:phase 触发窗只属于当前行动者', () => {
  it('RED:非当前玩家的摸牌阶段不触发其英姿(周瑜不在 p0 摸牌阶段摸牌)', () => {
    const game = threePlayerGame(['liubei', 'zhouyu', 'diaochan']); // current=p0 刘备
    const zhouyu = game.getPlayer('p1')!;
    const before = zhouyu.hand.length;

    game.getPhaseMachine().jumpTo('draw'); // p0 的摸牌阶段开始

    expect(zhouyu.hand.length).toBe(before); // 归属过滤:周瑜不触发
  });

  it('RED:非当前玩家的结束阶段不触发其闭月(貂蝉不在 p0 结束阶段摸牌)', () => {
    const game = threePlayerGame(['liubei', 'zhouyu', 'diaochan']); // current=p0 刘备
    const diaochan = game.getPlayer('p2')!;
    const before = diaochan.hand.length;

    game.getPhaseMachine().jumpTo('end'); // p0 的结束阶段开始

    expect(diaochan.hand.length).toBe(before); // 归属过滤:貂蝉不触发
  });

  it('持有者=当前行动者正常触发:多人局不误伤(p0 貂蝉自己结束阶段摸1)', () => {
    const game = threePlayerGame(['diaochan', 'zhouyu', 'caocao']); // current=p0 貂蝉
    const diaochan = game.getPlayer('p0')!;
    const before = diaochan.hand.length;

    game.getPhaseMachine().jumpTo('end'); // p0 自己的结束阶段开始

    expect(diaochan.hand.length).toBe(before + 1); // 正常触发
  });
});

// ─────────────── 真实对局流可达性(2026-09-14 operator 实测「周瑜的英姿没生效」) ───────────────
// 本文件上方全部用例靠 jumpTo('draw') 手动驱动——只钉了「事件发出后技能会触发」,
// 没钉「真实对局流会发出事件」。真实装配流(beginPlayerTurn)摸牌是 drawCards() 直调
// + jumpTo('play') 收口:draw 相位在真实流中从不进入 → phaseStart{draw} 零发射 →
// 英姿(phaseStart:draw 锁定技)为死代码。与 V2-D 判定锦囊(judge 相位跳过=监听永不
// 触发)同族可达性缺口;2026-09-05 闭月批修了监听面,事件源面漏网(检测器盲区)。
// 对照:闭月 phaseStart:end 经 endDiscardPhase 的 nextPhase() 真实可达,无此缺口。
describe('真实对局流可达性(operator 实测 2026-09-14:周瑜英姿没生效)', () => {
  function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade'): Card {
    return { id, name, suit, number: 7, type } as Card;
  }

  /** 真实流布景:new → 挂监听窗 → await start() 全链装配(AutoResponseProvider 归零应答),零手动 jumpTo */
  async function realFlowGame(preStart?: (game: Game) => void, heroA = 'zhouyu', heroB = 'caocao'): Promise<Game> {
    const { AutoResponseProvider } = await import('../src/index.js');
    const game = new Game({
      players: [
        { id: 'p0', name: 'A', heroId: heroA, faction: 'shu' },
        { id: 'p1', name: 'B', heroId: heroB, faction: 'wei' },
      ],
      mode: '1v1', // 1v1 起手 4(f036 同款播种布景已证可行);identity-5 两人类为非标布景
    });
    game.setResponseProvider(new AutoResponseProvider());
    preStart?.(game);
    await game.start();
    return game;
  }

  function recordP0Phases(game: Game): string[] {
    const phases: string[] = [];
    game.getEventBus().on('phaseStart', (e) => {
      if (e.data.player === 'p0') phases.push(e.data.phase as string);
    });
    return phases;
  }

  it('RED:真实流装配发射 phaseStart:draw(英姿触发的事件源前提)', async () => {
    let game!: Game;
    let phases: string[] = [];
    game = await realFlowGame((g) => {
      phases = recordP0Phases(g);
    });
    expect(phases).toContain('draw'); // RED:装配流从不进入 draw 相位
  });

  it('RED:真实流英姿生效——start() 后周瑜手牌=起手4+摸2+英姿1=7', async () => {
    const game = await realFlowGame();
    // 布景无 lineup → isRotationActive=false → 先手-1 不生效,首回合摸满 2
    // (F007 门禁挂 rotation 条款);断言 7=4+2+1,若英姿死代码则 6——假绿防线:
    // 断言值必须把英姿+1 算进去,撞车数字会让死代码伪装成活(初版断言 6 实测假绿教训)
    expect(game.getPlayer('p0')!.hand.length).toBe(4 + 2 + 1); // RED:现状=6(英姿死代码)
  });

  it('兵粮命中(skipDraw)时真实流不发 phaseStart:draw——跳过摸牌阶段=英姿不触发(官方语义)', async () => {
    let game!: Game;
    let phases: string[] = [];
    game = await realFlowGame((g) => {
      phases = recordP0Phases(g);
      const zhouyu = g.getPlayer('p0')!;
      zhouyu.judgeCards.push(makeCard('fx-bl', '兵粮寸断', 'trick', 'spade')); // ♠=非♣命中
      // 确定性播种:draw() 从数组尾 pop,发牌(lord+对家共 8 张)会先吃掉堆顶——
      // push 12 张♠使发牌后堆顶仍为♠,兵粮判定必然吃到非♣(单张播种=发牌吃掉,
      // 判定吃随机牌→75% flaky,f036 钉A 同款隐患本次一并排雷)
      const pile = g.getState().cardPile as unknown as Card[];
      for (let i = 0; i < 12; i++) pile.push(makeCard(`fx-s${i}`, '杀', 'basic', 'spade'));
    });
    expect(phases).not.toContain('draw'); // 跳过=时机不存在,英姿不触发
    expect(game.getPlayer('p0')!.hand.length).toBe(4); // 起手4,零摸牌
  });
});
