// F039 批5c-1:行殇(曹丕)——「当其他角色死亡时，你可以获得其所有牌」(operator 000475 一手贴文)
// OQ2 定案:三区全夺(手牌+装备区+判定区)进曹丕手牌(官方通行口径,定案#6);killPlayer
// 显式拦截(dieAfter 后、清牌前,清算竞态规避);V2-D 条件异步(无行殇局零 await=同步清算
// 语义保持,唯一非 test 调用点 enterDyingState 未 await);放弃=照常入堆(消耗语义)。
// 红轮预期:AC-1 声明/AC-2 全链/AC-3 放弃/AC-4 本人死亡/AC-7 装备进手/AC-8 奖惩次序=真红;
// AC-5/AC-6 同步前缀双钉=V2-D 结构钉(红相载体)。
// 纪律:手牌开局全量钉(确定性)/once 监听先于触发(f039 家族教训)。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number = 1): Card {
  return { id, name, suit, number, type };
}

interface XingshangScript {
  confirm?: 'accept' | 'decline';
}

function makeProvider(script: XingshangScript) {
  const prompts: Array<{ playerId: string; type?: string; xingshangConfirm: boolean }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isXingshang =
        prompt.type === 'optionalConfirm' &&
        (prompt.skillOptions ?? []).some((s) => s.skillId === 'xingshang');
      prompts.push({ playerId: player.id, type: prompt.type, xingshangConfirm: isXingshang });
      if (isXingshang) {
        return script.confirm === 'accept'
          ? { playerId: player.id, type: 'none' as const, skillId: 'xingshang' }
          : { playerId: player.id, type: 'none' as const };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { prompts, provider };
}

async function makeGame(script: XingshangScript) {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  const { prompts, provider } = makeProvider(script);
  game.setResponseProvider(provider);
  await game.start();
  // 手牌开局全量钉(确定性纪律:随机牌堆不发真实装备/无懈污染断言)
  game.getPlayer('p0')!.hand = [];
  game.getPlayer('p1')!.hand = [];
  game.getPlayer('p2')!.hand = [];
  return { game, prompts };
}

/** 三区预置:手牌 h1 + 装备 e1(武器槽) + 判定区 j1 */
function stageThreeZones(game: Game): void {
  const p1 = game.getPlayer('p1')!;
  p1.hand = [makeCard('h1', '杀', 'basic', 'spade', 7)];
  p1.equipment = { weapon: makeCard('e1', '诸葛连弩', 'equip', 'club', 1) };
  p1.judgeCards = [makeCard('j1', '乐不思蜀', 'trick', 'heart', 6)];
}

describe('F039 批5c AC-1:曹丕声明形态(三技)', () => {
  it('caopi 三技:放逐(damageAfter 被动)+行殇(零 trigger 显式驱动)+颂威(zhu);全池零 interaction(装配单分诊共存面)', () => {
    const hero = getHeroById('caopi');
    expect(hero).toBeDefined();
    expect(hero!.faction).toBe('wei');
    expect(hero!.maxHp).toBe(3);
    expect(hero!.skills).toHaveLength(3);
    const fangzhu = hero!.skills.find((s) => s.id === 'fangzhu');
    expect(fangzhu!.trigger).toBe('damageAfter');
    const xingshang = hero!.skills.find((s) => s.id === 'xingshang');
    expect(xingshang!.trigger).toBeUndefined(); // killPlayer 显式驱动,非事件路由(定案#6)
    const songwei = hero!.skills.find((s) => s.id === 'songwei');
    expect(songwei!.type).toBe('zhu'); // 主公技显示面;驱动=performJudge 显式(定案#8)
    for (const s of hero!.skills) expect(s.interaction).toBeUndefined();
  });
});

describe('F039 批5c AC-2:行殇全链(三区全夺)', () => {
  it('其他角色死亡→确认窗→手牌+装备区+判定区全部移入曹丕手牌,死者三区清空', async () => {
    const { game, prompts } = await makeGame({ confirm: 'accept' });
    stageThreeZones(game);
    game.getPlayer('p1')!.identity = 'renegade'; // 内奸:无奖惩分支=纯净夺牌场景(身份随机免疫)
    const caopi = game.getPlayer('p0')!;
    await game.killPlayer('p1', 'p0');
    expect(prompts.some((p) => p.xingshangConfirm && p.playerId === 'p0')).toBe(true);
    const handIds = caopi.hand.map((c) => c.id);
    expect(handIds).toContain('h1'); // 手牌夺入
    expect(handIds).toContain('j1'); // 判定区夺入(定案#2=官方通行口径)
    const p1 = game.getPlayer('p1')!;
    expect(p1.hand).toHaveLength(0);
    expect(p1.judgeCards).toHaveLength(0);
    expect(p1.equipment.weapon).toBeUndefined();
  });
});

describe('F039 批5c AC-3:放弃=照常清堆', () => {
  it('放弃行殇→三区牌照常置入弃牌堆,曹丕手牌不变', async () => {
    const { game, prompts } = await makeGame({ confirm: 'decline' });
    stageThreeZones(game);
    const caopi = game.getPlayer('p0')!;
    const pileBefore = game.getDiscardPile().length;
    await game.killPlayer('p1', 'p0');
    expect(prompts.some((p) => p.xingshangConfirm)).toBe(true); // 窗有问
    expect(caopi.hand).toHaveLength(0); // 未夺得
    expect(game.getDiscardPile().length).toBe(pileBefore + 3); // 三区照常入堆
  });
});

describe('F039 批5c AC-4:曹丕本人死亡不触发', () => {
  it('死者=行殇持有者本人→零窗,正常清算', async () => {
    const { game, prompts } = await makeGame({ confirm: 'accept' });
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('self1', '杀', 'basic', 'spade', 7)];
    await game.killPlayer('p0', 'p1');
    expect(prompts.some((p) => p.xingshangConfirm)).toBe(false);
    expect(p0.hand).toHaveLength(0); // 照常清堆
    expect(game.getDiscardPile().map((c) => c.id)).toContain('self1');
  });
});

describe('F039 批5c AC-5:V2-D 同步前缀——无行殇局 killPlayer 同步完成', () => {
  it('无曹丕局:killPlayer 不 await 亦同步走完清算(零 await 注入)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '曹操方', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
      { id: 'p2', name: '刘备方', heroId: 'liubei', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.setResponseProvider(makeProvider({}).provider);
    await game.start();
    game.getPlayer('p1')!.hand = [makeCard('sx1', '杀', 'basic', 'spade', 7)];
    game.killPlayer('p1'); // 刻意不 await——同步前缀契约钉
    const p1 = game.getPlayer('p1')!;
    expect(p1.isDead).toBe(true);
    expect(p1.hand).toHaveLength(0); // 清算已同步落定
    expect(game.getDiscardPile().map((c) => c.id)).toContain('sx1');
  });
});

describe('F039 批5c AC-6:V2-D 条件异步——有行殇局同步段止于询问窗', () => {
  it('killPlayer 不 await:死者已标记+三区已离区,但获牌在微任务后落定', async () => {
    const { game } = await makeGame({ confirm: 'accept' });
    stageThreeZones(game);
    game.getPlayer('p1')!.identity = 'renegade'; // 无奖惩分支
    const caopi = game.getPlayer('p0')!;
    game.killPlayer('p1', 'p0'); // 刻意不 await——条件异步钉
    const p1 = game.getPlayer('p1')!;
    expect(p1.isDead).toBe(true); // 同步段:标记死亡
    expect(p1.hand).toHaveLength(0); // 同步段:三区离区
    expect(caopi.hand).toHaveLength(0); // 窗未落定=未入手
    await new Promise((r) => setTimeout(r, 0)); // 冲刷微任务链
    expect(caopi.hand.map((c) => c.id)).toContain('h1'); // 异步续段:获牌落定
  });
});

describe('F039 批5c AC-7:装备牌夺入手牌区(非直接装备)', () => {
  it('装备区牌获得进手牌,曹丕装备槽不变(「获得」≠「装备」)', async () => {
    const { game } = await makeGame({ confirm: 'accept' });
    stageThreeZones(game);
    game.getPlayer('p1')!.identity = 'renegade'; // 无奖惩分支
    const caopi = game.getPlayer('p0')!;
    await game.killPlayer('p1', 'p0');
    const gained = caopi.hand.find((c) => c.id === 'e1');
    expect(gained).toBeDefined(); // 进手牌
    expect(caopi.equipment.weapon).toBeUndefined(); // 不直接装备
  });
});

describe('F039 批5c AC-8:行殇后死亡奖惩照常(次序钉)', () => {
  it('杀反贼奖惩在行殇窗后照常落定(凶手摸三)', async () => {
    const { game } = await makeGame({ confirm: 'accept' });
    stageThreeZones(game);
    const p1 = game.getPlayer('p1')!;
    p1.identity = 'rebel';
    const caopi = game.getPlayer('p0')!;
    await game.killPlayer('p1', 'p0');
    // 三区 3 张(行殇)+ 奖惩摸 3 = 6
    expect(caopi.hand.length).toBe(6);
    expect(caopi.hand.map((c) => c.id)).toContain('h1');
  });
});
