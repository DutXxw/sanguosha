// F046 批3:AI 轴(OQ-C)——代出窗开闸+发动窗开闸+主动提案
// spec: docs/features/F046-jijiang-hujia-faction-play.md(v2 落定 + 批3 红相前置实勘注记 2026-10-11)
//
// 红相预期(实现前):真红5 = A1 蜀 AI 代出杀 / A2 魏 AI 代出闪 / A3 AI 刘备响应面全链 /
//   A4 AI 刘备主动提案 / A5 在线轴(Auto 补位:代出+发动)→ 全红;
// 绿钉(实现前后都不得翻红):G1 手无匹配牌 AI 候选仍 none(代出窗回 none=问下家)/
//   G2 非 factionPlay confirm 窗保守面不回流(据守)——现状即绿。
// 资敌面消解(spec 实勘注记):fanout 窗只发 faction 匹配候选,AI 收窗恒为帮 holder
//   (己方主公),开「有就出」无跨阵营资敌;身份局反贼立场偏差 v1 接受留观 v2。
// 「简单可测非最优」家风(F004/F043):出首张匹配牌(确定性可测),非最优策略。
import { describe, it, expect } from 'vitest';
import { Game, AIDecisionEngine } from '../src/index.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

/**
 * 批3 标准装配:p1=刘备(主公,蜀=激将持有者,AI),p2=关羽(蜀候选),p3=曹操(魏)。
 * 红相provider 直测用 p2/p3 当候选语境载体(直测不读 faction,仅 prompt 语境)。
 */
function makeAiFactionGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p3', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p5', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  // F047 立场轴落域翻新:identity 自 F047 起是 provider 代出窗可读轴(默认按
  // IDENTITY_5 表序确定性铺座,Game.ts :183-193,p3 座默认=rebel 会正确触发
  // 反贼门)——本文件专钉代出窗开闸轴,立场轴归 f047-faction-play-stance
  // 专钉文件,全座显式钉身份与表序解耦——候选座 p2/p3 显式钉 loyalist(开闸轴
  // 纯净,立场轴归 f047 专钉);p4 钉 rebel/p5 钉 spy 为表序巧合值无测试消费
  // (A4 场景按需显式覆盖 p5)。措辞修正:管家复审 nit(原「全座非反贼」overstate)。
  const stances: Record<string, 'lord' | 'loyalist' | 'rebel' | 'spy'> = {
    p1: 'lord',
    p2: 'loyalist',
    p3: 'loyalist',
    p4: 'rebel',
    p5: 'spy',
  };
  for (const [id, identity] of Object.entries(stances)) {
    game.getPlayer(id)!.identity = identity;
  }
  // F049 密闭化:决斗窗带 nullifyCtx 后,随机手牌含无懈的旁观 AI(p4 rebel/p5 spy
  // 视决斗目标 p1 lord 为敌=不救,但 p4 看 p3 loyalist…身份混合下总会有人救)按决策核
  // 出无懈(新行为)会抵消决斗,干扰窗链断言——judge-nullify 红6 同款坑防
  for (const p of game.getAlivePlayers()) p.hand = [];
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

const hujiaPrompt = (holder = '曹操', candidate = '魏关羽'): GamePrompt => ({
  type: 'respondCard',
  title: '护驾',
  message: `${holder} 发动【护驾】，${candidate} 是否打出一张【闪】？`,
  cardFilter: { types: ['dodge'] },
  timeout: 30,
});

describe('F046 批3 A:代出窗开闸(provider 单元直测,批2 R5/R7 拒绝基线翻新)', () => {
  it('A1 蜀 AI 代出杀:两引擎 provider 手有杀对激将窗→出首张(帮己方主公)', async () => {
    const game = makeAiFactionGame();
    const p2 = game.getPlayer('p2')!;
    const slash1 = makeCard('ad1a', '杀', 'basic', 'spade', 5);
    const slash2 = makeCard('ad1b', '杀', 'basic', 'club', 6);
    p2.hand = [slash1, slash2]; // 两张杀:断言「首张」确定性(简单可测,非最优)
    const prompt = jijiangPrompt();
    const aiResp = await new AIResponseProvider().askForResponse(prompt, p2, game);
    expect(aiResp.type).toBe('slash');
    expect(aiResp.card?.id).toBe('ad1a');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(prompt, p2, game);
    expect(offlineResp.type).toBe('slash');
    expect(offlineResp.card?.id).toBe('ad1a');
    expect(p2.hand).toHaveLength(2); // 直测零副作用
  });

  it('A2 魏 AI 代出闪:两引擎 provider 手有闪对护驾窗→出首张', async () => {
    const game = makeAiFactionGame();
    const p3 = game.getPlayer('p3')!;
    const dodge = makeCard('ad2a', '闪', 'dodge', 'heart', 7);
    p3.hand = [dodge];
    const prompt = hujiaPrompt();
    const aiResp = await new AIResponseProvider().askForResponse(prompt, p3, game);
    expect(aiResp.type).toBe('dodge');
    expect(aiResp.card?.id).toBe('ad2a');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(prompt, p3, game);
    expect(offlineResp.type).toBe('dodge');
    expect(offlineResp.card?.id).toBe('ad2a');
  });

  it('A5a 在线轴 Auto 代出:Auto 补位手有匹配对激将/护驾窗→出首张(GameRoom 无 socket 补位通道)', async () => {
    const game = makeAiFactionGame();
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.hand = [makeCard('ad5a', '杀', 'basic', 'spade', 8)];
    p3.hand = [makeCard('ad5b', '闪', 'dodge', 'heart', 9)];
    const auto = new AutoResponseProvider();
    const slashResp = await auto.askForResponse(jijiangPrompt(), p2, game);
    expect(slashResp.type).toBe('slash');
    expect(slashResp.card?.id).toBe('ad5a');
    const dodgeResp = await auto.askForResponse(hujiaPrompt(), p3, game);
    expect(dodgeResp.type).toBe('dodge');
    expect(dodgeResp.card?.id).toBe('ad5b');
  });
});

describe('F046 批3 B:发动窗开闸(confirm 可达性缝——cardFilter 空门前分流)', () => {
  it('A3 AI 刘备响应面全链:AI 刘备决斗被问杀→confirm 发动激将→蜀 AI 代出→决斗胜', async () => {
    // 修正注:杀的闪窗 token 失配不触发激将(R4 钉语义)——响应面全链须走
    // 「需要打出杀」窗,决斗 duelLoop 是标准面(askSlashWithFactionPlay 首挂点)
    const game = makeAiFactionGame();
    const p1 = game.getPlayer('p1')!; // 刘备(主公,AI,决斗目标=先被问杀)
    const p2 = game.getPlayer('p2')!; // 关羽(蜀候选,AI,代出者)
    const p3 = game.getPlayer('p3')!; // 曹操(决斗发起者,手无杀=决斗败)
    p1.hand = []; // 无杀——被问杀走激将
    p2.hand = [makeCard('ad3a', '杀', 'basic', 'spade', 10)]; // 蜀候选代出
    p3.hand = [makeCard('ad3duel', '决斗', 'trick')]; // 发起决斗,无杀跟进=败
    const p1HpBefore = p1.hp;
    const p3HpBefore = p3.hp;

    game.setResponseProvider(new AIResponseProvider() as never);
    const skillEvents: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => skillEvents.push(e.data as Record<string, unknown>));

    const result = await game.useCard('p3', 'ad3duel', ['p1']);
    expect(result.success).toBe(true);

    // 全链:决斗问刘备打杀→confirm 发动→关羽代出→刘备视为打出→轮到曹操,
    // 无杀=决斗败→曹操吃 1 伤;刘备免伤,关羽杀离手
    expect(p3.hp).toBe(p3HpBefore - 1);
    expect(p1.hp).toBe(p1HpBefore);
    expect(p2.hand).toHaveLength(0);
    const st = skillEvents.find((e) => e.skillId === 'jijiang');
    expect(st).toBeDefined();
    expect(st!.player).toBe('p1');
    expect(st!.actor).toBe('p2');
  });

  it('A5b 在线轴 Auto 发动:Auto 对 optionalConfirm(jijiang/hujia skillOptions)→发动(GameRoom AI 主公开闸)', async () => {
    const game = makeAiFactionGame();
    const p1 = game.getPlayer('p1')!;
    const auto = new AutoResponseProvider();
    const confirmPrompt: GamePrompt = {
      type: 'optionalConfirm',
      message: '刘备 是否发动【激将】？',
      skillOptions: [{ skillId: 'jijiang', skillName: '激将' }],
      timeout: 30,
    };
    const resp = await auto.askForResponse(confirmPrompt, p1, game);
    expect(resp.type).toBe('none');
    expect(resp.skillId).toBe('jijiang');
    // 轻注兑现(reviewer 批3 终审):hujia confirm 正向独立直测——发动白名单(jijiang/hujia)两面都钉住
    const p3 = game.getPlayer('p3')!; // 曹操(护驾持有者语境)
    const hujiaConfirm: GamePrompt = {
      type: 'optionalConfirm',
      message: '曹操 是否发动【护驾】？',
      skillOptions: [{ skillId: 'hujia', skillName: '护驾' }],
      timeout: 30,
    };
    const respHujia = await auto.askForResponse(hujiaConfirm, p3, game);
    expect(respHujia.type).toBe('none');
    expect(respHujia.skillId).toBe('hujia');
  });

  it('A5c 两引擎 provider 发动:confirm(jijiang)→发动——cardFilter 空门前分流(批1 保守天然翻新)', async () => {
    const game = makeAiFactionGame();
    const p1 = game.getPlayer('p1')!;
    const confirmPrompt: GamePrompt = {
      type: 'optionalConfirm',
      message: '刘备 是否发动【激将】？',
      skillOptions: [{ skillId: 'jijiang', skillName: '激将' }],
      timeout: 30,
    };
    const aiResp = await new AIResponseProvider().askForResponse(confirmPrompt, p1, game);
    expect(aiResp.skillId).toBe('jijiang');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(confirmPrompt, p1, game);
    expect(offlineResp.skillId).toBe('jijiang');
  });
});

describe('F046 批3 C:主动提案(AIDecisionEngine.decidePlayPhase,黄天先例)', () => {
  it('A4 AI 刘备无杀主动激将:提案 useSkill{jijiang,targetIds}(无杀招牌场景)', () => {
    const game = makeAiFactionGame();
    const p1 = game.getPlayer('p1')!; // 刘备(主公)
    // filterEnemies 按身份局敌我判定——p5(邻座,射程内)显式设 rebel 保确定性
    // (identity-5 随机分配下射程内是否有敌人不确定,目标探针会空)
    game.getPlayer('p5')!.identity = 'rebel';
    p1.hand = []; // 无杀——招牌场景
    game.getPlayer('p2')!.hand = []; // 蜀候选在手,但提案不看候选手牌(扇出窗让候选决定)
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p1);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('jijiang');
    expect((action.targetIds ?? []).length).toBeGreaterThan(0);
  });

  it('G3 手有杀不提案:出牌循环优先(激将省杀是锦上添花,不是替代出牌)', () => {
    const game = makeAiFactionGame();
    const p1 = game.getPlayer('p1')!;
    game.getPlayer('p5')!.identity = 'rebel';
    p1.hand = [makeCard('gd3', '杀', 'basic')]; // 手有杀
    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p1);
    // 出牌循环先跑:要么出杀(playCard),要么射程内无目标直接 endPhase——均不是激将提案
    const isJijiang = action.type === 'useSkill' && action.skillId === 'jijiang';
    expect(isJijiang).toBe(false);
  });
});

describe('F046 批3 绿钉(实现前后不得翻红):保守面不回流', () => {
  it('G1 手无匹配牌 AI 候选仍 none:代出窗回 none=扇出问下家(官方「依次选择」)', async () => {
    const game = makeAiFactionGame();
    const p2 = game.getPlayer('p2')!;
    p2.hand = [makeCard('gd1', '闪', 'dodge', 'heart', 11)]; // 有闪无杀,被问激将(杀轴)
    const prompt = jijiangPrompt();
    expect((await new AIResponseProvider().askForResponse(prompt, p2, game)).type).toBe('none');
    expect((await new OfflineAIProvider(game).askForResponse(prompt, p2, game)).type).toBe('none');
    expect((await new AutoResponseProvider().askForResponse(prompt, p2, game)).type).toBe('none');
    expect(p2.hand).toHaveLength(1); // 闪留手(不被误当杀出)
  });

  it('G2 非 factionPlay confirm 窗保守面不回流:据守(批1 保守纪律零扰动)', async () => {
    const game = makeAiFactionGame();
    const p4 = game.getPlayer('p4')!; // 孙权(非据守持有者语境载体,confirm 直测不验持有)
    const jushouPrompt: GamePrompt = {
      type: 'optionalConfirm',
      message: '孙权 是否发动【据守】？',
      skillOptions: [{ skillId: 'jushou', skillName: '据守' }],
      timeout: 30,
    };
    const aiResp = await new AIResponseProvider().askForResponse(jushouPrompt, p4, game);
    expect(aiResp.skillId).toBeUndefined();
    const autoResp = await new AutoResponseProvider().askForResponse(jushouPrompt, p4, game);
    expect(autoResp.skillId).toBeUndefined();
  });
});
