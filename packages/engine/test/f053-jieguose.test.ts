// F053 红相——界大乔:国色界版双分支+流离同构(spec v1.1,reviewer 000051 放行 OQ 裁定落面)
// scope: docs/features/F053-jie-daqiao-guose.md
// 钉面:
//   AC-1 DSL:jiedaqiao 入库(吴/3血/女)+jieguose 声明形态(active+phaseStart:play+
//        limitOncePerTurn+cost playCard ♦+无 effect=B2「不声明 playAs」显式定案)+名册 29→30
//   AC-2 转化分支真流:♦手牌当乐不思蜀对敌使用(判定区落牌+keeper)+useCard 相位守卫拒
//   AC-3 双弃分支真流:cost♦+判定区乐双弃+摸 1(OQ1 裁定:双分支均摸)+零转化判别面
//   AC-4 限一次(F021 通用轴)+零部分执行(封手 useCard 拒:cost 不耗/不占限一次)
//   AC-5 摸牌钉:双分支各摸 1(OQ1)+时点钉(B3×F030-b 复合:使用时点零窗乐照置入+
//        「使用」成立即摸;判定阶段唯一窗被抵消仍摸 1 不回滚)
//   AC-6 流离同构:jiedaqiao 零改动继承(确认窗+弃牌+转移真流)+失效门回归面(nit4c B5)
//   AC-7 AI 四钉:敌向转化/盟友净化/onceSet 防重复/♦cost 择优(nit-1,义绝 AI v1 同款保守)
//   AC-8 义绝交互:封手钩点①(=限c 零部分执行)+失效 canTrigger 单点 gate
//   AC-9 边界:目标死亡/自指[转化分支后盾+双弃分支轴3 钉=边e 修单-1]/双界大乔
//        per-holder 键/cost 非♦伪造拒/手牌 only[边f 修单-2]
//   AC-10 防绕行(B2):authorizeTransform(jiedaqiao,♦,'乐不思蜀')→undefined(声明式
//        直连 fail-closed)+归属轴作用域护栏(修单-3:第四参只认已注册 handler 技)
//   AC-11 client 面 → skillTargeting.test.ts 另档(本档零涉及)
// 红相纪律(f039 首版教训):手牌开局全量清+按用例现配;once 监听先于触发;判定区乐直接布景。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, STANDARD_HEROES } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import { yijueSkillDisabledKey, yijueHandLockedKey } from '../src/skills/yijue.js';
import { ONCE_PER_TURN_KEY } from '../src/skills/SkillResolver.js';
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
  return { id, name, suit, number, type, subType: subType ?? (type === 'equip' ? 'armor' : 'immediate') };
}

// 布景(identity-5 seat0=lord 起手,f052 同构):p0=界大乔(当前回合);
// p1=曹操 忠臣(AI 净化靶=队友判定区有乐);p2=吕布 反贼(转化主靶/距离1);
// p3=赵云 反贼; p4=华佗 内奸(spy)
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '界大乔', heroId: 'jiedaqiao', faction: 'wu' },
  { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

interface StubOpts {
  nullifyWith?: string; // respondCard(nullify 窗)应答:弃手牌 id 为无懈(F049 真牌语义)
  redirectTarget?: string; // chooseTarget(流离转移窗)应答
  liuliConfirm?: boolean; // optionalConfirm(流离发动窗)应答
  discardId?: string; // chooseFromRevealed(流离弃牌窗)应答
}

function makeStub(opts: StubOpts): ResponseProvider {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
      if (
        prompt.type === 'optionalConfirm' &&
        (prompt.skillOptions ?? []).some((s) => s.skillId === 'liuli')
      ) {
        if (opts.liuliConfirm) return { playerId: player.id, type: 'none', skillId: 'liuli' };
        return { playerId: player.id, type: 'none' };
      }
      if (prompt.type === 'chooseTarget' && prompt.message?.includes('流离')) {
        return {
          playerId: player.id,
          type: 'none',
          targetIds: opts.redirectTarget ? [opts.redirectTarget] : [],
        };
      }
      if (prompt.type === 'chooseFromRevealed' && prompt.title?.includes('流离')) {
        return { playerId: player.id, type: 'none', chosenCardId: opts.discardId };
      }
      if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('nullify') && opts.nullifyWith) {
        return { playerId: player.id, type: 'nullify', card: makeCard(opts.nullifyWith, '无懈可击', 'trick', 'heart', 1) };
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

async function freshGame(opts: StubOpts = {}): Promise<Game> {
  const game = new Game({ players: PLAYERS, mode: 'identity-5' });
  game.setResponseProvider(makeStub(opts));
  await game.start();
  for (const p of game.getAlivePlayers()) p.hand = []; // 密闭化(F046/f039 纪律:随机开局牌污染判定)
  return game;
}

/** 与 server useSkill 路由同构(canTrigger 前置+resolve;f052 同款) */
async function useSkill(
  game: Game,
  playerId: string,
  skillId: string,
  payload: { targetIds?: string[]; cardIds?: string[] } = {},
): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const def = resolver.getSkill(skillId);
  if (!def) return { executed: false };
  const player = game.getPlayer(playerId)!;
  const event = {
    type: def.trigger?.split(':')[0] || 'phaseStart',
    data: { phase: 'play', ...payload },
    timestamp: Date.now(),
    cancelled: false,
  } as never;
  if (!resolver.canTrigger(skillId, event, playerId, game)) return { executed: false };
  return resolver.resolve(skillId, game, player, event);
}

const onceKeys = (game: Game): Set<string> =>
  (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();

// ───────────────────────── AC-1 DSL 注册 ─────────────────────────
describe('F053 AC-1:界大乔入库+国色界版 DSL', () => {
  it('jiedaqiao 入池:吴/3血/女/双技[jieguose,liuli];liuli 同 id 同 def(与标准大乔逐字同)', () => {
    const hero = getHeroById('jiedaqiao');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('界大乔');
    expect(hero!.faction).toBe('wu');
    expect(hero!.maxHp).toBe(3);
    expect(hero!.gender).toBe('female');
    expect(hero!.skills.map((s) => s.id)).toEqual(['jieguose', 'liuli']);
    // 流离零改动继承判据:与标准大乔 liuli def 逐字段同(description/零 trigger/零 effect)
    const stdLiuli = getHeroById('daqiao')!.skills.find((s) => s.id === 'liuli')!;
    const jieLiuli = hero!.skills[1]!;
    expect(jieLiuli.description).toBe(stdLiuli.description);
    expect(jieLiuli.trigger).toBeUndefined();
    expect(jieLiuli.effect ?? []).toHaveLength(0);
    expect(jieLiuli.interaction).toBeUndefined();
  });

  it('jieguose 声明形态:active+phaseStart:play+limitOncePerTurn+cost playCard♦+无 effect(B2 显式定案)', () => {
    const jieguose = getHeroById('jiedaqiao')!.skills[0]!;
    expect(jieguose.name).toBe('国色');
    expect(jieguose.type).toBe('active');
    expect(jieguose.trigger).toBe('phaseStart:play');
    expect(jieguose.limitOncePerTurn).toBe(true);
    expect(jieguose.effect).toBeUndefined(); // B2:不声明 playAs——转化走 handler useCard+asName 权威通道
    const cost = jieguose.cost?.[0] as Record<string, unknown> | undefined;
    expect(cost?.type).toBe('playCard');
    expect(cost?.filter).toEqual({ suit: 'diamond' }); // OQ2 裁定:手牌 only
  });

  it('名册 29→30(F036/F039/F051/F052 名册先例=新增不移除)', () => {
    expect(STANDARD_HEROES.length).toBe(33); // F064 界司马懿入池 32→33
    expect(new Set(STANDARD_HEROES.map((h) => h.id)).size).toBe(33); // F064 界司马懿入池 32→33
  });
});

// ───────────────────────── AC-2 转化分支真流 ─────────────────────────
describe('F053 AC-2:转化分支(目标判定区无乐)', () => {
  it('转a ♦手牌当乐对敌使用:判定区落牌(keeper 继承素材 id)+摸 1(OQ1)+素材离手不入弃堆', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(true);
    expect(p2.judgeCards).toHaveLength(1);
    expect(p2.judgeCards[0]!.name).toBe('乐不思蜀');
    expect(p2.judgeCards[0]!.id).toBe('d1'); // keeper:虚拟牌继承素材 id(f039 AC-3 同判)
    expect(p0.hand).toHaveLength(1); // OQ1 裁定:转化分支摸 1
    expect(p0.hand.some((c) => c.id === 'd1')).toBe(false); // 素材离手
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'd1')).toBe(false); // keeper:延时锦囊不消耗入堆
  });

  it('转b useCard 相位守卫:非出牌阶段转化分支拒(零部分执行,b540e20 引擎单点权威)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    game.getPhaseMachine().jumpTo('discard'); // 真相位轴拨离 play(useCard 权威守卫)
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(false);
    expect(p0.hand).toHaveLength(1); // cost 不耗
    expect(p0.hand.some((c) => c.id === 'd1')).toBe(true);
    expect(p2.judgeCards).toHaveLength(0); // 零落牌
  });
});

// ───────────────────────── AC-3 双弃分支真流 ─────────────────────────
describe('F053 AC-3:双弃分支(目标判定区有乐)', () => {
  it('双a cost♦+判定区乐双弃+摸 1(OQ1 裁定)+零转化(判定区清空)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p2.judgeCards = [makeCard('pre_le', '乐不思蜀', 'trick', 'spade', 6, 'delay')];
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    const hpBefore = p2.hp;
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(true);
    expect(p2.judgeCards).toHaveLength(0); // 判定区乐弃置
    expect(p0.hand).toHaveLength(1); // OQ1 裁定:双弃分支也摸 1
    expect(p0.hand.some((c) => c.id === 'd1')).toBe(false); // cost 离手
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'd1')).toBe(true); // cost 入弃堆
    expect(pile.some((c) => c.id === 'pre_le')).toBe(true); // 判定区乐入弃堆
    expect(p2.hp).toBe(hpBefore); // 零转化零伤害
  });

  it('双b 判别面:同布景乐存在性翻转分支走向(有乐双弃清空/无乐转化落牌)', async () => {
    const gameA = await freshGame();
    const p0a = gameA.getPlayer('p0')!;
    const p2a = gameA.getPlayer('p2')!;
    p2a.judgeCards = [makeCard('pre_le', '乐不思蜀', 'trick', 'spade', 6, 'delay')];
    p0a.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    await useSkill(gameA, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(p2a.judgeCards).toHaveLength(0); // 有乐→双弃清空

    const gameB = await freshGame();
    const p2b = gameB.getPlayer('p2')!;
    p2b.judgeCards = [];
    gameB.getPlayer('p0')!.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    await useSkill(gameB, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(p2b.judgeCards).toHaveLength(1); // 无乐→转化落牌
  });
});

// ───────────────────────── AC-4 限一次+零部分执行 ─────────────────────────
describe('F053 AC-4:limitOncePerTurn(F021 通用轴)', () => {
  it('限a 同回合第二次拒(onceKey=p0:jieguose 占用;换 cost 换目标同拒)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6), makeCard('d2', '闪', 'basic', 'diamond', 2)];
    const r1 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r1.executed).toBe(true);
    const r2 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p3'], cardIds: ['d2'] });
    expect(r2.executed).toBe(false); // F021 resolve 入口门,先于 cost/目标校验
    expect(p0.hand.some((c) => c.id === 'd2')).toBe(true); // d2 未耗
  });

  it('限b nextTurn 恢复:回合边界 onceSet 重置后可再发(5 人局绕回 p0)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6), makeCard('d2', '闪', 'basic', 'diamond', 2)];
    const r1 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r1.executed).toBe(true);
    for (let i = 0; i < 5; i++) await game.nextTurn(); // p0→p1→p2→p3→p4→p0
    const r2 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d2'] });
    expect(r2.executed).toBe(true);
  });

  it('限c 零部分执行:封手态转化 useCard 拒→cost 不耗/判定区零落牌/限一次不占(AC-8 联动)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    game.setExtraState(yijueHandLockedKey('p0'), true); // 义绝黑分支封手态(F052 三态)
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(false); // useCard 钩点①拒→整技拒
    expect(p0.hand).toHaveLength(1); // cost 不耗
    expect(p0.hand.some((c) => c.id === 'd1')).toBe(true);
    expect(p2.judgeCards).toHaveLength(0);
    expect(onceKeys(game).has('p0:jieguose')).toBe(false); // 限一次不占(resolve 零部分执行收口)
    // 门未占:解锁后重发成立
    game.setExtraState(yijueHandLockedKey('p0'), false);
    const r2 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r2.executed).toBe(true);
  });
});

// ───────────────────────── AC-5 摸牌钉(B3 时点语义) ─────────────────────────
describe('F053 AC-5:摸牌归属与时点(OQ1+B3)', () => {
  it('摸b 时点钉(F030-b×B3 复合):使用时点零无懈窗乐照置入+「使用」成立即摸 1;判定阶段唯一窗被抵消,已摸不回滚', async () => {
    const game = await freshGame({ nullifyWith: 'wx1' });
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    p2.hand = [makeCard('wx1', '无懈可击', 'trick', 'heart', 1)];
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(true);
    // F030-b(f030b-delay-nullify 红1 同判,官方口径「出牌时不可」):延时锦囊使用
    // 时点零窗——乐照置入判定区,wx1 不被消耗(初稿误按使用时可无懈写,实勘翻案)
    expect(p2.judgeCards).toHaveLength(1);
    expect(p2.judgeCards[0]!.id).toBe('d1');
    expect(p2.hand.some((c) => c.id === 'wx1')).toBe(true);
    expect(p0.hand).toHaveLength(1); // B3:「使用」成立即摸(d1 已耗,摸 1 净 +1)
    // 判定阶段唯一窗(官方口径「翻开判定牌之前」):无懈抵消→乐+无懈双入堆,已摸不回滚
    await game.nextTurn(); // p0→p1
    await game.nextTurn(); // p1→p2:p2 判定阶段 handleDelayedTricks 开唯一无懈窗
    expect(p2.judgeCards).toHaveLength(0); // 判定阶段被抵消
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'wx1')).toBe(true); // 无懈真牌入堆
    expect(pile.some((c) => c.id === 'd1')).toBe(true); // 被抵消乐主卡入堆(官方口径3)
    expect(p0.hand).toHaveLength(1); // B3:判定阶段抵消不回滚使用时点已摸的 1
  });
});

// ───────────────────────── AC-6 流离同构 ─────────────────────────
describe('F053 AC-6:流离零改动继承(jiedaqiao)', () => {
  // 夹具距离轴(实勘):5 人座环 p4→p0 距离 1(p2→p0=2 出不了基础杀);转移候选须
  // 在 p0 射程内(基础射程 1)=p1(距 p0 为 1,≠source p4,不在 slashTargetIds)。
  it('流a 转移真流:成为杀目标→发动窗+弃牌+转移 p1(skillTriggered;f039-liuli 全链同构)', async () => {
    const game = await freshGame({ liuliConfirm: true, discardId: 'cost1', redirectTarget: 'p1' });
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('cost1', '闪', 'basic', 'heart', 3)];
    game.getPlayer('p4')!.hand = [makeCard('slash1', '杀', 'basic', 'spade', 7)];
    const events: Array<{ to?: string }> = [];
    game.getEventBus().on('skillTriggered', (e: { data?: { skillId?: string; redirectedSlashTo?: string } }) => {
      if (e.data?.skillId === 'liuli') events.push({ to: e.data.redirectedSlashTo });
    });
    const r = await game.useCard('p4', 'slash1', ['p0']);
    expect(r.success).toBe(true);
    expect(events.some((e) => e.to === 'p1')).toBe(true); // 转移成立
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'cost1')).toBe(true); // 弃牌入堆
    expect(p0.hp).toBe(p0.maxHp); // 界大乔无伤
    expect(game.getPlayer('p1')!.hp).toBe(game.getPlayer('p1')!.maxHp - 1); // 新目标承伤
  });

  it('流b 失效门回归面(B5/nit4c):失效态杀目标流离零窗,杀原路结算', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('cost1', '闪', 'basic', 'heart', 3)];
    game.getPlayer('p4')!.hand = [makeCard('slash1', '杀', 'basic', 'spade', 7)];
    game.setExtraState(yijueSkillDisabledKey('p0'), true); // 失效态(isSkillInvalidated 单源谓词)
    let liuliWindowSeen = false;
    game.setResponseProvider({
      askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
        if (prompt.skillOptions?.some((s) => s.skillId === 'liuli') || prompt.message?.includes('流离')) {
          liuliWindowSeen = true;
        }
        return { playerId: player.id, type: 'none' };
      },
    });
    const hpBefore = p0.hp;
    const r = await game.useCard('p4', 'slash1', ['p0']);
    expect(r.success).toBe(true);
    expect(liuliWindowSeen).toBe(false); // 零窗(nit4c G3 门)
    expect(p0.hp).toBe(hpBefore - 1); // 杀原路结算(无闪应答)
  });
});

// ───────────────────────── AC-7 AI 轴 ─────────────────────────
describe('F053 AC-7:AI v1(义绝同款保守)', () => {
  it('AIa 敌向转化:敌判定区无乐→提案(targetIds=敌方,cardIds=♦载荷)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '闪', 'basic', 'diamond', 2)]; // ♦闪:非主动牌,不与出牌分支串扰
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') {
      expect(action.skillId).toBe('jieguose');
      expect(action.targetIds).toEqual(['p2']); // 第一敌(反贼,判定区无乐)
      expect(action.cardIds).toEqual(['d1']); // cost 载荷(缺载荷=死分支,缔盟教训)
    }
  });

  it('AIb 盟友净化:全敌已有乐(转化不可用)+队友判定区有乐→双弃提案', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    const le = (id: string) => makeCard(id, '乐不思蜀', 'trick', 'spade', 6, 'delay');
    game.getPlayer('p2')!.judgeCards = [le('le2')];
    game.getPlayer('p3')!.judgeCards = [le('le3')];
    game.getPlayer('p4')!.judgeCards = [le('le4')]; // 全敌有乐:转化分支不可用(同名守卫必拒)
    game.getPlayer('p1')!.judgeCards = [le('le1')]; // 队友(忠臣)被乐:净化靶
    p0.hand = [makeCard('d1', '闪', 'basic', 'diamond', 2)];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') {
      expect(action.skillId).toBe('jieguose');
      expect(action.targetIds).toEqual(['p1']); // 盟友净化
      expect(action.cardIds).toEqual(['d1']);
    }
  });

  it('AIc onceSet 占用→不提案(防 useSkill 拒面无效提案;yijue 同款)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '闪', 'basic', 'diamond', 2)];
    game.setExtraState(ONCE_PER_TURN_KEY, new Set<string>(['p0:jieguose']));
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    if (action.type === 'useSkill') {
      expect(action.skillId).not.toBe('jieguose');
    } else {
      expect(action.type).not.toBe('useSkill');
    }
  });

  it('AId 无♦手牌→不提案(资格门)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('h1', '闪', 'basic', 'heart', 2)];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    if (action.type === 'useSkill') {
      expect(action.skillId).not.toBe('jieguose');
    }
  });

  it('AIe ♦ cost 择优(修单 nit-1,reviewer P9b/c 缺口闭合):♦中取 discardValue 最低——[闪♦,桃♦]→闪(dv8<dv9),不随手牌序翻转(满血 cardValue 轴,nit4d 标题勘正)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [
      makeCard('d_tao', '桃', 'basic', 'diamond', 9),
      makeCard('d_shan', '闪', 'basic', 'diamond', 2),
    ];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') {
      expect(action.skillId).toBe('jieguose');
      expect(action.cardIds).toEqual(['d_shan']); // dv(闪)=8 < dv(桃)=9(满血 cardValue 轴)
    }
  });

  it('AIe-b lowHp 轴(nit4d nit-1 判别面补钉,000112 探针配方):hp=1+[闪♦,杀♦]+p4 +1马→取杀(dv10<20),满血对照取闪(dv8<10)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [
      makeCard('d_shan2', '闪', 'basic', 'diamond', 2),
      makeCard('d_sha2', '杀', 'basic', 'diamond', 6),
    ];
    // +1 马是必要布景:不装时 p4(唯一距离 1 的敌)在杀射程内,出牌循环先出杀,
    // 轮不到 decideSkillUsage(000112 探针 A/B 实证,hp=1 也照出)——装马让唯一
    // 邻位敌脱射程,出牌循环无杀可出,才落到 jieguose cost 择优面。
    game.getPlayer('p4')!.equipment.horsePlus = makeCard('mh1', '绝影', 'equip', 'spade', 5, 'horsePlus');
    const engine = new AIDecisionEngine(game);
    // 满血对照:cardValue 轴——dv(闪)=8 < dv(杀)=10 → 取闪
    p0.hp = p0.maxHp;
    let action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') expect(action.cardIds).toEqual(['d_shan2']);
    // 低血(hp≤2):discardValue 轴——dv(闪)=20 > dv(杀)=10 → 取杀
    // (「低血保闪」=♦ 内相对择优非绝对门;此钉守 lowHp 轴本身,刀验 lowHp 关闭→翻取闪=红)
    p0.hp = 1;
    action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') expect(action.cardIds).toEqual(['d_sha2']);
  });
});

// ───────────────────────── AC-8 义绝交互(失效轴) ─────────────────────────
describe('F053 AC-8:义绝失效轴(canTrigger 单点 gate)', () => {
  it('失a 失效态整技拒:零 cost 消耗/零落牌/零摸牌(门先于 handler)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    game.setExtraState(yijueSkillDisabledKey('p0'), true);
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(false); // canTrigger 失效 gate(F052 单点)
    expect(p0.hand).toHaveLength(1);
    expect(p0.hand.some((c) => c.id === 'd1')).toBe(true);
    expect(p2.judgeCards).toHaveLength(0);
  });
});

// ───────────────────────── AC-9 边界 ─────────────────────────
describe('F053 AC-9:边界钉', () => {
  it('边a 目标死亡拒(零副作用)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    game.getPlayer('p2')!.isDead = true;
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r.executed).toBe(false);
    expect(p0.hand).toHaveLength(1);
  });

  it('边b 自指拒-转化分支(一名其他角色;判别力在 useCard SELF_TARGET_FORBIDDEN 后盾——handler 轴3 守卫面的钉=边e[修单-1 Nc 缺口])', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p0'], cardIds: ['d1'] });
    expect(r.executed).toBe(false);
    expect(p0.hand).toHaveLength(1);
  });

  it('边c 双界大乔并存:once 键绑 actor(F043 定案4/F021 键形)+轴1 自己回合门+自回合独立发动', async () => {
    const game = await freshGame();
    const p1 = game.getPlayer('p1')!;
    p1.heroId = 'jiedaqiao'; // 第二只界大乔(f039 ganning 换将先例)
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    p1.hand = [makeCard('d2', '闪', 'basic', 'diamond', 2)];
    const r1 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d1'] });
    expect(r1.executed).toBe(true);
    // 键形钉:占用键绑 actor=`p0:jieguose`(F021 markOncePerTurn 单源),无裸技能键
    expect(onceKeys(game).has('p0:jieguose')).toBe(true);
    expect([...onceKeys(game)].filter((k) => k.endsWith(':jieguose'))).toEqual(['p0:jieguose']);
    // 轴1 自己回合门:第二持有者非自己回合拒(初稿误在 p0 回合内令 p1 发动;
    // active 技自己回合是 handler 正确语义)——拒面零耗不占
    const rOff = await useSkill(game, 'p1', 'jieguose', { targetIds: ['p3'], cardIds: ['d2'] });
    expect(rOff.executed).toBe(false);
    expect(p1.hand.some((c) => c.id === 'd2')).toBe(true);
    expect(onceKeys(game).has('p1:jieguose')).toBe(false);
    // 自回合独立发动:键互不串扰(p1 自回合,键 p1:jieguose 全新,占用不辐射)
    await game.nextTurn(); // p0→p1(onceSet 回合边界重置,p1 成为当前回合角色)
    const r2 = await useSkill(game, 'p1', 'jieguose', { targetIds: ['p3'], cardIds: ['d2'] });
    expect(r2.executed).toBe(true);
    expect(onceKeys(game).has('p1:jieguose')).toBe(true);
  });

  it('边d cost 非♦伪造拒(零副作用;花色轴权威校验)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('h1', '杀', 'basic', 'heart', 6)];
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['h1'] });
    expect(r.executed).toBe(false);
    expect(p0.hand).toHaveLength(1); // 伪造 cost 不耗
    expect(p2.judgeCards).toHaveLength(0);
    expect(onceKeys(game).has('p0:jieguose')).toBe(false);
  });

  it('边e 自指双弃钉(修单-1,reviewer Nc 缺口闭合):自己判定区有乐+伪造自指载荷→拒+零耗+乐留+不占限一次(handler 轴3 唯一守卫面——双弃分支无 useCard 后盾)', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    p0.judgeCards = [makeCard('le0', '乐不思蜀', 'trick', 'spade', 6, 'delay')];
    p0.hand = [makeCard('d1', '杀', 'basic', 'diamond', 6)];
    const r = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p0'], cardIds: ['d1'] });
    expect(r.executed).toBe(false); // handler 轴3 自指拒(P1 探针现码亲证)
    expect(p0.judgeCards).toHaveLength(1); // 自家乐不被自净化
    expect(p0.hand).toHaveLength(1); // cost 零耗
    expect(onceKeys(game).has('p0:jieguose')).toBe(false); // 不占限一次
  });

  it('边f OQ2 手牌 only handler 权威钉(修单-2,reviewer Ne 缺口闭合):♦装备区素材拒+♦装备牌在手牌合法 cost', async () => {
    const game = await freshGame();
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    p0.equipment.weapon = makeCard('eq_d', '诸葛连弩', 'equip', 'diamond', 1, 'weapon');
    const r1 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['eq_d'] });
    expect(r1.executed).toBe(false); // 装备区素材非手牌——轴2 手牌查找拒(resolve 无通用 cost 校验,handler 唯一权威)
    expect(onceKeys(game).has('p0:jieguose')).toBe(false);
    expect(p2.judgeCards).toHaveLength(0);
    p0.equipment.weapon = undefined;
    p0.hand = [makeCard('d_eq', '诸葛连弩', 'equip', 'diamond', 1, 'weapon')];
    const r2 = await useSkill(game, 'p0', 'jieguose', { targetIds: ['p2'], cardIds: ['d_eq'] });
    expect(r2.executed).toBe(true); // ♦装备牌在手牌=「一张♦️牌」合法 cost(OQ2 缺省手牌)
    expect(p2.judgeCards).toHaveLength(1);
  });
});

// ───────────────────────── AC-10 防绕行(B2) ─────────────────────────
describe('F053 AC-10:防绕行钉(声明式直连 fail-closed)', () => {
  it('authorizeTransform(jiedaqiao,♦,"乐不思蜀")→undefined;对照标准大乔成立(护栏不误杀)', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    const diamond = makeCard('d1', '杀', 'basic', 'diamond', 6);
    expect(game.authorizeTransform(p0, diamond, '乐不思蜀')).toBeUndefined(); // 无 playAs 声明
    expect(game.authorizeTransform(p0, diamond, '杀')).toBeUndefined(); // 任意名直连均 fail-closed
    // 对照:标准大乔 guose 声明通道不误杀(界版覆盖不辐射标准将)
    game.getPlayer('p1')!.heroId = 'daqiao';
    const p1 = game.getPlayer('p1')!;
    expect(game.authorizeTransform(p1, diamond, '乐不思蜀')).toBeDefined();
  });

  it('归属轴作用域护栏(修单-3,reviewer P3 缺口闭合):第四参只认已注册 handler 技——非 handler 技(含持有技 liuli/他将声明技 guose)一律 undefined,合法 handler 技对照放行', () => {
    const game = freshGameSync();
    const p0 = game.getPlayer('p0')!;
    const heart = makeCard('h1', '桃', 'basic', 'heart', 6);
    expect(game.authorizeTransform(p0, heart, '杀', 'hand', 'liuli')).toBeUndefined(); // 持有但无 handler 注册(显式驱动技非本轴授权面)
    expect(game.authorizeTransform(p0, heart, '杀', 'hand', 'guose')).toBeUndefined(); // 他将声明式 playAs 技同拒
    expect(game.authorizeTransform(p0, heart, '杀', 'hand', 'bu存在技')).toBeUndefined(); // 不存在 id 同拒
    expect(game.authorizeTransform(p0, heart, '杀', 'hand', 'jieguose')).toBeDefined(); // 对照:合法 handler 技+持有在位=放行(转a 真流同面)
  });
});

/** 同步 freshGame(AI/授权钉无需窗,无 provider 依赖;start 浮 promise 同 f052 先例) */
function freshGameSync(): Game {
  const game = new Game({ players: PLAYERS, mode: 'identity-5' });
  game.setResponseProvider({
    askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => ({
      playerId: player.id,
      type: 'none',
    }),
  });
  game.start();
  for (const p of game.getAlivePlayers()) p.hand = [];
  return game;
}
