/**
 * operator 第四单定性测试(00:21 报告"曹操枭雄技能似乎没生效"——实际技能名奸雄)。
 *
 * 根因(本文件钉面):
 * 1. DamageInfo 无 cardId 字段,resolveSlashSingleTarget 构造伤害 payload 不带伤害牌信息;
 * 2. SkillResolver 'gainDamageCard' effect 读 event.data.cardId → 永远 undefined →
 *    if (damageCard) 永远 false → 静默跳过——奸雄/反馈(共用该 effect)从未生效;
 * 3. 既有测试假绿:手工构造带 cardId 的事件(生产代码不产生该形状),只证"手工事件可触发"。
 *
 * 本文件用真流(useCard 出杀命中)钉住端到端行为,红先绿后。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

function makeGame(p2Hero: string, p2Name: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: p2Name, heroId: p2Hero, faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

describe('奸雄(曹操)— 真流出杀命中', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame('caocao', '曹操');
  });

  it('曹操受到杀伤害后获得该杀(牌移入手牌,不入弃牌堆)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jx_slash', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'jx_slash', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 杀命中前置确认
    expect(p2.hand.some((c) => c.id === 'jx_slash')).toBe(true);
    // 单一真相源:牌从弃牌堆移除,不在两处(防同 id 状态分裂)
    expect(game.getDiscardPile().some((c) => c.id === 'jx_slash')).toBe(false);
  });

  it('闪避后不触发奸雄(未受伤害)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jx_slash2', '杀', 'basic');
    const dodge = makeCard('jx_dodge', '闪', 'basic');
    p1.hand = [slash];
    p2.hand = [dodge];

    await game.useCard('p1', 'jx_slash2', ['p2']);

    expect(p2.hp).toBe(p2.maxHp); // 闪避确认
    expect(p2.hand.some((c) => c.id === 'jx_slash2')).toBe(false); // 未受伤害不拿牌
  });

  it('无牌伤害(闪电类无 cardId)不崩、不加牌', async () => {
    const p2 = game.getPlayer('p2')!;
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.damage({ source: 'p3', target: 'p2', amount: 1, element: 'thunder' });

    expect(p2.hp).toBe(hpBefore - 1);
    expect(p2.hand.length).toBe(0); // 无伤害牌可拿,静默跳过不崩
  });
});

describe('反馈(司马懿)— 真流出杀命中', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame('simayi', '司马懿');
  });

  it('司马懿受到杀伤害后获得伤害来源的一张手牌', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('fk_slash', '杀', 'basic');
    const extra = makeCard('fk_extra', '闪', 'basic');
    p1.hand = [slash, extra];
    p2.hand = [];

    await game.useCard('p1', 'fk_slash', ['p2']);

    expect(p2.hp).toBe(p2.maxHp - 1); // 杀命中确认
    // 反馈:获得伤害来源的一张牌(p1 手牌被抽走一张)
    expect(p2.hand.length).toBe(1);
    expect(p1.hand.length).toBe(0);
  });
});

// ============================================================================
// F059 反馈区选批(operator 000094 直达:「要让玩家自己选要获取对方手牌还是
// 装备牌」=兑现 F001 时代反馈批挂账[v1 从来源手牌随机取,官方可选手牌/装备
// 区的选择交互挂账,BACKLOG 锚点 2026-09-04 在案])。
// 官方语义「获得伤害来源的一张牌」=手牌(随机,隐藏信息 HAND_RANDOM_PICK 哨兵)/
// 装备区(点名自选,可见牌 PromptCardView 下发)。窗协议复用 askForZoneRemoval
// (顺手牵羊 V2-E 区选族,type 'chooseFromZone',三 provider 已应答同款窗零新增)。
// 判定区不在反馈可达面(operator 范围=手牌 or 装备牌;官方裁定采信后再开,留观)。
// 来源死亡/两区皆空=不生效;无应答/非法 fallback=随机(v1 auto 语义保底,
// 上方既有用例零迁移)。
// 断言一律写官方正确行为;红相=旧码(v1 随机手牌、无窗)确定性红。
// ============================================================================

import { HAND_RANDOM_PICK } from '@sanguosha/shared';

type ZoneLog = { asked: boolean; allowHandPick?: boolean; visibleIds: string[] };

describe('F059 反馈区选(operator 000094):手牌/装备区自选', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame('simayi', '司马懿');
  });

  /** 区选窗捕获桩:记录窗参数;chosenCardId 由用例指定;其余窗全部 none */
  function zoneProvider(chosen: string | undefined, log: ZoneLog) {
    return {
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if (prompt.type === 'chooseFromZone') {
          log.asked = true;
          log.allowHandPick = prompt.allowHandPick;
          log.visibleIds = (prompt.cards ?? []).map((c: { id: string }) => c.id);
          return { playerId: player.id, type: 'none', chosenCardId: chosen } as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    };
  }

  function giveWeapon(playerId: string, card: Card): void {
    const p = game.getPlayer(playerId)! as unknown as { equipment: Record<string, Card | undefined> };
    p.equipment.weapon = card;
  }

  it('R1 来源手牌+装备齐备:点装备区牌 → 获得该装备入反馈方手区,来源卸槽,equipLost 单发', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('fk_h1', '闪', 'basic')];
    const blade = makeCard('fk_e1', '青龙偃月刀', 'equip', 'spade', 5);
    blade.subType = 'weapon';
    giveWeapon('p1', blade);
    const lost: Array<{ cardId: string; slot: string }> = [];
    game.getEventBus().on('equipLost', (e: { data: { cardId: string; slot: string } }) => lost.push({ cardId: e.data.cardId, slot: e.data.slot }));
    const log: ZoneLog = { asked: false, visibleIds: [] };
    game.setResponseProvider(zoneProvider('fk_e1', log) as never);

    // 直调伤害链(反馈触发轴=damageAfter,与真实出杀同链;聚焦反馈区选语义)
    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'fk_slash', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 1);
    expect(log.asked).toBe(true); // 旧码红:无窗,随机手牌
    expect(log.allowHandPick).toBe(true);
    expect(log.visibleIds).toEqual(['fk_e1']); // 装备区可见牌下发
    expect(p2.hand.map((c) => c.id)).toContain('fk_e1'); // 点名装备到手
    expect((game.getPlayer('p1')! as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon).toBeUndefined(); // 来源卸槽
    expect(p1.hand.map((c) => c.id)).toEqual(['fk_h1']); // 未误拿手牌
    expect(lost).toEqual([{ cardId: 'fk_e1', slot: 'weapon' }]); // F026 债3 同款事实单发
  });

  it('R2 点「随机手牌」哨兵 → 获得来源一张手牌,装备区不受扰', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hand = []; // 清初始发牌,计数断言才纯净
    p1.hand = [makeCard('fk_h1', '闪', 'basic'), makeCard('fk_h2', '无懈可击', 'trick')];
    const blade = makeCard('fk_e1', '青龙偃月刀', 'equip', 'spade', 5);
    blade.subType = 'weapon';
    giveWeapon('p1', blade);
    const log: ZoneLog = { asked: false, visibleIds: [] };
    game.setResponseProvider(zoneProvider(HAND_RANDOM_PICK, log) as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'fk_slash', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 1);
    expect(log.asked).toBe(true);
    expect(p2.hand.length).toBe(1);
    expect(['fk_h1', 'fk_h2']).toContain(p2.hand[0]?.id); // 手牌随机一张
    expect((game.getPlayer('p1')! as unknown as { equipment: Record<string, Card | undefined> }).equipment.weapon?.id).toBe('fk_e1'); // 装备不受扰
  });

  it('R3 来源仅装备区(无手牌):窗无手牌项,点装备 → 获得', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [];
    const blade = makeCard('fk_e1', '青龙偃月刀', 'equip', 'spade', 5);
    blade.subType = 'weapon';
    giveWeapon('p1', blade);
    const log: ZoneLog = { asked: false, visibleIds: [] };
    game.setResponseProvider(zoneProvider('fk_e1', log) as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'fk_slash', cardName: '杀' });

    expect(p2.hp).toBe(p2.maxHp - 1);
    expect(log.asked).toBe(true);
    expect(log.allowHandPick).toBe(false); // 无手牌不提供随机项
    expect(p2.hand.map((c) => c.id)).toContain('fk_e1'); // 旧码红:v1 手牌空即 break,装备不可达
  });

  it('R4 来源仅手牌:无应答 fallback=随机手牌(v1 auto 语义保底,既有用例同款)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p2.hand = []; // 清初始发牌,计数断言才纯净
    p1.hand = [makeCard('fk_h1', '闪', 'basic')];
    game.setResponseProvider({ askForResponse: async () => ({ playerId: 'p2', type: 'none' }) } as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'fk_slash', cardName: '杀' });

    expect(p2.hand.length).toBe(1); // fallback 随机
    expect(p1.hand.length).toBe(0);
  });

  it('R5 来源两区皆空 → 不生效(无窗,零所得)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = []; // 清初始发牌:两区皆空才构成「无可得」前提
    (p1 as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p2.hand = [];
    const log: ZoneLog = { asked: false, visibleIds: [] };
    game.setResponseProvider(zoneProvider(HAND_RANDOM_PICK, log) as never);

    await game.damage({ source: 'p1', target: 'p2', amount: 1, element: 'normal', cardId: 'fk_slash', cardName: '杀' });

    expect(log.asked).toBe(false); // 两区皆空=窗不开
    expect(p2.hand.length).toBe(0);
  });
});
