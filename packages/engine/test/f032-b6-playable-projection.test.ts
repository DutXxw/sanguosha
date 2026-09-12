// F032 批6:出牌阶段可出性权威投影——derivePlayableCardIds(存在量词语义)。
// spec: docs/features/F032-card-highlight.md 批6 段(批1 留档②兑现)。
// 红因:canUseCard 需显式 targets(杀/决斗/火攻等目标依赖分支),「这张牌当前能不能
// 出」在引擎权威面无单源查询——client 无从置灰不可出牌(operator 002428 ③泛指)。
// 单源纪律:本函数零新增规则,纯存在量词包装 ∃targets:canUseCard(player,card,targets),
// 授权唯一权威仍是 canUseCard 本体;杀限/酒门/射程/空城等既有轴全部自动继承。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

function makeStartedGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setupHands(game: Game, hands: Record<string, Card[]>): void {
  for (const p of game.getAlivePlayers()) p.hand = [];
  for (const [pid, cards] of Object.entries(hands)) {
    game.getPlayer(pid)!.hand = cards;
  }
}

describe('F032 批6:derivePlayableCardIds 出牌阶段可出性权威面(存在量词投影)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeStartedGame();
  });

  it('红:混合手牌分诊——可出含(桃受伤/无中生有/杀有射程内目标),响应专属不含(闪/无懈)', () => {
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1; // 受伤使桃可出(hp<maxHp 轴)
    setupHands(game, {
      p1: [
        makeCard('tao1', '桃', 'basic', 'heart', 5),
        makeCard('wszy1', '无中生有', 'trick'),
        makeCard('sha1', '杀', 'basic'),
        makeCard('shan1', '闪', 'basic', 'heart', 2),
        makeCard('wuxie1', '无懈可击', 'trick', 'spade', 11),
      ],
    });
    const ids = game.derivePlayableCardIds('p1');
    expect(ids).toContain('tao1'); // 受伤可吃桃
    expect(ids).toContain('wszy1'); // 无目标锦囊恒可出
    expect(ids).toContain('sha1'); // p2 邻座在射程——存在量词(裸 canUseCard(p,c,[]) 会误判 false)
    expect(ids).not.toContain('shan1'); // 响应专属,出牌阶段不可主动出
    expect(ids).not.toContain('wuxie1');
  });

  it('钉(存在量词语义):射程内邻座无任何可拆牌 → 过拆/顺牵不含,决斗(无距离轴)仍含', () => {
    setupHands(game, {
      p1: [
        makeCard('gq1', '过河拆桥', 'trick'),
        makeCard('ss1', '顺手牵羊', 'trick'),
        makeCard('jd1', '决斗', 'trick'),
      ],
      // 其余全部清空:hasRemovableCards=false → 过拆/顺牵的存在量词失败
    });
    const ids = game.derivePlayableCardIds('p1');
    expect(ids).not.toContain('gq1');
    expect(ids).not.toContain('ss1');
    expect(ids).toContain('jd1');
  });

  it('红(杀限轴继承):slashUsedThisTurn 置位 → 两张杀同名同判均不含', () => {
    setupHands(game, {
      p1: [makeCard('sha1', '杀', 'basic'), makeCard('sha2', '杀', 'basic')],
    });
    expect(game.derivePlayableCardIds('p1')).toContain('sha1');
    game.setExtraState('slashUsedThisTurn_p1', 1);
    const after = game.derivePlayableCardIds('p1');
    expect(after).not.toContain('sha1');
    expect(after).not.toContain('sha2'); // 同 (name,type) 同判
  });

  it('红(酒门轴继承):wineUsedThisTurn 置位 → 酒不含;满血 → 桃不含', () => {
    setupHands(game, {
      p1: [makeCard('jiu1', '酒', 'basic'), makeCard('tao1', '桃', 'basic', 'heart', 5)],
    });
    const before = game.derivePlayableCardIds('p1');
    expect(before).toContain('jiu1');
    expect(before).not.toContain('tao1'); // 满血不可吃桃
    game.setExtraState('wineUsedThisTurn', 1);
    expect(game.derivePlayableCardIds('p1')).not.toContain('jiu1');
  });

  it('红(借刀双目标轴):无人持械不含;持械者+射程内被杀者成对 → 含', () => {
    setupHands(game, { p1: [makeCard('jd0', '借刀杀人', 'trick')] });
    expect(game.derivePlayableCardIds('p1')).not.toContain('jd0'); // 无人持械
    game.getPlayer('p2')!.equipment.weapon = makeCard('wp1', '诸葛连弩', 'equip');
    // targets=[p2(持械者),p3(被杀者)]:p3 在 p2 射程内(邻座),且不含使用者自指
    expect(game.derivePlayableCardIds('p1')).toContain('jd0');
  });

  it('红(无目标轴+重铸轴+装备面):铁索(0目标重铸)/南蛮(AOE)/装备牌均含', () => {
    setupHands(game, {
      p1: [
        makeCard('ts1', '铁索连环', 'trick', 'spade', 11),
        makeCard('nb1', '南蛮入侵', 'trick'),
        makeCard('zb1', '诸葛连弩', 'equip'),
      ],
    });
    const ids = game.derivePlayableCardIds('p1');
    expect(ids).toContain('ts1'); // F028 重铸轴:0 目标使用恒可出
    expect(ids).toContain('nb1'); // AOE 效果层自展开,无显式目标轴
    expect(ids).toContain('zb1'); // 装备直挂恒可出
  });

  it('钉(纯投影零副作用):derive 前后手牌/杀限/酒门 extraState 不变且幂等', () => {
    setupHands(game, {
      p1: [makeCard('sha1', '杀', 'basic'), makeCard('jiu1', '酒', 'basic')],
    });
    const handBefore = game.getPlayer('p1')!.hand.map((c) => c.id);
    const a = game.derivePlayableCardIds('p1');
    const b = game.derivePlayableCardIds('p1');
    expect(a).toEqual(b); // 幂等
    expect(game.getPlayer('p1')!.hand.map((c) => c.id)).toEqual(handBefore); // 手牌零动
    expect(game.getExtraState('slashUsedThisTurn_p1')).toBeFalsy(); // 计数零污染
    expect(game.getExtraState('wineUsedThisTurn')).toBeFalsy();
  });

  it('钉(player-scoped 非 turn-scoped):非当前玩家同样可投影(回合门是 server 投影层职责)', () => {
    setupHands(game, { p2: [makeCard('wszy2', '无中生有', 'trick')] });
    expect(game.derivePlayableCardIds('p2')).toContain('wszy2');
    expect(game.derivePlayableCardIds('nobody')).toEqual([]); // 不存在玩家安全空集
  });
});
