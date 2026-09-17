import { describe, it, expect } from 'vitest';
import { Game, getHeroById, deriveHeroTransformAxes } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';

/**
 * F039 批5a-2:曹仁(界)解围(a)——装备区牌当【无懈可击】(engine 面)
 * spec 官方口径定案#1(operator 000475 一手贴文,反间批先例最高优先锚):
 * 「你可以将装备区里的牌当【无懈可击】使用。当你从背面翻至正面时，你可以弃置
 * 一张牌，然后移动场上一张牌。」本文件钉 (a) 转化轴全链;(b) 翻回正面移动场上牌
 * 5a-3 随批另钉。
 * 接线面(全部既有单点,零新规则面):deriveTransformOptions filter 驱动注入(R2
 * 「当无懈」通道兑现)/checkNullify 资格双通道/takeResponseCard 素材区双查+
 * asName 透传/askForNullify 入 withTransformOptions。
 * 确定性纪律:四方手牌开局全量钉为已知基本牌(随机牌堆可能发真无懈/装备,
 * 污染资格双通道与消耗断言——首版红相实证)。
 * 红测清单:注册+静态轴 / 资格双通道(有装备被问+带素材选项/无装备不问/非解围
 * 装备不问) / 转化无懈全链(过拆被抵消,装备卸槽入堆) / 判定阶段延时锦囊窗同通道
 * / 伪造 fail-closed(两区查无 cardId/手牌素材伪造 asName) / 反无懈可反制解围无懈
 */

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', subType?: string): Card {
  return { id, name, suit, number: 7, type, subType } as Card;
}

/** 手牌确定性钉:全基本牌,无无懈/装备/锦囊——隔离随机牌堆污染 */
function pinHand(game: Game, pid: string, cards: Card[]): void {
  (game.getPlayer(pid) as { hand: Card[] }).hand = cards;
}

function basicHand(prefix: string, n: number): Card[] {
  return Array.from({ length: n }, (_, i) => makeCard(`${prefix}_c${i}`, i % 2 === 0 ? '杀' : '闪', 'basic', i % 2 === 0 ? 'spade' : 'heart'));
}

interface RecordedPrompt {
  pid: string;
  type: string;
  hasTransform: boolean;
}

interface JieweiBox {
  /** nullify 窗脚本:p0 依 jiewei(装备素材)应答 / counter(p0 装备应答一次+p3 真无懈反制)/ 缺省 p0 放弃 */
  nullifyScript?: 'jiewei' | 'counter';
  equipCardId?: string;
  /** 伪造应答:cardId 两区查无 / 手牌素材冒充 asName */
  bogus?: 'ghostId' | 'handAsName';
  /** 桩内部:防多次应答(counter 反无懈层 p0 二次被问须放弃) */
  p0Responded?: boolean;
}

async function makeJieweiGame(box: JieweiBox = {}): Promise<{
  game: Game;
  box: JieweiBox;
  prompts: RecordedPrompt[];
}> {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹仁方', heroId: 'caoren', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
    { id: 'p3', name: '张角方', heroId: 'zhangjiao', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  const prompts: RecordedPrompt[] = [];
  game.setResponseProvider({
    askForResponse: async (prompt: GamePrompt, player) => {
      prompts.push({
        pid: player.id,
        type: prompt.type,
        hasTransform: (prompt.transformOptions?.length ?? 0) > 0,
      });
      // 据守确认窗:一律放弃(本文件不测据守面)
      if (prompt.type === 'optionalConfirm') {
        return { playerId: player.id, type: 'none' };
      }
      // 无懈窗脚本
      if (prompt.type === 'respondCard' && prompt.cardFilter?.types?.[0] === 'nullify') {
        if (box.bogus === 'ghostId' && player.id === 'p0') {
          return { playerId: player.id, type: 'nullify', card: { id: 'ghost-not-owned' } as Card };
        }
        if (box.bogus === 'handAsName' && player.id === 'p0') {
          const handCard = game.getPlayer('p0')!.hand[0];
          return { playerId: player.id, type: 'nullify', card: handCard, asName: '无懈可击' };
        }
        const p0ShouldRespond =
          player.id === 'p0' &&
          !box.p0Responded &&
          (box.nullifyScript === 'jiewei' || box.nullifyScript === 'counter');
        if (p0ShouldRespond) {
          box.p0Responded = true; // counter 反无懈层 p0 二次被问=放弃(素材已耗+纪律)
          return {
            playerId: player.id,
            type: 'nullify',
            card: { id: box.equipCardId! } as Card,
            asName: '无懈可击',
          };
        }
        if (box.nullifyScript === 'counter' && player.id === 'p3') {
          const nullify = game.getPlayer('p3')!.hand.find((c) => c.name === '无懈可击');
          if (nullify) {
            return { playerId: player.id, type: 'nullify', card: nullify };
          }
        }
      }
      // 过拆选区窗:随机手牌哨兵
      if (prompt.type === 'chooseFromZone') {
        return { playerId: player.id, type: 'none', chosenCardId: HAND_RANDOM_PICK };
      }
      return { playerId: player.id, type: 'none' };
    },
  });
  await game.start();
  // 开局手牌全量钉(四方)——随机牌堆隔离
  pinHand(game, 'p0', basicHand('p0', 3));
  pinHand(game, 'p1', basicHand('p1', 4));
  pinHand(game, 'p2', basicHand('p2', 4));
  pinHand(game, 'p3', basicHand('p3', 4));
  return { game, box, prompts };
}

/** 铺装备(可选)+p0 回合收尾推 p1 回合 → p1 用过拆指定 p2(射程不限) */
async function driveGuoChai(
  game: Game,
  box: JieweiBox,
  opts: { equipWeapon?: boolean } = {},
): Promise<void> {
  if (opts.equipWeapon !== false) {
    const p0 = game.getPlayer('p0')!;
    p0.equipment.weapon = makeCard(box.equipCardId ?? 'cr_jz', '诸葛连弩', 'equip', 'spade', 'weapon');
  }
  // p0 正常结束回合(据守放弃)→ p1 回合
  game.endPlayPhase();
  await game.endDiscardPhase();
  // p1 用过拆指定 p2(p1 手牌追加已知过拆,射程不限)
  const p1 = game.getPlayer('p1')!;
  const guochai = makeCard('gc_1', '过河拆桥', 'trick');
  p1.hand.push(guochai);
  await game.useCard('p1', 'gc_1', ['p2']);
}

describe('F039 批5a-2 AC-1:注册+静态转化轴', async () => {
  it('jiewei:passive/playAs 无懈可击+cost zones equip/静态轴投影含无懈', async () => {
    const hero = getHeroById('caoren');
    expect(hero).toBeDefined();
    const jiewei = hero!.skills.find((s) => s.id === 'jiewei');
    expect(jiewei).toBeDefined();
    expect(jiewei!.name).toBe('解围');
    expect(jiewei!.type).toBe('passive');
    const playAs = (jiewei!.effect ?? []).find(
      (e) => (e as Record<string, unknown>).type === 'playAs',
    ) as Record<string, unknown> | undefined;
    expect(playAs).toBeDefined();
    expect(playAs!.asNames).toEqual(['无懈可击']);
    const cost = (jiewei!.cost ?? []).find(
      (c) => (c as Record<string, unknown>).type === 'playCard',
    ) as Record<string, unknown> | undefined;
    expect(cost).toBeDefined();
    expect(cost!.zones).toEqual(['equip']); // 仅装备区素材,不含 hand
    // 静态轴投影(client HeroInfo 下发面)含无懈可击(投影形状=对象数组带 asName)
    const axes = deriveHeroTransformAxes('caoren') as unknown as Array<{ asName: string }>;
    expect(axes.map((a) => a.asName)).toContain('无懈可击');
  });
});

describe('F039 批5a-2 AC-2:资格双通道(filter 驱动单源)', async () => {
  it('有装备+解围:被询问且窗带解围素材选项(transformOptions)', async () => {
    const { game, box, prompts } = await makeJieweiGame({ equipCardId: 'cr_jz' }); // 无脚本=被问但放弃
    await driveGuoChai(game, box);
    const asked = prompts.find((p) => p.pid === 'p0' && p.type === 'respondCard');
    expect(asked).toBeDefined();
    expect(asked!.hasTransform).toBe(true);
  });

  it('无装备:曹仁不被询问(素材空门禁,询问=空转)', async () => {
    const { game, box, prompts } = await makeJieweiGame({});
    await driveGuoChai(game, box, { equipWeapon: false });
    const asked = prompts.find((p) => p.pid === 'p0' && p.type === 'respondCard');
    expect(asked).toBeUndefined();
  });

  it('非解围英雄有装备:不被询问(张角有装备无当无懈技)', async () => {
    const { game, box, prompts } = await makeJieweiGame({ equipCardId: 'cr_jz' });
    const p3 = game.getPlayer('p3')!;
    p3.equipment.weapon = makeCard('zj_spear', '诸葛连弩', 'equip', 'spade', 'weapon');
    await driveGuoChai(game, box);
    const asked = prompts.find((p) => p.pid === 'p3' && p.type === 'respondCard');
    expect(asked).toBeUndefined();
  });
});

describe('F039 批5a-2 AC-3:转化无懈全链', async () => {
  it('装备牌当无懈:过拆被抵消(目标手牌不动,装备卸槽入弃牌堆)', async () => {
    const { game, box, prompts } = await makeJieweiGame({ nullifyScript: 'jiewei', equipCardId: 'cr_jz' });
    const p2 = game.getPlayer('p2')!;
    const handBefore = p2.hand.length;
    await driveGuoChai(game, box);
    expect(prompts.find((p) => p.pid === 'p0' && p.type === 'respondCard')).toBeDefined();
    expect(p2.hand.length).toBe(handBefore); // 过拆被抵消,目标牌不动
    const p0 = game.getPlayer('p0')!;
    expect(p0.equipment.weapon).toBeUndefined(); // 素材卸槽,槽位空
    expect(game.getDiscardPile().map((c) => c.id)).toContain('cr_jz'); // 素材入堆
    expect(game.getDiscardPile().map((c) => c.id)).toContain('gc_1'); // 被抵消主卡入堆
  });

  it('判定阶段延时锦囊窗同通道:乐不思蜀被解围无懈,目标回合不跳过', async () => {
    const { game, prompts } = await makeJieweiGame({ nullifyScript: 'jiewei', equipCardId: 'cr_le' });
    const p0 = game.getPlayer('p0')!;
    p0.equipment.weapon = makeCard('cr_le', '诸葛连弩', 'equip', 'spade', 'weapon');
    const p1 = game.getPlayer('p1')!;
    // p0 出牌阶段用乐不思蜀指定 p1(延迟锦囊入判定区,使用时点无无懈窗)
    const lebu = makeCard('lebu_1', '乐不思蜀', 'trick', 'spade', 'delay');
    p0.hand.push(lebu);
    const useRes = await game.useCard('p0', 'lebu_1', ['p1']);
    expect(useRes.success).toBe(true);
    expect(p1.judgeCards.length).toBe(1);
    // p0 结束回合 → p1 回合装配 → handleDelayedTricks 判定阶段无懈窗(judgeCtx)
    game.endPlayPhase();
    await game.endDiscardPhase();
    const judgeAsked = prompts.find(
      (p) => p.pid === 'p0' && p.type === 'respondCard' && p.hasTransform,
    );
    expect(judgeAsked).toBeDefined();
    // 乐被无懈:p1 不翻面不跳回合,判定区已清
    expect(p1.isTurnedOver).toBe(false);
    expect(p1.judgeCards.length).toBe(0);
    expect(p0.equipment.weapon).toBeUndefined();
  });
});

describe('F039 批5a-2 AC-4:伪造 fail-closed(V2-A 纪律)', async () => {
  it('cardId 两区查无(伪造)=无效应答,锦囊正常结算', async () => {
    const { game, box, prompts } = await makeJieweiGame({ bogus: 'ghostId', equipCardId: 'cr_jz' });
    const p2 = game.getPlayer('p2')!;
    const handBefore = p2.hand.length;
    await driveGuoChai(game, box);
    expect(prompts.find((p) => p.pid === 'p0' && p.type === 'respondCard')).toBeDefined();
    expect(p2.hand.length).toBeLessThan(handBefore); // 过拆正常结算
    const p0 = game.getPlayer('p0')!;
    expect(p0.equipment.weapon?.id).toBe('cr_jz'); // 装备零扰动
  });

  it('手牌素材伪造 asName=zones 轴拒绝(hand 不在素材域),零消耗', async () => {
    const { game, box, prompts } = await makeJieweiGame({ bogus: 'handAsName' });
    const p2 = game.getPlayer('p2')!;
    const handBefore = p2.hand.length;
    const p0 = game.getPlayer('p0')!;
    const handBefore0 = p0.hand.length;
    await driveGuoChai(game, box);
    expect(prompts.find((p) => p.pid === 'p0' && p.type === 'respondCard')).toBeDefined();
    expect(p2.hand.length).toBeLessThan(handBefore); // 过拆正常结算
    expect(p0.hand.length).toBe(handBefore0); // 手牌零消耗
  });
});

describe('F039 批5a-2 AC-5:反无懈可反制解围无懈(递归链同构)', async () => {
  it('解围无懈→张角真无懈反制→过拆恢复结算,双方素材各归位', async () => {
    const { game, box, prompts } = await makeJieweiGame({ nullifyScript: 'counter', equipCardId: 'cr_jz' });
    const p3 = game.getPlayer('p3')!;
    p3.hand.push(makeCard('wjx_1', '无懈可击', 'trick'));
    const p2 = game.getPlayer('p2')!;
    const handBefore = p2.hand.length;
    await driveGuoChai(game, box);
    // 窗序:p0 解围无懈(第一层)→ p3 真无懈反制(反无懈层,p0 被 skip);
    // 反无懈层素材已卸槽,三层窗(p0 资格双通道均空)自然闭合
    const p0Asked = prompts.filter((p) => p.pid === 'p0' && p.type === 'respondCard');
    const p3Asked = prompts.filter((p) => p.pid === 'p3' && p.type === 'respondCard');
    expect(p0Asked.length).toBe(1);
    expect(p3Asked.length).toBe(1);
    // 反制成立:过拆正常结算
    expect(p2.hand.length).toBe(handBefore - 1);
    // 双素材各消耗:p0 装备卸槽入堆,p3 真无懈入堆
    const discard = game.getDiscardPile().map((c) => c.id);
    expect(discard).toContain('cr_jz');
    expect(discard).toContain('wjx_1');
    expect(game.getPlayer('p0')!.equipment.weapon).toBeUndefined();
  });
});
