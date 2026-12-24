// F052 批1 红绿相——界关羽入库+武圣①转化+②♦️杀距离豁免
// scope: docs/features/F052-jie-guanyu-yijue.md(spec v1,reviewer 000347 放行,
//        operator 000342「继续开发」→ F051 OQ3 拆批定案兑现)
// 钉面:
//   AC-1 名册:界关羽注册 28→29(界/标准并存不移除+武圣同键 id+②modifier 加性段+
//        标准关羽武圣零漂移)
//   AC-2 武圣①:红色牌当杀(使用面转化授权)+黑牌拒零副作用+虚拟卡花色随素材
//        (申报① 批1 实勘钉:authorizeTransform C5 spread 继承)
//   AC-3 武圣②:真♦️杀超距豁免/♣️杀仍限距(负钉)/♥️转化杀仍限距(红色轴≠♦️轴,
//        花色条件在消费点判)/♦️闪当杀超距豁免(①×②组合面)/标准关羽♦️杀超距仍拒
//        (修饰器界版专属)/距离内仍合法(豁免是放宽不是收窄)
//   AC-4 AI 消费面(申报④ 批1 定案=偏好认豁免):界关羽全敌超距仍出♦️杀/
//        标准关羽同布景不出杀(双门拒,AI 同源消费零漂移)
//   突变刀:砍 canUseCard 豁免分支→AC-3 超距♦️杀红(实现后独立复刻)
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById, STANDARD_HEROES } from '../src/heroes/standardHeroes.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { Card, GamePrompt, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType: type === 'equip' ? 'weapon' : 'immediate' };
}

// 布景:identity-5 seat0=lord 起手——p0=界关羽(当前回合,蜀),
// p1 忠臣(distance1)/p2 p3 反贼(distance2=超距)/p4 内奸(distance1);
// 全员非蜀→激将窗零候选(蜀系窗零干扰,p0 唯一蜀)
const PLAYERS_JIEGUANYU: PlayerConfig[] = [
  { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
  { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '反贼', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '反贼二', heroId: 'xiahoudun', faction: 'wei' },
  { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
];
// 布景B:标准关羽坐 p0(修饰器界版专属钉/同布景 AI 负钉)
const PLAYERS_STD_GUANYU: PlayerConfig[] = PLAYERS_JIEGUANYU.map((p) =>
  p.heroId === 'jieguanyu' ? { ...p, heroId: 'guanyu', name: '关羽' } : p,
);

// 桩 provider:队列空=恒 pass(响应窗零副作用,结算链不挂起)
function scripted(game: Game): void {
  const stub = {
    async askForResponse(_prompt: GamePrompt) {
      return { type: 'pass' };
    },
  };
  game.setResponseProvider(stub as unknown as Parameters<Game['setResponseProvider']>[0]);
}

function freshGame(players: PlayerConfig[]): Game {
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) p.hand = []; // 密闭化(F046 纪律)
  scripted(game);
  return game;
}

describe('F052 AC-1:界关羽名册注册', () => {
  it('getHeroById 命中+界/标准并存+武圣两段 DSL(①转化轴+②modifier 距离轴)', () => {
    const hero = getHeroById('jieguanyu');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('界关羽');
    expect(hero!.faction).toBe('shu');
    expect(hero!.maxHp).toBe(4);
    expect(hero!.gender).toBe('male');
    expect(STANDARD_HEROES.some((h) => h.id === 'guanyu')).toBe(true); // 界/标准并存不移除
    expect(STANDARD_HEROES.length).toBe(33); // F064 界司马懿入池 32→33
    // 武圣同键 id(jie 版先例=longdan 同款);①逐字复制+②加性段同技承载
    const wusheng = hero!.skills.find((s) => s.id === 'wusheng')!;
    expect(wusheng.cost?.[0]).toMatchObject({ type: 'playCard', filter: { color: 'red' } });
    expect(wusheng.effect?.[0]).toMatchObject({ type: 'playAs', cardName: '杀', asNames: ['杀'] });
    expect(wusheng.modify).toMatchObject({ type: 'diamondSlashUnlimitedRange' });
    // 标准关羽武圣零漂移(无②段——修饰器界版专属)
    const stdWusheng = getHeroById('guanyu')!.skills.find((s) => s.id === 'wusheng')!;
    expect(stdWusheng.modify).toBeUndefined();
    expect(stdWusheng.effect?.[0]).toMatchObject({ type: 'playAs', cardName: '杀', asNames: ['杀'] });
  });
});

describe('F052 AC-2:武圣①红牌当杀(使用面转化)', () => {
  let game: Game;
  beforeEach(() => {
    game = freshGame(PLAYERS_JIEGUANYU);
  });

  it('♥️桃当杀:转化授权成立+素材离手(红色轴过)', async () => {
    const p0 = game.getPlayer('p0')!;
    const peach = makeCard('t1', '桃', 'basic', 'heart');
    p0.hand = [peach];
    const r = await game.useCard('p0', 't1', ['p1'], { asName: '杀' }); // p1 distance1
    expect(r.success).toBe(true);
    expect(p0.hand.length).toBe(0);
  });

  it('♠️闪当杀:授权拒+零副作用(红轴门外)', async () => {
    const p0 = game.getPlayer('p0')!;
    const dodge = makeCard('t2', '闪', 'basic', 'spade');
    p0.hand = [dodge];
    const r = await game.useCard('p0', 't2', ['p1'], { asName: '杀' });
    expect(r.success).toBe(false);
    expect(p0.hand.length).toBe(1);
  });

  it('♦️闪当杀:授权成立+虚拟卡花色随素材(申报① 承重钉: authorizeTransform C5)', async () => {
    const p0 = game.getPlayer('p0')!;
    const dodge = makeCard('t3', '闪', 'basic', 'diamond');
    p0.hand = [dodge];
    const r = await game.useCard('p0', 't3', ['p1'], { asName: '杀' });
    expect(r.success).toBe(true);
    expect(p0.hand.length).toBe(0);
  });
});

describe('F052 AC-3:武圣②♦️杀距离豁免(使用面,identity-5 射程1 布景)', () => {
  let game: Game;
  beforeEach(() => {
    game = freshGame(PLAYERS_JIEGUANYU);
  });

  it('真♦️杀:超距反贼(distance2>射程1)可指定(豁免生效)', async () => {
    const p0 = game.getPlayer('p0')!;
    const slash = makeCard('t4', '杀', 'basic', 'diamond');
    p0.hand = [slash];
    const r = await game.useCard('p0', 't4', ['p2']);
    expect(r.success).toBe(true);
    expect(p0.hand.length).toBe(0);
  });

  it('♣️杀:超距仍拒(负钉:花色条件在消费点,非杀类全局豁免)', async () => {
    const p0 = game.getPlayer('p0')!;
    const slash = makeCard('t5', '杀', 'basic', 'club');
    p0.hand = [slash];
    const r = await game.useCard('p0', 't5', ['p2']);
    expect(r.success).toBe(false);
    expect(p0.hand.length).toBe(1);
  });

  it('♥️桃当杀(转化):超距仍拒——②轴判♦️素材,①红色轴≠②♦️轴', async () => {
    const p0 = game.getPlayer('p0')!;
    const peach = makeCard('t6', '桃', 'basic', 'heart');
    p0.hand = [peach];
    const r = await game.useCard('p0', 't6', ['p2'], { asName: '杀' });
    expect(r.success).toBe(false);
    expect(p0.hand.length).toBe(1);
  });

  it('♦️闪当杀(转化):花色随素材→超距豁免成立(①×②组合面,spec 风险③同源)', async () => {
    const p0 = game.getPlayer('p0')!;
    const dodge = makeCard('t7', '闪', 'basic', 'diamond');
    p0.hand = [dodge];
    const r = await game.useCard('p0', 't7', ['p2'], { asName: '杀' });
    expect(r.success).toBe(true);
    expect(p0.hand.length).toBe(0);
  });

  it('标准关羽♦️杀超距仍拒(修饰器界版专属,界/标准并存零漂移)', async () => {
    const g2 = freshGame(PLAYERS_STD_GUANYU);
    const p0 = g2.getPlayer('p0')!;
    const slash = makeCard('t8', '杀', 'basic', 'diamond');
    p0.hand = [slash];
    const r = await g2.useCard('p0', 't8', ['p2']);
    expect(r.success).toBe(false);
    expect(p0.hand.length).toBe(1);
  });

  it('♦️杀距离内目标仍合法(豁免是放宽不是收窄)', async () => {
    const p0 = game.getPlayer('p0')!;
    const slash = makeCard('t9', '杀', 'basic', 'diamond');
    p0.hand = [slash];
    const r = await game.useCard('p0', 't9', ['p1']);
    expect(r.success).toBe(true);
  });
});

describe('F052 AC-4:AI 目标偏好认豁免(申报④ 批1 定案)', () => {
  // 布景敌我(lord 视角):敌=p2/p3 反贼(distance2 超距)+p4 内奸(distance1);
  // killValue 同分(满血空手)→candidates 序稳定=alive 序[p2,p3,p4]。
  // 豁免成立:偏好过滤不收窄→候选含超距反贼→命中 p2;豁免缺席:偏好收窄→
  // 唯一候选 p4(距离1 内奸)。目标身份即豁免消费面探针。
  it('界关羽:♦️杀目标=超距反贼(偏好过滤放行豁免面)', () => {
    const game = freshGame(PLAYERS_JIEGUANYU);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('a1', '杀', 'basic', 'diamond')];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    if (action.type === 'playCard') {
      expect(action.cardId).toBe('a1');
      const rebels = game
        .getAlivePlayers()
        .filter((p) => p.identity === 'rebel')
        .map((p) => p.id);
      expect(action.targetIds.length).toBe(1);
      expect(rebels).toContain(action.targetIds[0]); // 超距反贼(distance2),非距离1 内奸
    }
  });

  it('标准关羽:同布景♦️杀目标=距离1 内奸(豁免修饰器界版专属,AI 同源零漂移)', () => {
    const game = freshGame(PLAYERS_STD_GUANYU);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('a2', '杀', 'basic', 'diamond')];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    // 若豁免泄漏到标准关羽,目标会被拉到超距反贼 p2——此处钉死偏好收窄面
    expect(action.type).toBe('playCard');
    if (action.type === 'playCard') expect(action.targetIds[0]).toBe('p4');
  });
});
