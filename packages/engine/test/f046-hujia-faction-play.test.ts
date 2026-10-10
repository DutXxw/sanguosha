// F046 批2:护驾势力代出交互链——闪轴响应面三窗接线(token 感知入口)
// spec: docs/features/F046-jijiang-hujia-faction-play.md(v2 落定 + 批2 红相前置实勘注记 2026-10-10)
//
// 红相预期(实现前):真红3 = R1 杀闪窗护驾链 / R2 万箭窗同构 / R5 AI 资敌拒绝钉
//   (provider 单元直测:generic 分支手有闪无条件代出=资敌面)→ 全红;
// 绿钉(实现前后都不得翻红):R4 token 失配门(刘备被问闪激将零窗)+R6 身份门回归(非主公曹操零窗)。
// 随绿相落:R3 无双次闪钉(实勘:吕布标准池自带 requireMultipleDodge,零 mutation)
// +f042 护驾钉族换相(DSL 落地随批,门语义不变)。
//
// 泛化缝(spec 实勘注记):findActivatableFactionPlay 加 neededToken 过滤——闪窗只认
// cardName:'闪' 技(hujia),杀窗只认 '杀'(jijiang);manual 轴=useSkill 通道资格轴,
// 响应面资格与 manual 无关(hujia 不开 manual,勘误④)。
// 装配纪律:杀射程 1=五人环邻座——攻击者须与受害者相邻(p1 邻座=p2/p5);牌须在攻击者
// 手中(useCard(playerId, cardId, targets) 契约);jumpTo('play') 摆相位(批1 先例)。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

/**
 * R1/R2 装配:p1=曹操(主公,魏=护驾持有者),p2=刘备(蜀,邻座攻击者),p5=魏活体
 * (代出候选,英雄为蜀将+faction 覆盖 'wei'——标准池魏将仅曹操,测试级 mutation 同
 * 离线钉 ai_1 关羽化先例),p3/p4 填充。
 */
function makeHujiaGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '魏关羽', heroId: 'guanyu', faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  game.getPhaseMachine().jumpTo('play');
  return game;
}

interface RecordedPrompt {
  prompt: GamePrompt;
  player: Player;
}

type ScriptFn = (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined;

/** 录制+脚本双通道 provider:脚本命中走脚本,否则回落 Auto(既有内置 AI 语义)。 */
function makeScriptedProvider(script: ScriptFn) {
  const prompts: RecordedPrompt[] = [];
  const fallback = new AutoResponseProvider();
  return {
    prompts,
    provider: {
      askForResponse: async (prompt: GamePrompt, player: Player, game: Game) => {
        prompts.push({ prompt, player });
        const scripted = script(prompt, player);
        if (scripted) return { playerId: player.id, ...scripted } as never;
        return fallback.askForResponse(prompt, player, game);
      },
    },
  };
}

/** 护驾标准脚本:曹操发动(optionalConfirm→skillId 契约)+魏活体 p5 代出(title '护驾'→打出闪) */
function hujiaScript(dodgeCard: Card): ScriptFn {
  return (prompt, player) => {
    if (prompt.type === 'optionalConfirm' && player.id === 'p1') {
      return { type: 'none', skillId: 'hujia' }; // 发动(F036 窗契约:skillId 恰为该技)
    }
    if (prompt.type === 'respondCard' && prompt.title === '护驾' && player.id === 'p5') {
      return { type: 'dodge', card: dodgeCard }; // 魏活体代出
    }
    return undefined;
  };
}

describe('F046 批2 护驾响应面(闪轴):token 感知入口+窗链', () => {
  it('R1 杀闪窗护驾链:曹操无闪被邻座杀→confirm 护驾→魏活体出闪→免伤+双轴+雷击事实', async () => {
    const game = makeHujiaGame();
    const dodge = makeCard('wd1', '闪', 'dodge', 'heart', 3);
    const p1 = game.getPlayer('p1')!;
    const p5 = game.getPlayer('p5')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = []; // 无闪——官方时机轴「需要使用/打出闪」
    p5.hand = [dodge];
    p2.hand = [makeCard('atkslash1', '杀', 'basic')]; // 邻座(p1 下家)攻击者
    const p1HpBefore = p1.hp;
    const p2HpBefore = p2.hp;

    const recorded = makeScriptedProvider(hujiaScript(dodge));
    game.setResponseProvider(recorded.provider as never);
    const skillEvents: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => skillEvents.push(e.data as Record<string, unknown>));
    const dodgeFacts: string[] = [];
    game.getEventBus().on('cardResolved', (e) => {
      if ((e.data as Record<string, unknown>).cardName === '闪') dodgeFacts.push(e.data.source as string);
    });

    const result = await game.useCard('p2', 'atkslash1', ['p1']);
    expect(result.success).toBe(true);

    // 代出免伤:曹操零伤,魏活体真牌离手,攻击者无伤(杀被闪抵消)
    expect(p1.hp).toBe(p1HpBefore);
    expect(p5.hand).toHaveLength(0);
    expect(p2.hp).toBe(p2HpBefore);
    // 发动窗+代出窗形状:曹操 confirm 窗在,p5 收到 title '护驾' respondCard
    expect(recorded.prompts.some((r) => r.prompt.type === 'optionalConfirm' && r.player.id === 'p1')).toBe(true);
    const fanout = recorded.prompts.find(
      (r) => r.prompt.type === 'respondCard' && r.prompt.title === '护驾' && r.player.id === 'p5',
    );
    expect(fanout).toBeDefined();
    // 扇出唯一性:代出窗恰 1(官方「依次选择,首家打出即止」)
    expect(recorded.prompts.filter((r) => r.prompt.type === 'respondCard' && r.prompt.title === '护驾')).toHaveLength(1);
    // skillTriggered 双轴:holder=曹操/actor=魏活体(F043 giveCard 先例)
    const st = skillEvents.find((e) => e.skillId === 'hujia');
    expect(st).toBeDefined();
    expect(st!.player).toBe('p1');
    expect(st!.actor).toBe('p5');
    // 雷击事实归曹操(视为曹操打出闪,张角②触发面与真实打出同构,F014 noteDodgePlayed)
    expect(dodgeFacts).toContain('p1');
  });

  it('R3 无双次闪窗护驾同构:吕布杀曹操,首闪+次闪两窗都走护驾代出(F014 漏计教训全钉)', async () => {
    // 实勘:吕布在标准池(lvbu,无双锁定技 requireMultipleDodge cardName:'杀'),
    // 无需测试级 mutation——直接装配攻击者。红相账本「自定义吕布装配」候选在此收窄。
    const players: PlayerConfig[] = [
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '魏关羽', heroId: 'guanyu', faction: 'wei' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    game.getPhaseMachine().jumpTo('play');
    const dodge1 = makeCard('wd3a', '闪', 'dodge', 'heart', 7);
    const dodge2 = makeCard('wd3b', '闪', 'dodge', 'heart', 8);
    const p1 = game.getPlayer('p1')!;
    const p5 = game.getPlayer('p5')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = []; // 无闪——两窗全走护驾
    p5.hand = [dodge1, dodge2]; // 魏活体双闪:首闪+次闪都代出
    p2.hand = [makeCard('wushuangslash', '杀', 'basic')];
    const p1HpBefore = p1.hp;

    const recorded = makeScriptedProvider((prompt, player) => {
      if (prompt.type === 'optionalConfirm' && player.id === 'p1') {
        return { type: 'none', skillId: 'hujia' };
      }
      if (prompt.type === 'respondCard' && prompt.title === '护驾' && player.id === 'p5') {
        return { type: 'dodge', card: p5.hand[0] }; // 每窗代出手头首张
      }
      return undefined;
    });
    game.setResponseProvider(recorded.provider as never);
    const dodgeFacts: string[] = [];
    game.getEventBus().on('cardResolved', (e) => {
      if ((e.data as Record<string, unknown>).cardName === '闪') dodgeFacts.push(e.data.source as string);
    });

    const result = await game.useCard('p2', 'wushuangslash', ['p1']);
    expect(result.success).toBe(true);

    // 无双双闪抵消:曹操零伤,两张闪都代出离手
    expect(p1.hp).toBe(p1HpBefore);
    expect(p5.hand).toHaveLength(0);
    // 核心钉:代出窗恰 2——次闪窗也走了护驾(F014 教训:侦察漏计无双次闪,三窗全接线)
    expect(recorded.prompts.filter((r) => r.prompt.type === 'respondCard' && r.prompt.title === '护驾')).toHaveLength(2);
    // 张角②:每打出一张闪=一次独立触发事实,两次都归曹操(视为曹操打出)
    expect(dodgeFacts.filter((s) => s === 'p1')).toHaveLength(2);
  });

  it('R2 万箭窗护驾同构:万箭指定全场,曹操护驾代出闪免伤,他目照吃', async () => {
    const game = makeHujiaGame();
    const dodge = makeCard('wd2', '闪', 'dodge', 'heart', 4);
    const p1 = game.getPlayer('p1')!;
    const p5 = game.getPlayer('p5')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [];
    p5.hand = [dodge];
    p2.hand = [makeCard('arrowrain', '万箭齐发', 'trick', 'spade', 1)];
    // 万箭全场问闪:他目(p3/p4)手牌显式清空——初始手牌随机含闪时 Auto fallback
    // 会替其出闪翻红 p3 断言(绿相首跑实锤的装配 flaky,红相期被「真红」掩盖)
    game.getPlayer('p3')!.hand = [];
    game.getPlayer('p4')!.hand = [];
    const p1HpBefore = p1.hp;
    const p2HpBefore = p2.hp;
    const p3HpBefore = game.getPlayer('p3')!.hp;

    const recorded = makeScriptedProvider(hujiaScript(dodge));
    game.setResponseProvider(recorded.provider as never);

    const result = await game.useCard('p2', 'arrowrain', []);
    expect(result.success).toBe(true);

    expect(p1.hp).toBe(p1HpBefore); // 护驾代出闪=免伤
    expect(p5.hand).toHaveLength(0); // 代出者真牌离手
    expect(p2.hp).toBe(p2HpBefore); // source 除外
    expect(game.getPlayer('p3')!.hp).toBe(p3HpBefore - 1); // 他目无闪照吃
    const fanout = recorded.prompts.find(
      (r) => r.prompt.type === 'respondCard' && r.prompt.title === '护驾' && r.player.id === 'p5',
    );
    expect(fanout).toBeDefined();
  });
});

describe('F046 批2 AI 保守分流扩表(红相=provider 单元直测资敌面)', () => {
  it('R5 AI 代出开闸钉(批3 翻新):三 provider 对 title 护驾窗手有闪→出首张(帮己方主公)', async () => {
    const game = makeHujiaGame();
    const p5 = game.getPlayer('p5')!;
    p5.hand = [makeCard('wd5', '闪', 'dodge', 'heart', 5)];
    const hujiaPrompt: GamePrompt = {
      type: 'respondCard',
      title: '护驾',
      message: '曹操 发动【护驾】，魏关羽 是否打出一张【闪】？',
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    // 批3(OQ-C 开闸)翻新:批2 基线=一律 none(F034 资敌面守护)——代出窗只发
    // faction 匹配候选(runFactionPlayFanout 过滤),AI 收窗=帮 holder,资敌面消解,
    // 开闸=「有首张匹配即出」(与批3 A2/A5a 同语义双守护;手无匹配仍 none 见 G1)
    const aiResp = await new AIResponseProvider().askForResponse(hujiaPrompt, p5, game);
    expect(aiResp.type).toBe('dodge');
    expect(aiResp.card?.id).toBe('wd5');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(hujiaPrompt, p5, game);
    expect(offlineResp.type).toBe('dodge');
    expect(offlineResp.card?.id).toBe('wd5');
    // review 批2 突变②补钉:Auto 分支直测(f036/f039/f032 三 provider 全直测惯例)
    const autoResp = await new AutoResponseProvider().askForResponse(hujiaPrompt, p5, game);
    expect(autoResp.type).toBe('dodge');
    expect(autoResp.card?.id).toBe('wd5');
    expect(p5.hand).toHaveLength(1); // 直测零副作用:闪留手
  });

  it('R7 激将代出开闸钉(批3 翻新):三 provider 对 title 激将窗手有杀→出首张', async () => {
    // 批2 突变②直测补钉的批3 翻新:断言从「拒绝基线」翻为「开闸语义」——
    // 守护对象不变(三 provider 分流分支),守护语义随 OQ-C 兑现更新
    const game = makeHujiaGame();
    const p2 = game.getPlayer('p2')!; // 刘备(代出候选语境载体,直测不读 faction)
    p2.hand = [makeCard('sd7', '杀', 'basic', 'spade', 7)];
    const jijiangPrompt: GamePrompt = {
      type: 'respondCard',
      title: '激将',
      message: '刘备 发动【激将】，蜀关羽 是否打出一张【杀】？',
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    const aiResp = await new AIResponseProvider().askForResponse(jijiangPrompt, p2, game);
    expect(aiResp.type).toBe('slash');
    expect(aiResp.card?.id).toBe('sd7');
    const offlineResp = await new OfflineAIProvider(game).askForResponse(jijiangPrompt, p2, game);
    expect(offlineResp.type).toBe('slash');
    expect(offlineResp.card?.id).toBe('sd7');
    const autoResp = await new AutoResponseProvider().askForResponse(jijiangPrompt, p2, game);
    expect(autoResp.type).toBe('slash');
    expect(autoResp.card?.id).toBe('sd7');
    expect(p2.hand).toHaveLength(1); // 直测零副作用:杀留手
  });
});

describe('F046 批2 绿钉(实现前后不得翻红):token 失配门+身份门回归', () => {
  it('R4 token 失配门:刘备被问闪,蜀活体带闪在堂→激将零窗,刘备照吃伤', async () => {
    // 对照装配:p1=刘备(主公,蜀=激将持有者),p2=关羽(蜀候选),p5=张角(邻座攻击者)
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p5', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = []; // 无闪
    p2.hand = [makeCard('gd4', '闪', 'dodge', 'heart', 6)]; // 蜀候选有闪,但激将代出的是杀不是闪
    game.getPlayer('p5')!.hand = [makeCard('atkslash4', '杀', 'basic')];
    const p1HpBefore = p1.hp;

    const recorded = makeScriptedProvider(() => undefined);
    game.setResponseProvider(recorded.provider as never);

    await game.useCard('p5', 'atkslash4', ['p1']);

    // token 失配:闪窗只认 cardName:'闪' 技——激将(杀)不激活,零窗,刘备照吃伤
    expect(p1.hp).toBe(p1HpBefore - 1);
    expect(p2.hand).toHaveLength(1); // 蜀活体闪留手
    expect(
      recorded.prompts.filter(
        (r) => r.prompt.type === 'respondCard' && (r.prompt.title === '激将' || r.prompt.title === '护驾'),
      ),
    ).toHaveLength(0);
    // 护门钉咬合力(review 批2 突变①修法):失配=连**发动窗**都不出现——
    // 「错误激活但被拒」与「未激活」在可观测层不同形(R4 原断言只滤 respondCard,
    // 砍 token 门后伪发动窗被 Auto 保守拒绝,两态同形零报警);本断言突变下必红
    expect(
      recorded.prompts.filter((r) => r.prompt.type === 'optionalConfirm' && r.player.id === 'p1'),
    ).toHaveLength(0);
  });

  it('R6 身份门回归:非主公曹操被问闪→零护驾窗(F042 谓词,批2 零改动)', async () => {
    // p1=刘备主公(攻击者,邻座),p2=曹操(魏但非主公=受害者)
    const players: PlayerConfig[] = [
      { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.start();
    game.getPhaseMachine().jumpTo('play');
    const p2 = game.getPlayer('p2')!;
    p2.hand = []; // 非主公曹操无闪被问
    game.getPlayer('p1')!.hand = [makeCard('atkslash6', '杀', 'basic')];
    const p2HpBefore = p2.hp;

    const recorded = makeScriptedProvider(() => undefined);
    game.setResponseProvider(recorded.provider as never);

    await game.useCard('p1', 'atkslash6', ['p2']);

    expect(p2.hp).toBe(p2HpBefore - 1); // 零护驾窗=照吃伤
    expect(recorded.prompts.filter((r) => r.prompt.title === '护驾')).toHaveLength(0);
  });
});
