import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

/**
 * F039 批5a-3:曹仁(界)解围(b)——翻回正面时弃牌+移动场上牌(engine 面)
 * spec 官方口径定案#1(operator 000475 一手贴文):「当你从背面翻至正面时，你可以
 * 弃置一张牌，然后移动场上一张牌。」
 * 接线面:beginPlayerTurn 翻面拦截位条件异步(同步前缀契约=无解围/无牌/无移动面
 * 零 await 注入,f036-turnover-turnflow 族同步语义钉不回退);窗链=确认→弃牌窗
 * (v1 手牌强制)→源牌窗(全场判定区+装备区平铺)→目的地窗(chooseTarget);合法性
 * 引擎权威单点 isValidMoveDestination(非原持有者+延时锦囊同名判定区门/装备空槽);
 * V2-A fail-closed=伪造/非法→移动跳过,弃牌代价保留,不循环重问。
 * 红测清单:发动全链(延时锦囊搬迁)/放弃零副作用/装备搬迁(自己装备给他人)/
 * 目的地非法跳过代价保留/伪造源牌跳过/无手牌零窗/他将翻回零窗/无移动面零窗。
 */

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', subType?: string): Card {
  return { id, name, suit, number: 7, type, subType } as Card;
}

function pinHand(game: Game, pid: string, cards: Card[]): void {
  (game.getPlayer(pid) as { hand: Card[] }).hand = cards;
}

function basicHand(prefix: string, n: number): Card[] {
  return Array.from({ length: n }, (_, i) =>
    makeCard(`${prefix}_c${i}`, i % 2 === 0 ? '杀' : '闪', 'basic', i % 2 === 0 ? 'spade' : 'heart'),
  );
}

interface RecordedPrompt {
  pid: string;
  type: string;
  skillId?: string;
  title?: string;
  message?: string;
}

interface FlipbackBox {
  jieweiConfirm?: 'activate' | 'decline' | 'fake';
  discardId?: string;
  fieldCardId?: string;
  bogusField?: boolean;
  destTarget?: string;
}

async function makeFlipbackGame(box: FlipbackBox = {}): Promise<{
  game: Game;
  box: FlipbackBox;
  prompts: RecordedPrompt[];
}> {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹仁方', heroId: 'caoren', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  const prompts: RecordedPrompt[] = [];
  game.setResponseProvider({
    askForResponse: async (prompt: GamePrompt, player) => {
      prompts.push({
        pid: player.id,
        type: prompt.type,
        skillId: prompt.skillOptions?.[0]?.skillId,
        title: prompt.title,
        message: prompt.message,
      });
      if (prompt.type === 'optionalConfirm') {
        const sid = prompt.skillOptions?.[0]?.skillId;
        if (sid === 'jushou') return { playerId: player.id, type: 'none' }; // 据守一律放弃
        if (sid === 'jiewei' && player.id === 'p0' && box.jieweiConfirm === 'activate') {
          return { playerId: player.id, type: 'none', skillId: 'jiewei' };
        }
        if (sid === 'jiewei' && player.id === 'p0' && box.jieweiConfirm === 'fake') {
          return { playerId: player.id, type: 'none', skillId: 'nirvana' };
        }
        return { playerId: player.id, type: 'none' };
      }
      if (prompt.type === 'chooseFromRevealed') {
        if (prompt.title?.includes('弃置')) {
          return { playerId: player.id, type: 'none', chosenCardId: box.discardId };
        }
        if (prompt.title?.includes('移动场上')) {
          return {
            playerId: player.id,
            type: 'none',
            chosenCardId: box.bogusField ? 'ghost-field' : box.fieldCardId,
          };
        }
      }
      if (prompt.type === 'chooseTarget') {
        return { playerId: player.id, type: 'none', targetIds: box.destTarget ? [box.destTarget] : [] };
      }
      return { playerId: player.id, type: 'none' };
    },
  });
  await game.start();
  // 手牌确定性钉(随机牌堆隔离)
  pinHand(game, 'p0', basicHand('p0', 3));
  pinHand(game, 'p1', basicHand('p1', 4));
  return { game, box, prompts };
}

/** p0 置翻面态;驱动 p0 收尾→p1 一整回合→p0 回合开始(翻回+解围窗链+跳过)→p1 */
async function driveToP0Flipback(game: Game): Promise<void> {
  game.getPlayer('p0')!.isTurnedOver = true;
  game.endPlayPhase();
  await game.endDiscardPhase(); // p0 据守窗(放弃)→p1 装配
  game.endPlayPhase();
  await game.endDiscardPhase(); // p1 收尾→p0 翻回+解围窗+跳过→p1
}

describe('F039 批5a-3 AC-1:发动全链(延时锦囊搬迁)', async () => {
  it('翻回正面→弃一张手牌→p1 判定区乐不思蜀搬给 p0→回合仍跳过', async () => {
    const { game, box, prompts } = await makeFlipbackGame({
      jieweiConfirm: 'activate',
      destTarget: 'p1', // 乐 owner=p0(翻面回合锦囊留存不判定),唯一他人=p1 ✓
    });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const lebu = makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay');
    p0.judgeCards.push(lebu);
    box.discardId = p0.hand[0].id;
    box.fieldCardId = 'lebu_a';
    const skipped: Array<{ player?: string; flippedBack?: boolean }> = [];
    game.getEventBus().on('turnSkipped', (e) => skipped.push(e.data as { player?: string; flippedBack?: boolean }));
    const movedEvents: Array<{ movedCardId?: string; fromPlayer?: string; toPlayer?: string }> = [];
    game.getEventBus().on('skillTriggered', (e) => {
      const d = e.data as { skillId?: string; movedCardId?: string; fromPlayer?: string; toPlayer?: string };
      if (d.skillId === 'jiewei' && d.movedCardId) {
        movedEvents.push({ movedCardId: d.movedCardId, fromPlayer: d.fromPlayer, toPlayer: d.toPlayer });
      }
    });
    await driveToP0Flipback(game);
    // 弃牌代价落账
    expect(p0.hand.length).toBe(2);
    expect(p0.hand.map((c) => c.id)).not.toContain(box.discardId);
    // 移动落账:原持有者清空;skillTriggered move 事件钉(toPlayer=p1——不钉 p1 判定区
    // 末态:窗后 nextTurn 装配 p1 回合,搬来的乐被其判定结算消费=正确引擎行为)
    expect(p0.judgeCards.length).toBe(0);
    const moveEvt = movedEvents.find((e) => e.movedCardId === 'lebu_a');
    expect(moveEvt).toBeDefined();
    expect(moveEvt?.fromPlayer).toBe('p0');
    expect(moveEvt?.toPlayer).toBe('p1');
    // 全生命周期:搬来的乐在 p1 下回合装配被判定结算消费入堆(正确引擎行为)
    expect(game.getDiscardPile().map((c) => c.id)).toContain('lebu_a');
    // 回合仍跳过(turnSkipped 已发,窗后继续下家)
    expect(skipped).toHaveLength(1);
    expect(skipped[0]?.player).toBe('p0');
    expect(skipped[0]?.flippedBack).toBe(true);
    expect(p0.isTurnedOver).toBe(false);
    expect(game.getCurrentPlayer()?.id).toBe('p1');
    // 窗链序:解围确认→弃牌窗→源牌窗→目的地窗
    const jieweiConfirmIdx = prompts.findIndex((p) => p.skillId === 'jiewei');
    const discardIdx = prompts.findIndex((p) => p.title?.includes('弃置'));
    const fieldIdx = prompts.findIndex((p) => p.title?.includes('移动场上'));
    const destIdx = prompts.findIndex((p) => p.type === 'chooseTarget');
    expect(jieweiConfirmIdx).toBeGreaterThanOrEqual(0);
    expect(discardIdx).toBeGreaterThan(jieweiConfirmIdx);
    expect(fieldIdx).toBeGreaterThan(discardIdx);
    expect(destIdx).toBeGreaterThan(fieldIdx);
    // 000249 漏迁补钉(reviewer 实证发现 000266):解围目的地窗 ownerName 显英雄名
    // (caoren→「曹仁」),非座位名「曹仁方」——间接站点(变量中转插值)模板行
    // grep 扫不到,唯此一处漏迁,以端到端窗链钉锁死。
    expect(prompts[destIdx].message).toBe(
      '【解围】将 曹仁 的【乐不思蜀】移动给哪名角色？（判定牌须目标判定区无同名，装备须对应槽位为空，且非原持有者）',
    );
  });
});

// F039 批5b 补钉(批5a 终审 000485 非阻塞修单,reviewer 第三突变「恒放行」暴露的
// 验证层方向性盲区):judge 轴同名判定区门(isValidMoveDestination 单点)零钉且执行层
// moveFieldCard 无同名防御——门被误删时非法同名移动真实发生且零测试红。本钉不被
// 执行层遮蔽,锁死验证层独立价值。
describe('F039 批5b 补钉 AC-6:judge 轴同名判定区门(验证层独立钉)', async () => {
  it('p1 判定区已有乐不思蜀→p0 的乐移给 p1=非法跳过(弃牌代价保留,零移动)', async () => {
    const { game, box } = await makeFlipbackGame({
      jieweiConfirm: 'activate',
      destTarget: 'p1', // 目的地 p1:对乐同名门应拒
    });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const lebuA = makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay');
    const lebuB = makeCard('lebu_b', '乐不思蜀', 'trick', 'heart', 'delay');
    const bingliang = makeCard('bingliang_a', '兵粮寸断', 'trick', 'club', 'delay');
    p0.judgeCards.push(lebuA, bingliang); // 源牌面:乐(对 p1 同名拒)+兵粮(对 p1 合法=窗可开)
    box.discardId = p0.hand[0].id;
    box.fieldCardId = 'lebu_a'; // 玩家点选的是乐——目的地门应独立拦截
    const movedEvents: unknown[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      const d = e.data as { skillId?: string; movedCardId?: string };
      if (d.skillId === 'jiewei' && d.movedCardId) movedEvents.push(e);
    });
    // 分步驱动(不能用 driveToP0Flipback:同名阻挡牌必须在 p1 装配【之后】注入——
    // 预置进 p1 判定区会在 p1 装配的 handleDelayedTricks 被判定消费,窗到达时同名门
    // 已无阻挡物,AC-1 坑记「p1 下回合判定消费」同源)
    p0.isTurnedOver = true;
    game.endPlayPhase();
    await game.endDiscardPhase(); // p0 收尾(据守放弃)→ p1 装配(此刻 p1 判定区空,零判定)
    p1.judgeCards.push(lebuB); // ★ 装配后注入同名阻挡牌(p1 回合内无判定时点,存活到窗)
    game.endPlayPhase();
    await game.endDiscardPhase(); // p1 收尾→p0 翻回+解围窗(窗开=兵粮面合法;选乐→目的地门拒)
    expect(movedEvents).toHaveLength(0); // 零移动(验证层同名门独立拦截,非入口门禁挡窗)
    expect(p0.judgeCards.map((c) => c.id)).toEqual(['lebu_a', 'bingliang_a']); // 源牌留原位
    // 注:p1 判定区 lebu_b 在窗后 nextTurn 的 p1 装配被判定消费(AC-1 全生命周期同款
    // =正确引擎行为),故不钉 p1 判定区末态——门判定结果由「零移动+源牌留位」锁定
    expect(p0.hand.length).toBe(2); // 弃牌代价保留(V2-A fail-closed 与解围b 同判;
    // 弃牌已发生=窗确实开了,拦截发生在目的地验证层,与入口门禁挡窗严格可区分)
  });
});

describe('F039 批5a-3 AC-2:放弃/伪造确认=零副作用', async () => {
  it('放弃:不弃牌不移动,回合照常跳过', async () => {
    const { game, prompts } = await makeFlipbackGame({ jieweiConfirm: 'decline' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.judgeCards.push(makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay'));
    await driveToP0Flipback(game);
    expect(p0.hand.length).toBe(3); // 零弃牌
    expect(p0.judgeCards.length).toBe(1); // 零移动(留原位)
    expect(game.getCurrentPlayer()?.id).toBe('p1'); // 跳过照常
    // 弃牌窗/源牌窗未弹(确认放弃即止)
    expect(prompts.find((p) => p.title?.includes('弃置'))).toBeUndefined();
    expect(prompts.find((p) => p.title?.includes('移动场上'))).toBeUndefined();
  });

  it('伪造 skillId=fail-closed 零副作用(V2-A 纪律)', async () => {
    const { game } = await makeFlipbackGame({ jieweiConfirm: 'fake' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.judgeCards.push(makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay'));
    await driveToP0Flipback(game);
    expect(p0.hand.length).toBe(3);
    expect(p0.judgeCards.length).toBe(1);
    expect(game.getCurrentPlayer()?.id).toBe('p1');
  });
});

describe('F039 批5a-3 AC-3:装备搬迁(自己装备给他人)', async () => {
  it('曹仁武器搬给曹操空武器槽:卸槽落位,判定区不动', async () => {
    const { game, box } = await makeFlipbackGame({ jieweiConfirm: 'activate', destTarget: 'p1' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.equipment.weapon = makeCard('cr_jz', '诸葛连弩', 'equip', 'spade', 'weapon');
    box.discardId = p0.hand[0].id;
    box.fieldCardId = 'cr_jz';
    await driveToP0Flipback(game);
    expect(p0.equipment.weapon).toBeUndefined(); // 卸槽
    expect(p1.equipment.weapon?.id).toBe('cr_jz'); // 落位空槽
    expect(p0.hand.length).toBe(2); // 代价保留
    expect(game.getDiscardPile().map((c) => c.id)).not.toContain('cr_jz'); // 移动非消耗
  });
});

describe('F039 批5a-3 AC-4:V2-A fail-closed(伪造/非法=移动跳过,弃牌代价保留)', async () => {
  it('目的地非法(装备槽被占)=移动跳过,代价保留', async () => {
    const { game, box } = await makeFlipbackGame({ jieweiConfirm: 'activate', destTarget: 'p1' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.equipment.weapon = makeCard('cr_jz', '诸葛连弩', 'equip', 'spade', 'weapon');
    // p1 武器槽被占=目的地非法;但 p0 防具另有合法移动面(门禁放行)
    p0.equipment.armor = makeCard('bg_0', '八卦阵', 'equip', 'heart', 'armor');
    p1.equipment.weapon = makeCard('cr_s2', '雌雄双股剑', 'equip', 'spade', 'weapon');
    box.discardId = p0.hand[0].id;
    box.fieldCardId = 'cr_jz';
    await driveToP0Flipback(game);
    // 移动跳过:源牌留在原位,目的地无新增
    expect(p0.equipment.weapon?.id).toBe('cr_jz');
    expect(p1.equipment.weapon?.id).toBe('cr_s2');
    expect(p0.equipment.armor?.id).toBe('bg_0');
    // 弃牌代价保留
    expect(p0.hand.length).toBe(2);
  });

  it('伪造源牌 id=移动跳过,代价保留', async () => {
    const { game, box } = await makeFlipbackGame({ jieweiConfirm: 'activate', bogusField: true, destTarget: 'p0' });
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.judgeCards.push(makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay'));
    box.discardId = p0.hand[0].id;
    await driveToP0Flipback(game);
    expect(p0.judgeCards.length).toBe(1); // 零移动(留原位)
    expect(p0.hand.length).toBe(2); // 代价保留
  });
});

describe('F039 批5a-3 AC-5:入口门禁(同步前缀契约面)', async () => {
  it('无手牌:解围窗链零弹(不弃牌不移动),回合照常跳过', async () => {
    const { game, box, prompts } = await makeFlipbackGame({ jieweiConfirm: 'activate' });
    pinHand(game, 'p0', []); // 入口门禁:手牌空
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.judgeCards.push(makeCard('lebu_a', '乐不思蜀', 'trick', 'spade', 'delay'));
    await driveToP0Flipback(game);
    expect(prompts.find((p) => p.skillId === 'jiewei')).toBeUndefined();
    expect(prompts.find((p) => p.title?.includes('移动场上'))).toBeUndefined();
    expect(game.getCurrentPlayer()?.id).toBe('p1');
    expect(p0.judgeCards.length).toBe(1);
  });

  it('无移动面(全场无判定区/装备牌):解围窗链零弹', async () => {
    const { game, prompts } = await makeFlipbackGame({ jieweiConfirm: 'activate' });
    const p0 = game.getPlayer('p0')!;
    // 全场零判定区零装备(hasJieweiMoveFace=false)——开局装备本空,判定区本空
    expect(p0.hand.length).toBeGreaterThan(0); // 手牌在位,仅移动面缺失
    await driveToP0Flipback(game);
    expect(prompts.find((p) => p.skillId === 'jiewei')).toBeUndefined();
    expect(game.getCurrentPlayer()?.id).toBe('p1');
  });

  it('他将翻回(曹操无解围):零窗零副作用,回合照常跳过', async () => {
    const { game, prompts } = await makeFlipbackGame({});
    const p1 = game.getPlayer('p1')!;
    p1.isTurnedOver = true;
    game.endPlayPhase();
    await game.endDiscardPhase(); // p0 收尾→p1 翻回跳过(无解围)
    expect(game.getCurrentPlayer()?.id).toBe('p0');
    expect(p1.isTurnedOver).toBe(false);
    expect(prompts.find((p) => p.skillId === 'jiewei')).toBeUndefined();
    expect(prompts.find((p) => p.title?.includes('移动场上'))).toBeUndefined();
    expect(p1.hand.length).toBe(4); // 零扰动
  });
});
