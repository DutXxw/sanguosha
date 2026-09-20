import { describe, it, expect } from 'vitest';
import { Game, STANDARD_HEROES, getHeroById, deriveHeroTransformAxes, AutoResponseProvider } from '../src/index.js';
import { OfflineAIProvider, AIResponseProvider } from '../src/ai/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

/**
 * F036 批4b:颜良文丑(双雄)——engine 面
 * spec: docs/features/F036-hero-pool-batch4.md 批4b(2026-09-13 宪宪_review 放行:
 * 留观③裁定翻转「一张」=持续授权登记不清零;设计注② 授权落点=authorizeTransform
 * 动态分支单点;F034 纪律「你可以」窗玩家可选,AI/三 provider 保守不发动)
 * 官方口径(源1 sanguosha.cn hero-detail-40 + 源2 BWIKI 双雄页,claim ledger 在案):
 * 「摸牌阶段，你可以改为进行一次判定，你获得生效后的判定牌，然后本回合你可以将
 * 与判定结果颜色不同的一张手牌当【决斗】使用。」
 * 红测清单:AC-1 注册+护栏 / AC-2 确认窗三态 / AC-3 判定获牌 / AC-4 动态当决斗
 * (三钉+持续授权钉+边界清零+真决斗链) / AC-5 三 provider 保守不发动
 */

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', subType?: string): Card {
  return { id, name, suit, number: 7, type, subType } as Card;
}

type ConfirmMode = 'activate' | 'decline' | 'fake';

async function makeGame(confirm: ConfirmMode = 'decline', preStart?: (game: Game) => void): Promise<Game> {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '先手', heroId: 'yanliangwenchou', faction: 'qun' },
    { id: 'p1', name: '后手', heroId: 'caocao', faction: 'wei' },
  ];
  const game = new Game({ players, mode: '1v1' });
  game.setResponseProvider({
    askForResponse: async (prompt, player) => {
      // optionalConfirm 确认窗脚本化(其余窗一律 none:不响应杀/桃/无懈)
      if (player.id === 'p0' && prompt.type === 'optionalConfirm') {
        if (confirm === 'activate') {
          return { playerId: player.id, type: 'none', skillId: 'shuangxiong' };
        }
        if (confirm === 'fake') {
          return { playerId: player.id, type: 'none', skillId: 'nirvana' }; // 伪造:窗外技能
        }
      }
      return { playerId: player.id, type: 'none' };
    },
  });
  preStart?.(game);
  // start() 是 async(装配头部确认窗含 provider 微任务链)——必须 await 满装配再断言
  await game.start();
  return game;
}

describe('F036 批4b AC-1:注册+护栏', async () => {
  it('yanliangwenchou:群/4血/男/双雄单技/optionalConfirm 交互标记/无静态 playAs', async () => {
    const hero = getHeroById('yanliangwenchou');
    expect(hero).toBeDefined();
    expect(hero!.name).toBe('颜良文丑');
    expect(hero!.faction).toBe('qun');
    expect(hero!.maxHp).toBe(4);
    expect(hero!.gender).toBe('male');
    expect(hero!.skills).toHaveLength(1);
    const skill = hero!.skills[0];
    expect(skill.id).toBe('shuangxiong');
    expect(skill.name).toBe('双雄');
    // 动态轴不入静态面(spec 批4b#6):effect 无 playAs 声明 → deriveHeroTransformAxes 空
    expect(
      (skill.effect ?? []).some((e) => (e as Record<string, unknown>).type === 'playAs'),
    ).toBe(false);
    expect(deriveHeroTransformAxes('yanliangwenchou')).toEqual([]);
  });

  it('护栏:标准池 23→24 转正(F027 AC-4 同构)', async () => {
    expect(STANDARD_HEROES.length).toBe(27); // F039 批5b 大乔入池 25→26
    expect(new Set(STANDARD_HEROES.map((h) => h.id)).size).toBe(27); // F039 批5b 大乔入池 25→26
  });

  it('护栏钉:全池无双 interaction 技并存(装配头部单分诊前提,spec AC-2)', async () => {
    for (const hero of STANDARD_HEROES) {
      const interactionSkills = hero.skills.filter((s) => s.interaction !== undefined);
      expect(interactionSkills.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('F036 批4b AC-2:确认窗三态(摸牌阶段「你可以」)', async () => {
  it('发动:跳过正常摸牌(手牌=放弃局-1)+判定登记生效', async () => {
    const activated = await makeGame('activate');
    const declined = await makeGame('decline');
    const a = activated.getPlayer('p0')!;
    const d = declined.getPlayer('p0')!;
    // 发动=不摸 2 但获判定牌 1(AC-3);放弃=正常摸 2。差恰 1。
    expect(a.hand.length).toBe(d.hand.length - 1);
    // 登记面:extraState per-player 键(red|black)
    const color = activated.getExtraState('shuangxiongJudgeColor_p0');
    expect(color === 'red' || color === 'black').toBe(true);
    // 放弃=零登记
    expect(declined.getExtraState('shuangxiongJudgeColor_p0')).toBeUndefined();
  });

  it('放弃/超时(provider none)=零副作用正常摸牌', async () => {
    const game = await makeGame('decline');
    const p0 = game.getPlayer('p0')!;
    // 正常摸牌装配(起手外+2);无判定无登记
    expect(p0.hand.length).toBe(4 + 2);
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBeUndefined();
  });

  it('伪造 skillId(窗外技能)=无效应答按放弃(V2-A provider 不可信)', async () => {
    const faked = await makeGame('fake');
    const declined = await makeGame('decline');
    expect(faked.getPlayer('p0')!.hand.length).toBe(declined.getPlayer('p0')!.hand.length);
    expect(faked.getExtraState('shuangxiongJudgeColor_p0')).toBeUndefined();
  });
});

describe('F036 批4b AC-3:判定获牌(生效后入手,非弃堆)', async () => {
  it('judgeBefore/judgeAfter 事件链完整 emit+判定牌入手+skillTriggered 带 judgeColor', async () => {
    const events: Record<string, unknown>[] = [];
    const skills: Record<string, unknown>[] = [];
    const game = await makeGame('activate', (g) => {
      g.getEventBus().on('judgeBefore', (e) => events.push({ type: 'judgeBefore', ...e.data }));
      g.getEventBus().on('judgeAfter', (e) => events.push({ type: 'judgeAfter', ...e.data }));
      g.getEventBus().on('skillTriggered', (e) => skills.push({ ...e.data }));
    });
    const p0 = game.getPlayer('p0')!;
    // 事件链:judgeBefore+judgeAfter(双雄判定走 performJudge 统一管线)
    expect(events.map((e) => e.type)).toEqual(['judgeBefore', 'judgeAfter']);
    expect(events[0].owner).toBe('p0');
    expect(events[0].source).toBe('shuangxiong');
    const judgeCard = events[1].judgeCard as Card;
    expect(judgeCard).toBeDefined();
    // 判定牌入手(非弃堆):在手 + 弃堆无此牌
    expect(p0.hand.some((c) => c.id === judgeCard.id)).toBe(true);
    expect(events[1].owner).toBe('p0');
    // skillTriggered 带 judgeColor 下行面
    expect(skills).toEqual([
      expect.objectContaining({
        skillId: 'shuangxiong',
        skillName: '双雄',
        player: 'p0',
        judgeCardId: judgeCard.id,
        judgeColor: game.getExtraState('shuangxiongJudgeColor_p0'),
      }),
    ]);
  });

  it('登记色与判定牌花色一致(red=heart/diamond,black=spade/club)', async () => {
    const game = await makeGame('activate');
    const color = game.getExtraState('shuangxiongJudgeColor_p0') as string;
    const judgeCard = game.getPlayer('p0')!.hand.at(-1)!; // 判定牌入手在手牌尾
    const actual = judgeCard.suit === 'heart' || judgeCard.suit === 'diamond' ? 'red' : 'black';
    expect(color).toBe(actual);
  });
});

describe('F036 批4b AC-4:动态当决斗授权(主设计点)', async () => {
  it('三钉:登记后异色=true/同色=false/无登记=false', async () => {
    const game = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const judgeColor = game.getExtraState('shuangxiongJudgeColor_p0') as string;
    const otherSuit = judgeColor === 'red' ? 'spade' : 'heart';
    const sameSuit = judgeColor === 'red' ? 'heart' : 'spade';
    const other = makeCard('mat-other', '杀', 'basic', otherSuit);
    const same = makeCard('mat-same', '杀', 'basic', sameSuit);
    p0.hand.push(other, same);
    const resolver = game.getCardEffectResolver();
    expect(resolver.canUseCard(p0, other, [p1], { asName: '决斗' })).toBe(true);
    expect(resolver.canUseCard(p0, same, [p1], { asName: '决斗' })).toBe(false);
    // 无登记钉:放弃局同款异色牌不可当决斗
    const declined = await makeGame('decline');
    const d0 = declined.getPlayer('p0')!;
    const d1 = declined.getPlayer('p1')!;
    const mat = makeCard('mat-none', '杀', 'basic', otherSuit);
    d0.hand.push(mat);
    expect(declined.getCardEffectResolver().canUseCard(d0, mat, [d1], { asName: '决斗' })).toBe(false);
  });

  it('持续授权钉:第一张当决斗出后,第二张异色仍可(spec 留观③裁定翻转,登记不清零)', async () => {
    const game = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    const judgeColor = game.getExtraState('shuangxiongJudgeColor_p0') as string;
    const suit = judgeColor === 'red' ? 'spade' : 'heart';
    const first = makeCard('mat-1', '杀', 'basic', suit);
    const second = makeCard('mat-2', '杀', 'basic', suit);
    p0.hand.push(first, second);
    // 第一张当决斗使用(真决斗链)
    const r1 = await game.useCard('p0', first.id, ['p1'], { asName: '决斗' });
    expect(r1.success).toBe(true);
    // 持续授权:登记未因出牌清零,第二张仍可
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBe(judgeColor);
    expect(
      game.getCardEffectResolver().canUseCard(p0, second, [game.getPlayer('p1')!], { asName: '决斗' }),
    ).toBe(true);
  });

  it('回合边界清零:交棒后登记归零(slashUsedThisTurn 族同位)', async () => {
    const game = await makeGame('activate');
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBeDefined();
    game.endPlayPhase();
    await game.endDiscardPhase(); // 交棒 → nextTurn 边界清理 → p1 装配
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBeFalsy();
  });

  it('真决斗链结算:异色手牌当决斗使用=决斗引擎语义零新增(目标先不出杀受 1 伤)', async () => {
    const game = await makeGame('activate');
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const judgeColor = game.getExtraState('shuangxiongJudgeColor_p0') as string;
    const suit = judgeColor === 'red' ? 'spade' : 'heart';
    const mat = makeCard('mat-duel', '杀', 'basic', suit);
    p0.hand.push(mat);
    const hpBefore = p1.hp;
    const r = await game.useCard('p0', mat.id, ['p1'], { asName: '决斗' });
    expect(r.success).toBe(true);
    expect(p1.hp).toBe(hpBefore - 1); // 桩 provider 不出杀 → 决斗伤害落地
    expect(p0.hand.some((c) => c.id === mat.id)).toBe(false); // 素材离手
  });
});

describe('F036 批4b 修单(OQ①:分诊移摸牌决策点 + skipDraw 门)', () => {
  // 复审裁定(d7bad41 回执):双雄窗挂装配头部有两层偏差——(a)顺序反:官方
  // PHASE_ORDER=judge 先于 draw,双雄是「摸牌阶段开始时」替换技,判定区非空时
  // 延时锦囊结算应先于双雄窗;(b)实质漏洞:兵粮寸断命中=摸牌阶段被跳过,
  // 「摸牌阶段开始时」时机不存在,窗不该弹。修法=分诊移 finishTurnSetup 摸牌
  // 决策点(handleDelayedTricks 后、!skipDraw 门内),观星留装配头部不动。

  it('钉A:兵粮寸断命中(跳摸牌)时双雄窗不弹——provider 想发动也无登记无获牌', async () => {
    const game = await makeGame('activate', (g) => {
      // 判定区挂兵粮+确定性播种非♣(♠):draw() 从数组尾 pop,起手发牌共 8 张会
      // 先吃掉堆顶——push 12 张♠保证发牌后堆顶仍为♠,兵粮判定必然命中 skipDraw
      // (单张播种=被发牌吃掉,判定吃随机牌→25% flaky,2026-09-14 英姿修单排雷)
      g.getPlayer('p0')!.judgeCards.push(makeCard('fx-bingliang', '兵粮寸断', 'trick', 'spade'));
      const pile = g.getState().cardPile as unknown as Card[];
      for (let i = 0; i < 12; i++) pile.push(makeCard(`fx-j${i}`, '杀', 'basic', 'spade'));
    });
    const p0 = game.getPlayer('p0')!;
    // provider 脚本=无脑发动(activate)却无登记 → 窗未到达(若窗误弹,activate
    // 必判定获牌+登记)——间接证据链闭合:登记存在 ⟺ 窗发过
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBeUndefined();
    // 起手 4,skipDraw 不摸;若窗误弹则判定获牌 1 张=5
    expect(p0.hand.length).toBe(4);
  });

  it('钉B:判定区非空时延时锦囊结算先于双雄窗(judgeAfter 乐 → skillTriggered 双雄)', async () => {
    const order: string[] = [];
    const game = await makeGame('activate', (g) => {
      g.getEventBus().on('judgeAfter', (e) => order.push(`judgeAfter:${e.data.source}`));
      g.getEventBus().on('skillTriggered', (e) => order.push(`skillTriggered:${e.data.skillId}`));
      // 乐不思蜀命中(♠)=跳过出牌阶段,不挡摸牌窗——双雄照弹,时序可断
      g.getPlayer('p0')!.judgeCards.push(makeCard('fx-le', '乐不思蜀', 'trick', 'spade'));
    });
    expect(game.getExtraState('shuangxiongJudgeColor_p0')).toBeDefined(); // 双雄窗仍可达
    const leIdx = order.indexOf('judgeAfter:乐不思蜀');
    const sxIdx = order.indexOf('skillTriggered:shuangxiong');
    expect(leIdx).toBeGreaterThanOrEqual(0);
    expect(sxIdx).toBeGreaterThanOrEqual(0);
    expect(leIdx).toBeLessThan(sxIdx); // 官方序:判定阶段结算先于摸牌替换窗
  });
});

describe('F036 批4b AC-5:三 provider 确认窗保守不发动(F034 裁定同族)', async () => {
  const prompt: GamePrompt = {
    type: 'optionalConfirm',
    message: '是否发动【双雄】?',
    skillOptions: [{ skillId: 'shuangxiong', skillName: '双雄' }],
    timeout: 30,
  };

  it('AutoResponseProvider:不发动', async () => {
    const game = await makeGame('decline');
    const r = await new AutoResponseProvider().askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });

  it('OfflineAIProvider:不发动', async () => {
    const game = await makeGame('decline');
    const r = await new OfflineAIProvider(game).askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });

  it('AIResponseProvider:不发动', async () => {
    const game = await makeGame('decline');
    const r = await new AIResponseProvider().askForResponse(prompt, game.getPlayer('p0')!, game);
    expect(r.type).toBe('none');
    expect(r.skillId).toBeUndefined();
  });
});
