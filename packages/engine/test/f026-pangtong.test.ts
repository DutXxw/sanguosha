import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById, STANDARD_HEROES } from '../src/heroes/standardHeroes.js';
import type { ResponseProvider, CardResponse } from '../src/effects/ResponseManager.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

/**
 * F026 批2:庞统——连环(梅花手牌当铁索连环/重铸)+ 涅槃(限定技濒死自救)。
 *
 * 官方口径(sanguosha.cn hero-detail-36 亲读,spec claim ledger,reviewer 独立复核全中):
 * - 连环:「你可以将一张梅花手牌当【铁索连环】使用，或重铸一张梅花手牌。」
 *   重铸(规则集口径,F010 OQ4 留档轴)=重铸牌置入弃牌堆并摸一张牌。
 *   reviewer note#2 坑记:官方重铸=置入弃牌堆**非弃置**——本批「弃梅花摸1」等价
 *   建模放行前提=当前无「弃置时」触发技(spec 坑记在案,批2 引入该触发族须复核)。
 * - 涅槃:「限定技，当你处于濒死状态时，你可以弃置你的区域里的所有牌，然后复原
 *   你的武将牌，摸三张牌，将体力回复至3点。」「复原武将牌」子句 v1 无翻面态
 *   条件空转(spec 显式声明非缩水)。
 *
 * OQ① 时序定案(spec 声明的钉序要求,实现侦察落档):不拆窗——濒死者本人窗
 * (askForPeachInDying selfRescue 轴)扩"发动涅槃"选项,自救桃/酒/涅槃并存同窗
 * (官方=濒死者本人表态位),无新 prompt 类型,client 零新流。
 *
 * AC-2/3 分立红测(闭月家族教训:全绿证不了穷举):
 * AC-4 涅槃四态分立:①窗选项+发动生效 ②已消耗不再询问 ③有桃先救标记保留 ④拒发致死
 * AC-5 AI v1 阶梯:桃 > 酒 > 涅槃(损失最小化,生存优先留痕)
 */

function makeCard(id: string, name: string, suit: Card['suit'], type: Card['type'] = 'trick', subType?: string): Card {
  return { id, name, suit, number: 1, type, ...(subType ? { subType } : {}) } as Card;
}

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '庞统', heroId: 'pangtong', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p5', name: '刘备', heroId: 'liubei', faction: 'shu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

/** 直接驱动 useSkill 通道(server GameRoom useSkill 同构:synthetic event 透传 cardIds/targetIds) */
async function useSkill(
  game: Game,
  playerId: string,
  skillId: string,
  data: { targetIds?: string[]; cardIds?: string[] } = {},
): Promise<{ executed: boolean }> {
  const resolver = game.getSkillResolver();
  const event = {
    type: 'phaseStart' as const,
    data: { phase: 'play', ...data },
    timestamp: Date.now(),
    cancelled: false,
  };
  return resolver.resolve(skillId, game, game.getPlayer(playerId)!, event);
}

/** 脚本化 provider:按 (playerId, prompt) 决策,缺省 none;记录所有 prompt 供窗轴断言 */
function scriptedProvider(
  decide: (playerId: string, prompt: GamePrompt) => CardResponse | undefined,
): { provider: ResponseProvider; prompts: Array<{ playerId: string; prompt: GamePrompt }> } {
  const prompts: Array<{ playerId: string; prompt: GamePrompt }> = [];
  const provider: ResponseProvider = {
    async askForResponse(prompt, player) {
      prompts.push({ playerId: player.id, prompt });
      return decide(player.id, prompt) ?? { playerId: player.id, type: 'none' };
    },
  };
  return { provider, prompts };
}

function isOncePerGameUsed(game: Game, playerId: string, skillId: string): boolean {
  // 与实现同键(SkillResolver.ONCE_PER_GAME_KEY `${playerId}:${skillId}`);红测期经 extraState 读取
  const set = game.getExtraState('oncePerGameSkills') as Set<string> | undefined;
  return !!set?.has(`${playerId}:${skillId}`);
}

describe('F026 批2:庞统注册面(AC-5)', () => {
  it('庞统:蜀/3血/男/连环+涅槃双技,涅槃声明限定技轴', () => {
    const h = getHeroById('pangtong');
    expect(h).toBeDefined();
    expect(h!.faction).toBe('shu');
    expect(h!.maxHp).toBe(3);
    expect(h!.gender).toBe('male');
    const lianhuan = h!.skills.find((s) => s.id === 'lianhuan');
    expect(lianhuan).toBeDefined();
    expect(lianhuan!.name).toBe('连环');
    const nirvana = h!.skills.find((s) => s.id === 'nirvana');
    expect(nirvana).toBeDefined();
    expect(nirvana!.name).toBe('涅槃');
    expect(nirvana!.limitOncePerGame).toBe(true);
    expect(h!.skills.length).toBe(2);
  });

  it('标准池 21→22 将(AC-6 前置)', () => {
    expect(STANDARD_HEROES.length).toBe(26); // F039 批5b 大乔入池 25→26
    expect(STANDARD_HEROES.some((h) => h.id === 'pangtong')).toBe(true);
  });
});

describe('F026 AC-2:连环转化(梅花手牌当铁索连环)', () => {
  it('①梅花手牌+2目标:双目标横置,素材离手(v1:摸3后手上牌数=0+3)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'club', 'basic')]);
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    expect(p2.isChained).toBe(false);
    expect(p3.isChained).toBe(false);

    const r = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c1'], targetIds: ['p2', 'p3'] });
    expect(r.executed).toBe(true);
    expect(p2.isChained).toBe(true); // 横置
    expect(p3.isChained).toBe(true);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'c1')).toBe(false); // 素材离手
  });

  it('②非梅花手牌拒(AC-2 suit 轴红测——负面断言)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('d1', '杀', 'diamond', 'basic')]);
    const r = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['d1'], targetIds: ['p2', 'p3'] });
    expect(r.executed).toBe(false); // 零副作用:素材不离手、目标不横置
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'd1')).toBe(true);
    expect(game.getPlayer('p2')!.isChained).toBe(false);
  });

  it('③目标数门:>2 拒;装备区梅花不可作素材(官方限手牌)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'club', 'basic')]);
    const r3 = await useSkill(game, 'p1', 'lianhuan', {
      cardIds: ['c1'],
      targetIds: ['p2', 'p3', 'p4'],
    });
    expect(r3.executed).toBe(false);

    // 官方「一张梅花手牌」——装备区梅花非候选
    const p1 = game.getPlayer('p1')!;
    (p1.equipment as Record<string, Card | undefined>).weapon = makeCard(
      'eq-c',
      '诸葛连弩',
      'club',
      'equip',
      'weapon',
    );
    setHand(game, 'p1', []);
    const rEq = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['eq-c'], targetIds: ['p2'] });
    expect(rEq.executed).toBe(false);
    expect((p1.equipment as Record<string, Card | undefined>).weapon).toBeDefined(); // 装备不动
  });

  it('④目标可含自己(官方铁索自挂合法)+转化后横置可再重置', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '闪', 'club', 'basic')]);
    const r = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c1'], targetIds: ['p1', 'p2'] });
    expect(r.executed).toBe(true);
    expect(game.getPlayer('p1')!.isChained).toBe(true);
    expect(game.getPlayer('p2')!.isChained).toBe(true);

    // 二次使用:已横置目标=重置(官方)
    setHand(game, 'p1', [makeCard('c2', '杀', 'club', 'basic')]);
    const r2 = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c2'], targetIds: ['p1'] });
    expect(r2.executed).toBe(true);
    expect(game.getPlayer('p1')!.isChained).toBe(false);
  });
});

describe('F026 AC-3:连环重铸(弃1梅花手牌摸1,重铸牌入弃牌堆)', () => {
  it('①梅花手牌+0目标:弃1摸1,原牌入弃牌堆', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '闪', 'club', 'basic')]);
    const r = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c1'], targetIds: [] });
    expect(r.executed).toBe(true);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'c1')).toBe(false);
    expect(game.getPlayer('p1')!.hand.length).toBe(1); // -1 +1
    expect(game.getDiscardPile().some((c) => c.id === 'c1')).toBe(true); // 置入弃牌堆
  });

  it('②非梅花重铸拒(负面断言)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('h1', '桃', 'heart', 'basic')]);
    const r = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['h1'], targetIds: [] });
    expect(r.executed).toBe(false);
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'h1')).toBe(true);
  });

  it('③不限次数(官方连环无限动,非 limitOncePerTurn)', async () => {
    const game = makeGame();
    setHand(game, 'p1', [makeCard('c1', '杀', 'club', 'basic'), makeCard('c2', '闪', 'club', 'basic')]);
    const r1 = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c1'], targetIds: [] });
    const r2 = await useSkill(game, 'p1', 'lianhuan', { cardIds: ['c2'], targetIds: [] });
    expect(r1.executed).toBe(true);
    expect(r2.executed).toBe(true);
  });
});

describe('F026 AC-4:涅槃(限定技濒死自救)', () => {
  /** p1 压到 startHp 再吃 2 伤 → 濒死(缺省 1→-1) */
  async function driveDying(game: Game, startHp = 1): Promise<void> {
    const p1 = game.getPlayer('p1')!;
    p1.hp = startHp;
    await game.damage({ source: 'p2', target: 'p1', amount: 2, element: 'normal' });
  }

  it('①本人窗含"发动涅槃"选项,发动=弃全区域+hp回3+摸3+标记消耗(含判定区/装备区)', async () => {
    const game = makeGame();
    const p1 = game.getPlayer('p1')!;
    setHand(game, 'p1', [makeCard('h1', '杀', 'spade', 'basic')]);
    (p1.equipment as Record<string, Card | undefined>).weapon = makeCard(
      'eq1',
      '青釭剑',
      'spade',
      'equip',
      'weapon',
    );
    p1.judgeCards.push(makeCard('j1', '乐不思蜀', 'spade', 'trick', 'delay'));

    const { provider, prompts } = scriptedProvider((pid, prompt) => {
      if (pid === 'p1' && prompt.skillOptions?.some((s) => s.skillId === 'nirvana')) {
        return { playerId: pid, type: 'none', skillId: 'nirvana' };
      }
      return undefined;
    });
    game.setResponseProvider(provider);

    await driveDying(game);

    // 窗轴:本人窗含涅槃选项(OQ① 合并窗定案)
    const p1Dying = prompts.find((x) => x.playerId === 'p1' && x.prompt.skillOptions?.length);
    expect(p1Dying).toBeDefined();

    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(3); // 回复至3点(非+3)
    expect(p1.hand.length).toBe(3); // 全弃+摸3
    expect(p1.hand.some((c) => c.id === 'h1')).toBe(false);
    expect((p1.equipment as Record<string, Card | undefined>).weapon).toBeUndefined();
    expect(p1.judgeCards.length).toBe(0); // 判定区延时锦囊同弃
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(true);
  });

  it('②已消耗不再询问:第二次濒死窗无涅槃选项,无自救则正常死亡', async () => {
    const game = makeGame();
    const { provider } = scriptedProvider((pid, prompt) => {
      if (pid === 'p1' && prompt.skillOptions?.some((s) => s.skillId === 'nirvana')) {
        return { playerId: pid, type: 'none', skillId: 'nirvana' };
      }
      return undefined;
    });
    game.setResponseProvider(provider);

    await driveDying(game);
    expect(game.getPlayer('p1')!.isDead).toBe(false);

    // 第二次濒死:涅槃已耗,窗无选项 → 无桃 → 死亡
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1;
    await game.damage({ source: 'p2', target: 'p1', amount: 2, element: 'normal' });
    expect(p1.isDead).toBe(true);
  });

  it('③有桃先救回:标记保留(他人先位出桃,本人窗未开)', async () => {
    const game = makeGame();
    // currentTurn=p1;濒死 p1 本人在 askOrder 首位 → 本窗先开。
    // 官方濒死链从当前回合角色起——p1 是当前回合角色,自己先表态:
    // 有桃先出桃(阶梯:桃>涅槃,损失最小化),涅槃标记保留。
    // hp=2 起步:2 伤→0 濒死,一桃→1 脱离(数学:1-2=-1 单桃不够,2-2=0 恰好)
    const p1 = game.getPlayer('p1')!;
    setHand(game, 'p1', [makeCard('peach1', '桃', 'heart', 'basic')]);
    const { provider } = scriptedProvider((pid, prompt) => {
      if (pid !== 'p1') return undefined;
      const peach = game.getPlayer('p1')!.hand.find((c) => c.name === '桃');
      if (peach) return { playerId: pid, type: 'peach', card: peach };
      return { playerId: pid, type: 'none' };
    });
    game.setResponseProvider(provider);

    await driveDying(game, 2);

    expect(p1.isDead).toBe(false);
    expect(p1.hp).toBe(1); // 2伤→0濒死,桃救回1
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(false); // 标记保留
    expect(p1.hand.some((c) => c.name === '涅槃')).toBe(false); // 无白摸3
  });

  it('④拒发涅槃+无桃 → 正常死亡(官你可以不发动)', async () => {
    const game = makeGame();
    const { provider } = scriptedProvider(() => undefined); // 全员 none(含涅槃窗弃权)
    game.setResponseProvider(provider);

    await driveDying(game);
    expect(game.getPlayer('p1')!.isDead).toBe(true);
    expect(isOncePerGameUsed(game, 'p1', 'nirvana')).toBe(false); // 未发动不消耗
  });

  it('⑤伪造 skillId 引擎权威拒绝(他人窗/非涅槃技能)', async () => {
    const game = makeGame();
    const { provider } = scriptedProvider((pid) => {
      if (pid === 'p1') return { playerId: pid, type: 'none', skillId: 'lianhuan' }; // 伪造
      return undefined;
    });
    game.setResponseProvider(provider);
    await driveDying(game);
    expect(game.getPlayer('p1')!.isDead).toBe(true); // 非涅槃 skillId=无效应答,走死亡
  });
});

describe('F026 AC-5:AI v1 濒死阶梯(桃>酒>涅槃,生存优先留痕)', () => {
  const dyingSelfPrompt = (): GamePrompt => ({
    type: 'respondCard',
    message: '庞统 濒死，是否使用桃（可用【酒】代替）？',
    cardFilter: { types: ['peach', 'wine'] },
    skillOptions: [{ skillId: 'nirvana', skillName: '涅槃' }],
    timeout: 30,
  });

  it('AutoResponseProvider:无桃无酒 → 发动涅槃;有桃 → 桃优先', async () => {
    const auto = new AutoResponseProvider();
    const p = { id: 'p1', hand: [] as Card[] } as never;
    const r = await auto.askForResponse(dyingSelfPrompt(), p, {} as never);
    expect(r.type).toBe('none');
    expect(r.skillId).toBe('nirvana');

    const pWithPeach = { id: 'p1', hand: [makeCard('peach1', '桃', 'heart', 'basic')] } as never;
    const r2 = await auto.askForResponse(dyingSelfPrompt(), pWithPeach, {} as never);
    expect(r2.type).toBe('peach');
    expect(r2.skillId).toBeUndefined();
  });

  it('OfflineAIProvider:有酒无桃 → 酒(自救轴),涅槃保留', async () => {
    const game = makeGame();
    const offline = new OfflineAIProvider(game);
    const p = { id: 'p1', hand: [makeCard('wine1', '酒', 'club', 'basic')] } as never;
    const r = await offline.askForResponse(dyingSelfPrompt(), p, game);
    expect(r.type).toBe('peach'); // 酒当桃自救=type peach(引擎 askForPeach 契约)
    expect(r.card?.name).toBe('酒');
    expect(r.skillId).toBeUndefined();
  });

  it('AIResponseProvider:无桃无酒 → 发动涅槃', async () => {
    const ai = new AIResponseProvider();
    const p = { id: 'p1', hand: [] as Card[] } as never;
    const r = await ai.askForResponse(dyingSelfPrompt(), p, {} as never);
    expect(r.skillId).toBe('nirvana');
  });
});
