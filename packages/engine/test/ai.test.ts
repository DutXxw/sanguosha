import { describe, it, expect } from 'vitest';
import { HeroRegistry, validateHeroDefinition } from '../src/heroes/HeroRegistry.js';
import { parseHeroDSL, serializeGameState } from '@sanguosha/shared';
import { Game } from '../src/core/Game.js';
import { createStandardDeck } from '../src/cards/standardDeck.js';
import { AIDecisionEngine, AI_WEAPON_VALUES, AI_ARMOR_VALUES, equipValue } from '../src/ai/AIDecisionEngine.js';
import { decideGuanxingRearrange } from '../src/ai/GuanxingStrategy.js';
import type { PlayerConfig } from '../src/core/Game.js';
import type { Card } from '../src/core/types.js';
import type { PromptCardView } from '@sanguosha/shared';

function makeCard(id: string, name: string, type: Card['type'], subType?: string, suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type, subType };
}

describe('AI 离线决策', () => {
  it('AIDecisionEngine 应该能决策出牌阶段', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const player = game.getCurrentPlayer();
    const engine = new AIDecisionEngine(game);

    const action = engine.decidePlayPhase(player);
    expect(['playCard', 'endPhase']).toContain(action.type);
  });

  it('F006b AI 门禁:闪电免选自挂落地后,AI 仍不主动出闪电(闪电策略归 F004 裁定)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const p0 = game.getPlayer('p0')!;
    p0.hand = [makeCard('lt_ai', '闪电', 'trick', 'delay')];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p0);

    // 引擎放开空目标后,若无显式门禁,tryPlayCard 会经 canUseCard(闪电,[]) 放行
    // → AI 静默开始出闪电。F004 v1 闪电策略化后本夹具(2人局敌我不占优)同样不挂
    // ——断言保持,语义从"无条件门禁"升级为"策略拒绝面的子集验证"。
    expect(action.type).not.toBe('playCard');
  });

  it('HeroRegistry 应该能注册和验证自定义武将', () => {
    const registry = new HeroRegistry();
    const customHero = {
      id: 'custom_hero',
      name: '自定义英雄',
      faction: 'shu' as const,
      maxHp: 4,
      skills: [
        {
          id: 'skill1',
          name: '技能1',
          description: '测试技能',
          type: 'passive' as const,
        },
      ],
    };

    registry.register(customHero);
    expect(registry.has('custom_hero')).toBe(true);
    expect(registry.getHero('custom_hero')).toEqual(customHero);
  });

  it('Hero DSL 验证应该拒绝无效定义', () => {
    const invalidHero = {
      id: '',
      name: '',
      faction: 'invalid',
      maxHp: 0,
      skills: [],
    };

    const errors = validateHeroDefinition(invalidHero);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors).toContain('id is required');
    expect(errors).toContain('invalid faction: invalid');
  });

  it('Hero DSL 解析应该正确生成定义', () => {
    const heroDSL = {
      id: 'new_hero',
      name: '新英雄',
      faction: 'shu',
      maxHp: 4,
      skills: [
        {
          id: 'skill',
          name: '技能',
          description: '测试技能',
          type: 'passive',
        },
      ],
    };

    const hero = parseHeroDSL(heroDSL);
    expect(hero.id).toBe('new_hero');
    expect(hero.name).toBe('新英雄');
    expect(hero.faction).toBe('shu');
    expect(hero.skills.length).toBe(1);
  });

  it('序列化 GameState 应该生成纯 JSON', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    game.start();

    const state = game.getState();
    const serialized = serializeGameState(state);

    expect(serialized.players.length).toBe(2);
    expect(serialized.currentTurnIndex).toBeDefined();
    expect(serialized.roundNumber).toBe(1);
  });

  it('AI 应该优先装备未装备的槽位', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const player = game.getCurrentPlayer();

    const weaponCard = {
      id: 'weapon_1',
      name: '诸葛连弩',
      suit: 'club' as const,
      number: 1,
      type: 'equip' as const,
      subType: 'weapon',
    };
    player.hand.push(weaponCard);

    const action = engine.decidePlayPhase(player);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('weapon_1');
  });

  it('F004 AI 装备替换:高价值武器压低价值在装——先弩后杀(装弩解锁后续多杀连发)', () => {
    // p0 已装备麒麟弓(价值4),手握诸葛连弩(价值9)+杀。
    // 出牌阶段循环决策:先装弩 → 后续杀不受1次限 → 连发;先杀则第一刀后即受限。
    // 时序即战力:替换有利的装备应排在杀之前,而非占槽即垫底。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';

    p0.equipment.weapon = makeCard('equip_kirin', '麒麟弓', 'equip', 'weapon');
    p0.hand.push(
      makeCard('hand_crossbow', '诸葛连弩', 'equip', 'weapon'),
      makeCard('hand_slash', '杀', 'basic'),
    );

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('hand_crossbow');
  });

  it('F004 AI 装备替换:低价值替换牌不抢出牌窗口(已装连弩,麒麟弓排杀后)', () => {
    // 反轴:麒麟弓(4)替换诸葛连弩(9)不值 → 替换优先级 0,杀(5)先出。
    // 旧码同绿(保序轴)——钉死改进不引入低价值替换抢窗口的新回归。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';

    p0.equipment.weapon = makeCard('equip_crossbow', '诸葛连弩', 'equip', 'weapon');
    p0.hand.push(
      makeCard('hand_kirin', '麒麟弓', 'equip', 'weapon'),
      makeCard('hand_slash', '杀', 'basic'),
    );

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('hand_slash');
  });

  it('F004 装备价值门:降级替换在无可出牌时也不白拆在装(麒麟弓拆连弩=净损失,reviewer 处方)', () => {
    // 装备批非阻塞观察①消化:排序垫底 0 ≠ 不出——手牌只剩替换不利的装备时
    // 旧码仍执行(白拆连弩装麒麟弓)。价值门:同槽在装价值 ≥ 新牌 → tryPlayCard
    // 直接 null。夹具用无主动技英雄(曹操)避免技能 fallback 干扰拒绝面断言。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';

    p0.equipment.weapon = makeCard('equip_crossbow', '诸葛连弩', 'equip', 'weapon');
    p0.hand = [makeCard('hand_kirin', '麒麟弓', 'equip', 'weapon')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });

  it('F004 装备价值表完整性护栏:牌堆唯一武器牌名全部有值(新武器漏定义即红)', () => {
    // 批④ tooltip 护栏同款思维:新装备进牌堆忘写价值 → 从静默降级变红灯拦截。
    // 防具/马为常量分支轴:非武器装备价值必须为正(可正常参与空槽装配)。
    const equips = createStandardDeck().filter((c) => c.type === 'equip');
    const weapons = equips.filter((c) => c.subType === 'weapon');
    const others = equips.filter((c) => c.subType !== 'weapon');

    expect(weapons.length).toBeGreaterThan(0);
    for (const w of weapons) {
      expect(Object.keys(AI_WEAPON_VALUES)).toContain(w.name);
    }
    expect(others.length).toBeGreaterThan(0);
    for (const e of others) {
      expect(equipValue(e)).toBeGreaterThan(0);
    }
  });

  it('F004 防具价值表完整性护栏:牌堆唯一防具牌名全部有值(新防具漏定义即红)', () => {
    // 观察②消化:防具从常量 6 升级为显式表(与武器价值表同款单源+护栏思维)。
    // 牌堆防具普查:唯一名 = 八卦阵(仁王盾属 EX 未入堆)——未来 EX/军争防具
    // (仁王盾/藤甲/白银狮子)入堆时,差异化建模由本护栏强制激活,不再静默降级。
    const armors = createStandardDeck().filter((c) => c.subType === 'armor');
    expect(armors.length).toBeGreaterThan(0);
    for (const a of armors) {
      expect(Object.keys(AI_ARMOR_VALUES)).toContain(a.name);
      expect(equipValue(a)).toBeGreaterThan(0);
    }
  });

  it('F004 防具唯一可达替换面:重复八卦阵同价不换(纯浪费面钉死)', () => {
    // 牌堆防具普查:同名双八卦阵——「第二张防具同价不换」的可达面只有同名重复:
    // 同名换装 = -1 手牌零属性变化,价值门 6≤6 拒绝是正确语义非缺陷。异名防具
    // 不在堆,差异化替换面留护栏激活。夹具:无主动技曹操(gotcha #3)避技能
    // fallback 干扰拒绝断言;已装八卦阵+手牌仅第二张 → endPhase(不白拆在装)。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';

    p0.equipment.armor = makeCard('equip_bagua_a', '八卦阵', 'equip', 'armor');
    p0.hand = [makeCard('hand_bagua_b', '八卦阵', 'equip', 'armor')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });

  it('F004 制衡载荷:action 携带废牌 cardIds(旧路径缺载荷→引擎回落 slice 恒弃1张)', () => {
    // SkillResolver 契约:AI action 不带 cardIds 时回落自动 slice(max 缺省塌缩为
    // min=1)——"弃置任意数量"塌缩成恒弃 1 张任意序手牌,制衡战术面死废分支。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'sunquan', faction: 'wu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [
      makeCard('zh_duel', '决斗', 'trick'),
      makeCard('zh_dodge', '闪', 'basic'),
      makeCard('zh_slash', '杀', 'basic'),
    ];

    const action = engine.decideSkillUsage(p0);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('zhiheng');
    expect(action.cardIds).toEqual(['zh_duel']);
  });

  it('F004 制衡弃牌数=废牌数(非恒1张,数量面塌缩修复)', () => {
    // 决斗(4)/借刀杀人(4)均为废牌,闪(8)/杀(10)保留 → 弃 2 张摸 2 张
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'sunquan', faction: 'wu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [
      makeCard('zh_duel', '决斗', 'trick'),
      makeCard('zh_borrow', '借刀杀人', 'trick'),
      makeCard('zh_dodge', '闪', 'basic'),
      makeCard('zh_slash', '杀', 'basic'),
    ];

    const action = engine.decideSkillUsage(p0);
    expect(action.skillId).toBe('zhiheng');
    expect(action.cardIds).toHaveLength(2);
    expect(action.cardIds).toEqual(['zh_duel', 'zh_borrow']);
  });

  it('F004 制衡门禁:无废牌不发动(全高价值手牌换牌 -EV)', () => {
    // 杀(10)/闪(8)/桃(9)全高价值 → 弃任意张换等张期望更低,不制衡
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'sunquan', faction: 'wu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.hand = [
      makeCard('zh_slash1', '杀', 'basic'),
      makeCard('zh_slash2', '杀', 'basic'),
      makeCard('zh_dodge', '闪', 'basic'),
      makeCard('zh_peach', '桃', 'basic'),
    ];

    const action = engine.decideSkillUsage(p0);
    expect(action.type).toBe('endPhase');
  });

  it('F004 制衡时序前移:先换牌后出牌(换来的新牌本回合立即可用)', () => {
    // 出牌阶段循环决策:制衡在出牌循环前发动 → 摸的新牌进入本轮循环可立即打出。
    // 旧码制衡垫底(sorted 循环之后)——换来的牌下回合才可用,时序即战力同装备批。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'sunquan', faction: 'wu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'rebel';
    p0.hand = [
      makeCard('zh_lt', '闪电', 'trick', 'delay'),
      makeCard('zh_slash', '杀', 'basic'),
    ];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('zhiheng');
    expect(action.cardIds).toEqual(['zh_lt']);
  });

  it('F004 闪电策略 v1:敌众我寡+血量充足——AI 赌闪电(空目标官方自挂)', () => {
    // F006b 显式门禁的策略化:闪电轮转炸给谁≈均匀,敌方多于我方全体时炸敌期望占优;
    // hp≥3 扛得住 3 点雷伤不濒死。旧码无条件 return null → endPhase → 红。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
      { id: 'p4', name: 'Player 4', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'loyalist';
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'spy';
    p0.hand = [makeCard('lt_v1', '闪电', 'trick', 'delay')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('lt_v1');
    expect(action.targetIds).toEqual([]);
  });

  it('F004 闪电策略 v1:我方占优——不赌闪电(炸盟友期望占优)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
      { id: 'p4', name: 'Player 4', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'loyalist';
    game.getPlayer('p2')!.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    p0.hand = [makeCard('lt_v1', '闪电', 'trick', 'delay')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });

  it('F004 闪电策略 v1:hp≤2 扛不住雷——不赌(自炸即濒死风险)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
      { id: 'p4', name: 'Player 4', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'loyalist';
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'spy';
    p0.hp = 2;
    p0.hand = [makeCard('lt_v1', '闪电', 'trick', 'delay')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });

  it('F004 闪电策略 v1:判定区已有闪电——不重复挂(AI 侧自防御)', () => {
    // 官方"判定区不能有同名牌"语义;引擎 canUseCard 闪电分支暂无同名校验
    // (F001 缺口记 BACKLOG 观察),AI 侧先自防御不重复挂。
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'caocao', faction: 'wei' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
      { id: 'p4', name: 'Player 4', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const p0 = game.getPlayer('p0')!;
    p0.identity = 'lord';
    game.getPlayer('p1')!.identity = 'loyalist';
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'spy';
    p0.judgeCards = [makeCard('lt_judge', '闪电', 'trick', 'delay')];
    p0.hand = [makeCard('lt_v1', '闪电', 'trick', 'delay')];

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('endPhase');
  });

  it('AI 应该识别身份选择敌人', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const player0 = game.getPlayer('p0');
    const player1 = game.getPlayer('p1');

    if (player0 && player1) {
      player0.identity = 'lord';
      player1.identity = 'rebel';

      const slashCard = {
        id: 'slash_1',
        name: '杀',
        suit: 'spade' as const,
        number: 7,
        type: 'basic' as const,
      };
      player0.hand.push(slashCard);

      const action = engine.decidePlayPhase(player0);
      if (action.type === 'playCard') {
        expect(action.targetIds).toContain('p1');
      }
    }
  });

  it('AI findBestTargets 应该给高威胁目标（综合考虑hp和手牌数）', () => {
    // 3人局：p0 出杀，p1/p2 是敌人，验证 AI 选评分更高的目标
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;

    // 设置身份让 p1/p2 都是 p0 的敌人（p0=主公，p1/p2=反贼）
    p0.identity = 'lord';
    p1.identity = 'rebel';
    p2.identity = 'rebel';

    // P1：1血 + 5手牌（低血但防御强）→ killValue = (maxHp-1)*2 - 5
    p1.hp = 1;
    p1.hand.length = 5;

    // P2：3血 + 0手牌（血量较高但无防御）→ killValue = (maxHp-3)*2 - 0
    p2.hp = 3;
    p2.hand.length = 0;

    // 用 maxHp=4 计算：
    // P1: (4-1)*2 - 5 = 6 - 5 = 1
    // P2: (4-3)*2 - 0 = 2 - 0 = 2
    // P2 评分更高（无手牌=必命中），AI 应该选 P2
    const p1Score = (p1.maxHp - p1.hp) * 2 - p1.hand.length;
    const p2Score = (p2.maxHp - p2.hp) * 2 - p2.hand.length;
    expect(p2Score).toBeGreaterThan(p1Score);

    // P0 有一张杀
    p0.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('c1');
    expect(action.targetIds).toEqual(['p2']);
  });

  it('AI 杀应优先射程内敌人，即使射程外敌人评分更高', () => {
    // 4人局：p0 攻击范围1（无武器），环形座位 p0-p1-p2-p3
    // p0→p1 距离1（射程内），p0→p3 距离1（射程内），p0→p2 距离2（射程外）
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
      { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;

    p0.identity = 'lord';
    p1.identity = 'rebel';
    p2.identity = 'rebel';
    p3.identity = 'rebel';

    // P1 射程内 + 评分低（3血0手牌）→ killValue = (4-3)*2 - 0 = 2
    p1.hp = 3;
    p1.hand = [];

    // P2 射程外 + 评分更高（1血0手牌）→ killValue = (4-1)*2 - 0 = 6
    p2.hp = 1;
    p2.hand = [];

    // P3 射程内 + 评分最低（满血满手牌）→ 不干扰，确保 P1 是射程内最高分
    p3.hand = [{ id: 'filler', name: '闪', suit: 'spade', number: 2, type: 'basic' }];

    // 确认评分关系：P2（射程外）> P1（射程内）
    const p1Score = (p1.maxHp - p1.hp) * 2 - p1.hand.length;
    const p2Score = (p2.maxHp - p2.hp) * 2 - p2.hand.length;
    expect(p2Score).toBeGreaterThan(p1Score);

    // 确认 P2 在射程外（4人局 p0↔p2 距离2 > 攻击范围1），P1/P3 射程内
    const resolver = game.getCardEffectResolver();
    expect(resolver.isInRange(p0, p2)).toBe(false);
    expect(resolver.isInRange(p0, p1)).toBe(true);

    // P0 有一张杀
    p0.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    // 修复后：AI 选射程内评分最高的 P1（不选射程外评分更高的 P2）
    // 修复前：AI 选 P2（射程外）→ canUseCard 拒绝 → endPhase（不出杀）
    const action = engine.decidePlayPhase(p0);
    expect(action.type).toBe('playCard');
    expect(action.cardId).toBe('c1');
    expect(action.targetIds).toEqual(['p1']);
    expect(action.targetIds).not.toContain('p2');
  });

  // ===== f4bacaf 决斗距离 bug（operator 实测上报）=====
  // 官方语义:决斗/反间无距离限制("对一名其他角色使用"/"令一名其他角色"),
  // 引擎 canUseCard 两处均无距离轴(人类侧合法);AI 决策面的 findWeakestEnemy
  // 却内嵌 isInRange 偏好(历史遗留,从杀的射程过滤复制而来)——射程外全局最弱
  // 目标被射程内次弱目标抢走,策略偏差。连带:顺手牵羊官方距离1轴,canUseCard
  // 有校验但 AI 无预过滤 → 选远敌被拒浪费出牌(与兵粮先过滤不对称)。
  describe('f4bacaf AI 距离轴对称性（决斗/反间无距离偏好,顺手牵羊距离1预过滤）', () => {
    /** 4人局环形座位:p0↔p1/p3 距离1(射程内),p0↔p2 距离2(射程外,攻击范围1) */
    function makeRangeGame() {
      const players: PlayerConfig[] = [
        { id: 'p0', name: 'Player 0', heroId: 'liubei', faction: 'shu' },
        { id: 'p1', name: 'Player 1', heroId: 'caocao', faction: 'wei' },
        { id: 'p2', name: 'Player 2', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: 'Player 3', heroId: 'caocao', faction: 'wei' },
      ];
      const game = new Game({ players, mode: 'identity-5' });
      const p0 = game.getPlayer('p0')!;
      const p1 = game.getPlayer('p1')!;
      const p2 = game.getPlayer('p2')!;
      const p3 = game.getPlayer('p3')!;
      p0.identity = 'lord';
      p1.identity = 'rebel';
      p2.identity = 'rebel';
      p3.identity = 'rebel';
      return { game, p0, p1, p2, p3 };
    }

    it('决斗目标不受射程偏好污染——射程外全局最弱敌人应被选中（官方无距离限制）', () => {
      const { game, p0, p1, p2, p3 } = makeRangeGame();
      const engine = new AIDecisionEngine(game);

      // P1 射程内 3 血,P2 射程外 1 血(全局最弱),P3 射程内满血干扰
      p1.hp = 3;
      p2.hp = 1;
      p3.hp = 4;
      p0.hand = [makeCard('duel_1', '决斗', 'trick')];

      // canUseCard 决斗无距离轴 → 引擎放行射程外目标;AI 应选全局最弱的 P2
      const action = engine.decidePlayPhase(p0);
      expect(action.type).toBe('playCard');
      expect(action.cardId).toBe('duel_1');
      expect(action.targetIds).toEqual(['p2']);
    });

    it('反间目标不受射程偏好污染——技能目标"令一名其他角色"同样无距离轴', () => {
      const { game, p0, p1, p2, p3 } = makeRangeGame();
      const engine = new AIDecisionEngine(game);
      // 周瑜:英姿 locked 不参与 active 循环,fanjian 唯一可达
      p0.heroId = 'zhouyu';

      // P1 射程内 2 血,P2 射程外 1 血(全局最弱),P3 射程内 3 血
      p1.hp = 2;
      p2.hp = 1;
      p3.hp = 3;
      p0.hand = [makeCard('fan_cost', '杀', 'basic')];

      const action = engine.decideSkillUsage(p0);
      expect(action.type).toBe('useSkill');
      expect(action.skillId).toBe('fanjian');
      expect(action.targetIds).toEqual(['p2']);
    });

    it('顺手牵羊距离1预过滤——射程外最富目标不可达,AI 应选距离内最富（官方距离1轴）', () => {
      const { game, p0, p1, p2, p3 } = makeRangeGame();
      const engine = new AIDecisionEngine(game);

      // P1 距离1 + 3 手牌,P2 距离2 + 5 手牌(最富但不可达),P3 距离1 + 1 手牌
      p1.hand = [
        makeCard('p1_a', '杀', 'basic'),
        makeCard('p1_b', '闪', 'basic'),
        makeCard('p1_c', '桃', 'basic'),
      ];
      p2.hand = [
        makeCard('p2_a', '杀', 'basic'),
        makeCard('p2_b', '闪', 'basic'),
        makeCard('p2_c', '桃', 'basic'),
        makeCard('p2_d', '杀', 'basic'),
        makeCard('p2_e', '闪', 'basic'),
      ];
      p3.hand = [makeCard('p3_a', '杀', 'basic')];
      p0.hand = [makeCard('snatch_1', '顺手牵羊', 'trick')];

      // 修复前:findRichestEnemy 选 P2 → canUseCard 距离1轴拒绝 → endPhase(浪费出牌)
      // 修复后:先按距离1过滤再选最富 → P1,真实打出
      const action = engine.decidePlayPhase(p0);
      expect(action.type).toBe('playCard');
      expect(action.cardId).toBe('snatch_1');
      expect(action.targetIds).toEqual(['p1']);
    });
  });
});

describe('AI findSkillTargets 扩展', () => {
  it('青囊应该找到受伤的队友目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const huatuo = game.getPlayer('p0')!;
    const liubei = game.getPlayer('p1')!;

    huatuo.identity = 'lord';
    liubei.identity = 'loyalist';
    liubei.hp = 1;

    huatuo.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(huatuo);
    if (action.type === 'useSkill' && action.skillId === 'qingnang') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(1);
      expect(action.targetIds).toContain('p1');
    }
  });

  it('离间应该找到两名男性角色', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const diaochan = game.getPlayer('p0')!;
    diaochan.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(diaochan);
    if (action.type === 'useSkill' && action.skillId === 'lijian') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(2);
      for (const tid of action.targetIds!) {
        const target = game.getPlayer(tid);
        expect(target?.gender).toBe('male');
      }
    }
  });

  it('离间在不足两名男性时不应触发', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
      { id: 'p1', name: '貂蝉2', heroId: 'diaochan', faction: 'qun' },
      { id: 'p2', name: '貂蝉3', heroId: 'diaochan', faction: 'qun' },
      { id: 'p3', name: '貂蝉4', heroId: 'diaochan', faction: 'qun' },
      { id: 'p4', name: '貂蝉5', heroId: 'diaochan', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const diaochan = game.getPlayer('p0')!;
    diaochan.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(diaochan);
    expect(action.skillId).not.toBe('lijian');
  });

  it('反间应该找到目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '周瑜', heroId: 'zhouyu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const zhouyu = game.getPlayer('p0')!;
    zhouyu.identity = 'rebel';
    zhouyu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(zhouyu);
    if (action.type === 'useSkill' && action.skillId === 'fanjian') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(1);
      expect(action.targetIds![0]).not.toBe('p0');
    }
  });

  it('缔盟应该找到两名目标', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '鲁肃', heroId: 'lusu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const lusu = game.getPlayer('p0')!;
    lusu.identity = 'rebel';
    lusu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(lusu);
    if (action.type === 'useSkill' && action.skillId === 'dimeng') {
      expect(action.targetIds).toBeDefined();
      expect(action.targetIds!.length).toBe(2);
      expect(action.targetIds).not.toContain('p0');
    }
  });

  it('缔盟 AI(乙·缔盟):action 携带付款 cardIds=手牌差张数,目标对=队友+富敌', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '鲁肃', heroId: 'lusu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const lusu = game.getPlayer('p0')!;
    lusu.identity = 'rebel';
    game.getPlayer('p1')!.identity = 'rebel'; // 队友(空手)
    game.getPlayer('p2')!.identity = 'lord'; // 富敌
    lusu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
      { id: 'c2', name: '闪', suit: 'heart', number: 7, type: 'basic' },
      { id: 'c3', name: '桃', suit: 'diamond', number: 7, type: 'basic' },
    );
    game.getPlayer('p1')!.hand = [];
    game.getPlayer('p2')!.hand = [
      { id: 'e1', name: '杀', suit: 'spade', number: 3, type: 'basic' },
      { id: 'e2', name: '闪', suit: 'heart', number: 3, type: 'basic' },
      { id: 'e3', name: '桃', suit: 'diamond', number: 3, type: 'basic' },
    ];

    const action = engine.decideSkillUsage(lusu);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('dimeng');
    // 队友 0 张 + 富敌 3 张 = 净送队友 3 张,score 3 压倒一切零和对
    expect(action.targetIds).toEqual(['p1', 'p2']);
    // X=|0-3|=3,付款=自己 3 张手牌(缺此字段会被引擎 handler 权威拒绝)
    expect(action.cardIds!.length).toBe(3);
    for (const cid of action.cardIds!) {
      expect(['c1', 'c2', 'c3']).toContain(cid);
    }
  });

  it('缔盟 AI:手牌不足以支付手牌差时不发动(不足支付不能发动)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '鲁肃', heroId: 'lusu', faction: 'wu' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const lusu = game.getPlayer('p0')!;
    lusu.identity = 'rebel';
    game.getPlayer('p1')!.identity = 'rebel';
    game.getPlayer('p2')!.identity = 'lord';
    lusu.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );
    game.getPlayer('p1')!.hand = [];
    game.getPlayer('p2')!.hand = [
      { id: 'e1', name: '杀', suit: 'spade', number: 3, type: 'basic' },
      { id: 'e2', name: '闪', suit: 'heart', number: 3, type: 'basic' },
      { id: 'e3', name: '桃', suit: 'diamond', number: 3, type: 'basic' },
    ];

    const action = engine.decideSkillUsage(lusu);
    // X=3 > 手牌 1 → AI 放弃(不动装备区,保守策略)
    expect(action.skillId).not.toBe('dimeng');
  });

  it('离间 AI 顺修:action 携带 cost cardIds(乙·缔盟同通道,死分支闭环)', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '貂蝉', heroId: 'diaochan', faction: 'qun' },
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];

    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);

    const diaochan = game.getPlayer('p0')!;
    diaochan.hand.push(
      { id: 'c1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
    );

    const action = engine.decideSkillUsage(diaochan);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('lijian');
    expect(action.targetIds!.length).toBe(2);
    // 修复前:action 无 cardIds → handler 轴4 必拒 → AI 离间从未真发动
    expect(action.cardIds).toEqual(['c1']);
  });
});
// ===== F004 观星 AI v2:智能留顶策略(decideGuanxingRearrange, 纯函数) =====
// 红先绿后:红相打在 v1 行为基线(空划分=不发动)上,断言"智能划分"必失败。
describe('F004 观星 AI v2 智能留顶策略', () => {
  const view = (id: string, name: string, suit: string, number: number, type = 'basic', subType?: string): PromptCardView => ({
    id, name, suit, number, type, ...(subType ? { subType } : {}),
  });

  it('红a 乐不思蜀判定保命——红桃升顶组队首(最顶=先被判定吃,判定红桃失效)', () => {
    const viewed = [
      view('v1', '杀', 'spade', 7),
      view('v2', '闪', 'heart', 3),
      view('v3', '杀', 'club', 8),
      view('v4', '桃', 'diamond', 2),
      view('v5', '无中生有', 'heart', 9, 'trick'),
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [{ name: '乐不思蜀' }] });
    expect(r.topIds[0]).toBe('v2'); // heart 垫顶
    // 划分合法性:恰为全集、无重复
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红b 闪电判定保命——安全度排序(红桃>非黑桃>♠2-9外),♠2-9 必不垫顶', () => {
    const viewed = [
      view('v1', '杀', 'spade', 5), // ♠5=闪电命中区,必炸
      view('v2', '杀', 'club', 6), // 非黑桃,安全度 2
      view('v3', '闪', 'heart', 4), // 红桃,安全度 3
      view('v4', '桃', 'spade', 12), // ♠12 点数外,安全度 1
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [{ name: '闪电' }] });
    expect(r.topIds[0]).toBe('v3'); // 红桃最安全垫顶;♠5(必炸)永不占判定位
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红c 无判定需求——桃/无懈优先顶组(喂自己摸牌),延时锦囊沉底', () => {
    const viewed = [
      view('v1', '乐不思蜀', 'spade', 6, 'trick', 'delay'),
      view('v2', '杀', 'spade', 7),
      view('v3', '桃', 'heart', 2),
      view('v4', '无懈可击', 'club', 3, 'trick'),
      view('v5', '八卦阵', 'spade', 2, 'equip'),
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [] });
    // 延时锦囊沉底
    expect(r.bottomIds).toContain('v1');
    // 顶组按价值降序:桃(5)>无懈(4)>装备(3)>杀(2)
    expect(r.topIds).toEqual(['v3', 'v4', 'v5', 'v2']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红d 判定保命+价值序复合——牺牲延时锦囊解判定(闪电♥是唯一红桃),余位按价值降序', () => {
    // 判定区乐不思蜀;被查看集中唯一红桃是闪电♥1——判定牌可为任意牌,牺牲它解判定更优
    const viewed = [
      view('v1', '杀', 'spade', 7),
      view('v2', '桃', 'diamond', 2),
      view('v3', '闪电', 'heart', 1, 'trick', 'delay'),
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [{ name: '乐不思蜀' }] });
    expect(r.topIds[0]).toBe('v3'); // 闪电♥1 垫顶解乐不思蜀(红桃失效)
    expect(r.topIds).toContain('v2'); // 桃按价值升顶喂摸牌
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红e 空输入/单张边界不 throw,划分恒合法', () => {
    expect(decideGuanxingRearrange({ viewed: [], judgeCards: [] })).toEqual({ topIds: [], bottomIds: [] });
    const r1 = decideGuanxingRearrange({ viewed: [view('only', '桃', 'heart', 1)], judgeCards: [{ name: '闪电' }] });
    expect([...r1.topIds, ...r1.bottomIds]).toEqual(['only']);
  });
});

// ===== F048 观星 AI v3:阵营感知留顶(next 轴——反资敌+判定喂牌) =====
// 红先绿后:红相打在 v2 行为(忽略 next 轴,溢出恒价值降序资敌)上。
// 消费序模型:[own 判定|self 摸牌(2)|next 判定|next 摸牌(2)|未知第三方];
// 溢出=X(selfJudges+2) 才启用 next 轴;enemy 残余沉底/ally 残余留顶降序。
describe('F048 观星 AI v3 阵营感知留顶', () => {
  const view = (id: string, name: string, suit: string, number: number, type = 'basic', subType?: string): PromptCardView => ({
    id, name, suit, number, type, ...(subType ? { subType } : {}),
  });

  it('绿钉 零回归——无 next 字段输出与 v2 逐位一致(红c 输入复刻)', () => {
    const viewed = [
      view('v1', '乐不思蜀', 'spade', 6, 'trick', 'delay'),
      view('v2', '杀', 'spade', 7),
      view('v3', '桃', 'heart', 2),
      view('v4', '无懈可击', 'club', 3, 'trick'),
      view('v5', '八卦阵', 'spade', 2, 'equip'),
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [] });
    expect(r.bottomIds).toContain('v1');
    expect(r.topIds).toEqual(['v3', 'v4', 'v5', 'v2']);
  });

  it('绿钉 小池无溢出——next 轴惰性,输出=v2 形状', () => {
    const viewed = [view('v1', '桃', 'heart', 2), view('v2', '杀', 'spade', 7)];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [],
      next: { judgeCards: [{ name: '乐不思蜀' }], relation: 'enemy' },
    });
    expect(r.topIds).toEqual(['v1', 'v2']);
    expect(r.bottomIds).toEqual([]);
  });

  it('红f enemy 无判定——self 槽最优,溢出升序喂敌(最差先),残余沉底', () => {
    const viewed = [
      view('v1', '杀', 'spade', 7),
      view('v2', '闪', 'heart', 3),
      view('v3', '桃', 'heart', 2),
      view('v4', '无懈可击', 'club', 3, 'trick'),
      view('v5', '八卦阵', 'spade', 2, 'equip'),
    ];
    const r = decideGuanxingRearrange({ viewed, judgeCards: [], next: { judgeCards: [], relation: 'enemy' } });
    // self 槽 [v3(5),v4(4)];对手摸牌槽升序 [v1(2),v2(2)];v5(3) 残余沉底
    expect(r.topIds).toEqual(['v3', 'v4', 'v1', 'v2']);
    expect(r.bottomIds).toEqual(['v5']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红g enemy 下家乐不——非红桃最低值垫其判定位(v2 会把红桃无懈放该位=资敌救人)', () => {
    const viewed = [
      view('v1', '桃', 'heart', 2),
      view('v2', '杀', 'spade', 7),
      view('v3', '闪', 'club', 4),
      view('v4', '无中生有', 'heart', 9, 'trick'),
      view('v5', '桃', 'diamond', 3),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [],
      next: { judgeCards: [{ name: '乐不思蜀' }], relation: 'enemy' },
    });
    // self 槽 [v1,v5];敌判定位=非红桃最低 v2(命中=跳出牌);敌摸牌槽升序 [v3(2),v4(2.5)]
    expect(r.topIds).toEqual(['v1', 'v5', 'v2', 'v3', 'v4']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红h enemy 下家闪电——♠2-9 垫其判定位(喂雷3伤;命中卡≠池最低值,刀②判别面)', () => {
    const viewed = [
      view('v1', '桃', 'spade', 6), // ♠2-9 高价值,self 槽先取
      view('v2', '桃', 'heart', 2),
      view('v3', '桃', 'spade', 7), // 唯一余留 ♠2-9(值5>哨兵候选)——约束喂雷牺牲桃换3伤
      view('v4', '杀', 'heart', 8),
      view('v5', '无懈可击', 'club', 3, 'trick'),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [],
      next: { judgeCards: [{ name: '闪电' }], relation: 'enemy' },
    });
    // self 槽 [v1(5),v2(5)];敌判定位=v3(唯一♠2-9,喂雷3伤——命中约束高于价值序);
    // 敌摸牌槽升序 [v4(2),v5(4)];残余零
    // (v2 行为降序 [v1,v2,v3,v5,v4];哨兵突变喂 v4——两形态均可判别)
    expect(r.topIds).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
    expect(r.bottomIds).toEqual([]);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红i enemy 下家乐不但池全红桃——回落最低值垫判定位(哨兵卡消耗其判定)', () => {
    const viewed = [
      view('v1', '桃', 'heart', 2),
      view('v2', '闪', 'heart', 3),
      view('v3', '杀', 'heart', 6),
      view('v4', '桃', 'heart', 4),
      view('v5', '八卦阵', 'heart', 2, 'equip'),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [],
      next: { judgeCards: [{ name: '乐不思蜀' }], relation: 'enemy' },
    });
    // 无非红桃→判定位喂最低值 v2;敌摸牌槽升序 [v3(2),v5(3)];self 槽 [v1,v4]
    expect(r.topIds).toEqual(['v1', 'v4', 'v2', 'v3', 'v5']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红j ally 下家乐不——红桃垫其判定位(保队友)', () => {
    const viewed = [
      view('v1', '桃', 'heart', 2),
      view('v2', '桃', 'diamond', 3),
      view('v3', '杀', 'spade', 7),
      view('v4', '闪', 'club', 4),
      view('v5', '闪', 'heart', 3),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [],
      next: { judgeCards: [{ name: '乐不思蜀' }], relation: 'ally' },
    });
    // self 槽 [v1,v2];队友判定位=唯一红桃 v5(救);摸牌槽降序(v2 泛化) [v3,v4]
    expect(r.topIds).toEqual(['v1', 'v2', 'v5', 'v3', 'v4']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红k own 兵粮♣保命轴——♣垫顶解兵粮(v2 缺口:judgeSafety 未知名恒 0)', () => {
    const viewed = [
      view('v1', '杀', 'club', 9),
      view('v2', '桃', 'heart', 2),
      view('v3', '杀', 'spade', 7),
      view('v4', '闪', 'heart', 3),
      view('v5', '八卦阵', 'spade', 2, 'equip'),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [{ name: '兵粮寸断' }],
      next: { judgeCards: [], relation: 'enemy' },
    });
    // L1 ♣ v1 垫顶解兵粮(摸牌不被跳);selfConsume=1+2=3→self 槽 [v2(5),v5(3)];敌摸牌槽升序 [v3,v4]
    expect(r.topIds).toEqual(['v1', 'v2', 'v5', 'v3', 'v4']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红l own 兵粮且池无♣——skipDraw 精确建模(self 槽 2→0)+未命中槽占位(F048 修单)', () => {
    const viewed = [
      view('v1', '桃', 'heart', 2),
      view('v2', '杀', 'spade', 7),
      view('v3', '闪', 'heart', 3),
      view('v4', '无懈可击', 'heart', 3, 'trick'),
      view('v5', '桃', 'diamond', 3),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [{ name: '兵粮寸断' }],
      next: { judgeCards: [], relation: 'enemy' },
    });
    // 池无♣→兵粮必中→skipDraw→draws=0;L1 未命中占位牺牲牌 v1(池最高值,v2 盲降序判定首张同语义);
    // 消费序:兵粮吃 v1(♥非♣→命中→跳摸牌,模型一致)→敌摸牌槽 [v2(2),v3(2)] 对齐;
    // (F048 修单前错位:无占位时判定吃 [v2,v3] 敌槽首牌 v2——[v2,v3] 原标注「敌摸牌槽」,
    //  实际 v2 是兵粮判定吃掉的槽,draws=0 时首卡天然被判定吃,同源记账偏差已校正)
    expect(r.topIds).toEqual(['v1', 'v2', 'v3']);
    expect(r.bottomIds).toEqual(['v5', 'v4']);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  // ===== F048 修单(管家终审退回 P1):own 判定未命中槽位对齐 =====
  // 根因:L1 仅 safety>0 才占位,未命中判定槽不进 topIds——但引擎判定结算必吃顶牌
  // (Game.ts 判定→摸牌序),L2 splice 从未减位的池取牌 → self/next 槽位整体前移错位。
  // 修法:未命中槽占位牺牲牌,口径=池最高值(严格>保查看序稳定)=v2 盲降序判定吃首张
  // 同语义,未命中场景对 v2 逐位持平(恒不劣于 v2 底线);最低值口径需重算 next 喂牌
  // 暴露面且 net 效果 input-dependent,留痕不取(见 spec §八修单段)。

  it('红m own 乐不未命中(池无红桃)——判定槽占位牺牲牌,self 两摸不劣于 v2(管家复现输入)', () => {
    const viewed = [
      view('v1', '桃', 'spade', 6), // (5) 牺牲牌=最高值(v2 盲序判定首张同选,严格>保查看序)
      view('v2', '桃', 'spade', 7), // (5) self 摸1
      view('v3', '无懈可击', 'club', 3, 'trick'), // (4) self 摸2
      view('v4', '八卦阵', 'spade', 2, 'equip'), // (3) enemy 摸2
      view('v5', '杀', 'spade', 8), // (2) enemy 摸1
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [{ name: '乐不思蜀' }],
      next: { judgeCards: [], relation: 'enemy' },
    });
    // 消费序模拟:乐不吃 v1(牺牲,♠无红桃必命中——v2 同浪费)→self 摸 v2+v3(5+4=v2 持平)
    // →enemy 摸 v5+v4(2+3 低值区)。修前错位形态:top=[v1,v2,v5,v4]/bottom=[v3],
    // 判定吃 v1、self 摸 v2+v5(净损 2.0,违反恒不劣于 v2)
    expect(r.topIds).toEqual(['v1', 'v2', 'v3', 'v5', 'v4']);
    expect(r.bottomIds).toEqual([]);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红n own 双判定部分命中(乐不未命中+兵粮命中)——牺牲占位保住后位保命牌不被前位判定吃', () => {
    const viewed = [
      view('v1', '桃', 'spade', 6), // (5) 牺牲牌(乐不未命中,池无红桃)
      view('v2', '桃', 'spade', 7), // (5) self 摸1
      view('v3', '无懈可击', 'diamond', 3, 'trick'), // (4) self 摸2
      view('v4', '八卦阵', 'club', 4, 'equip'), // (3) 唯一♣=兵粮解
      view('v5', '杀', 'spade', 8), // (2) enemy 摸
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [{ name: '乐不思蜀' }, { name: '兵粮寸断' }], // 结算序:乐不先判
      next: { judgeCards: [], relation: 'enemy' },
    });
    // 消费序:乐不吃 v1(牺牲)→兵粮吃 v4(♣,解)→self 摸 v2+v3(9>v2 的 7:♣ 花在兵粮轴)
    // →enemy 摸 v5(2)+自然堆。修前错位形态:top=[v4,v1,v2,v5]/bottom=[v3]——
    // 乐不判定吃掉兵粮解♣,兵粮翻转 self 槽首牌(♠)必中→摸牌跳过→enemy 吃 v2(桃5)=资敌
    expect(r.topIds).toEqual(['v1', 'v4', 'v2', 'v3', 'v5']);
    expect(r.bottomIds).toEqual([]);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });

  it('红o ally 同红n 输入——槽位对齐不受 relation 轴影响(ally 留顶收尾同序)', () => {
    const viewed = [
      view('v1', '桃', 'spade', 6),
      view('v2', '桃', 'spade', 7),
      view('v3', '无懈可击', 'diamond', 3, 'trick'),
      view('v4', '八卦阵', 'club', 4, 'equip'),
      view('v5', '杀', 'spade', 8),
    ];
    const r = decideGuanxingRearrange({
      viewed,
      judgeCards: [{ name: '乐不思蜀' }, { name: '兵粮寸断' }],
      next: { judgeCards: [], relation: 'ally' },
    });
    // ally 轴:L4 摸牌槽降序取余+残余留顶,槽位对齐(L1 占位)与 relation 正交;
    // 修前错位形态:top=[v4,v1,v2,v5,v3]——♣ 被乐不吃、兵粮吃 self 槽首牌
    expect(r.topIds).toEqual(['v1', 'v4', 'v2', 'v3', 'v5']);
    expect(r.bottomIds).toEqual([]);
    expect([...r.topIds, ...r.bottomIds].sort()).toEqual(viewed.map((c) => c.id).sort());
  });
});

// ===== F048 修单(管家终审退回 P2):spy 清场期 filterEnemies 数组序恢复 =====
// 旧实现 [...rebelsAlive, ...loyalistsAlive] 反贼在前;F048 委托重构改为座次序——
// 集合等价但顺序敏感消费点(借刀 armedEnemies 迭代/铁索 slice(0,2)/findWeakest 等
// sort 稳定 tie-break)行为漂移,违反 AC-3「零行为漂移」字面。修法:恢复反贼优先。
describe('F048 修单 P2:spy 清场期 filterEnemies 数组序=反贼在前', () => {
  it('铁索 slice(0,2) 顺序敏感消费点——killValue 全同分时稳定排序暴露 filterEnemies 原序', () => {
    const players: PlayerConfig[] = [
      { id: 'p0', name: 'spy', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p1', name: 'loyalist', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: 'rebel1', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: 'rebel2', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: 'lord', heroId: 'guanyu', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const engine = new AIDecisionEngine(game);
    const spy = game.getPlayer('p0')!;
    spy.identity = 'spy';
    game.getPlayer('p1')!.identity = 'loyalist'; // 座次故意让忠臣在反贼之前(座次序≠旧返回序)
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'rebel';
    game.getPlayer('p4')!.identity = 'lord';
    // killValue 全同分(hp=maxHp=4,hand=[]→0)→排序稳定保留 filterEnemies 原序→slice(0,2)
    const targets = engine.decideIronChainTargets(spy);
    // 旧实现镜像:反贼优先 [p2,p3],忠臣 p1 垫后
    // (委托座次序漂移形态:[p1,p2]——忠臣被铁索横置,反贼漏挂)
    expect(targets.map((t) => t.id)).toEqual(['p2', 'p3']);
  });
});
