/**
 * F058 武器后处理活态守卫(N-F058-G 修单正式测试)——宪宪_研发。
 *
 * 病灶(reviewer 回审自查项 0001797046169075 + 预审探针红相坐实):
 * resolveSlashSingleTarget 贯石斧/青龙后处理块无活态/局态守卫,且雷击 judge→damage
 * 全链经 trackPendingChain fire-and-forget(useCard 终点才 drain)——后处理评估读到
 * 中途态:预审 debug trace 实证贯石斧窗插在濒死求桃遍历中间弹出(hp 已 0 而 isDead
 * 未置位),雷击打死 source/唯一反贼终局后窗照弹(死人窗/终局后窗=F059 同族病)。
 *
 * 修法两层:
 * 1. 根因——贯石斧块前 await drainPendingChains(官方时序:插入结算[雷击判定→伤害
 *    →濒死→死亡/终局]完全落定后才回到原杀事件流);
 * 2. 纵深——两武器块入口 isRunning && !source.isDead && !target.isDead 守卫
 *    (drain 后真实终态上拦死人窗/终局后窗)。
 *
 * G1-G4 红相(修前):窗弹给死人/终局后窗照弹;G5 对照:守卫+drain 不误伤正常路径
 * (雷击放弃、人活局 running,追杀窗照常弹)。
 */

import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { ResponseProvider } from '../src/effects/ResponseManager.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 5,
): Card {
  return { id, name, suit, number, type, subType };
}

function mk5(heroes: [string, string, string, string, string]): Game {
  const players: PlayerConfig[] = heroes.map((h, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    heroId: h,
    faction: 'wei',
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
  return game;
}

/** 武器后处理活态守卫探针公共装配:p1 出杀打 p2=张角,张角出闪,雷击判定对象由雷击窗桩指定。
 *  extraHand=开窗资格素材(贯石斧门 hand≥2 / 青龙素材门 手中杀) */
function setupWeaponSlash(
  game: Game,
  weapon: Card,
  dodgeCard: Card,
  leijiVictimId: string | null,
  extraHand: Card[] = [],
) {
  const p1 = game.getPlayer('p1')!;
  const p2 = game.getPlayer('p2')!;
  p1.equipment.weapon = weapon;
  p2.hand = [dodgeCard];
  const slash = makeCard('g_slash', '杀', 'basic', undefined, 'spade', 7);
  p1.hand = [slash, ...extraHand];
  (game.getState().cardPile as unknown as Card[]).push(makeCard('gj_s', '杀', 'basic', undefined, 'spade', 7));

  const axePrompts: string[] = [];
  const qinglongPrompts: string[] = [];
  const provider: ResponseProvider = {
    async askForResponse(prompt, player) {
      const filter = (prompt as unknown as { cardFilter?: { types?: string[] } }).cardFilter;
      if (filter?.types?.includes('dodge') && player.id === 'p2') {
        return { playerId: player.id, type: 'dodge' as const, card: dodgeCard };
      }
      if (prompt.message.includes('雷击')) {
        // 雷击窗(chooseTarget):victim 非空→指定判定对象发动;null→放弃
        if (leijiVictimId) return { playerId: player.id, type: 'none' as const, targetIds: [leijiVictimId] };
        return { playerId: player.id, type: 'none' as const };
      }
      if (prompt.message.includes('贯石斧')) {
        axePrompts.push(player.id);
        return { playerId: player.id, type: 'none' as const };
      }
      if (prompt.message.includes('青龙')) {
        qinglongPrompts.push(player.id);
        return { playerId: player.id, type: 'none' as const };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  game.setResponseProvider(provider);
  return { p1, p2, slash, axePrompts, qinglongPrompts };
}

describe('F058 预审·雷击致死/终局后武器后处理活态守卫', () => {
  it('G1 贯石斧×雷击打死 source:出杀人被雷击反噬致死(hp2+♠2)→ 贯石斧窗不得弹给死人', async () => {
    // p1=出杀人(刘备,无干扰技),p2=张角(出闪触发雷击)
    const game = mk5(['liubei', 'zhangjiao', 'sunquan', 'sunquan', 'sunquan']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p1.hp = 2;

    const dodge = makeCard('g1_d', '闪', 'basic', undefined, 'heart', 2);
    const { slash, p1: p1r, axePrompts } = setupWeaponSlash(
      game,
      makeCard('g1_axe', '贯石斧', 'equip', 'weapon'),
      dodge,
      'p1', // 张角雷击令出杀人判定♠ → 2 雷伤 → p1(hp2)死
      [makeCard('g1_j1', '桃', 'basic', undefined, 'heart', 3), makeCard('g1_j2', '闪', 'basic', undefined, 'heart', 4)],
    );

    await game.useCard('p1', slash.id, ['p2']);
    expect(p1r.isDead).toBe(true);
    expect(axePrompts).toEqual([]); // 修后:死人不开贯石斧窗(现状红=窗弹给死人)
    expect(p2.hp).toBe(p2.maxHp); // dodged 保持 true,伤害块不进(强制命中不得发生于死人态)
  });

  it('G2 青龙×雷击打死 source:同构造 → 追杀窗不得弹给死人', async () => {
    const game = mk5(['liubei', 'zhangjiao', 'sunquan', 'sunquan', 'sunquan']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'rebel';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'lord';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';
    p1.hp = 2;

    const dodge = makeCard('g2_d', '闪', 'basic', undefined, 'heart', 2);
    const { slash, p1: p1r, qinglongPrompts } = setupWeaponSlash(
      game,
      makeCard('g2_ql', '青龙偃月刀', 'equip', 'weapon'),
      dodge,
      'p1',
      [makeCard('g2_k2', '杀', 'basic', undefined, 'club', 8)], // 追杀素材门资格
    );

    await game.useCard('p1', slash.id, ['p2']);
    expect(p1r.isDead).toBe(true);
    expect(qinglongPrompts).toEqual([]); // 修后:死人不开追杀窗(现状红)
  });

  it('G3 贯石斧×雷击打死唯一反贼终局:finished 后贯石斧窗不得弹', async () => {
    const game = mk5(['liubei', 'zhangjiao', 'sunquan', 'sunquan', 'sunquan']);
    const p1 = game.getPlayer('p1')!; // 主公(装贯石斧)
    const p2 = game.getPlayer('p2')!; // 张角(loyalist,出闪)
    const p3 = game.getPlayer('p3')!; // 唯一活反贼(雷击 victim)
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    p3.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p3.hp = 2;

    const dodge = makeCard('g3_d', '闪', 'basic', undefined, 'heart', 2);
    const { slash, p1: p1r, axePrompts } = setupWeaponSlash(
      game,
      makeCard('g3_axe', '贯石斧', 'equip', 'weapon'),
      dodge,
      'p3', // 雷击打死唯一反贼 → 反贼全灭 → finished
      [makeCard('g3_j1', '桃', 'basic', undefined, 'heart', 3), makeCard('g3_j2', '闪', 'basic', undefined, 'heart', 4)],
    );

    await game.useCard('p1', slash.id, ['p2']);
    expect(game.getStatus()).toBe('finished');
    expect(p3.isDead).toBe(true);
    expect(axePrompts).toEqual([]); // 修后:终局后不开窗(现状红)
  });

  it('G4 青龙×雷击打死唯一反贼终局:finished 后追杀窗不得弹', async () => {
    const game = mk5(['liubei', 'zhangjiao', 'sunquan', 'sunquan', 'sunquan']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    p3.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p4')!.isDead = true;
    game.getPlayer('p5')!.identity = 'spy';
    game.getPlayer('p5')!.isDead = true;
    p3.hp = 2;

    const dodge = makeCard('g4_d', '闪', 'basic', undefined, 'heart', 2);
    const { slash, qinglongPrompts } = setupWeaponSlash(
      game,
      makeCard('g4_ql', '青龙偃月刀', 'equip', 'weapon'),
      dodge,
      'p3',
      [makeCard('g4_k2', '杀', 'basic', undefined, 'club', 8)],
    );

    await game.useCard('p1', slash.id, ['p2']);
    expect(game.getStatus()).toBe('finished');
    expect(p3.isDead).toBe(true);
    expect(qinglongPrompts).toEqual([]); // 修后:终局后不开追杀窗(现状红)
  });

  it('G5 对照(守卫不误伤):雷击放弃 → 局 running 人活 → 追杀窗照常弹', async () => {
    const game = mk5(['liubei', 'zhangjiao', 'sunquan', 'sunquan', 'sunquan']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.identity = 'lord';
    p2.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';

    const dodge = makeCard('g5_d', '闪', 'basic', undefined, 'heart', 2);
    // 雷击窗放弃(null)→ 无判定 → 局 running 全活 → 青龙窗应正常弹
    const { slash, p1: p1r, p2: p2r, qinglongPrompts } = setupWeaponSlash(
      game,
      makeCard('g5_ql', '青龙偃月刀', 'equip', 'weapon'),
      dodge,
      null,
      [makeCard('g5_k2', '杀', 'basic', undefined, 'club', 8)],
    );

    await game.useCard('p1', slash.id, ['p2']);
    expect(game.getStatus()).toBe('running');
    expect(p1r.isDead).toBe(false);
    expect(p2r.isDead).toBe(false);
    expect(qinglongPrompts).toEqual(['p1']); // 正常路径:追杀窗弹(守卫不得误杀)
  });
});
