import { describe, it, expect } from 'vitest';
import { Game, STANDARD_HEROES, getHeroById, AutoResponseProvider } from '../src/index.js';
import { OfflineAIProvider, AIResponseProvider } from '../src/ai/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

/**
 * F039 批5a-1:曹仁(界限突破)据守——engine 面
 * spec: docs/features/F039-flip-consumer-heroes.md 官方口径定案#1(operator 000475
 * 一手贴文,反间批先例最高优先锚):「结束阶段，你可以翻面并摸四张牌，然后弃置一张
 * 手牌，若为装备牌，你改为使用之。」
 * 红测清单:AC-1 注册+名册护栏 24→25 / AC-2 确认窗三态(发动=翻面置位+摸四+强制
 * 弃牌窗/放弃零副作用/伪造 fail-closed) / AC-3 弃牌窗语义(非装备弃置/装备改用之
 * 走装备链+同槽旧装进弃牌堆/非法 id 兜底首张) / AC-4 翻面真实流(turnSkipped 全链,
 * spec AC-e 机制面首个真实消费者) / AC-5 三 provider 保守不发动(F034 纪律)
 * 设计要点:据守无 interaction 字段(全池装配头部单分诊护栏共存面,双雄 findInteractionSkill
 * 不误分诊)+无 trigger(useSkill 误点经 canTrigger !def.trigger 安全拒绝)——结束阶段窗
 * 走 endDiscardPhase 显式驱动(discard→end 移交后、回合移交前)。
 */

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', subType?: string): Card {
  return { id, name, suit, number: 7, type, subType } as Card;
}

type ConfirmMode = 'activate' | 'decline' | 'fake';

interface TestBox {
  discardId?: string;
  bogusDiscard?: boolean;
}

async function makeGame(
  confirm: ConfirmMode = 'decline',
  box: TestBox = {},
): Promise<{ game: Game; box: TestBox }> {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹仁方', heroId: 'caoren', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: '1v1' });
  game.setResponseProvider({
    askForResponse: async (prompt: GamePrompt, player) => {
      // 据守确认窗脚本化(其余窗一律 none:不响应杀/桃/无懈)
      if (player.id === 'p0' && prompt.type === 'optionalConfirm') {
        if (confirm === 'activate') {
          return { playerId: player.id, type: 'none', skillId: 'jushou' };
        }
        if (confirm === 'fake') {
          return { playerId: player.id, type: 'none', skillId: 'nirvana' }; // 伪造:窗外技能
        }
      }
      // 据守弃牌窗(chooseFromRevealed):按 box 脚本选牌
      if (player.id === 'p0' && prompt.type === 'chooseFromRevealed') {
        const id = box.bogusDiscard ? 'nonexistent-card' : box.discardId;
        if (id) {
          return { playerId: player.id, type: 'none', chosenCardId: id };
        }
      }
      return { playerId: player.id, type: 'none' };
    },
  });
  // start() 是 async(装配链含 provider 微任务)——必须 await 满装配再断言
  await game.start();
  return { game, box };
}

/** 驱动 p0 回合走到结束阶段并完成据守窗(endDiscardPhase await 内含窗+回合移交) */
async function driveToEndPhase(game: Game): Promise<void> {
  game.endPlayPhase();
  await game.endDiscardPhase();
}

describe('F039 批5a-1 AC-1:注册+护栏', async () => {
  it('caoren:魏/4血/男/据守无 interaction 字段(装配单分诊护栏共存面)/无 trigger(useSkill 误点安全)', async () => {
    const hero = getHeroById('caoren');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('曹仁');
    expect(hero!.faction).toBe('wei');
    expect(hero!.maxHp).toBe(4);
    expect(hero!.gender).toBe('male');
    expect(hero!.skills).toHaveLength(2); // 5a-2 解围入池(转化轴声明),据守+解围
    const jushou = hero!.skills[0];
    expect(jushou.id).toBe('jushou');
    expect(jushou.name).toBe('据守');
    // 无 interaction:双雄 findInteractionSkill('optionalConfirm') 装配头部不误分诊
    expect(jushou.interaction).toBeUndefined();
    // 无 trigger:出牌阶段误点 useSkill 经 canTrigger(!def.trigger)=false 安全拒绝
    expect(jushou.trigger).toBeUndefined();
    // 结束阶段主动技,效果面由 Game.doJushouWindow 显式驱动,静态 effect 空
    expect(jushou.effect ?? []).toHaveLength(0);
  });

  it('护栏:标准池 24→25 转正(F027 AC-4 同构)', async () => {
    expect(STANDARD_HEROES.length).toBe(27); // F039 批5c 曹丕入池 26→27
    expect(new Set(STANDARD_HEROES.map((h) => h.id)).size).toBe(27); // F039 批5c 曹丕入池 26→27
  });

  it('护栏钉:全池 interaction 技 ≤1 不回退(新增曹仁后仍成立)', async () => {
    for (const hero of STANDARD_HEROES) {
      const interactionSkills = hero.skills.filter((s) => s.interaction !== undefined);
      expect(interactionSkills.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('F039 批5a-1 AC-2:确认窗三态(结束阶段「你可以」)', async () => {
  it('发动:翻面置位+摸四+强制弃牌窗结算(手牌 6-2 自动弃+4-1 弃=7)', async () => {
    const { game, box } = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    box.discardId = p0.hand.find((c) => c.type !== 'equip')!.id;
    await driveToEndPhase(game);
    expect(p0.isTurnedOver).toBe(true);
    // 6(开局4+摸2)-2(超弃)+4(据守摸)-1(强制弃)=7
    expect(p0.hand.length).toBe(7);
  });

  it('放弃/超时(provider none)=零副作用且不翻面', async () => {
    const { game } = await makeGame('decline');
    const p0 = game.getPlayer('p0')!;
    await driveToEndPhase(game);
    expect(p0.isTurnedOver).toBe(false);
    expect(p0.hand.length).toBe(4); // 6-2 超弃,无据守面
  });

  it('伪造 skillId(窗外技能)=fail-closed 零副作用(V2-A 纪律)', async () => {
    const { game } = await makeGame('fake');
    const p0 = game.getPlayer('p0')!;
    await driveToEndPhase(game);
    expect(p0.isTurnedOver).toBe(false);
    expect(p0.hand.length).toBe(4);
  });
});

describe('F039 批5a-1 AC-3:弃牌窗语义(「若为装备牌，你改为使用之」)', async () => {
  it('弃非装备牌:入弃牌堆', async () => {
    const { game, box } = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    // 构造确定性手牌:1 基本+1 装备(hp4>2 张 → 无自动超弃干扰)
    p0.hand = [makeCard('cr_sha', '杀', 'basic', 'spade'), makeCard('cr_spear', '诸葛连弩', 'equip', 'spade', 'weapon')];
    box.discardId = 'cr_sha';
    await driveToEndPhase(game);
    expect(p0.hand.length).toBe(5); // 2+4-1
    expect(game.getDiscardPile().map((c) => c.id)).toContain('cr_sha');
    expect(p0.equipment.weapon).toBeUndefined(); // 未误装备
  });

  it('弃装备牌:改为使用之——装备链落位,不进弃牌堆', async () => {
    const { game, box } = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('cr_sha', '杀', 'basic', 'spade'), makeCard('cr_spear', '诸葛连弩', 'equip', 'spade', 'weapon')];
    box.discardId = 'cr_spear';
    await driveToEndPhase(game);
    expect(p0.equipment.weapon?.id).toBe('cr_spear');
    expect(p0.hand.length).toBe(5); // 2+4-1(改用离手入装备区)
    expect(game.getDiscardPile().map((c) => c.id)).not.toContain('cr_spear');
  });

  it('同槽替换:改用武器时旧武器进弃牌堆(equipAfter 装备链同款)', async () => {
    const { game, box } = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('cr_sha', '杀', 'basic', 'spade'), makeCard('cr_spear', '诸葛连弩', 'equip', 'spade', 'weapon')];
    p0.equipment.weapon = makeCard('old_w', '青釭剑', 'equip', 'spade', 'weapon');
    box.discardId = 'cr_spear';
    await driveToEndPhase(game);
    expect(p0.equipment.weapon?.id).toBe('cr_spear');
    expect(game.getDiscardPile().map((c) => c.id)).toContain('old_w');
    expect(p0.hand.length).toBe(5);
  });

  it('弃牌窗非法 id(伪造)=兜底首张,强制结算不悬空(引擎权威)', async () => {
    const { game, box } = await makeGame('activate', { bogusDiscard: true });
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('cr_first', '杀', 'basic', 'spade'), makeCard('cr_second', '闪', 'basic', 'heart')];
    await driveToEndPhase(game);
    expect(p0.hand.length).toBe(5); // 2+4-1
    expect(game.getDiscardPile().map((c) => c.id)).toContain('cr_first');
    expect(p0.hand.map((c) => c.id)).not.toContain('cr_first');
  });
});

describe('F039 批5a-1 AC-4:翻面机制真实流(spec AC-e,turnOver 原语首个真实消费者)', async () => {
  it('据守翻面→下回合翻回正面+turnSkipped+回合跳至对方', async () => {
    const { game, box } = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    box.discardId = p0.hand.find((c) => c.type !== 'equip')!.id;
    const skipped: Array<{ player?: string; flippedBack?: boolean }> = [];
    game.getEventBus().on('turnSkipped', (e) => {
      skipped.push(e.data as { player?: string; flippedBack?: boolean });
    });
    await driveToEndPhase(game); // p0 据守发动,翻面;回合移交 p1
    expect(p0.isTurnedOver).toBe(true);
    // p1 正常走完回合 → nextTurn → p0 beginPlayerTurn 头部翻回+跳过 → p1
    await driveToEndPhase(game);
    expect(skipped).toHaveLength(1);
    expect(skipped[0]?.player).toBe('p0');
    expect(skipped[0]?.flippedBack).toBe(true);
    expect(p0.isTurnedOver).toBe(false); // 翻回正面
    expect(game.getCurrentPlayer()?.id).toBe('p1'); // p0 回合被跳过
  });
});

describe('F039 批5a-1 AC-5:三 provider 确认窗保守不发动(F034 纪律同族)', async () => {
  const prompt: GamePrompt = {
    type: 'optionalConfirm',
    message: '是否发动【据守】?',
    skillOptions: [{ skillId: 'jushou', skillName: '据守' }],
    timeout: 30,
  };

  it('AutoResponseProvider:不发动', async () => {
    const { game } = await makeGame('decline');
    const r = await new AutoResponseProvider().askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });

  it('OfflineAIProvider:不发动', async () => {
    const { game } = await makeGame('decline');
    const r = await new OfflineAIProvider(game).askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });

  it('AIResponseProvider:不发动', async () => {
    const { game } = await makeGame('decline');
    const r = await new AIResponseProvider().askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });
});
