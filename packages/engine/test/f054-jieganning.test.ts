// F054 红相——界甘宁:奇袭同构继承+奋威限定技锦囊子集无效化(spec v1.1,reviewer 000127 放行附 B1-B4+OQ1-4 全裁定)
// scope: docs/features/F054-jie-ganning-fenwei.md
// 钉面:
//   AC-1 DSL:jieganning 入库(吴/4血/男/双技[qixi,fenwei])+名册 30→31
//   AC-2 奇袭同构:qixi 同 id 同 def 逐字段继承(标准甘宁对照)+黑牌当过拆真流+红牌拒
//   AC-3 奋威窗真流(B1):南蛮派生集=存活−source 照开窗(AOE ctx.targets 恒空不可用)+
//        选 1 名免于出杀其余照常+残局派生集仅 1 名不开窗(<2 不触发)
//   AC-4 限定技消耗轴:发动后 oncePerGame 占用;pass 放弃不消耗(可再开窗)
//   AC-5 无懈交互(OQ1 时序):被无懈抵消→不开窗不消耗;未抵消→照开
//   AC-6 逐分支 skip 矩阵:南蛮/万箭/桃园/五谷/借刀双轴(OQ3:持械者不问杀不收武器/
//        被杀者暂定整牌不问杀不收武器)/铁索
//   AC-7 scope 边界负钉:过拆/乐(延时)/无懈/闪电不触发(派生集空)+自动链零触发
//        (B4 伪 trigger 'fenweiExplicitGate' 无 TimingEvent 同名,cardTargeted 真实
//        事件零分派)
//   AC-8 server 权威校验:response 子集 ⊆ 派生集;越界(全量/部分)=fail-closed 视为放弃
//   AC-9 AI v1 保守:三内置 provider 真实例被询问不发动不消耗(AutoResponseProvider/
//     OfflineAIProvider/AIResponseProvider——回审 nit 勘正:头注原写 AIDecisionEngine,
//     实钉通道为三 provider;修单批 PR-17a/b 补另两通道真实例)
//        (F034/F036 保守纪律)
//   B3 可见日志:skillTriggered(发动,带 trickName+skippedIds)+cardEffect fenwei 标记
//        (逐分支跳过可见性,藤甲 negated 同款)
//   AC-10/11 client/注册面 → skillTargeting.test.ts / census / lineup / HeroArt 另档
// 红相纪律(f039/f053 同款):手牌开局全量清+按用例现配;once 监听先于触发;
// 布景镜像 f050(锦囊真流走 useCard 权威通道,AOE 不带 targetIds)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById, STANDARD_HEROES } from '../src/heroes/standardHeroes.js';
import { deriveFenweiDesignatedTargets } from '../src/effects/CardEffectResolver.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { ONCE_PER_GAME_KEY } from '../src/skills/SkillResolver.js';
import { yijueSkillDisabledKey } from '../src/skills/yijue.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import type { Card, GamePrompt, PlayerConfig, Player } from '../src/core/types.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'spade',
  number = 1,
  subType?: Card['subType'],
): Card {
  return { id, name, suit, number, type, subType: subType ?? (type === 'trick' ? 'immediate' : type === 'basic' ? 'immediate' : 'immediate') };
}

// 布景 A(identity-5 seat0=lord 起手,f052/f053 同构):p0=曹操 lord 当前回合(施锦囊方);
// p2=界甘宁 反贼(奋威持有者,窗询问对象)——非持有者出锦囊形态,官方「当一张锦囊牌指定
// 至少两个目标后」含他人锦囊;AC-2 奇袭真流另用布景 B(p0=界甘宁 自回合出牌)。
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'wei' },
  { id: 'p2', name: '界甘宁', heroId: 'jieganning', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

// 布景 B(AC-2 奇袭真流):p0=界甘宁 lord 当前回合(奇袭 active 出牌面)
const PLAYERS_QIXI: PlayerConfig[] = [
  { id: 'p0', name: '界甘宁', heroId: 'jieganning', faction: 'wu' },
  { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'wei' },
  { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

interface StubOpts {
  nullifyWith?: string;      // respondCard(无懈窗)应答:弃手牌 id 为无懈(F049 真牌语义)
  fenweiPick?: string[] | 'pass'; // chooseTarget(奋威窗)应答:目标子集或放弃
  fenweiPrompts: GamePrompt[];    // 窗询问记录(B1② 残局不开窗判别面)
}

function makeStub(opts: StubOpts): ResponseProvider {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
      if (prompt.type === 'chooseTarget' && prompt.message?.includes('奋威')) {
        opts.fenweiPrompts.push(prompt);
        if (opts.fenweiPick === 'pass' || !opts.fenweiPick) {
          return { playerId: player.id, type: 'none' };
        }
        return { playerId: player.id, type: 'none', targetIds: opts.fenweiPick };
      }
      if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('nullify') && opts.nullifyWith) {
        return { playerId: player.id, type: 'nullify', card: makeCard(opts.nullifyWith, '无懈可击', 'trick', 'heart', 1) };
      }
      // 五谷择牌(chooseFromRevealed,非反间):取首张(确定性,f050 同款纪律)
      if (prompt.type === 'chooseFromRevealed') {
        return { playerId: player.id, type: 'none', chosenCardId: prompt.cards?.[0]?.id };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

async function freshGame(opts: Partial<StubOpts> = {}): Promise<{ game: Game; fenweiPrompts: GamePrompt[] }> {
  const fenweiPrompts: GamePrompt[] = [];
  const game = new Game({ players: PLAYERS, mode: 'identity-5' });
  game.setResponseProvider(makeStub({ fenweiPrompts, ...opts }));
  await game.start();
  for (const p of game.getAlivePlayers()) p.hand = []; // 密闭化(F046/f039 纪律)
  return { game, fenweiPrompts };
}

async function freshGameQixi(): Promise<Game> {
  const game = new Game({ players: PLAYERS_QIXI, mode: 'identity-5' });
  game.setResponseProvider(makeStub({ fenweiPrompts: [] }));
  await game.start();
  for (const p of game.getAlivePlayers()) p.hand = [];
  return game;
}

const onceKeys = (game: Game): Set<string> =>
  (game.getExtraState(ONCE_PER_GAME_KEY) as Set<string>) ?? new Set<string>();
const fenweiUsed = (game: Game): boolean => onceKeys(game).has('p2:fenwei');

// ───────────────────────── AC-1 DSL 注册 ─────────────────────────
describe('F054 AC-1:界甘宁入库+奋威 DSL', () => {
  it('jieganning 入池:吴/4血/男/双技[qixi,fenwei];名册 30→31(F053 同款新增不移除)', () => {
    const hero = getHeroById('jieganning');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('界甘宁');
    expect(hero!.faction).toBe('wu');
    expect(hero!.maxHp).toBe(4);
    expect(hero!.gender).toBe('male');
    expect(hero!.skills.map((s) => s.id)).toEqual(['qixi', 'fenwei']);
    expect(STANDARD_HEROES.find((h) => h.id === 'ganning')).toBeDefined(); // 标准甘宁并存
    expect(STANDARD_HEROES).toHaveLength(33); // F064 界司马懿入池 32→33
  });

  it('fenwei 声明形态:passive+伪 trigger fenweiExplicitGate(B4 更名:无 TimingEvent 同名)+limitOncePerGame(涅槃三件套)', () => {
    const fenwei = getHeroById('jieganning')!.skills[1]!;
    expect(fenwei.name).toBe('奋威');
    expect(fenwei.type).toBe('passive');
    expect(fenwei.trigger).toBe('fenweiExplicitGate');
    expect(fenwei.limitOncePerGame).toBe(true);
    // B4 判据:伪 trigger 不得与任何真实 TimingEvent/事件名同形('trickTargeted' 与
    // 'cardTargeted' 一词之差被勘正;'fenweiExplicitGate' 非事件域词形)
    expect(fenwei.trigger).not.toBe('cardTargeted');
    expect(fenwei.trigger).not.toContain('Targeted');
    expect(fenwei.effect ?? []).toHaveLength(0);
  });
});

// ───────────────────────── AC-2 奇袭同构继承 ─────────────────────────
describe('F054 AC-2:奇袭同 id 同 def 零改动继承(liuli 判据)', () => {
  it('qixi 与标准甘宁逐字段同(description/cost/effect/asNames/零 limit 轴)', () => {
    const std = getHeroById('ganning')!.skills.find((s) => s.id === 'qixi')!;
    const jie = getHeroById('jieganning')!.skills[0]!;
    expect(jie).toEqual(std); // 逐字段深等(F053 流离同款判据)
    expect(jie.limitOncePerGame).toBeUndefined(); // 奇袭无 limit 轴(reviewer 实锚 :590-595)
  });

  it('真流:黑闪当过河拆桥拆装备(F032 asNames 通道)+红牌拒(负钉)', async () => {
    const game = await freshGameQixi();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('armor1', '八卦阵', 'equip', 'spade', 1, 'armor');
    const blackDodge = makeCard('t1', '闪', 'basic', 'spade');
    p0.hand = [blackDodge];
    const r = await game.useCard('p0', 't1', ['p2'], { asName: '过河拆桥' });
    expect(r.success).toBe(true);
    expect(p0.hand.length).toBe(0);
    expect(p2.equipment.armor).toBeUndefined(); // 装备被拆
    const p3 = game.getPlayer('p3')!;
    p3.equipment.armor = makeCard('armor2', '八卦阵', 'equip', 'spade', 1, 'armor');
    const redDodge = makeCard('t2', '闪', 'basic', 'heart');
    p0.hand = [redDodge];
    const r2 = await game.useCard('p0', 't2', ['p3'], { asName: '过河拆桥' });
    expect(r2.success).toBe(false); // 红色轴门外(authorizeTransform 拒)
    expect(p0.hand.length).toBe(1);
    expect(p3.equipment.armor).toBeDefined();
  });

  it('与标准甘宁同布景逐位一致:同黑牌布景拆装结果同(零改动继承实证)', async () => {
    const jie = await freshGameQixi();
    const stdPlayers: PlayerConfig[] = PLAYERS_QIXI.map((p) => ({
      ...p, heroId: p.heroId === 'jieganning' ? 'ganning' : p.heroId,
    }));
    const std = new Game({ players: stdPlayers, mode: 'identity-5' });
    std.setResponseProvider(makeStub({ fenweiPrompts: [] }));
    await std.start();
    for (const p of std.getAlivePlayers()) p.hand = [];
    const results: boolean[] = [];
    for (const game of [jie, std]) {
      const p0 = game.getPlayer('p0')!;
      const p2 = game.getPlayer('p2')!;
      p2.equipment.weapon = makeCard('w1', '诸葛连弩', 'equip', 'club', 1, 'weapon');
      p0.hand = [makeCard('t9', '闪', 'basic', 'club')];
      const r = await game.useCard('p0', 't9', ['p2'], { asName: '过河拆桥' });
      results.push(r.success === true && p2.equipment.weapon === undefined);
    }
    expect(results).toEqual([true, true]); // 逐位一致
  });
});

// ───────────────────────── B1 派生集(纯函数表钉) ─────────────────────────
describe('F054 B1:deriveFenweiDesignatedTargets 指定目标集派生表', () => {
  it('南蛮/万箭=存活−source;桃园/五谷=存活全员(含 source);借刀/铁索=ctx.targets', () => {
    const alive = ['p0', 'p1', 'p2', 'p3', 'p4'];
    expect(deriveFenweiDesignatedTargets('南蛮入侵', 'p0', alive, [])).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(deriveFenweiDesignatedTargets('万箭齐发', 'p0', alive, [])).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(deriveFenweiDesignatedTargets('桃园结义', 'p0', alive, [])).toEqual(alive);
    expect(deriveFenweiDesignatedTargets('五谷丰登', 'p0', alive, [])).toEqual(alive);
    expect(deriveFenweiDesignatedTargets('借刀杀人', 'p0', alive, ['p1', 'p2'])).toEqual(['p1', 'p2']);
    expect(deriveFenweiDesignatedTargets('铁索连环', 'p0', alive, ['p2', 'p3'])).toEqual(['p2', 'p3']);
  });

  it('AC-7 派生负钉:单目标锦囊/无懈/延时锦囊派生集空(窗永不触发)', () => {
    const alive = ['p0', 'p1', 'p2', 'p3', 'p4'];
    expect(deriveFenweiDesignatedTargets('过河拆桥', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('顺手牵羊', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('火攻', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('决斗', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('无懈可击', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('闪电', 'p0', alive, ['p0'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('乐不思蜀', 'p0', alive, ['p2'])).toEqual([]);
    expect(deriveFenweiDesignatedTargets('兵粮寸断', 'p0', alive, ['p2'])).toEqual([]);
  });
});

// ───────────────────────── AC-3 奋威窗真流(B1) ─────────────────────────
describe('F054 AC-3:奋威窗真流+B1 派生集两钉', () => {
  let game: Game;
  let fenweiPrompts: GamePrompt[];
  beforeEach(async () => {
    const g = await freshGame();
    game = g.game;
    fenweiPrompts = g.fenweiPrompts;
  });

  it('南蛮真流:不带 targetIds 照开窗(B1①:AOE ctx.targets 恒空不可用);选 1 名免于出杀,其余照常', async () => {
    const nanzhao = makeCard('tk1', '南蛮入侵', 'trick', 'spade', 7);
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2'] }));
    game.getPlayer('p0')!.hand = [nanzhao];
    // 布景:p3 无杀(stub none=不响应)→ 不被跳过则吃 1 伤;p2 被跳过免伤
    const hpBefore = new Map(game.getAlivePlayers().map((p) => [p.id, p.hp]));
    const r = await game.useCard('p0', 'tk1', []); // AOE:无 targetIds(F049 实锚)
    expect(r.success).toBe(true);
    expect(fenweiPrompts.length).toBe(1); // 窗开(B1①)
    expect(fenweiPrompts[0]!.minTargets).toBe(1); // B2:min=1(放弃走 pass 通道)
    expect(fenweiPrompts[0]!.maxTargets).toBe(4); // 派生集 n=存活−source
    expect(fenweiUsed(game)).toBe(true); // 发动即消耗
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore.get('p2')); // 被跳过免伤
    expect(game.getPlayer('p3')!.hp).toBe(hpBefore.get('p3')! - 1); // 未跳过照常(无杀吃伤)
    expect(game.getPlayer('p4')!.hp).toBe(hpBefore.get('p4')! - 1);
    expect(game.getPlayer('p1')!.hp).toBe(hpBefore.get('p1')! - 1);
  });

  it('对照:不发动(pass)时全员照常(子集语义判别面)', async () => {
    const nanzhao = makeCard('tk2', '南蛮入侵', 'trick', 'spade', 7);
    const g = await freshGame({ fenweiPick: 'pass' });
    game = g.game; fenweiPrompts = g.fenweiPrompts;
    game.getPlayer('p0')!.hand = [nanzhao];
    const hpBefore = new Map(game.getAlivePlayers().map((p) => [p.id, p.hp]));
    await game.useCard('p0', 'tk2', []);
    expect(fenweiPrompts.length).toBe(1); // 窗开了
    expect(fenweiUsed(game)).toBe(false); // 放弃不消耗
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      expect(game.getPlayer(id)!.hp).toBe(hpBefore.get(id)! - 1); // 全员照常
    }
  });

  it('B1② 残局:存活−source 仅 1 名(<2)不开窗不消耗(官方「至少两个目标」)', async () => {
    for (const id of ['p1', 'p3', 'p4']) {
      const p = game.getPlayer(id)!;
      p.isDead = true;
    }
    const nanzhao = makeCard('tk3', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p0')!.hand = [nanzhao];
    const p2Hp = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'tk3', []);
    expect(fenweiPrompts.length).toBe(0); // 派生集=[p2] 仅 1 名→窗不开
    expect(fenweiUsed(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(p2Hp - 1); // 照常吃伤(无 skip)
  });
});

// ───────────────────────── AC-4 限定技消耗轴 ─────────────────────────
describe('F054 AC-4:限定技 oncePerGame 轴+放弃语义', () => {
  it('发动后第二张 ≥2 目标锦囊不再开窗(oncePerGame 占用)', async () => {
    const { game, fenweiPrompts } = await freshGame({ fenweiPick: ['p2'] });
    game.getPlayer('p0')!.hand = [
      makeCard('tk4', '南蛮入侵', 'trick', 'spade', 7),
      makeCard('tk5', '南蛮入侵', 'trick', 'club', 7),
    ];
    await game.useCard('p0', 'tk4', []);
    expect(fenweiUsed(game)).toBe(true);
    const hpMid = game.getPlayer('p3')!.hp;
    await game.useCard('p0', 'tk5', []);
    expect(fenweiPrompts.length).toBe(1); // 第二张不开窗
    expect(game.getPlayer('p3')!.hp).toBe(hpMid - 1); // 第二张全员照常(无 skip 可用)
  });

  it('pass 放弃不消耗,窗口可再开(min=1/max=n 放弃走既有 pass 通道,B2)', async () => {
    const { game, fenweiPrompts } = await freshGame({ fenweiPick: 'pass' });
    game.getPlayer('p0')!.hand = [makeCard('tk6', '南蛮入侵', 'trick', 'spade', 7)];
    await game.useCard('p0', 'tk6', []);
    expect(fenweiPrompts.length).toBe(1);
    expect(fenweiUsed(game)).toBe(false);
    game.getPlayer('p0')!.hand = [makeCard('tk7', '南蛮入侵', 'trick', 'club', 7)];
    await game.useCard('p0', 'tk7', []);
    expect(fenweiPrompts.length).toBe(2); // 窗再开
    expect(fenweiUsed(game)).toBe(false);
  });
});

// ───────────────────────── AC-5 无懈交互(OQ1 时序) ─────────────────────────
describe('F054 AC-5:无懈窗先、奋威窗后(OQ1 裁定落面)', () => {
  it('被无懈抵消→全卡 cancelled,奋威不开窗不消耗(限定技不白耗)', async () => {
    const { game, fenweiPrompts } = await freshGame({ nullifyWith: 'nj1' });
    game.getPlayer('p0')!.hand = [makeCard('tk8', '南蛮入侵', 'trick', 'spade', 7)];
    game.getPlayer('p1')!.hand = [makeCard('nj1', '无懈可击', 'trick', 'heart', 1)];
    const hpBefore = new Map(game.getAlivePlayers().map((p) => [p.id, p.hp]));
    const r = await game.useCard('p0', 'tk8', []);
    expect(r.success).toBe(true);
    expect((r.result as { cancelled?: boolean })?.cancelled ?? false).toBe(true); // 整卡抵消
    expect(fenweiPrompts.length).toBe(0); // 无懈先,抵消后奋威窗不开
    expect(fenweiUsed(game)).toBe(false); // 不消耗
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      expect(game.getPlayer(id)!.hp).toBe(hpBefore.get(id)); // 全员零伤
    }
  });

  it('无懈应答窗被问但无人出→未抵消,奋威窗照开(时序钉:无懈先于奋威)', async () => {
    const { game, fenweiPrompts } = await freshGame({ fenweiPick: ['p2'] });
    game.getPlayer('p0')!.hand = [makeCard('tk9', '南蛮入侵', 'trick', 'spade', 7)];
    game.getPlayer('p1')!.hand = [makeCard('nj2', '无懈可击', 'trick', 'heart', 1)];
    await game.useCard('p0', 'tk9', []);
    expect(fenweiUsed(game)).toBe(true); // 未抵消→窗开且消耗
  });
});

// ───────────────────────── AC-6 逐分支 skip 矩阵 ─────────────────────────
describe('F054 AC-6:六分支逐目标 skip 语义矩阵(OQ3/OQ4 裁定落面)', () => {
  let game: Game;
  let fenweiPrompts: GamePrompt[];
  beforeEach(async () => {
    const g = await freshGame();
    game = g.game;
    fenweiPrompts = g.fenweiPrompts;
  });

  it('万箭:跳过目标免出闪免伤,其余照常', async () => {
    const arrow = makeCard('tk10', '万箭齐发', 'trick', 'heart', 1);
    game.getPlayer('p0')!.hand = [arrow];
    const hpBefore = new Map(game.getAlivePlayers().map((p) => [p.id, p.hp]));
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2'] }));
    await game.useCard('p0', 'tk10', []);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore.get('p2')); // 免闪免伤
    expect(game.getPlayer('p3')!.hp).toBe(hpBefore.get('p3')! - 1); // stub none 无闪吃伤
    expect(game.getPlayer('p4')!.hp).toBe(hpBefore.get('p4')! - 1);
  });

  it('桃园:跳过目标不回复,其余受伤者照常回复', async () => {
    const garden = makeCard('tk11', '桃园结义', 'trick', 'heart', 1);
    game.getPlayer('p0')!.hand = [garden];
    game.getPlayer('p2')!.hp = 3; // 受伤,但被跳过
    game.getPlayer('p4')!.hp = 2; // 受伤,不被跳过
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2'] }));
    await game.useCard('p0', 'tk11', []);
    expect(game.getPlayer('p2')!.hp).toBe(3); // 不回复
    expect(game.getPlayer('p4')!.hp).toBe(3); // 照常回复
    const p0p = game.getPlayer('p0')!;
    expect(p0p.hp).toBe(p0p.maxHp); // 满血不变(identity-5 主公+1 体力,布景无关断言;派生集含 source 语义不扩权)
  });

  it('五谷(OQ4):跳过目标不参与择牌,张数不变,余牌照旧入弃堆', async () => {
    const harvest = makeCard('tk12', '五谷丰登', 'trick', 'heart', 1);
    const pileBefore = game.getDiscardPile().length;
    game.getPlayer('p0')!.hand = [harvest];
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2'] }));
    await game.useCard('p0', 'tk12', []);
    expect(game.getPlayer('p2')!.hand.length).toBe(0); // 不参与择牌
    for (const id of ['p0', 'p1', 'p3', 'p4']) {
      expect(game.getPlayer(id)!.hand.length).toBe(1); // 各择 1 张
    }
    expect(game.getDiscardPile().length).toBe(pileBefore + 2); // 余 1 张入弃堆+主卡本身(F001 #7 打出即消耗)(OQ4)
  });

  it('借刀·持械者轴(OQ3 确定档):跳过持械者=不问杀、不收武器', async () => {
    const borrow = makeCard('tk13', '借刀杀人', 'trick', 'club', 12);
    game.getPlayer('p0')!.hand = [borrow];
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('w9', '青龙偃月刀', 'equip', 'spade', 5, 'weapon');
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p1'] }));
    await game.useCard('p0', 'tk13', ['p1', 'p2']);
    expect(p1.equipment.weapon?.id).toBe('w9'); // 不收武器
    expect(game.getPlayer('p2')!.hp).toBe(4); // 不问杀,被杀者零伤
    expect(game.getPlayer('p0')!.hand.some((c) => c.id === 'w9')).toBe(false); // 武器未易主
  });

  it('借刀·被杀者轴(OQ3 暂定档):跳过被杀者=整牌不问杀、不收武器', async () => {
    const borrow = makeCard('tk14', '借刀杀人', 'trick', 'club', 12);
    game.getPlayer('p0')!.hand = [borrow];
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('w10', '青龙偃月刀', 'equip', 'spade', 5, 'weapon');
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2'] }));
    await game.useCard('p0', 'tk14', ['p1', 'p2']);
    expect(p1.equipment.weapon?.id).toBe('w10'); // 整牌不收武器(暂定档,OQ3 复采兜底)
    expect(game.getPlayer('p2')!.hp).toBe(4);
  });

  it('借刀·对照(无 skip):持械者无杀→武器易主(既有语义不回归)', async () => {
    const borrow = makeCard('tk15', '借刀杀人', 'trick', 'club', 12);
    game.getPlayer('p0')!.hand = [borrow];
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('w11', '青龙偃月刀', 'equip', 'spade', 5, 'weapon');
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: 'pass' }));
    await game.useCard('p0', 'tk15', ['p1', 'p2']);
    expect(p1.equipment.weapon).toBeUndefined(); // 既有:交武器
    expect(game.getPlayer('p0')!.hand.some((c) => c.id === 'w11')).toBe(true);
  });

  it('铁索:跳过目标不横置,其余照常横置', async () => {
    const chain = makeCard('tk16', '铁索连环', 'trick', 'club', 11);
    game.getPlayer('p0')!.hand = [chain];
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p3'] }));
    await game.useCard('p0', 'tk16', ['p2', 'p3']);
    expect(game.getPlayer('p2')!.isChained).toBe(true);
    expect(game.getPlayer('p3')!.isChained).toBe(false); // 不横置
  });
});

// ───────────────────────── AC-7/AC-8 边界+权威校验 ─────────────────────────
describe('F054 AC-7/AC-8:scope 负钉+自动链零触发+越界 fail-closed', () => {
  let game: Game;
  let fenweiPrompts: GamePrompt[];
  beforeEach(async () => {
    const g = await freshGame();
    game = g.game;
    fenweiPrompts = g.fenweiPrompts;
  });

  it('单目标锦囊(过拆)不触发窗(真流负钉)', async () => {
    const dismantle = makeCard('tk17', '过河拆桥', 'trick', 'spade', 3);
    game.getPlayer('p0')!.hand = [dismantle];
    const p2 = game.getPlayer('p2')!;
    p2.equipment.armor = makeCard('a9', '八卦阵', 'equip', 'spade', 1, 'armor');
    await game.useCard('p0', 'tk17', ['p2']);
    expect(fenweiPrompts.length).toBe(0);
    expect(fenweiUsed(game)).toBe(false);
    expect(p2.equipment.armor).toBeUndefined(); // 锦囊本身照常结算
  });

  it('延时锦囊(乐不思蜀)不触发窗(置入判定区,F030-b 唯一无懈窗轴不受扰)', async () => {
    const le = makeCard('tk18', '乐不思蜀', 'trick', 'heart', 6, 'delay');
    game.getPlayer('p0')!.hand = [le];
    await game.useCard('p0', 'tk18', ['p2']);
    expect(fenweiPrompts.length).toBe(0);
    expect(fenweiUsed(game)).toBe(false);
    expect(game.getPlayer('p2')!.judgeCards.length).toBe(1);
  });

  it('AC-7 自动链零触发(B4):emit 真实 cardTargeted 事件,伪 trigger fenweiExplicitGate 零分派', async () => {
    // B4 判据:passive 型会被自动链按名放行——若伪 trigger 与真实事件同名即翻红。
    game.getEventBus().emit('cardTargeted', {
      source: 'p0', target: 'p2', cardId: 'x1', cardName: '南蛮入侵',
    });
    expect(fenweiPrompts.length).toBe(0); // 零窗
    expect(fenweiUsed(game)).toBe(false); // 零消耗
  });

  it('AC-8 越界全弃:response 含非派生集目标=fail-closed 视为放弃(不消耗不生效)', async () => {
    const nanzhao = makeCard('tk19', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p0')!.hand = [nanzhao];
    const hpBefore = game.getPlayer('p3')!.hp;
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p2', 'ghost'] }));
    await game.useCard('p0', 'tk19', []);
    expect(fenweiUsed(game)).toBe(false); // 越界=放弃
    expect(game.getPlayer('p3')!.hp).toBe(hpBefore - 1); // 无 skip 生效
  });

  it('AC-8 部分越界同弃:合法目标+1 幽灵 id=整 response 视为放弃(spec v1.1 all-or-nothing)', async () => {
    const nanzhao = makeCard('tk20', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p0')!.hand = [nanzhao];
    game.setResponseProvider(makeStub({ fenweiPrompts, fenweiPick: ['p9'] }));
    await game.useCard('p0', 'tk20', []);
    expect(fenweiUsed(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(3); // 全员照常(p2 无 skip)
  });
});

// ───────────────────────── AC-9 AI v1 保守 ─────────────────────────
describe('F054 AC-9:AI v1 保守不发动(F034/F036 纪律)', () => {
  it('AutoResponseProvider 真流:奋威窗 chooseTarget case none,F034/F036 保守纪律不发动', async () => {
    const game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.setResponseProvider(new AutoResponseProvider());
    await game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const nanzhao = makeCard('tk21', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p0')!.hand = [nanzhao];
    const hpBefore = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'tk21', []);
    expect(fenweiUsed(game)).toBe(false); // AI 不发动不消耗
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore - 1); // 目标照常(AI 手牌全清无杀)
  });
});

// ───────────────────────── B3 可见日志 ─────────────────────────
describe('F054 B3:发动与跳过的可见日志', () => {
  it('skillTriggered(发动,带 trickName+skippedIds)+cardEffect fenwei 标记(逐分支跳过可见性)', async () => {
    const { game, fenweiPrompts } = await freshGame({ fenweiPick: ['p2'] });
    const triggered: Array<Record<string, unknown>> = [];
    const skipped: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e: unknown) => {
      const d = e as { data?: Record<string, unknown> } | Record<string, unknown>;
      const data = (d as { data?: Record<string, unknown> }).data ?? (d as Record<string, unknown>);
      if (data.skillId === 'fenwei') triggered.push(data);
    });
    game.getEventBus().on('cardEffect', (e: unknown) => {
      const d = e as { data?: Record<string, unknown> } | Record<string, unknown>;
      const data = (d as { data?: Record<string, unknown> }).data ?? (d as Record<string, unknown>);
      if (data.fenwei === true) skipped.push(data);
    });
    const nanzhao = makeCard('tk22', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p0')!.hand = [nanzhao];
    await game.useCard('p0', 'tk22', []);
    expect(fenweiPrompts.length).toBe(1);
    expect(triggered.length).toBe(1); // B3:发动可见
    expect(triggered[0]!.trickName).toBe('南蛮入侵');
    expect(triggered[0]!.skippedIds).toEqual(['p2']);
    expect(skipped.some((s) => s.target === 'p2' && s.negated === true)).toBe(true); // 跳过可见(藤甲 negated 同款)
  });
});

// ───────── F054 修单批(回审 000166 修单2/3+nits):窗形契约+资格面钉 ─────────
// 来源=reviewer 探针(%TEMP%/f054-review/engine-probe.test.ts)改写入库:HEAD 上全绿
// (reviewer 隔离树亲证)=保护性钉,承重性由修单批突变刀实证(砍 candidateTargetIds
// 下发→2a/2c/2d 红;砍 allowSelfTarget→2a 红;砍义绝资格门→修单-3 红)。
describe('F054 修单批:窗形契约+义绝禁技+误点+南蛮判别+AC-9 补证', () => {
  // reviewer 风格 stub:杀/闪/无懈手牌自动应答(PR-16 对照组需要)——独立于上方
  // makeStub,零扰动既有钉面。
  interface RLog { prompt: GamePrompt; playerId: string }
  function makeStubR(log: RLog[], pick: string[] | 'pass'): ResponseProvider {
    return {
      askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
        log.push({ prompt, playerId: player.id });
        if (prompt.type === 'chooseTarget' && prompt.message?.includes('奋威')) {
          return pick === 'pass'
            ? { playerId: player.id, type: 'none' }
            : { playerId: player.id, type: 'none', targetIds: pick };
        }
        if (prompt.type === 'respondCard') {
          const types = prompt.cardFilter?.types ?? [];
          const name = types.includes('slash') ? '杀' : types.includes('dodge') ? '闪' : types.includes('nullify') ? '无懈可击' : undefined;
          const c = name ? player.hand.find((h) => h.name === name) : undefined;
          if (c) {
            const t = name === '杀' ? 'slash' : name === '闪' ? 'dodge' : 'nullify';
            return { playerId: player.id, type: t, card: c } as CardResponse;
          }
        }
        if (prompt.type === 'chooseFromRevealed') {
          return { playerId: player.id, type: 'none', chosenCardId: prompt.cards?.[0]?.id };
        }
        return { playerId: player.id, type: 'none' };
      },
    };
  }

  async function freshR(pick: string[] | 'pass' = 'pass', players: PlayerConfig[] = PLAYERS) {
    const log: RLog[] = [];
    const game = new Game({ players, mode: 'identity-5' });
    game.setResponseProvider(makeStubR(log, pick));
    await game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    return { game, log };
  }

  const fenweiPromptsOf = (log: RLog[]) =>
    log.filter((l) => l.prompt.type === 'chooseTarget' && l.prompt.message?.includes('奋威'));
  const fenweiUsedId = (game: Game, id = 'p2'): boolean =>
    ((game.getExtraState(ONCE_PER_GAME_KEY) as Set<string>) ?? new Set<string>()).has(`${id}:fenwei`);

  // 布景 C(PR-5 自出锦囊):p0=界甘宁 自回合(派生集含 source 轴)
  const PLAYERS_SELF: PlayerConfig[] = PLAYERS.map((p) =>
    p.id === 'p0'
      ? { id: 'p0', name: '界甘宁', heroId: 'jieganning', faction: 'wu' }
      : p.id === 'p2'
        ? { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' }
        : p,
  );

  it('修单-2a 窗形契约(南蛮):min1/max4+allowSelfTarget+candidates=派生集深等+timeout30+message 含牌名', async () => {
    const { game, log } = await freshR();
    game.getPlayer('p0')!.hand = [makeCard('fw1', '南蛮入侵', 'trick')];
    await game.useCard('p0', 'fw1', []);
    const w = fenweiPromptsOf(log);
    expect(w.length).toBe(1);
    expect(w[0]!.playerId).toBe('p2');
    const p = w[0]!.prompt;
    expect(p.minTargets).toBe(1);
    expect(p.maxTargets).toBe(4);
    expect(p.allowSelfTarget).toBe(true); // 桃园/五谷派生集含使用者,缺省排除会砍掉合法候选
    expect(p.candidateTargetIds).toEqual(['p1', 'p2', 'p3', 'p4']); // B2:client 点选面收窄唯一来源
    expect(p.timeout).toBe(30);
    expect(p.message).toContain('南蛮入侵');
  });

  it('修单-2b 窗形契约(自出桃园):candidates 含 source;自跳不回复,他人照常回复', async () => {
    const { game, log } = await freshR(['p0'], PLAYERS_SELF);
    game.getPlayer('p0')!.hp = 2;
    game.getPlayer('p4')!.hp = 2;
    game.getPlayer('p0')!.hand = [makeCard('fw2', '桃园结义', 'trick', 'heart')];
    await game.useCard('p0', 'fw2', []);
    const w = fenweiPromptsOf(log);
    expect(w.length).toBe(1);
    expect(w[0]!.prompt.candidateTargetIds).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']); // 含 source
    expect(game.getPlayer('p0')!.hp).toBe(2); // 自跳不回复
    expect(game.getPlayer('p4')!.hp).toBe(3); // 照常回复
    expect(fenweiUsedId(game, 'p0')).toBe(true);
  });

  it('修单-2c 窗形契约(铁索):1 目标不开窗;2 目标 candidates=点名序', async () => {
    const { game, log } = await freshR();
    game.getPlayer('p0')!.hand = [
      makeCard('fw3', '铁索连环', 'trick', 'club'),
      makeCard('fw4', '铁索连环', 'trick', 'heart'),
    ];
    await game.useCard('p0', 'fw3', ['p2']);
    expect(fenweiPromptsOf(log).length).toBe(0);
    await game.useCard('p0', 'fw4', ['p3', 'p2']);
    const w = fenweiPromptsOf(log);
    expect(w.length).toBe(1);
    expect(w[0]!.prompt.candidateTargetIds).toEqual(['p3', 'p2']); // 点名序
    expect(w[0]!.prompt.maxTargets).toBe(2);
  });

  it('修单-2d 窗形契约(借刀):candidates=双目标点名序;全跳不问杀不收武器', async () => {
    const { game, log } = await freshR(['p1', 'p2']);
    game.getPlayer('p1')!.equipment.weapon = makeCard('w1', '青龙偃月刀', 'equip', 'spade', 5, 'weapon');
    game.getPlayer('p1')!.hand = [makeCard('s1', '杀', 'basic')];
    game.getPlayer('p0')!.hand = [makeCard('fw5', '借刀杀人', 'trick', 'club')];
    await game.useCard('p0', 'fw5', ['p1', 'p2']);
    const w = fenweiPromptsOf(log);
    expect(w.length).toBe(1);
    expect(w[0]!.prompt.candidateTargetIds).toEqual(['p1', 'p2']); // 点名序
    expect(game.getPlayer('p1')!.hand.map((c) => c.id)).toEqual(['s1']); // 不问杀
    expect(game.getPlayer('p1')!.equipment.weapon?.id).toBe('w1'); // 不收武器
  });

  it('修单-3 义绝禁技:封技不开窗不消耗照常吃伤;解除后对照窗照开', async () => {
    const { game, log } = await freshR();
    game.setExtraState(yijueSkillDisabledKey('p2'), true);
    game.getPlayer('p0')!.hand = [makeCard('fw6', '南蛮入侵', 'trick')];
    const hp = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'fw6', []);
    expect(fenweiPromptsOf(log).length).toBe(0); // 失效=无资格
    expect(fenweiUsedId(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(hp - 1); // 照常吃伤
    // 对照:解除禁技→同布景窗照开
    game.setExtraState(yijueSkillDisabledKey('p2'), false);
    game.getPlayer('p0')!.hand = [makeCard('fw7', '南蛮入侵', 'trick', 'club')];
    await game.useCard('p0', 'fw7', []);
    expect(fenweiPromptsOf(log).length).toBe(1);
  });

  it('nit AC-8(误点锦囊使用者):alive 但不在派生集=fail-closed 视为放弃', async () => {
    const { game } = await freshR(['p0']);
    game.getPlayer('p0')!.hand = [makeCard('fw8', '南蛮入侵', 'trick')];
    const hp = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'fw8', []);
    expect(fenweiUsedId(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(hp - 1); // 无 skip
  });

  it('nit 南蛮判别力:被跳过者有杀也零询问、杀不被消耗(对照组:pass 时杀被打出)', async () => {
    const ctl = await freshR('pass');
    ctl.game.getPlayer('p2')!.hand = [makeCard('s2', '杀', 'basic')];
    ctl.game.getPlayer('p0')!.hand = [makeCard('fw9', '南蛮入侵', 'trick')];
    await ctl.game.useCard('p0', 'fw9', []);
    expect(ctl.game.getPlayer('p2')!.hand.length).toBe(0); // 杀被打出
    const exp = await freshR(['p2']);
    exp.game.getPlayer('p2')!.hand = [makeCard('s3', '杀', 'basic')];
    exp.game.getPlayer('p0')!.hand = [makeCard('fw10', '南蛮入侵', 'trick')];
    const hp = exp.game.getPlayer('p2')!.hp;
    await exp.game.useCard('p0', 'fw10', []);
    expect(exp.game.getPlayer('p2')!.hand.map((c) => c.id)).toEqual(['s3']); // 杀未被消耗
    expect(exp.game.getPlayer('p2')!.hp).toBe(hp);
    expect(exp.log.some((l) => l.playerId === 'p2' && l.prompt.type === 'respondCard')).toBe(false); // 零询问
  });

  it('PR-4 应答含重复目标→去重后合法,消耗一次;skippedIds 唯一(去重唯一可观测面)', async () => {
    const { game } = await freshR(['p3', 'p3']);
    const skippedSeen: string[] = [];
    game.getEventBus().on('skillTriggered', (e: unknown) => {
      const d = e as { data?: { skillId?: string; skippedIds?: string[] } } | { skillId?: string; skippedIds?: string[] };
      const data = (d as { data?: { skillId?: string; skippedIds?: string[] } }).data ?? (d as { skillId?: string; skippedIds?: string[] });
      if (data.skillId === 'fenwei') skippedSeen.push(...(data.skippedIds ?? []));
    });
    game.getPlayer('p0')!.hand = [makeCard('fw11', '南蛮入侵', 'trick')];
    const hp = game.getPlayer('p3')!.hp;
    await game.useCard('p0', 'fw11', []);
    expect(fenweiUsedId(game)).toBe(true);
    expect(game.getPlayer('p3')!.hp).toBe(hp);
    // nit(回审 000173):used/hp 断言对去重零判别力(去重与否都消耗一次、都跳过 p3),
    // 去重唯一可观测面=skippedIds 不重复——砍去重此断言翻红
    expect(new Set(skippedSeen).size).toBe(skippedSeen.length);
    expect(skippedSeen).toEqual(['p3']);
  });

  it('PR-9 阵亡持有者不被询问', async () => {
    const { game, log } = await freshR();
    game.getPlayer('p2')!.isDead = true;
    game.getPlayer('p0')!.hand = [makeCard('fw12', '南蛮入侵', 'trick')];
    await game.useCard('p0', 'fw12', []);
    expect(fenweiPromptsOf(log).length).toBe(0);
  });

  it('nit AC-9a OfflineAIProvider 真实例:奋威窗被询问但不发动不消耗', async () => {
    const game = new Game({ players: PLAYERS, mode: 'identity-5' });
    const prov = new OfflineAIProvider(game);
    const seen: GamePrompt[] = [];
    const orig = prov.askForResponse.bind(prov);
    prov.askForResponse = async (prompt, player, g) => {
      seen.push(prompt);
      return orig(prompt, player, g);
    };
    game.setResponseProvider(prov);
    await game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    game.getPlayer('p0')!.hand = [makeCard('fw13', '南蛮入侵', 'trick')];
    const hp = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'fw13', []);
    expect(seen.filter((p) => p.type === 'chooseTarget' && p.message?.includes('奋威')).length).toBe(1); // 确被询问(防空真)
    expect(fenweiUsedId(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(hp - 1);
  });

  it('nit AC-9b AIResponseProvider 真实例:奋威窗被询问但不发动不消耗', async () => {
    const game = new Game({ players: PLAYERS, mode: 'identity-5' });
    const prov = new AIResponseProvider();
    const seen: GamePrompt[] = [];
    const orig = prov.askForResponse.bind(prov);
    prov.askForResponse = async (prompt, player, g) => {
      seen.push(prompt);
      return orig(prompt, player, g);
    };
    game.setResponseProvider(prov);
    await game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    game.getPlayer('p0')!.hand = [makeCard('fw14', '南蛮入侵', 'trick')];
    const hp = game.getPlayer('p2')!.hp;
    await game.useCard('p0', 'fw14', []);
    expect(seen.filter((p) => p.type === 'chooseTarget' && p.message?.includes('奋威')).length).toBe(1); // 确被询问(防空真)
    expect(fenweiUsedId(game)).toBe(false);
    expect(game.getPlayer('p2')!.hp).toBe(hp - 1);
  });
});
