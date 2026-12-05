// F052 批2 红绿相——义绝全链(展示窗+失效轴+封手轴+♥️杀+1+AI 政策)
// scope: docs/features/F052-jie-guanyu-yijue.md(spec v1,reviewer 000347 放行 OQ 六裁定;
//        批2 实勘清单 a/b/c 随本批落地钉)
// 钉面:
//   AC-1 DSL:yijue 注册(active+phaseStart:play+limitOncePerTurn+cost zones hand/equipment)
//   AC-2 红分支:cost 弃置(手/装备)→目标自选展示→获得真牌+可选回复窗(拒/满血免窗/无手牌零副作用拒)
//   AC-3 黑分支三态:失效(canTrigger 单点 gate,locked 豁免,实勘a 缺参 fail-open,自动链真流)
//        +封手(三钩点:useCard 手牌源含 asName 转化/takeResponseCard hand 分支/askForPeach
//        hand 分支;装备素材轴+弃置面不受扰)+nextTurn 三态清理
//   AC-4 伤害加性(实勘c):1+酒+义绝 三者同中=3(突变刀专钉),花色/pair 条件单元 1,转化♥️组合 2
//   AC-5 limitOncePerTurn:同回合二次拒(resolve 入口 F021 通用轴)
//   AC-6 AI 政策(OQ6):敌方有手牌才发动+不指队友+封手 AI 决策层收口
//   实勘b:declarative playAs 通道手牌素材封手 gate(playCard cost 不经 canUseCard 的补口)
// 突变刀(绿相后独立复刻):砍失效 gate→禁技仍触发红/砍封手钩点→封手牌仍可用红/
//   砍♥️条件→任意杀+1 红/砍加性展开→酒+义绝≠3 红
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, HeroRegistry } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import { AIDecisionEngine } from '../src/ai/AIDecisionEngine.js';
import type { Card, GamePrompt, PlayerConfig } from '../src/core/types.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';
import type { Player } from '../src/core/types.js';
import { isOncePerGameUsed } from '../src/skills/SkillResolver.js';

// 义绝三态契约键(字符串字面量钉死,实现侧 yijue.ts key builder 同源)
const KEY_DISABLED = (id: string) => `yijueSkillDisabled_${id}`;
const KEY_HANDLOCK = (id: string) => `yijueHandLocked_${id}`;
const KEY_BONUS_PAIRS = 'yijueSlashBonusPairs';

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

// 布景:identity-5 seat0=lord 起手——p0=界关羽(当前回合,射程1);
// p1=曹操 忠臣 distance1(奸雄 damageAfter 自动链失效真流钉/伤害对照)
// p2=吕布 反贼 distance2(AI 封手收口钉:出牌循环白跑面,p2→p1 dist1 在射程)
// p3=赵云 反贼 distance2(龙胆 asName 转化封手钉+打出响应钩点②钉,p3→p2 dist1)
// p4=华佗 内奸 distance1(黑分支主锁靶:青囊手动失效钉+急救装备轴不受扰钉)
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
  { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

// nit4 布景:p1 换庞统(涅槃持有者=失效×濒死交互靶),distance 序与 PLAYERS 同构
const PLAYERS_NIT4: PlayerConfig[] = [
  { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
  { id: 'p1', name: '庞统', heroId: 'pangtong', faction: 'wei' },
  { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
  { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
  { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
];

interface PromptRecord {
  prompt: GamePrompt;
  player: Player;
}

/** 桩 provider:按窗型分诊(展示窗/确认窗/转移目标窗/濒死桃窗),records 记录窗下发轨迹 */
function makeStub(
  opts: {
    showCardId?: string; // chooseFromRevealed:目标展示选择(缺省=首张兜底)
    confirmHeal?: boolean; // optionalConfirm:确认窗一律确认(echo skillOptions[0].skillId)
    redirectTarget?: string; // chooseTarget:转移目标窗应答(nit4c 下g 流离;缺省=空=不转移)
    peachFor?: Record<string, { card: Card; asName?: string }>; // 濒死桃窗按应答者
    records: PromptRecord[];
  },
): ResponseProvider {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player): Promise<CardResponse> => {
      opts.records.push({ prompt, player });
      if (prompt.type === 'chooseFromRevealed') {
        if (opts.showCardId) return { playerId: player.id, type: 'none', chosenCardId: opts.showCardId };
        return { playerId: player.id, type: 'none', chosenCardId: prompt.cards?.[0]?.id };
      }
      if (prompt.type === 'optionalConfirm') {
        if (opts.confirmHeal) return { playerId: player.id, type: 'none', skillId: prompt.skillOptions?.[0]?.skillId };
        return { playerId: player.id, type: 'none' };
      }
      if (prompt.type === 'chooseTarget') {
        // nit4c 下g:流离转移目标窗(f039-liuli 同型 message 含「流离」;全量应答 OK——
        // 本文件场景 chooseTarget 仅流离窗,缺省空数组=转移不成立,与修前行为同)
        return { playerId: player.id, type: 'none', targetIds: opts.redirectTarget ? [opts.redirectTarget] : [] };
      }
      if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('peach')) {
        // 濒死求桃窗(askForPeachInDying:respondCard+types['peach'(+'wine')]);
        // 杀/闪响应窗 types 不同不误中
        const offer = opts.peachFor?.[player.id];
        if (offer) {
          return { playerId: player.id, type: 'peach', card: offer.card, asName: offer.asName } as CardResponse;
        }
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

function freshGame(players: PlayerConfig[]): Game {
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) p.hand = []; // 密闭化(F046 纪律)
  return game;
}

/** 与 server OfflineGameMode/GameRoom useSkill 路由同构的调用面(canTrigger 前置+resolve) */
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

/** 黑分支布景:owner 锁 targetId(展示♠=黑),返回后 target 处于失效+封手+加成三态 */
async function lockTarget(game: Game, targetId: string): Promise<void> {
  const p0 = game.getPlayer('p0')!;
  const t = game.getPlayer(targetId)!;
  const cost = makeCard(`cost-${targetId}`, '杀', 'basic', 'club');
  const shown = makeCard(`shown-${targetId}`, '闪', 'basic', 'spade');
  p0.hand = [cost];
  t.hand = [shown];
  game.setResponseProvider(makeStub({ showCardId: shown.id, records: [] }));
  const r = await useSkill(game, 'p0', 'yijue', { targetIds: [targetId], cardIds: [cost.id] });
  if (!r.executed) throw new Error(`义绝黑分支布景失败(${targetId})`);
}

describe('F052 批2 AC-1:义绝 DSL 注册', () => {
  it('jieguanyu 携 yijue:active+phaseStart:play+limitOncePerTurn+cost zones(手/装备)', () => {
    const def = getHeroById('jieguanyu')!.skills.find((s) => s.id === 'yijue');
    expect(def).toBeDefined();
    expect(def!.name).toBe('义绝');
    expect(def!.type).toBe('active');
    expect(def!.trigger).toBe('phaseStart:play');
    expect(def!.limitOncePerTurn).toBe(true);
    expect(def!.cost?.[0]).toMatchObject({ type: 'discardCards', zones: ['hand', 'equipment'] });
  });
});

describe('F052 批2 AC-2:义绝红分支(获得+可选回复)', () => {
  let game: Game;
  let records: PromptRecord[];
  beforeEach(() => {
    game = freshGame(PLAYERS);
    records = [];
  });

  it('红a cost 手牌弃置+目标展示红牌→获得真牌+skillTriggered 全载荷', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const cost = makeCard('c1', '杀', 'basic', 'spade');
    const shown = makeCard('s1', '闪', 'basic', 'diamond');
    p0.hand = [cost];
    p1.hand = [shown];
    game.setResponseProvider(makeStub({ showCardId: shown.id, records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    expect(r.executed).toBe(true);
    expect(p0.hand.some((c) => c.id === 's1')).toBe(true); // 红牌移交界关羽手牌
    expect(p1.hand.length).toBe(0);
    expect(game.getDiscardPile().some((c) => c.id === 'c1')).toBe(true); // cost 入堆
    const ev = game.getEventBus().getHistory().find((e) => e.type === 'skillTriggered' && e.data.skillId === 'yijue');
    expect(ev).toBeDefined();
    expect(ev!.data).toMatchObject({ player: 'p0', target: 'p1', shownCardSuit: 'diamond', branch: 'red' });
  });

  it('红b 受伤目标+确认窗→回复1体力(askForSkillConfirm 可选窗)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hp = 2;
    const cost = makeCard('c2', '杀', 'basic', 'spade');
    const shown = makeCard('s2', '闪', 'basic', 'heart');
    p0.hand = [cost];
    p1.hand = [shown];
    game.setResponseProvider(makeStub({ showCardId: shown.id, confirmHeal: true, records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    expect(r.executed).toBe(true);
    expect(p1.hp).toBe(3);
    expect(records.some((x) => x.prompt.type === 'optionalConfirm')).toBe(true);
  });

  it('红c 确认窗拒绝→只获得不回复(「你可以」语义)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hp = 2;
    const cost = makeCard('c3', '杀', 'basic', 'spade');
    const shown = makeCard('s3', '闪', 'basic', 'diamond');
    p0.hand = [cost];
    p1.hand = [shown];
    game.setResponseProvider(makeStub({ showCardId: shown.id, confirmHeal: false, records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    expect(r.executed).toBe(true);
    expect(p1.hp).toBe(2); // 不回复
    expect(p0.hand.some((c) => c.id === 's3')).toBe(true); // 获得仍成立
  });

  it('红d 满血目标→零回复窗(窗不下发,免噪声)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const cost = makeCard('c4', '杀', 'basic', 'spade');
    const shown = makeCard('s4', '闪', 'basic', 'diamond');
    p0.hand = [cost];
    p1.hand = [shown];
    game.setResponseProvider(makeStub({ showCardId: shown.id, confirmHeal: true, records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    expect(r.executed).toBe(true);
    expect(records.some((x) => x.prompt.type === 'optionalConfirm')).toBe(false);
  });

  it('红e cost 装备区弃置(zones 轴:官方「弃置一张牌」含装备)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const armor = makeCard('e1', '八卦阵', 'equip', 'spade');
    p0.equipment.armor = armor;
    p0.hand = [];
    const shown = makeCard('s5', '闪', 'basic', 'diamond');
    p1.hand = [shown];
    game.setResponseProvider(makeStub({ showCardId: shown.id, records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: ['e1'] });
    expect(r.executed).toBe(true);
    expect(p0.equipment.armor).toBeUndefined(); // 装备卸槽入堆
    expect(game.getDiscardPile().some((c) => c.id === 'e1')).toBe(true);
  });

  it('红f 展示窗权=目标自选(OQ1:窗发给 target,候选=目标手牌)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const cost = makeCard('c6', '杀', 'basic', 'spade');
    const shown = makeCard('s6', '闪', 'basic', 'diamond');
    p0.hand = [cost];
    p1.hand = [shown, makeCard('s6b', '桃', 'basic', 'heart')];
    game.setResponseProvider(makeStub({ showCardId: shown.id, records }));

    await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    const showWindow = records.find((x) => x.prompt.type === 'chooseFromRevealed');
    expect(showWindow).toBeDefined();
    expect(showWindow!.player.id).toBe('p1'); // 窗发给目标(非技能主)
    expect(showWindow!.prompt.cards?.map((c) => c.id)).toContain('s6b'); // 候选=目标手牌
    expect(p0.hand.some((c) => c.id === 's6')).toBe(true); // 目标自选面被尊重
  });

  it('红g 目标无手牌→整体拒绝零副作用(cost 不弃,「展示一张手牌」前提不成立)', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const cost = makeCard('c7', '杀', 'basic', 'spade');
    p0.hand = [cost];
    p1.hand = [];
    game.setResponseProvider(makeStub({ records }));

    const r = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost.id] });
    expect(r.executed).toBe(false);
    expect(p0.hand.length).toBe(1); // cost 未弃(零部分执行)
  });
});

describe('F052 批2 AC-3:义绝黑分支三态(失效+封手)', () => {
  let game: Game;
  beforeEach(() => {
    game = freshGame(PLAYERS);
  });

  it('黑a 失效轴:canTrigger 单点 gate——非锁定技拒,locked 豁免,unlock 复原', async () => {
    await lockTarget(game, 'p1');
    const resolver = game.getSkillResolver();
    const evJianxiong = { type: 'damageAfter', data: { target: 'p1' }, timestamp: Date.now(), cancelled: false } as never;
    expect(resolver.canTrigger('jianxiong', evJianxiong, 'p1', game)).toBe(false);
    // locked 豁免(咆哮 def.type=locked;holder 持有权不在 canTrigger 契约面,gate 单元语义钉)
    const evPhase = { type: 'phaseStart', data: { phase: 'play' }, timestamp: Date.now(), cancelled: false } as never;
    expect(resolver.canTrigger('paoxiao', evPhase, 'p1', game)).toBe(true);
    // 解除复原
    game.setExtraState(KEY_DISABLED('p1'), false);
    expect(resolver.canTrigger('jianxiong', evJianxiong, 'p1', game)).toBe(true);
  });

  it('黑b 实勘a fail-open:缺 game/holderId 参(legacy 直调红线)——失效态不误杀', async () => {
    await lockTarget(game, 'p1');
    const resolver = game.getSkillResolver();
    const ev = { type: 'damageAfter', data: { target: 'p1' }, timestamp: Date.now(), cancelled: false } as never;
    // 双参直调(无 game 无 holderId)——fail-open 放行,不因缺参误杀全技链
    expect(resolver.canTrigger('jianxiong', ev)).toBe(true);
  });

  it('黑c 自动链真流:失效 p1 奸雄不再触发(伤害牌不入手);对照组未失效获牌', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const slash = makeCard('at1', '杀', 'basic', 'spade');
    p0.hand = [slash];
    game.setResponseProvider(makeStub({ records: [] }));
    // 对照组:未失效→奸雄获得伤害牌
    await game.useCard('p0', 'at1', ['p1']);
    expect(p1.hand.some((c) => c.id === 'at1')).toBe(true);
    // 落失效:清手重布,奸雄拒触发(清 p0 限一次杀计数——同回合第二发布景轴)
    game.setExtraState(KEY_DISABLED('p1'), true);
    game.setExtraState('slashUsedThisTurn_p0', 0);
    p1.hand = [];
    const slash2 = makeCard('at2', '杀', 'basic', 'club');
    p0.hand = [slash2];
    await game.useCard('p0', 'at2', ['p1']);
    expect(p1.hand.length).toBe(0); // 伤害牌落弃堆不入手
    expect(game.getDiscardPile().some((c) => c.id === 'at2')).toBe(true);
  });

  it('黑d 封手钩点①:useCard 手牌源拒(杀;hand 完整零副作用)', async () => {
    await lockTarget(game, 'p1');
    const p1 = game.getPlayer('p1')!;
    const slash = makeCard('h1', '杀', 'basic', 'club');
    p1.hand = [slash];
    const r = await game.useCard('p1', 'h1', ['p0']); // p1→p0 distance1
    expect(r.success).toBe(false);
    expect(p1.hand.length).toBe(1); // 手牌完整
  });

  it('黑e 封手钩点①asName:转化使用=使用手牌,同拒(龙胆 闪当杀,p3→p2 dist1)', async () => {
    await lockTarget(game, 'p3');
    const p3 = game.getPlayer('p3')!;
    const dodge = makeCard('h2', '闪', 'basic', 'diamond');
    p3.hand = [dodge];
    const r = await game.useCard('p3', 'h2', ['p2'], { asName: '杀' }); // p3→p2 distance1
    expect(r.success).toBe(false);
    expect(p3.hand.length).toBe(1);
  });

  it('黑f 封手钩点②:takeResponseCard 手牌源打出拒(响应窗闪;hand 完整)', async () => {
    await lockTarget(game, 'p3');
    const p3 = game.getPlayer('p3')!;
    const dodge = makeCard('h3', '闪', 'basic', 'diamond');
    p3.hand = [dodge];
    const taken = await game.takeResponseCard('p3', 'h3', { types: ['dodge'] });
    expect(taken).toBeUndefined();
    expect(p3.hand.length).toBe(1); // 打出拒,手牌完整
  });

  it('黑g 封手钩点③:濒死自救手牌桃拒(封手者桃救不了自己→死亡流续行)', async () => {
    await lockTarget(game, 'p1');
    const p1 = game.getPlayer('p1')!;
    const peach = makeCard('h4', '桃', 'basic', 'heart');
    p1.hand = [peach];
    p1.hp = 1;
    game.setResponseProvider(makeStub({ peachFor: { p1: { card: peach } }, records: [] }));
    // 修单 P1(批2 回审):伤害 2→1——伤害 2 下一张桃只回到 0 仍濒死,死亡与钩点③
    // 在不在无关(reviewer 砍钩点③复刻 0 红=假绿);伤害 1 时桃恰可救,钩点③被砍
    // 即翻存活→钉面咬合(探针实证:HEAD 死亡/砍钩点③存活)
    await game.damage({ source: 'p0', target: 'p1', amount: 1, element: 'normal' });
    expect(p1.isDead).toBe(true); // 手牌桃被拒→无救援→死亡
  });

  it('黑h 装备素材轴不受扰:封手华佗红装当桃仍可救(钩点③只锁手牌分支)', async () => {
    // 锁 p4(华佗),p2 濒死,p4 红装备+急救(你的回合外,p0 当前回合=回合外成立)
    // nit4b 布景降级:仅封手键(handLocked,无 disabled)——原 lockTarget 全态布景在
    // 失效轴×授权单点补口后会把「装备素材可用」翻红(失效态装备素材被授权面拒=新钉
    // 面,见 nit4b 下c);本钉义=「封手不波及装备素材」,只该锁手牌轴(混区钉同款
    // 仅封手键先例)。钩点③断言面不变(hand 空+红装走装备分支)。
    game.setExtraState(KEY_HANDLOCK('p4'), true);
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    const redArmor = makeCard('h5', '八卦阵', 'equip', 'heart');
    p4.equipment.armor = redArmor;
    p4.hand = [];
    p2.hp = 1;
    game.setResponseProvider(makeStub({ peachFor: { p4: { card: redArmor, asName: '桃' } }, records: [] }));
    await game.damage({ source: 'p0', target: 'p2', amount: 1, element: 'normal' }); // hp1→0→桃回1(一桃脱险)
    expect(p2.isDead).toBe(false); // 装备轴急救成立(封手不波及装备素材)
    expect(p2.hp).toBe(1);
    expect(p4.equipment.armor).toBeUndefined();
  });

  it('黑i 弃置面不受扰:封手者仍可被弃牌(cost/弃牌阶段语义≠使用/打出)', async () => {
    await lockTarget(game, 'p1');
    const p1 = game.getPlayer('p1')!;
    const junk = makeCard('h6', '闪', 'basic', 'club');
    p1.hand = [junk];
    const discarded = game.discardCards('p1', ['h6']);
    expect(discarded.length).toBe(1); // 弃置不受封手锁
    expect(p1.hand.length).toBe(0);
  });

  it('黑j nextTurn 三态清理:回合边界失效/封手/加成全复位', async () => {
    await lockTarget(game, 'p1');
    expect(game.getExtraState(KEY_DISABLED('p1'))).toBeTruthy();
    expect(game.getExtraState(KEY_HANDLOCK('p1'))).toBeTruthy();
    await game.nextTurn();
    expect(game.getExtraState(KEY_DISABLED('p1'))).toBeFalsy();
    expect(game.getExtraState(KEY_HANDLOCK('p1'))).toBeFalsy();
    expect(game.getExtraState(KEY_BONUS_PAIRS)).toBeFalsy();
  });
});

describe('F052 批2 AC-4:♥️杀伤害加性展开(实勘c:1+酒+义绝)', () => {
  let game: Game;
  beforeEach(() => {
    game = freshGame(PLAYERS);
  });

  it('伤a 义绝♥️杀 vs 失效目标→2 伤(1+1;p4 dist1 在射程)', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p4 = game.getPlayer('p4')!;
    const slash = makeCard('d1', '杀', 'basic', 'heart');
    p0.hand = [slash];
    const before = p4.hp;
    await game.useCard('p0', 'd1', ['p4']);
    expect(before - p4.hp).toBe(2);
  });

  it('伤b ♠️杀 vs 失效目标→1 伤(花色条件在消费点)', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p4 = game.getPlayer('p4')!;
    const slash = makeCard('d2', '杀', 'basic', 'spade');
    p0.hand = [slash];
    const before = p4.hp;
    await game.useCard('p0', 'd2', ['p4']);
    expect(before - p4.hp).toBe(1);
  });

  it('伤c ♥️杀 vs 非目标→1 伤(pair 条件:yijueSlashBonusPairs 键控)', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!; // p1 dist1,未被锁
    const slash = makeCard('d3', '杀', 'basic', 'heart');
    p0.hand = [slash];
    const before = p1.hp;
    await game.useCard('p0', 'd3', ['p1']);
    expect(before - p1.hp).toBe(1);
  });

  it('伤d 三者同中=3:酒+♥️杀+失效目标(加性展开专钉,突变刀咬合面)', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p4 = game.getPlayer('p4')!;
    const wine = makeCard('d4w', '酒', 'basic', 'spade');
    p0.hand = [wine];
    expect((await game.useCard('p0', 'd4w', [])).success).toBe(true);
    const slash = makeCard('d4', '杀', 'basic', 'heart');
    p0.hand = [slash];
    const before = p4.hp;
    await game.useCard('p0', 'd4', ['p4']);
    expect(before - p4.hp).toBe(3); // 1+酒1+义绝1(嵌套三元只会给 2)
  });

  it('伤e 酒+♠杀 vs 失效目标→2 伤(酒单元)', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p4 = game.getPlayer('p4')!;
    const wine = makeCard('d5w', '酒', 'basic', 'club');
    p0.hand = [wine];
    await game.useCard('p0', 'd5w', []);
    const slash = makeCard('d5', '杀', 'basic', 'spade');
    p0.hand = [slash];
    const before = p4.hp;
    await game.useCard('p0', 'd5', ['p4']);
    expect(before - p4.hp).toBe(2);
  });

  it('伤f 武圣①×义绝组合:♥️桃当杀(转化花色随素材)vs 失效目标→2 伤', async () => {
    await lockTarget(game, 'p4');
    const p0 = game.getPlayer('p0')!;
    const p4 = game.getPlayer('p4')!;
    const peach = makeCard('d6', '桃', 'basic', 'heart');
    p0.hand = [peach];
    const before = p4.hp;
    const r = await game.useCard('p0', 'd6', ['p4'], { asName: '杀' }); // p4 dist1 在射程,转化授权①成立
    expect(r.success).toBe(true);
    expect(before - p4.hp).toBe(2); // ♥️素材→转化杀吃义绝+1(C5 花色随素材)
  });
});

describe('F052 批2 AC-5:limitOncePerTurn(出牌阶段限一次)', () => {
  it('同回合第二次义绝拒(F021 通用轴 resolve 入口门;无 cost 牌双保险拒)', async () => {
    const game = freshGame(PLAYERS);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const cost1 = makeCard('l1', '杀', 'basic', 'spade');
    const shown1 = makeCard('l1s', '闪', 'basic', 'diamond');
    p0.hand = [cost1];
    p1.hand = [shown1];
    game.setResponseProvider(makeStub({ showCardId: shown1.id, records: [] }));
    expect((await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [cost1.id] })).executed).toBe(true);
    // 第二次:有目标有手牌,限一次门应拒(若只走 cost 校验则语义塌缩为资源门)
    const junk = makeCard('l2', '闪', 'basic', 'club');
    const shown2 = makeCard('l2s', '闪', 'basic', 'club');
    p0.hand = [junk];
    p1.hand = [shown2];
    game.setResponseProvider(makeStub({ showCardId: shown2.id, records: [] }));
    const r2 = await useSkill(game, 'p0', 'yijue', { targetIds: ['p1'], cardIds: [junk.id] });
    expect(r2.executed).toBe(false);
  });
});

describe('F052 批2 AC-6:AI 政策(OQ6 简单保守)', () => {
  it('AIa 敌方有手牌→提案义绝(targetIds=敌方,cardIds=弃牌载荷,不指队友)', () => {
    const game = freshGame(PLAYERS);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p0.hand = [makeCard('a2', '闪', 'basic', 'club')]; // 黑牌:武圣①不提案(无红素材),直落义绝分支
    p1.hand = [makeCard('a3', '桃', 'basic', 'heart')]; // 队友有手牌——不得为目标
    p2.hand = [makeCard('a4', '闪', 'basic', 'diamond')];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    if (action.type === 'useSkill') {
      expect(action.skillId).toBe('yijue');
      expect(action.targetIds).toEqual(['p2']); // 敌方(反贼),非队友 p1
      expect(action.cardIds?.length).toBe(1); // cost 弃牌载荷(缔盟先例:缺载荷=死分支)
    }
  });

  it('AIb 无敌方有手牌→不提案(endPhase 兜底)', () => {
    const game = freshGame(PLAYERS);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('b1', '闪', 'basic', 'spade')];
    // 全场空手:♠杀不提案(无距离内敌),义绝无目标
    p0.hand = [makeCard('b1', '杀', 'basic', 'spade')];
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);
    expect(action.type).not.toBe('useSkill');
  });

  it('AIc 封手 AI 收口:决策层跳过手牌出牌循环(不白跑 useCard 拒面)', () => {
    const game = freshGame(PLAYERS);
    const p2 = game.getPlayer('p2')!; // 吕布,敌人=p0/p1;p2→p1 distance1 在射程内
    p2.hand = [makeCard('c1', '杀', 'basic', 'spade')];
    game.setExtraState(KEY_HANDLOCK('p2'), true);
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p2);
    expect(action.type).not.toBe('playCard'); // 封手面决策层收口(引擎钩点①兜底)
  });
});

describe('F052 批2 实勘b:declarative playAs 通道封手 gate(jijiu 直调 resolve 面)', () => {
  it('封手华佗声明式 playAs 桃通道:手牌素材拒(playCard cost 不经 canUseCard 的补口)', async () => {
    const game = freshGame(PLAYERS);
    const p4 = game.getPlayer('p4')!;
    const redCard = makeCard('eb1', '闪', 'basic', 'diamond');
    p4.hand = [redCard];
    const p2 = game.getPlayer('p2')!;
    p2.hp = -1; // 濒死前提(playAs 桃 消费面需要 dying)
    game.setExtraState(KEY_HANDLOCK('p4'), true);
    game.setResponseProvider(makeStub({ records: [] }));
    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardUsed',
      data: { cardName: '桃', phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    } as never;
    const r = await resolver.resolve('jijiu', game, p4, event);
    expect(r.executed).toBe(false); // 手牌素材被 gate 拒(零烧牌)
    expect(p4.hand.length).toBe(1); // 素材完整
    expect(p2.hp).toBe(-1); // 未回复
    // 对照:解锁后声明式通道成立(红牌当桃消费面正常)
    game.setExtraState(KEY_HANDLOCK('p4'), false);
    const r2 = await resolver.resolve('jijiu', game, p4, event);
    expect(r2.executed).toBe(true);
    expect(p2.hp).toBe(0); // 桃回1
    expect(p4.hand.length).toBe(0); // 素材烧掉
  });

  it('封手混合区素材重取(修单 P2):手牌红卡+红装同存→装备素材被消费(原 candidates[0] 手牌即拒=误拒面)', async () => {
    const game = freshGame(PLAYERS);
    const p4 = game.getPlayer('p4')!;
    const handRed = makeCard('eb2', '闪', 'basic', 'diamond'); // 手牌红卡占池首(pool hand 在前)
    const redArmor = makeCard('eb3', '八卦阵', 'equip', 'heart'); // 装备区合法素材
    p4.hand = [handRed];
    p4.equipment.armor = redArmor;
    const p2 = game.getPlayer('p2')!;
    p2.hp = -1; // 濒死前提(playAs 桃 消费面需要 dying)
    game.setExtraState(KEY_HANDLOCK('p4'), true);
    game.setResponseProvider(makeStub({ records: [] }));
    const resolver = game.getSkillResolver();
    const event = {
      type: 'cardUsed',
      data: { cardName: '桃', phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    } as never;
    const r = await resolver.resolve('jijiu', game, p4, event);
    // 修单 P2 修前(candidates[0] 手牌即拒):executed=false,红装不动,濒死者不回——红相实证;
    // 修后锁态剔除手牌素材重取→装备素材消费
    expect(r.executed).toBe(true);
    expect(p4.equipment.armor).toBeUndefined(); // 装备素材被消费(discardCards 卸槽)
    expect(p4.hand.length).toBe(1); // 手牌素材不受扰(未误烧)
    expect(p2.hp).toBe(0); // 濒死者被救(桃回1)
  });
});

// F052 nit4 收尾批(批2 回审遗留升级「已知可达缺口」):涅槃是显式驱动窗
// (askForPeach 濒死窗)不经 canTrigger 失效 gate——义绝黑牌锁定→同回合♥️杀+1
// 打到濒死→目标仍可涅槃。补口=nirvanaAvailable 资格单源加失效判定(下发
// Game.ts:2218/执行复检 Game.ts:2282 双路同源)。
describe('F052 nit4:失效轴×涅槃(显式驱动窗补口 nirvanaAvailable)', () => {
  it('nit4-a 真流红钉:黑牌锁定庞统→♥️杀+1 打到濒死→窗不提案涅槃+强答 nirvana 仍死亡+限定技未耗', async () => {
    const game = freshGame(PLAYERS_NIT4);
    await lockTarget(game, 'p1'); // 黑牌三态:失效+封手+加成 pair
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1;
    p0.hand = [makeCard('n1', '杀', 'basic', 'heart')];
    const dyingPrompts: GamePrompt[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('peach')) {
          dyingPrompts.push(prompt);
          // 强答 nirvana:钉执行复检路(不止窗面不提案,伪造/legacy 应答同封闭)
          return { playerId: player.id, type: 'none', skillId: 'nirvana' } as CardResponse;
        }
        return { playerId: player.id, type: 'none' };
      },
    });
    await game.useCard('p0', 'n1', ['p1']); // ♥️杀 vs 失效靶=2伤(伤a 同构),hp1→-1 濒死
    expect(p1.isDead).toBe(true); // 补口后:涅槃资格失效→无自救→死亡流续行
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(false); // 限定技标记未消耗(强答被拒)
    expect(dyingPrompts.length).toBeGreaterThan(0); // 濒死窗确实下发
    expect(dyingPrompts.every((p) => !p.skillOptions?.some((s) => s.skillId === 'nirvana'))).toBe(true); // 窗未提案涅槃
  });

  it('nit4-b 对照:未锁定→濒死窗提案涅槃+发动生效(判别面:红来自失效门非夹具)', async () => {
    const game = freshGame(PLAYERS_NIT4);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1;
    p0.hand = [makeCard('n2', '杀', 'basic', 'spade')]; // ♠杀无加成,damage 直打 1 伤
    game.setResponseProvider({
      askForResponse: async (prompt, player) =>
        prompt.type === 'respondCard' && prompt.skillOptions?.some((s) => s.skillId === 'nirvana')
          ? ({ playerId: player.id, type: 'none', skillId: 'nirvana' } as CardResponse)
          : { playerId: player.id, type: 'none' },
    });
    await game.damage({ source: 'p0', target: 'p1', amount: 1, element: 'normal' });
    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(3); // 涅槃:体力回复至3点
    expect(p1.hand.length).toBe(3); // 摸三张
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(true); // 限定技已耗
  });

  it('nit4-c 解锁恢复:失效态解除后涅槃资格复原(门只读失效态;nextTurn 恢复=黑j 键清理×本钉复合)', async () => {
    const game = freshGame(PLAYERS_NIT4);
    await lockTarget(game, 'p1');
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    game.setExtraState(KEY_DISABLED('p1'), false); // 解锁(黑a 解除复原同款控制)
    p1.hp = 1;
    p0.hand = [makeCard('n3', '杀', 'basic', 'spade')];
    game.setResponseProvider({
      askForResponse: async (prompt, player) =>
        prompt.type === 'respondCard' && prompt.skillOptions?.some((s) => s.skillId === 'nirvana')
          ? ({ playerId: player.id, type: 'none', skillId: 'nirvana' } as CardResponse)
          : { playerId: player.id, type: 'none' },
    });
    await game.damage({ source: 'p0', target: 'p1', amount: 1, element: 'normal' });
    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(3);
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(true);
  });
});

// =============================================================================
// F052 nit4b:失效轴 × 声明式 playAs 授权单点(reviewer 000039 回审同族审计)
// 根因:Game.authorizeTransform/deriveTransformOptions 逐轴判素材/颜色/zones/outOfTurn,
// 无义绝失效态判定、不经 canTrigger——黑牌失效的华佗,装备区红牌急救仍可用(G1 探针
// 实锤);解围(曹仁,zones equip 当无懈)同根(G2 读码,下d 实锤)。修法=两循环跳过
// 「holder 失效且 type!=='locked'」+双雄动态授权分支同单点同根补口。
// 钉矩阵:下a 下发面急救 / 下b 授权面急救直调 / 下c 真流濒死全态强答拒(G1 期望反转)
//        / 下d 解围双面(G2 实锤) / 下e locked 豁免(负钉:防过度收窄) / 下f 双雄动态面
// 突变刀:砍授权面 gate→下b/下c/下d授权 红;砍下发面 gate→下a/下d下发 红;
//        去locked豁免→下e 红;砍双雄 gate→下f 红
// =============================================================================
describe('F052 nit4b:失效轴×playAs 授权单点(急救/解围/双雄/locked 豁免)', () => {
  // 解围靶名册:p2 换曹仁(解围持有者),distance 序与 PLAYERS 同构(p2 dist2)
  const PLAYERS_JW: PlayerConfig[] = [
    { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '曹仁', heroId: 'caoren', faction: 'wei' },
    { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
    { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  // 双雄靶名册:p2 换颜良文丑(双雄持有者,optionalConfirm 动态授权面)
  const PLAYERS_SX: PlayerConfig[] = [
    { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '颜良文丑', heroId: 'yanliangwenchou', faction: 'qun' },
    { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
    { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];

  it('下a 下发面·急救:失效态濒死窗不提案 transformOptions(解锁对照含 jijiu)', () => {
    const game = freshGame(PLAYERS);
    game.setExtraState(KEY_DISABLED('p4'), true);
    const options = game.deriveTransformOptions('p4', { types: ['peach'] });
    expect(options.find((o) => o.skillId === 'jijiu')).toBeUndefined(); // 失效面不下发
    // 解锁对照:同 filter 下发 jijiu(asName 桃,红;outOfTurn 轴:p0 当前回合=回合外成立)
    game.setExtraState(KEY_DISABLED('p4'), false);
    const unlocked = game.deriveTransformOptions('p4', { types: ['peach'] });
    const jijiu = unlocked.find((o) => o.skillId === 'jijiu');
    expect(jijiu).toBeDefined();
    expect(jijiu!.asName).toBe('桃');
  });

  it('下b 授权面·急救直调:失效态 authorizeTransform 拒(手/装备素材 zone 无关;解锁对照虚拟桃形态)', () => {
    const game = freshGame(PLAYERS);
    const p4 = game.getPlayer('p4')!;
    const redArmor = makeCard('nb1', '八卦阵', 'equip', 'heart');
    p4.equipment.armor = redArmor;
    const redHand = makeCard('nb2', '闪', 'basic', 'diamond');
    p4.hand = [redHand];
    game.setExtraState(KEY_DISABLED('p4'), true);
    // 失效态:装备素材拒(G1 根因面)+手牌素材拒(技能级 gate,zone 无关——手牌另有
    // 封手钩点,但失效轴本身独立成立,双键分离可证)
    expect(game.authorizeTransform(p4, redArmor, '桃', 'equip')).toBeUndefined();
    expect(game.authorizeTransform(p4, redHand, '桃', 'hand')).toBeUndefined();
    // 解锁对照:装备轴授权成立(虚拟桃形态:suit/number 继承素材,name/type 按模板)
    game.setExtraState(KEY_DISABLED('p4'), false);
    const virtual = game.authorizeTransform(p4, redArmor, '桃', 'equip');
    expect(virtual).toBeDefined();
    expect(virtual!.name).toBe('桃');
    expect(virtual!.suit).toBe('heart');
  });

  it('下c 真流·濒死全态强答拒:失效+封手华佗装备桃救不了(G1 探针期望反转;素材未烧)', async () => {
    const game = freshGame(PLAYERS);
    await lockTarget(game, 'p4'); // 全态=失效+封手(G1 探针原布景)
    const p2 = game.getPlayer('p2')!;
    const p4 = game.getPlayer('p4')!;
    const redArmor = makeCard('nb3', '八卦阵', 'equip', 'heart');
    p4.equipment.armor = redArmor;
    p4.hand = [];
    p2.hp = 1;
    game.setResponseProvider(makeStub({ peachFor: { p4: { card: redArmor, asName: '桃' } }, records: [] }));
    await game.damage({ source: 'p0', target: 'p2', amount: 1, element: 'normal' }); // hp1→0
    expect(p2.isDead).toBe(true); // 授权面拒→无救援→死亡流(修前此钉存活=G1 缺口)
    expect(p4.equipment.armor).toBeDefined(); // 素材未烧(零部分执行)
  });

  it('下d 解围双面(G2 实锤):失效态无懈窗不提案+装备素材授权拒(解锁对照双成立)', () => {
    const game = freshGame(PLAYERS_JW);
    const p2 = game.getPlayer('p2')!;
    const equipCard = makeCard('nb4', '八卦阵', 'equip', 'heart');
    p2.equipment.armor = equipCard;
    game.setExtraState(KEY_DISABLED('p2'), true);
    // 下发面:无懈窗不提案解围(CardEffectResolver 无懈窗读同源,资格面随单点收口)
    expect(
      game.deriveTransformOptions('p2', { types: ['nullify'] }).find((o) => o.skillId === 'jiewei'),
    ).toBeUndefined();
    // 授权面:装备素材当无懈拒
    expect(game.authorizeTransform(p2, equipCard, '无懈可击', 'equip')).toBeUndefined();
    // 解锁对照:双面成立
    game.setExtraState(KEY_DISABLED('p2'), false);
    expect(
      game.deriveTransformOptions('p2', { types: ['nullify'] }).find((o) => o.skillId === 'jiewei'),
    ).toBeDefined();
    expect(game.authorizeTransform(p2, equipCard, '无懈可击', 'equip')).toBeDefined();
  });

  it('下e locked 豁免:失效态 locked playAs 仍授权(负钉——防 gate 过度收窄;合成 hero 注册表)', () => {
    // 池内 5 locked 技(咆哮/空城/英姿/无双/克己)均无 playAs——合成 locked playAs 靶
    // 走 HeroRegistry 注入(Game 构造器 registry fallback :215/:1368/:1454 全链同源)
    const registry = new HeroRegistry();
    registry.register({
      id: 'synthlocked',
      name: '锁靶',
      faction: 'wei',
      maxHp: 4,
      gender: 'male',
      skills: [
        {
          id: 'lockplay',
          name: '锁转化',
          description: 'locked playAs 豁免靶(nit4b 下e)',
          type: 'locked',
          cost: [{ type: 'playCard' }],
          effect: [{ type: 'playAs', cardName: '桃', asNames: ['桃'] }],
        },
      ],
    });
    const PLAYERS_LK: PlayerConfig[] = [
      { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '锁靶', heroId: 'synthlocked', faction: 'wei' },
      { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
      { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players: PLAYERS_LK, mode: 'identity-5' }, registry);
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p2 = game.getPlayer('p2')!;
    const red = makeCard('nb5', '闪', 'basic', 'diamond');
    p2.hand = [red];
    game.setExtraState(KEY_DISABLED('p2'), true);
    // 官方「所有非锁定技失效」——locked 技失效期豁免(canTrigger 同形),授权/下发双面仍成立
    expect(game.authorizeTransform(p2, red, '桃', 'hand')).toBeDefined();
    expect(game.deriveTransformOptions('p2', { types: ['peach'] }).length).toBeGreaterThan(0);
  });

  it('下f 双雄动态授权面:失效态决斗动态授权拒(解锁对照异色授权成立)', () => {
    const game = freshGame(PLAYERS_SX);
    const p2 = game.getPlayer('p2')!;
    const redHand = makeCard('nb6', '闪', 'basic', 'diamond'); // 红素材
    p2.hand = [redHand];
    game.setExtraState('shuangxiongJudgeColor_p2', 'black'); // 登记异色(red≠black=可授权)
    game.setExtraState(KEY_DISABLED('p2'), true);
    // 失效态:动态授权拒(effect 空=静态循环零命中,动态分支独立补口面)
    expect(game.authorizeTransform(p2, redHand, '决斗', 'hand')).toBeUndefined();
    // 解锁对照:异色授权成立(虚拟决斗形态)
    game.setExtraState(KEY_DISABLED('p2'), false);
    const virtual = game.authorizeTransform(p2, redHand, '决斗', 'hand');
    expect(virtual).toBeDefined();
    expect(virtual!.name).toBe('决斗');
  });
});

// =============================================================================
// F052 nit4c:失效轴 × 显式驱动器全量收口 + 单源谓词(reviewer 000050 回审同类审计)
// 根因:显式驱动器各带入口门、无统一失效轴——nit4/nit4b 手写补口 4 处后,同类审计
// 再实锤 3 处漏网:G3 流离 tryLiuliRedirect(实战可达,P2,正中义绝「封技再补刀」主用例)
// /G4 颂威 doSongweiWindow 五轴门无失效轴/G5 行殇 doXingshangWindow 零门(窄边角 P3)。
// 修法=抽单源谓词 isSkillInvalidated(yijue.ts,唯一键名知情地+locked 豁免同形),
// 既有 4 处迁入+三门接线。钉矩阵:下g 流离真流(G3 期望反转,解锁对照全链) /
// 下h 颂威真流(G4) / 下i 行殇真流(G5) / 下j KB locked-confirm 豁免负钉(回审 nit:
// 双雄动态分支 locked 子句零红补口,合成 hero registry 手法同下e)。
// nit4d 卫生小批(nitc-a/c 迁入):下k 行殇多座择优(首座失效折第二座,find 折谓词;
// 颂威同折不另钉——identity-5 单主公不变量下多座择优不可达,F042 身份门单点护栏)。
// 突变刀:砍流离门→下g 红 / 砍颂威门→下h 红 / 砍行殇门→下i 红 /
//        谓词置恒 false→下a-f+下g-i+nit4-a 全红(单源性实证) / KB 砍 locked 子句→下j 红 /
//        还原行殇 find(门挪回首座后)→下k 红
// =============================================================================
describe('F052 nit4c:失效轴×显式驱动器全量收口(流离/颂威/行殇+locked confirm 豁免)', () => {
  // 流离靶名册:p1 换大乔(杀目标+转移发起者),p2 曹操 dist1=大乔攻击范围内合法转移面
  const PLAYERS_LL: PlayerConfig[] = [
    { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
    { id: 'p1', name: '大乔', heroId: 'daqiao', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
    { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  // 颂威/行殇靶名册:p0 换曹丕(holder=失效轴靶,seat0=lord 满足 F042 身份门),
  // p1 曹操(wei=颂威判定者),p2 华佗;行殇 victim=p2(p1/p2 均 rebel 保 rebelsAlive
  // 防提前终局=无奖惩分支纯场景,nit4d 注释勘误:原「内奸身份」与代码不符)
  const PLAYERS_CP: PlayerConfig[] = [
    { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  // nit4d 下k 多座名册:p0+p2 双曹丕(行殇双座;首座失效折第二座=钉义),p1 曹操 victim
  const PLAYERS_CP2: PlayerConfig[] = [
    { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '曹丕', heroId: 'caopi', faction: 'wei' },
  ];

  it('下g 流离真流(G3 实锤):失效态杀目标窗链不开+弃牌代价不发生(解锁对照全链转移成立)', async () => {
    const game = freshGame(PLAYERS_LL);
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const records: PromptRecord[] = [];
    // stub 全接受:窗若开则确认→弃首张→转移 p2(G1 探针期望反转形态——窗不开=全链不发生)
    game.setResponseProvider(makeStub({ confirmHeal: true, redirectTarget: 'p2', records }));
    game.setExtraState(KEY_DISABLED('p1'), true); // 仅失效键(单轴 surgical,封手轴不在本钉义)
    p0.hand = [makeCard('lg1', '杀', 'basic', 'spade', 7)];
    const liuliCost = makeCard('lg2', '闪', 'basic', 'heart', 3);
    p1.hand = [liuliCost];
    const hp2Before = p2.hp;
    await game.useCard('p0', 'lg1', ['p1']);
    // 失效态:零流离窗(修前窗开+全链发生=红);杀原路结算在 p1;弃牌代价零部分执行
    expect(
      records.some(
        (r) =>
          r.player.id === 'p1' &&
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'liuli'),
      ),
    ).toBe(false);
    expect(p1.hp).toBe(2); // daqiao maxHp3,承 1 伤
    expect(p1.hand.map((c) => c.id)).toContain('lg2'); // 手牌未被流离弃置
    // 解锁对照:同景重跑——窗开+全链(弃牌入堆+转移 p2 承伤,p1 不再承伤)
    game.setExtraState(KEY_DISABLED('p1'), false);
    game.setExtraState('slashUsedThisTurn_p0', 0); // 重置限一次杀计数(第一轮真流已消耗)
    p0.hand = [makeCard('lg3', '杀', 'basic', 'spade', 8)];
    await game.useCard('p0', 'lg3', ['p1']);
    expect(
      records.some(
        (r) =>
          r.player.id === 'p1' &&
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'liuli'),
      ),
    ).toBe(true);
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'lg2')).toBe(true); // 流离弃牌入堆
    expect(p2.hp).toBe(hp2Before - 1); // 转移后 p2 承伤
    expect(p1.hp).toBe(2); // p1 不再承伤
  });

  it('下h 颂威真流(G4):失效曹丕黑色判定后零窗零摸(解锁对照窗开+摸1)', async () => {
    const game = freshGame(PLAYERS_CP);
    const records: PromptRecord[] = [];
    game.setResponseProvider(makeStub({ confirmHeal: true, records })); // 窗若开则授予
    game.setExtraState(KEY_DISABLED('p0'), true);
    const supplyBlack = (id: string) => {
      const c = makeCard(id, '杀', 'basic', 'spade', 7);
      game.getPlayer('p1')!.hand = [c];
      game.discardCards('p1', [id]);
      game.debugDealTop([id]);
    };
    supplyBlack('sh1');
    await game.performJudge({ ownerId: 'p1', source: 'test' }); // 黑桃判定生效
    // 失效态:零颂威窗(五轴门无失效轴,修前窗开+授予=红)+曹丕零摸
    expect(
      records.some(
        (r) =>
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'songwei'),
      ),
    ).toBe(false);
    expect(game.getPlayer('p0')!.hand.length).toBe(0);
    // 解锁对照:窗开+确认授予→曹丕摸 1
    game.setExtraState(KEY_DISABLED('p0'), false);
    supplyBlack('sh2');
    await game.performJudge({ ownerId: 'p1', source: 'test' });
    expect(
      records.some(
        (r) =>
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'songwei'),
      ),
    ).toBe(true);
    expect(game.getPlayer('p0')!.hand.length).toBe(1);
  });

  it('下i 行殇真流(G5):失效曹丕他人死亡零窗零夺(解锁对照三区全夺)', async () => {
    const game = freshGame(PLAYERS_CP);
    const records: PromptRecord[] = [];
    game.setResponseProvider(makeStub({ confirmHeal: true, records })); // 窗若开则夺三区
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    // victim=rebel:保 rebelsAlive=true 防第一轮 checkVictory 提前终局(3 人名册无 spy,
    // 'renegade' 非 Identity 枚举值会被 !rebelsAlive&&!spyAlive 判 lord 胜——探针实锤;
    // killer 奖惩摸 3 不污染断言[零窗断言=records+pile;夺牌断言=toContain 非精确长度],
    // 行殇窗在 killPlayer 内先于 checkVictory 打开,第二轮终局不阻窗)
    p1.identity = 'rebel';
    p2.identity = 'rebel';
    game.setExtraState(KEY_DISABLED('p0'), true);
    const victimCard = makeCard('xg1', '杀', 'basic', 'club', 4);
    p1.hand = [victimCard];
    await game.killPlayer('p1', 'p0');
    // 失效态:零行殇窗(零门驱动器,修前窗开+夺牌=红)+死者牌照常入堆
    expect(
      records.some(
        (r) =>
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang'),
      ),
    ).toBe(false);
    const pile = game.getState().discardPile as Card[];
    expect(pile.some((c) => c.id === 'xg1')).toBe(true);
    // 解锁对照:窗开+确认→三区全夺入手
    game.setExtraState(KEY_DISABLED('p0'), false);
    const victimCard2 = makeCard('xg2', '闪', 'basic', 'diamond', 5);
    p2.hand = [victimCard2];
    await game.killPlayer('p2', 'p0');
    expect(
      records.some(
        (r) =>
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang'),
      ),
    ).toBe(true);
    expect(game.getPlayer('p0')!.hand.map((c) => c.id)).toContain('xg2');
  });

  it('下k 行殇多座择优(nit4d nitc-c):首座失效→find 折谓词找第二座开窗(修前首座失效即整窗放弃=红)', async () => {
    // 多座同名可达面=名册同将多座(双曹丕;首座 p0 失效期,行殇窗应折到第二座 p2
    // ——修前 find 取首座+失效门在其后,首座失效即 return 零窗零夺=红相)。
    // 颂威同折不另钉:identity-5 单主公不变量下第二座必被 F042 身份门拦(择优
    // 不可观测),find 折入同形由本钉模式+全套件回归守卫。
    const game = freshGame(PLAYERS_CP2);
    const records: PromptRecord[] = [];
    game.setResponseProvider(makeStub({ confirmHeal: true, records })); // 窗若开则确认夺三区
    const p1 = game.getPlayer('p1')!;
    // victim=rebel(下i 同款:保 rebelsAlive 防第一轮 checkVictory 提前终局)
    p1.identity = 'rebel';
    game.getPlayer('p2')!.identity = 'rebel';
    game.setExtraState(KEY_DISABLED('p0'), true); // 仅首座失效;第二座(p2)正常
    const victimCard = makeCard('xk1', '杀', 'basic', 'club', 4);
    p1.hand = [victimCard];
    await game.killPlayer('p1', 'p0');
    // 首座失效不放弃:第二座开窗+确认→三区全夺入手
    expect(
      records.some(
        (r) =>
          r.player.id === 'p2' &&
          r.prompt.type === 'optionalConfirm' &&
          (r.prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang'),
      ),
    ).toBe(true);
    expect(game.getPlayer('p2')!.hand.map((c) => c.id)).toContain('xk1');
  });

  it('下j locked confirm 豁免(负钉):失效态 locked optionalConfirm 动态授权仍成立(合成 hero)', () => {
    // 回审 nit KB:双雄动态分支 confirmSkill.type!=='locked' 子句零钉(池内无
    // locked+optionalConfirm 技)——合成 locked confirm 靶走 HeroRegistry 注入(下e 手法),
    // 钉义=locked 技失效期豁免在动态授权分支同形成立(官方「非锁定技失效」字面)
    const registry = new HeroRegistry();
    registry.register({
      id: 'synthlockconf',
      name: '锁确认靶',
      faction: 'wei',
      maxHp: 4,
      gender: 'male',
      skills: [
        {
          id: 'lockconf',
          name: '锁确认',
          description: 'locked optionalConfirm 动态授权豁免靶(nit4c 下j)',
          type: 'locked',
          interaction: { type: 'optionalConfirm' },
          effect: [], // 空 effect=静态循环零命中,授权走动态分支(双雄同构)
        },
      ],
    });
    const PLAYERS_LC: PlayerConfig[] = [
      { id: 'p0', name: '界关羽', heroId: 'jieguanyu', faction: 'shu' },
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '锁确认靶', heroId: 'synthlockconf', faction: 'wei' },
      { id: 'p3', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
      { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players: PLAYERS_LC, mode: 'identity-5' }, registry);
    game.start();
    for (const p of game.getAlivePlayers()) p.hand = [];
    const p2 = game.getPlayer('p2')!;
    const red = makeCard('nb7', '闪', 'basic', 'diamond');
    p2.hand = [red];
    game.setExtraState('shuangxiongJudgeColor_p2', 'black'); // 异色登记=可授权
    game.setExtraState(KEY_DISABLED('p2'), true);
    // locked 技失效期豁免:动态授权仍成立(KB 砍 locked 子句→本钉红)
    const virtual = game.authorizeTransform(p2, red, '决斗', 'hand');
    expect(virtual).toBeDefined();
    expect(virtual!.name).toBe('决斗');
  });
});
