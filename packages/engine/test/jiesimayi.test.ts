/**
 * F064:界司马懿入库(界反馈每点区选 + 界鬼才装备轴改判,界系列同构延续
 * F051-F054/F062)。
 *
 * 官方一手(BWIKI 界司马懿页面 2026-12-24 直读 + 4399 OL 攻略/百度百科双源核对):
 * - 界反馈「当你受到1点伤害后，你可以获得伤害来源的一张牌」——受**每1点**伤害
 *   各自可发动(3 点伤=至多 3 张;对照标准反馈按伤害事件单发,F059 探针 F7 钉面)。
 *   区选协议+askZoneCardGain 单点全复用(F059 收官面,零新窗型;前置/后置门组
 *   fankuiGainGateOpen 内建=每点循环的纵深守卫,F060 同族)。
 * - 界鬼才「当一名角色的判定牌生效前，你可以打出**一张牌**代替之」——「一张牌」
 *   不限手牌(标准鬼才官方限手牌)→鬼道 zones 轴先例(F026 债3:装备区卸槽+
 *   equipLost emit+前置守卫全现成),纯 DSL cost.zones 配置零新窗型零 Game 改动。
 *
 * id 判据(F062 先例):界反馈每点语义≠标准按事件→'jiefankui' 新 id;界鬼才 zones
 * 轴≠标准默认 hand→'jieguicai' 新 id(handler/DSL 注册表防污染标准曹操/司马懿)。
 * 激活权:v1 沿用标准反馈 auto 激活惯例(F059 reviewer 复审接受留观,两版本一致性
 * 优先;「你可以」可选确认窗=同族留观延续不单开)。
 *
 * 红先绿后:本文件先于 jiesimayi 定义存在时,heroId 查找落空→技能全空→行为面
 * T1/T2/T4/T6/T8 红(5 例,勘正自 N-F064-1 reviewer 旁录:T5 零窗断言在红相天然
 * 成立红不了,其正对照=零 skillTriggered 断言随修单补入);T3(标准对照)/T7(标准
 * 隔离)在红相即绿=现行语义钉。
 */
import { describe, it, expect } from 'vitest';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import { Game, STANDARD_HEROES } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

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
    faction: i % 2 === 0 ? 'shu' : 'wei',
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.setResponseProvider({
    askForResponse: async (_prompt, player) => ({ playerId: player.id, type: 'none' as const }),
  });
  game.start();
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
  return game;
}

/** 区选窗计数器:chooseFromZone prompt 到达即记账,按 provided 答卷应答 */
function countZoneWindows(game: Game, answer: (call: number) => { cardId?: string } = () => ({})) {
  const zonePrompts: string[] = [];
  game.setResponseProvider({
    askForResponse: async (prompt, player) => {
      if (prompt.type === 'chooseFromZone') {
        zonePrompts.push(player.id);
        const a = answer(zonePrompts.length);
        return { playerId: player.id, type: 'none' as const, chosenCardId: a.cardId };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  });
  return zonePrompts;
}

describe('F064 界司马懿·界反馈(每点伤害各自可发动)', () => {
  it('T1 2 点伤害 → 恰 2 次区选窗,来源掉 2 张进界司马懿手牌', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 界司马懿
    p1.hand = [makeCard('s1', '闪', 'basic'), makeCard('s2', '桃', 'basic')];
    const zonePrompts = countZoneWindows(game, () => ({ cardId: HAND_RANDOM_PICK }));
    // 正向发射钉(N-F064-1 复审判定书 Nit①,M-7 实证:整段删 emit 9/9 仍绿=无获得恰
    // 发射一次的钉):汇总单次上报且 gained 总账=2(逐点刷屏=多元素 → 红;删发射块 → 红)
    const gainedLog: number[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      if (e.data.skillId === 'jiefankui') gainedLog.push((e.data.data as { gained: number }).gained);
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 2); // 2 点伤害前置确认(3 血存活)
    expect(zonePrompts).toEqual(['p2', 'p2']); // 每 1 点伤害各自可发动=2 窗(旧按事件单发=1 窗 → 红)
    expect(gainedLog).toEqual([2]); // Nit①:恰 1 次汇总发射(逐窗不逐点)+gained 总账 2
    expect(p2.hand.length).toBe(2); // 每点各得来源一张
    expect(p1.hand.length).toBe(0);
  });

  it('T2 1 点伤害 → 恰 1 次区选窗', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('s3', '闪', 'basic')];
    const zonePrompts = countZoneWindows(game, () => ({ cardId: HAND_RANDOM_PICK }));

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardName: '杀' });

    expect(zonePrompts).toEqual(['p2']);
    expect(p2.hand.length).toBe(1);
    expect(p1.hand.length).toBe(0);
  });

  it('T3 标准司马懿对照:2 点伤害恰 1 窗(F059 探针 F7 同款语义钉,界版不污染标准)', async () => {
    const game = mk5(['liubei', 'simayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!; // 标准司马懿
    p1.hand = [makeCard('s4', '闪', 'basic'), makeCard('s5', '桃', 'basic')];
    const zonePrompts = countZoneWindows(game, () => ({ cardId: HAND_RANDOM_PICK }));

    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 2);
    expect(zonePrompts).toEqual(['p2']); // 标准按伤害事件单发=1 窗不变
    expect(p2.hand.length).toBe(1);
    expect(p1.hand.length).toBe(1);
  });

  it('T4 来源区中途耗尽:第 1 点拿走唯一手牌,第 2 点零窗零崩(空区优雅返回)', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('s6', '闪', 'basic')]; // 仅 1 张
    const zonePrompts = countZoneWindows(game, () => ({ cardId: HAND_RANDOM_PICK }));

    await game.damage({ source: 'p1', target: 'p2', amount: 2, element: 'normal', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 2);
    expect(zonePrompts).toEqual(['p2']); // 第 2 点来源两区皆空=不开无效窗
    expect(p2.hand.length).toBe(1);
  });

  it('T5 来源已死 → 零窗且零 skillTriggered(fankuiGainGateOpen 前置门复用,尸源不反馈不放假发动日志)', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('s7', '闪', 'basic')];
    p1.isDead = true; // 直设尸态(免 killPlayer 终局面,fankuiGainGateOpen 源死轴)
    const zonePrompts = countZoneWindows(game, () => ({ cardId: HAND_RANDOM_PICK }));
    const triggered: string[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      if (e.data.skillId === 'jiefankui') triggered.push('jiefankui');
    });

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardName: '杀' });

    expect(zonePrompts).toEqual([]);
    expect(triggered).toEqual([]); // N-F064-1:零获得不发射(client GameLog 不渲染假「发动了反馈」)
    expect(p2.hand.length).toBe(0);
    expect(p1.hand.length).toBe(1); // 尸源牌不被拿
  });

  it('T9 无来源伤害(闪电类,source 缺省)→ 零窗零发射(N-F064-1:循环不进更不放假发动)', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p2 = game.getPlayer('p2')!;
    const zonePrompts = countZoneWindows(game);
    const triggered: string[] = [];
    game.getEventBus().on('skillTriggered', (e) => {
      if (e.data.skillId === 'jiefankui') triggered.push('jiefankui');
    });
    const hpBefore = p2.hp;

    await game.damage({ target: 'p2', amount: 1, element: 'thunder' }); // source 缺省=无来源伤害

    expect(p2.hp).toBe(hpBefore - 1); // 伤害前置确认
    expect(zonePrompts).toEqual([]); // 零窗
    expect(triggered).toEqual([]); // 零发射(N-F064-1)
    expect(p2.hand.length).toBe(0);
  });
});

describe('F064 界司马懿·界鬼才(打出一张牌=含装备区)', () => {
  it('T6 手牌空+装备在手:装备区牌打出替换判定牌,卸槽+equipLost emit', async () => {
    const game = mk5(['liubei', 'jiesimayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p2 = game.getPlayer('p2')!;
    const blade = makeCard('jse1', '青龙偃月刀', 'equip', 'weapon', 'club', 1);
    (p2 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = blade;
    const seed = makeCard('js_seed', '杀', 'basic', undefined, 'heart', 3);
    (game.getState().cardPile as unknown as Card[]).push(seed);
    const lost: string[] = [];
    game.getEventBus().on('equipLost', (e) => lost.push(String(e.data.cardId)));
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p2' && prompt.message.includes('鬼才')) {
          return { playerId: player.id, type: 'slash' as const, card: blade };
        }
        return { playerId: player.id, type: 'none' as const };
      },
    });

    const r = await game.performJudge({ ownerId: 'p5', source: '乐不思蜀' });

    expect(r.judgeCard?.id).toBe('jse1'); // 装备牌替换成功(zones 轴;旧默认 hand=找不到候选 → 红)
    expect(p2.equipment.weapon).toBeUndefined(); // 卸槽
    expect(lost).toEqual(['jse1']); // F026 债3 equipLost 契约(失去装备区里的牌)
    expect(game.getDiscardPile().some((c) => c.id === 'js_seed')).toBe(true); // 被替换判定牌入堆
  });

  it('T7 标准鬼才隔离:手牌空+装备在手 → 零替换询问(默认 hand 轴不被界版扩面)', async () => {
    const game = mk5(['liubei', 'simayi', 'sunquan', 'zhangjiao', 'huatuo']);
    const p2 = game.getPlayer('p2')!; // 标准司马懿
    (p2 as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon = makeCard(
      'std_e1',
      '青龙偃月刀',
      'equip',
      'weapon',
      'club',
      1,
    );
    const seed = makeCard('std_seed', '杀', 'basic', undefined, 'heart', 3);
    (game.getState().cardPile as unknown as Card[]).push(seed);
    const prompts: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p2') prompts.push(prompt.message);
        return { playerId: player.id, type: 'none' as const };
      },
    });

    const r = await game.performJudge({ ownerId: 'p5', source: '乐不思蜀' });

    expect(r.judgeCard?.id).toBe('std_seed'); // 无替换发生
    expect(prompts).toEqual([]); // 前置守卫:手牌轴无候选整窗跳过,不发无效 prompt(V2-G 余留①)
    expect(p2.equipment.weapon?.id).toBe('std_e1'); // 装备不动
  });
});

describe('F064 名册护栏', () => {
  it('T8 界司马懿入池 32→33,id 唯一,双技注册面齐备', () => {
    expect(STANDARD_HEROES.map((h) => h.id)).toContain('jiesimayi');
    expect(STANDARD_HEROES.length).toBe(33); // F064 界司马懿入池 32→33
    expect(new Set(STANDARD_HEROES.map((h) => h.id)).size).toBe(33);
    const hero = STANDARD_HEROES.find((h) => h.id === 'jiesimayi')!;
    expect(hero.maxHp).toBe(3); // 界版同标准 3 血
    expect(hero.skills.map((s) => s.id).sort()).toEqual(['jiefankui', 'jieguicai']);
    // 界鬼才 zones 轴=本批唯一 DSL 差位
    const guicai = hero.skills.find((s) => s.id === 'jieguicai')!;
    expect((guicai.cost?.[0] as unknown as { zones?: string[] }).zones).toEqual(['hand', 'equip']);
  });
});
