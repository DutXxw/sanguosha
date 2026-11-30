// F047:faction play AI 立场轴(反贼不资敌)
// spec: docs/features/F047-faction-play-ai-stance.md(2026-11-24 立项,F046 留观 v2 兑现)
//
// 红相预期(实现前):真红4 = R1 蜀反贼激将窗(AIResponseProvider 直测) /
//   R2 魏反贼护驾窗(Offline+Auto 直测) / R7 集成 反贼拒→忠臣出 /
//   R7b 集成 全员未出=未发动(AC-4 第二子句,账本+1 申报);
// 绿钉(实现前后都绿):R3 内奸帮(F043 黄天 :320 先例同族) / R4 忠臣帮 /
//   R5 1v1 mode 门零扰动(砍 mode 门=恒闸则翻红) / R6 主公发动窗不受立场门影响。
// 装配纪律:identity 默认按 IDENTITY_5 表序确定性铺座(Game.ts :183-193 实勘,
// 非 shuffleIdentities 路径),全座显式覆盖=与表序解耦(批2 R2 教训同款纪律,
// 不依赖「哪座默认是什么」的记忆);seat0=lord 确定性(Game 构造前提,F042 先例
// 同源),仍显式设置自证。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, GamePrompt, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

type SeatIdentity = 'lord' | 'loyalist' | 'rebel' | 'spy';

interface SeatSpec {
  id: string;
  heroId: string;
  faction: string;
  identity: SeatIdentity;
}

/**
 * F047 标准装配:五座 identity 全显式(与 IDENTITY_5 表序解耦),seat0=lord 双保险。
 * 红相 provider 直测用候选座当语境载体(直测不读 faction,读 identity+mode)。
 */
function makeF047IdentityGame(seats: SeatSpec[]): Game {
  const players: PlayerConfig[] = seats.map((s) => ({
    id: s.id,
    name: s.heroId,
    heroId: s.heroId,
    faction: s.faction,
  }));
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const s of seats) {
    game.getPlayer(s.id)!.identity = s.identity;
  }
  game.getPhaseMachine().jumpTo('play');
  return game;
}

/** F046 基线同款五座(hero 面不动,identity 显式装配):p2=蜀候选/p3=魏候选 */
function makeStanceGame(): Game {
  return makeF047IdentityGame([
    { id: 'p1', heroId: 'liubei', faction: 'shu', identity: 'lord' },
    { id: 'p2', heroId: 'guanyu', faction: 'shu', identity: 'rebel' },
    { id: 'p3', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
    { id: 'p4', heroId: 'sunquan', faction: 'wu', identity: 'loyalist' },
    { id: 'p5', heroId: 'zhangjiao', faction: 'qun', identity: 'spy' },
  ]);
}

/** R7 装配:p4 换张飞(蜀忠臣)——蜀候选序=顺时针 p2(反贼)先、p4(忠臣)后 */
function makeTwoShuCandidatesGame(): Game {
  return makeF047IdentityGame([
    { id: 'p1', heroId: 'liubei', faction: 'shu', identity: 'lord' },
    { id: 'p2', heroId: 'guanyu', faction: 'shu', identity: 'rebel' },
    { id: 'p3', heroId: 'caocao', faction: 'wei', identity: 'rebel' },
    { id: 'p4', heroId: 'zhangfei', faction: 'shu', identity: 'loyalist' },
    { id: 'p5', heroId: 'zhangjiao', faction: 'qun', identity: 'spy' },
  ]);
}

/** R5 装配:1v1 同形态(若砍 mode 门=恒闸,p2 显式反贼即翻红) */
function makeOneVOneGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: 'liubei', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: 'guanyu', heroId: 'guanyu', faction: 'shu' },
  ];
  const game = new Game({ players, mode: '1v1' });
  game.start();
  game.getPlayer('p2')!.identity = 'rebel';
  game.getPhaseMachine().jumpTo('play');
  return game;
}

const jijiangPrompt = (holder = '刘备', candidate = '蜀关羽'): GamePrompt => ({
  type: 'respondCard',
  title: '激将',
  message: `${holder} 发动【激将】，${candidate} 是否打出一张【杀】？`,
  cardFilter: { types: ['slash'] },
  timeout: 30,
});

const hujiaPrompt = (holder = '曹操', candidate = '魏许褚'): GamePrompt => ({
  type: 'respondCard',
  title: '护驾',
  message: `${holder} 发动【护驾】，${candidate} 是否打出一张【闪】？`,
  cardFilter: { types: ['dodge'] },
  timeout: 30,
});

// ---------------------------------------------------------------------------
// 红相:反贼不资敌(代出窗立场门,R1/R2 实现前红)
// ---------------------------------------------------------------------------

describe('F047 R:反贼代出窗恒拒(立场门,identity 模式)', () => {
  it('R1 identity-5 蜀反贼手有杀,激将窗→none(AIResponseProvider 直测,实现前红=v1 出杀资敌)', async () => {
    const game = makeStanceGame();
    const p2 = game.getPlayer('p2')!; // 关羽(蜀反贼)
    expect(p2.identity).toBe('rebel'); // 装配护栏
    const slash1 = makeCard('f47a', '杀', 'basic', 'spade', 5);
    const slash2 = makeCard('f47b', '杀', 'basic', 'club', 6);
    p2.hand = [slash1, slash2];
    const resp = await new AIResponseProvider().askForResponse(jijiangPrompt(), p2, game);
    expect(resp.type).toBe('none'); // F047 门:反贼帮敌方主公杀同伙=资敌,恒拒
    expect(resp.card).toBeUndefined();
    expect(p2.hand).toHaveLength(2); // 直测零副作用
  });

  it('R2 同构:魏反贼手有闪,护驾窗→none(Offline+Auto 直测,实现前红=v1 出闪保敌主公命)', async () => {
    const game = makeStanceGame();
    const p3 = game.getPlayer('p3')!; // 曹操座(魏反贼语境载体,直测只读 identity+mode)
    expect(p3.identity).toBe('rebel');
    p3.hand = [makeCard('f47c', '闪', 'dodge', 'heart', 7)];
    const prompt = hujiaPrompt();
    const offlineResp = await new OfflineAIProvider(game).askForResponse(prompt, p3, game);
    expect(offlineResp.type).toBe('none');
    expect(offlineResp.card).toBeUndefined();
    const autoResp = await new AutoResponseProvider().askForResponse(prompt, p3, game);
    expect(autoResp.type).toBe('none');
    expect(autoResp.card).toBeUndefined();
    expect(p3.hand).toHaveLength(1);
  });

  it('R7 集成:lord 激将→蜀反贼候选拒→蜀忠臣候选出(扇出跳过语义端到端,A3 决斗触发面)', async () => {
    const game = makeTwoShuCandidatesGame();
    const p1 = game.getPlayer('p1')!; // 刘备(主公,激将 holder)
    const p2 = game.getPlayer('p2')!; // 关羽(蜀反贼,候选序第一)
    const p3 = game.getPlayer('p3')!; // 曹操(决斗发起者,手无杀=败)
    const p4 = game.getPlayer('p4')!; // 张飞(蜀忠臣,候选序第二)
    p1.hand = []; // 无杀——被问杀走激将
    p2.hand = [makeCard('f47r1', '杀', 'basic', 'spade', 10)]; // 反贼候选:应拒
    p4.hand = [makeCard('f47r2', '杀', 'basic', 'club', 11)]; // 忠臣候选:应出
    p3.hand = [makeCard('f47duel', '决斗', 'trick')];
    // F049 收官密闭化:决斗窗带 nullifyCtx 后,随机手牌遗留的 p5(spy,清场期视 lord
    // 己方=harmful-on-己方)会无懈抵消决斗(新行为)→ 激将链不发生(同 f046 扇出密闭化先例)
    game.getPlayer('p5')!.hand = [];
    const p3HpBefore = p3.hp;
    const p1HpBefore = p1.hp;

    game.setResponseProvider(new AIResponseProvider() as never);
    const skillEvents: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => skillEvents.push(e.data as Record<string, unknown>));

    const result = await game.useCard('p3', 'f47duel', ['p1']);
    expect(result.success).toBe(true);

    // 反贼拒(p2 杀留手)→问下家(张飞)出杀→刘备视为打出→曹操无杀跟进=决斗败吃 1 伤
    expect(p2.hand).toHaveLength(1); // 反贼的杀不被代出(资敌面封死)
    expect(p2.hand[0].id).toBe('f47r1');
    expect(p4.hand).toHaveLength(0); // 忠臣代出离手
    expect(p3.hp).toBe(p3HpBefore - 1);
    expect(p1.hp).toBe(p1HpBefore);
    const st = skillEvents.find((e) => e.skillId === 'jijiang');
    expect(st).toBeDefined();
    expect(st!.player).toBe('p1');
    expect(st!.actor).toBe('p4'); // 代出者=忠臣,非反贼
  });

  it('R7b 集成:唯一候选=反贼拒→全员未出=未发动(AC-4 第二子句,账本+1)', async () => {
    const game = makeStanceGame(); // 蜀候选唯 p2(反贼);p4=孙权(吴)
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p1.hand = [];
    p2.hand = [makeCard('f47s1', '杀', 'basic', 'spade', 10)];
    p3.hand = [makeCard('f47sduel', '决斗', 'trick')];
    // F049 收官密闭化:决斗窗带 nullifyCtx 后,随机手牌遗留的 p4(loyalist)/p5(spy)
    // (清场期均视 lord 己方=harmful-on-己方)会无懈抵消决斗(新行为)→ 刘备不吃伤
    // (同 R7/f046 扇出密闭化先例)
    game.getPlayer('p4')!.hand = [];
    game.getPlayer('p5')!.hand = [];
    const p1HpBefore = p1.hp;

    game.setResponseProvider(new AIResponseProvider() as never);
    const skillEvents: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => skillEvents.push(e.data as Record<string, unknown>));

    const result = await game.useCard('p3', 'f47sduel', ['p1']);
    expect(result.success).toBe(true);

    // 反贼拒=唯一候选耗尽→未发动→刘备无杀应决斗=败吃 1 伤;激将事件不存在
    expect(p1.hp).toBe(p1HpBefore - 1);
    expect(p2.hand).toHaveLength(1); // 杀留手(实现前红:反贼代出→刘备胜)
    expect(skillEvents.find((e) => e.skillId === 'jijiang')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 绿钉:立场面非反贼行为不回流(实现前后都绿)
// ---------------------------------------------------------------------------

describe('F047 G:非反贼立场零扰动(绿钉,现状即绿)', () => {
  it('R3 内奸帮:蜀内奸手有杀,激将窗→出(F043 黄天「内奸给」:320 先例同族)', async () => {
    const game = makeStanceGame();
    const p2 = game.getPlayer('p2')!;
    p2.identity = 'spy'; // 同座换轴:内奸
    p2.hand = [makeCard('f47g1', '杀', 'basic', 'spade', 5)];
    const prompt = jijiangPrompt();
    const aiResp = await new AIResponseProvider().askForResponse(prompt, p2, game);
    expect(aiResp.type).toBe('slash');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(prompt, p2, game);
    expect(offlineResp.type).toBe('slash');
    const autoResp = await new AutoResponseProvider().askForResponse(prompt, p2, game);
    expect(autoResp.type).toBe('slash');
  });

  it('R4 忠臣帮:蜀忠臣手有杀,激将窗→出(三 provider 同钉)', async () => {
    const game = makeStanceGame();
    const p2 = game.getPlayer('p2')!;
    p2.identity = 'loyalist';
    p2.hand = [makeCard('f47g2', '杀', 'basic', 'spade', 6)];
    const prompt = jijiangPrompt();
    expect((await new AIResponseProvider().askForResponse(prompt, p2, game)).type).toBe('slash');
    expect((await new OfflineAIProvider(game).askForResponse(prompt, p2, game)).type).toBe('slash');
    expect((await new AutoResponseProvider().askForResponse(prompt, p2, game)).type).toBe('slash');
  });

  it('R5 1v1 零扰动:同装配(候选显式反贼)→v1 出杀(mode 门守卫,砍门=恒闸即翻红)', async () => {
    const game = makeOneVOneGame();
    const p2 = game.getPlayer('p2')!;
    expect(game.getMode()).toBe('1v1'); // 前置护栏
    expect(p2.identity).toBe('rebel'); // 若未来砍 mode 门(恒闸),本钉翻红
    p2.hand = [makeCard('f47g3', '杀', 'basic', 'spade', 7)];
    const resp = await new AIResponseProvider().askForResponse(jijiangPrompt(), p2, game);
    expect(resp.type).toBe('slash'); // 非 identity 模式 v1 行为不变
    expect(resp.card?.id).toBe('f47g3');
  });

  it('R5b kof 零扰动:同装配(候选显式反贼)→v1 出杀(AC-3 kof 子句显式钉,门条件枚举式防改写)', async () => {
    // 门条件是 identity-5/8 显式枚举,kof 结构性排除;本钉防未来改写成
    // 「mode !== '1v1'」类否定式时 kof 面被误卷入(kof 与 1v1 同用两方身份表,
    // Game.ts :186-189 同待遇)
    const players: PlayerConfig[] = [
      { id: 'p1', name: 'liubei', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: 'guanyu', heroId: 'guanyu', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'kof' });
    game.start();
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPhaseMachine().jumpTo('play');
    const p2 = game.getPlayer('p2')!;
    expect(game.getMode()).toBe('kof');
    p2.hand = [makeCard('f47g4', '杀', 'basic', 'club', 8)];
    const resp = await new AIResponseProvider().askForResponse(jijiangPrompt(), p2, game);
    expect(resp.type).toBe('slash');
    expect(resp.card?.id).toBe('f47g4');
  });

  it('R6 主公发动窗不受立场门影响:lord confirm→发动(门只驻代出窗分支)', async () => {
    const game = makeStanceGame();
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).toBe('lord');
    const confirmPrompt: GamePrompt = {
      type: 'optionalConfirm',
      message: '刘备 是否发动【激将】？',
      skillOptions: [{ skillId: 'jijiang', skillName: '激将' }],
      timeout: 30,
    };
    const aiResp = await new AIResponseProvider().askForResponse(confirmPrompt, p1, game);
    expect(aiResp.skillId).toBe('jijiang');
    const autoResp = await new AutoResponseProvider().askForResponse(confirmPrompt, p1, game);
    expect(autoResp.skillId).toBe('jijiang');
  });
});

// ---------------------------------------------------------------------------
// 终审收官补钉(管家复审建议 2026-11-24):AC-1 写 identity-5/8,但 R1/R2 只直测
// identity-5——补 identity-8 同门直测钉(绿钉=门代码已枚举 identity-8,仅缺直测
// 咬合面;防未来门条件收窄成 'identity-5' 单枚举时 8 人局静默失守)。
// ---------------------------------------------------------------------------

/** R1b 装配:identity-8 八座显式(lord+2忠+4反+内奸,IDENTITY_8 语义形状),
 *  与 IDENTITY_8 表序解耦(全座显式覆盖,同 makeF047IdentityGame 纪律) */
function makeIdentity8StanceGame(): Game {
  const seats: SeatSpec[] = [
    { id: 'p1', heroId: 'liubei', faction: 'shu', identity: 'lord' },
    { id: 'p2', heroId: 'caocao', faction: 'wei', identity: 'loyalist' },
    { id: 'p3', heroId: 'sunquan', faction: 'wu', identity: 'loyalist' },
    { id: 'p4', heroId: 'guanyu', faction: 'shu', identity: 'rebel' },
    { id: 'p5', heroId: 'zhangfei', faction: 'shu', identity: 'rebel' },
    { id: 'p6', heroId: 'zhaoyun', faction: 'shu', identity: 'rebel' },
    { id: 'p7', heroId: 'huatuo', faction: 'qun', identity: 'rebel' },
    { id: 'p8', heroId: 'zhangjiao', faction: 'qun', identity: 'spy' },
  ];
  const players: PlayerConfig[] = seats.map((s) => ({
    id: s.id,
    name: s.heroId,
    heroId: s.heroId,
    faction: s.faction,
  }));
  const game = new Game({ players, mode: 'identity-8' });
  game.start();
  for (const s of seats) {
    game.getPlayer(s.id)!.identity = s.identity;
  }
  game.getPhaseMachine().jumpTo('play');
  return game;
}

describe('F047 终审补钉:identity-8 同门直测(管家复审建议,AC-1 双 mode 咬合补全)', () => {
  it('R1b identity-8 蜀反贼手有杀,激将窗→none(AIResponseProvider 直测,绿钉=门已覆盖仅缺直测)', async () => {
    const game = makeIdentity8StanceGame();
    expect(game.getMode()).toBe('identity-8'); // mode 门枚举面护栏
    const rebel = game.getPlayer('p4')!; // 关羽座(8 人局反贼,直测只读 identity+mode)
    expect(rebel.identity).toBe('rebel'); // 装配护栏
    rebel.hand = [makeCard('f47h1', '杀', 'basic', 'spade', 5)];
    const resp = await new AIResponseProvider().askForResponse(jijiangPrompt(), rebel, game);
    expect(resp.type).toBe('none'); // 同一道门:identity-8 枚举分支咬合
    expect(resp.card).toBeUndefined();
    expect(rebel.hand).toHaveLength(1); // 直测零副作用
  });
});
