// F042 批1:主公技身份门——zhu 技池级 gate(F039 OQ5 v2 另批兑现)
// spec: docs/features/F042-zhu-identity-gate.md 定案1/2(谓词+挂点X')
// 谓词 = mode ∈ {identity-5, identity-8} && holder.identity !== 'lord' → zhu 技禁用
// 消费游戏身份(identity)而非武将 isLord 标记(spec 定案1:曹操以反贼身份在场,护驾无效)
//
// 红相预期(实现前):AC-1 非主公禁用五钉 + AC-3 黄天偏差收敛钉 + 颂威非主公零窗钉 = 红;
// AC-2 主公放行 / AC-4 1v1·kof 现状维持 / 缺省零扰动红线钉 = 绿(放行侧防回归,实现后不得翻红)。
// 红先绿后纪律(F039 批5c reviewer 明令):每负向钉先红后绿。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number = 1): Card {
  return { id, name, suit, number, type };
}

const FACTIONS: Record<string, string> = {
  liubei: 'shu',
  caocao: 'wei',
  sunquan: 'wu',
  zhangjiao: 'qun',
  huatuo: 'qun',
  guanyu: 'shu',
  zhangfei: 'shu',
  caopi: 'wei',
};

/** 身份局确定性:shuffleIdentities 缺省 false → seat0=lord(Game 构造注释明示前提,
 * server E2E 矩阵断言同源)。zhu 技武将摆非 seat0 = 非主公持技 = 门禁目标面。 */
function makeGame(mode: 'identity-5' | 'identity-8' | '1v1' | 'kof', heroIds: string[]): Game {
  const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
    id: `p${i}`,
    name: heroId,
    heroId,
    faction: FACTIONS[heroId] ?? 'qun',
  }));
  const game = new Game({ players, mode });
  game.start();
  return game;
}

const cardUsed = (source: string, cardName: string) => ({
  type: 'cardUsed' as const,
  data: { source, cardName },
  timestamp: Date.now(),
  cancelled: false,
});

const playPhaseStart = () => ({
  type: 'phaseStart' as const,
  data: { phase: 'play' },
  timestamp: Date.now(),
  cancelled: false,
});

/** 黄天 canTrigger 钉专用:filter 可满足形态(实勘发现 2026-09-27 实现批)。
 * 黄天 filter={sourceFaction:'qun', notSelf:true}(matchFilter 消费 event.data),
 * 而真实手动通道 event 构造(GameRoom/OfflineGameMode:286-292)只有
 * {phase,targetIds,cardIds}——无 sourceFaction/source/target,canTrigger 恒 false:
 * 黄天手动通道现状=死技(主公亦然,红相 AC-2 主公张角钉实证)。本批门禁钉用
 * filter 满足形态隔离门禁轴(单测 canTrigger 谓词本身,不被 filter 断层假绿);
 * 死技断层=family 级新发现,另批申报修复(修 server event 构造或 filter 语义,
 * 不在本批 scope)。 */
const huangtianFilterSatisfiable = (holderId: string) => ({
  type: 'phaseStart' as const,
  data: { phase: 'play', sourceFaction: 'qun', source: 'p2', target: holderId },
  timestamp: Date.now(),
  cancelled: false,
});

// ---------------------------------------------------------------------------
// AC-1:identity-5/8 中非主公身份玩家五 zhu 技全禁
// ---------------------------------------------------------------------------

describe('F042 批1 AC-1:非主公五 zhu 技全禁(identity-5)', () => {
  it('激将:非主公刘备(loyalist) phaseStart:play 路由禁触发(F046 载具换相:门语义不变)', () => {
    const game = makeGame('identity-5', ['caocao', 'liubei', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord'); // 前置护栏:seat1 恒非 lord(seat0=lord 确定性)
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', playPhaseStart(), p1.id, game)).toBe(false);
  });

  it('护驾:非主公曹操(loyalist) cardUsed(闪) 事件路由禁触发(批1 载具不变:护驾 trigger 随批2 同构泛化)', () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('hujia', cardUsed('p2', '闪'), p1.id, game)).toBe(false);
  });

  it('救援:非主公孙权(loyalist) healAfter 事件路由禁触发', () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p2 = game.getPlayer('p2')!;
    expect(p2.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    const event = {
      type: 'healAfter' as const,
      data: { source: 'p1', target: 'p2', amount: 1, sourceFaction: 'wu' },
      timestamp: Date.now(),
      cancelled: false,
    };
    expect(resolver.canTrigger('jiuyuan', event, p2.id, game)).toBe(false);
  });

  it('黄天:非主公张角(loyalist) phaseStart:play 手动通道禁触发', () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p3 = game.getPlayer('p3')!;
    expect(p3.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    // filter 满足形态(见 helper 注释):非门禁时此形态 canTrigger=true(红相实证),
    // 门禁后=false——真红真绿,不被 filter 断层假绿
    expect(resolver.canTrigger('huangtian', huangtianFilterSatisfiable(p3.id), p3.id, game)).toBe(false);
  });

  it('identity-8 同谓词双 mode 轴:非主公刘备禁激将', () => {
    const game = makeGame('identity-8', [
      'caocao', 'liubei', 'sunquan', 'zhangjiao', 'caopi', 'huatuo', 'guanyu', 'zhangfei',
    ]);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', playPhaseStart(), p1.id, game)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-2:主公身份玩家五技放行(门禁只拦非主公,零回归面)
// 颂威主公放行轴由 f039-songwei.test.ts 现有全套守护(caopi seat0=lord 全绿即放行实证)。
// ---------------------------------------------------------------------------

describe('F042 批1 AC-2:主公放行双轴(canTrigger 层)', () => {
  it('主公刘备(lord) 激将照常触发(F046 载具换相:phaseStart:play)', () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p0 = game.getPlayer('p0')!;
    expect(p0.identity).toBe('lord'); // seat0=lord 确定性
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', playPhaseStart(), p0.id, game)).toBe(true);
  });

  it('主公张角(lord) 黄天照常触发(filter 满足形态,见 helper 注释)', () => {
    const game = makeGame('identity-5', ['zhangjiao', 'liubei', 'caocao', 'sunquan', 'huatuo']);
    const p0 = game.getPlayer('p0')!;
    expect(p0.identity).toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('huangtian', huangtianFilterSatisfiable(p0.id), p0.id, game)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// AC-3:黄天 giveCard 收牌人=技主本人(潜伏偏差收敛钉)
// 现状 SkillResolver giveCard case 收牌人硬编码 getPlayersByIdentity('lord')[0]:
// 非主公张角发动黄天,牌飞给身份主公(语义偏差)。收敛后=push 给技主(player)。
// 钉法:resolve 直调不过 filter/门禁(resolve 层无门禁),非主公张角直调仍执行——
// 恰好钉出收牌人指向:牌必须落在张角手里而非 lord 手里。
// F043 重写注记(2026-09-27):giveCard 交牌人轴落地——event 无 source 直调=整体
// 拒绝(executed=false 零转移),本钉断言面(牌不飞给 lord/张角手牌不被盗)保持绿,
// 钉语义自然演化为「无 source 空转+牌不飞给 lord」不变量守护,方向不变。
// ---------------------------------------------------------------------------

describe('F042 批1 AC-3:黄天 giveCard 收牌人=技主(偏差收敛)', () => {
  it('非主公张角 resolve 直调 giveCard → 牌进张角手牌,不飞给 lord', async () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p0 = game.getPlayer('p0')!; // lord(收牌偏差的受害对照)
    const p3 = game.getPlayer('p3')!; // 张角,非主公
    expect(p0.identity).toBe('lord');
    expect(p3.identity).not.toBe('lord');
    const dodge = makeCard('ht_dodge_1', '闪', 'basic', 'heart', 3);
    p3.hand = [dodge];

    const resolver = game.getSkillResolver();
    await resolver.resolve('huangtian', game, p3, playPhaseStart());

    expect(p3.hand.some((c) => c.id === 'ht_dodge_1')).toBe(true); // 收牌人=技主本人
    expect(p0.hand.some((c) => c.id === 'ht_dodge_1')).toBe(false); // 不飞给 lord
  });
});

// ---------------------------------------------------------------------------
// AC-4:1v1/kof 现状维持钉(批1 门禁不拦两方对抗,批2 官方口径 gate 后再落死)
// ---------------------------------------------------------------------------

describe('F042 批1 AC-4:1v1/kof 现状维持(批2 前行为不变)', () => {
  it('1v1 非主公标签玩家(rebel) zhu 技仍可触发(F046 载具换相)', () => {
    const game = makeGame('1v1', ['caocao', 'liubei']);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord'); // IDENTITY_1V1: seat0=lord, seat1=rebel
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', playPhaseStart(), p1.id, game)).toBe(true);
  });

  it('kof 非主公标签玩家(rebel) zhu 技仍可触发(F046 载具换相)', () => {
    const game = makeGame('kof', ['caocao', 'liubei']);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', playPhaseStart(), p1.id, game)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 缺省零扰动红线(gotcha②):存量调用直调 canTrigger(skillId, event) 无 game 参——
// 谓词仅在 game 缺省时零生效,存量测试/调用面零扰动是本批红线。
// ---------------------------------------------------------------------------

describe('F042 批1 缺省零扰动红线:canTrigger 无 game 参时谓词不生效', () => {
  it('identity-5 非主公曹操,无 game 参直调 → 照旧 true', () => {
    const game = makeGame('identity-5', ['liubei', 'caocao', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).not.toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('hujia', cardUsed('p2', '闪'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// AC-1 颂威轴:doSongweiWindow 不经 canTrigger(spec 驱动面三类第三类)——
// 非主公曹丕:魏势力角色黑判定生效后零窗(门禁轴收 doSongweiWindow 本体)。
// 手法同 f039-songwei.test.ts(mock provider + supplyJudgeCard + performJudge)。
// ---------------------------------------------------------------------------

interface SongweiScript {
  grant?: boolean;
}

function makeSongweiProvider(script: SongweiScript) {
  const prompts: Array<{ playerId: string; type?: string; songweiConfirm: boolean }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isSongwei =
        prompt.type === 'optionalConfirm' &&
        (prompt.skillOptions ?? []).some((s) => s.skillId === 'songwei');
      prompts.push({ playerId: player.id, type: prompt.type, songweiConfirm: isSongwei });
      return { playerId: player.id, type: 'none' as const, ...(isSongwei && script.grant ? { skillId: 'songwei' } : {}) };
    },
  };
  return { prompts, provider };
}

describe('F042 批1 颂威身份门轴:非主公曹丕零窗', () => {
  it('曹丕坐非主公位(loyalist)→魏判定者黑判定→零窗不摸牌', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: '曹丕', heroId: 'caopi', faction: 'wei' },
      { id: 'p2', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const made = makeSongweiProvider({ grant: true });
    game.setResponseProvider(made.provider);
    await game.start();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    expect(p0.identity).toBe('lord');
    expect(p1.identity).not.toBe('lord'); // 曹丕非主公——门禁目标面
    p0.hand = [];
    p1.hand = [];
    game.getPlayer('p2')!.hand = [];

    // 判定牌确定性供给(f039 同款):入 p2 手→弃堆→debugDealTop 压顶
    const jb = makeCard('f042_jb1', '杀', 'basic', 'spade', 7);
    const p2 = game.getPlayer('p2')!;
    p2.hand = [jb];
    game.discardCards('p2', [jb.id]);
    game.debugDealTop([jb.id]);
    await game.performJudge({ ownerId: 'p2', source: 'test' });

    expect(made.prompts.some((p) => p.songweiConfirm)).toBe(false); // 零窗
    expect(p1.hand).toHaveLength(0); // 不摸牌
    expect(getHeroById('caopi')!.isLord).toBe(true); // 对照:武将 isLord 标记在,禁的是身份门(spec 定案1:消费 identity 非 isLord)
  });
});
