// F046 批1:激将势力代出交互链——广播桩重写为 Game 级扇出窗链
// spec: docs/features/F046-jijiang-hujia-faction-play.md(v2 落定 + 批1 红相前置实勘注记 2026-10-10)
//
// 红相预期(实现前):真红5 = AC-1 决斗链 / AC-2 南蛮+借刀 / AC-3 声明拦截 / AC-6 拆除钉 /
//   AC-8① 无杀手动入口 → 全红;
// 绿钉(放行侧防回归,实现后不得翻红):AC-5 身份门/触发界零窗 + AC-8②④ 引擎侧 fail-closed。
// 红先绿后纪律:每真红钉先红后绿;AC-4(全员未出回退)/AC-8③(零双窗)随绿相落。
//
// 编排形状(spec 实勘注记):窗链走 Game 级(tryFactionPlayForResponse/activateFactionPlayManual),
// 不进 SkillResolver effect;代出窗=respondCard+title:'激将'(F027 结构化分流先例);
// AI 保守分支=批1 代出窗一律拒绝(OQ-C 批3)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { AutoResponseProvider } from '../src/effects/ResponseManager.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1, extra?: Partial<Card>): Card {
  return { id, name, suit, number, type, ...extra };
}

/** identity-5 确定性:p1=刘备(主公,蜀),p2=关羽(蜀活体=代出候选),p3=孙权,p4=张角,p5=华佗 */
function makeFactionGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  // F050 密闭化(修复 flaky):清全场手牌——game.start() 随机发牌可能给某家带入
  // 无懈可击,F050 target-set 开闸后 multiTarget 类(南蛮)会被持牌 AI 反制整卡
  // cancelled,代出链路不发生 → 测试偶发红(F049 红相同款坑防;用例手牌全部
  // 显式布景,密闭化零布景破坏)。
  for (const p of game.getAlivePlayers()) p.hand = [];
  return game;
}

const cardUsedEvent = (source: string, cardName: string) => ({
  type: 'cardUsed' as const,
  data: { source, cardName },
  timestamp: Date.now(),
  cancelled: false,
});

interface RecordedPrompt {
  prompt: GamePrompt;
  player: Player;
}

type ScriptFn = (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined;

/** 录制+脚本双通道 provider:脚本命中走脚本,否则回落 Auto(既有内置 AI 保守语义)。
 * prompts 全量录制供零窗/窗界断言(AC-5/AC-8①)。 */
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

/** 激将标准脚本:刘备发动(optionalConfirm→skillId)+关羽代出(title '激将'→打出手牌) */
function jijiangScript(slashCard: Card): ScriptFn {
  return (prompt, player) => {
    if (prompt.type === 'optionalConfirm' && player.id === 'p1') {
      return { type: 'none', skillId: 'jijiang' }; // 发动(F036 窗契约:skillId 恰为该技)
    }
    if (prompt.type === 'respondCard' && prompt.title === '激将' && player.id === 'p2') {
      return { type: 'slash', card: slashCard }; // 蜀活体代出
    }
    return undefined;
  };
}

const confirmDeclineScript: ScriptFn = (prompt, player) => {
  if (prompt.type === 'optionalConfirm' && player.id === 'p1') {
    return { type: 'none' }; // 不发动(无 skillId=放弃,F036 契约)
  }
  return undefined;
};

const getSlashUsed = (game: Game, playerId: string) =>
  (game.getExtraState(`slashUsedThisTurn_${playerId}`) as number) || 0;

// ---------------------------------------------------------------------------
// AC-1:决斗响应面——身份局刘备主公被决斗问杀→发动窗→蜀活体代出→决斗续转
// ---------------------------------------------------------------------------

describe('F046 批1 AC-1:决斗响应面窗链', () => {
  let game: Game;
  let gySlash: Card;
  let hooked: Array<Record<string, unknown>>;

  beforeEach(() => {
    game = makeFactionGame();
    gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    // F049 密闭化:桩 fallback=Auto,决策核上线后 p3/p4/p5 随机手牌含无懈会在决斗窗
    // 触发 AI 无懈(新行为)→ 决斗被抵消窗链断流——judge-nullify 红6 同款坑防
    // (输入面适配,断言语义不改写)
    for (const p of game.getAlivePlayers()) p.hand = [];
    game.getPlayer('p2')!.hand = [gySlash];
    game.getPlayer('p1')!.hand = []; // 刘备无杀——窗链必须覆盖(招牌场景)
    hooked = [];
    game.getEventBus().on('skillTriggered', (e) => hooked.push(e.data as Record<string, unknown>));
  });

  it('决斗问杀→发动→蜀活体代出→视为刘备打出,代出者手牌-1,续转决斗胜负', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const duel = makeCard('duel_1', '决斗', 'trick', 'spade', 1);
    p2.hand = [gySlash, duel];
    const p2HpBefore = p2.hp;

    const result = await game.useCard('p2', duel.id, ['p1']);
    expect(result.success).toBe(true);

    // 决斗续转:p1 应答成功(代出)→ p2 无杀认输 → p2 吃 1 伤(来源=刘备)
    expect(p2.hp).toBe(p2HpBefore - 1);
    // 代出者手牌-1(真牌离手),刘备手牌零变化(无杀可出)
    expect(p2.hand).toHaveLength(0);
    expect(p1.hand).toHaveLength(0);
    // skillTriggered holder/actor 双轴(F043 giveCard 先例)
    const st = hooked.find((e) => e.skillId === 'jijiang');
    expect(st).toBeDefined();
    expect(st!.player).toBe('p1'); // holder=刘备
    expect(st!.actor).toBe('p2'); // actor=代出者关羽
    // 窗链形状:发动窗(optionalConfirm)+代出窗(title:'激将')各出现
    expect(scripted.prompts.some((r) => r.prompt.type === 'optionalConfirm')).toBe(true);
    const fanout = scripted.prompts.find((r) => r.prompt.title === '激将');
    expect(fanout).toBeDefined();
    expect(fanout!.player.id).toBe('p2'); // 蜀活体被问(按行动顺序首家)
  });

  it('非蜀活体不被问(候选资格轴):代出窗只发蜀势力角色', async () => {
    const p2 = game.getPlayer('p2')!;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const duel = makeCard('duel_2', '决斗', 'trick', 'spade', 1);
    p2.hand = [gySlash, duel];
    await game.useCard('p2', duel.id, ['p1']);

    const fanoutPlayers = scripted.prompts
      .filter((r) => r.prompt.title === '激将')
      .map((r) => r.player.id);
    expect(fanoutPlayers).toEqual(['p2']); // 唯一蜀活体;孙权/张角/华佗零窗
  });
});

// ---------------------------------------------------------------------------
// AC-2:南蛮(打出轴)+借刀(使用轴)同构各一钉
// ---------------------------------------------------------------------------

describe('F046 批1 AC-2:南蛮入侵(打出轴)', () => {
  it('南蛮问杀→发动→蜀活体代出→刘备不吃伤;代出者自身南蛮窗照常(代出≠自身应答)', async () => {
    const game = makeFactionGame();
    const gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [];
    p2.hand = [gySlash];
    const p2HpBefore = p2.hp;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const nanman = makeCard('nm_1', '南蛮入侵', 'trick', 'spade', 7);
    game.getPlayer('p3')!.hand = [nanman];
    await game.useCard('p3', nanman.id, []);

    // 刘备经激将应答:不吃伤
    expect(p1.hp).toBe(p1.maxHp);
    // 关羽代出消耗杀;随后自身南蛮窗无牌可出→吃伤(官方:代出与自身应答两独立时点)
    expect(p2.hand).toHaveLength(0);
    expect(p2.hp).toBe(p2HpBefore - 1);
  });
});

describe('F046 批1 AC-2:借刀杀人(使用轴)', () => {
  it('借刀问杀→发动→蜀活体代出→视为刘备使用杀打借刀指定目标,武器不被收走', async () => {
    const game = makeFactionGame();
    const gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    const weapon = makeCard('w_qinggang', '青釭剑', 'equip', 'spade', 6, { subType: 'weapon', range: 2 });
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p1.hand = [];
    p1.equipment.weapon = weapon;
    p2.hand = [gySlash];
    p5.hand = []; // 无闪,虚拟杀直落
    const p5HpBefore = p5.hp;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const jiedao = makeCard('jd_1', '借刀杀人', 'trick', 'club', 12);
    game.getPlayer('p3')!.hand = [jiedao];
    await game.useCard('p3', jiedao.id, ['p1', 'p5']);

    // 虚拟杀按借刀指定目标结算:华佗吃 1 伤,来源=刘备
    expect(p5.hp).toBe(p5HpBefore - 1);
    // 武器不被收走(出杀成功轴)
    expect(p1.equipment.weapon?.id).toBe('w_qinggang');
    // 代出者手牌-1
    expect(p2.hand).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// AC-3:出牌阶段主动面(有杀)——useCard 声明拦截,两路汇一窗
// ---------------------------------------------------------------------------

describe('F046 批1 AC-3:主动面声明拦截', () => {
  let game: Game;
  let lbSlash: Card;
  let gySlash: Card;
  let hooked: Array<Record<string, unknown>>;

  beforeEach(() => {
    game = makeFactionGame();
    lbSlash = makeCard('lb_slash', '杀', 'basic', 'heart', 5);
    gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    game.getPlayer('p1')!.hand = [lbSlash];
    game.getPlayer('p2')!.hand = [gySlash];
    game.getPlayer('p5')!.hand = [];
    hooked = [];
    game.getEventBus().on('skillTriggered', (e) => hooked.push(e.data as Record<string, unknown>));
    game.getPhaseMachine().jumpTo('play');
  });

  it('声明用杀→发动窗→代出成功=虚拟杀按原选目标结算,刘备自身杀留手', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    const p5HpBefore = p5.hp;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);

    const result = await game.useCard('p1', lbSlash.id, ['p5']);
    expect(result.success).toBe(true);

    // 拦截即替代:刘备自己的杀不入弃流,代出者真牌离手
    expect(p1.hand.map((c) => c.id)).toEqual(['lb_slash']);
    expect(p2.hand).toHaveLength(0);
    // 虚拟杀按其原选目标结算,来源=刘备,使用计数记刘备名下(视为使用)
    expect(p5.hp).toBe(p5HpBefore - 1);
    expect(getSlashUsed(game, 'p1')).toBe(1);
    // holder/actor 双轴
    const st = hooked.find((e) => e.skillId === 'jijiang');
    expect(st).toBeDefined();
    expect(st!.player).toBe('p1');
    expect(st!.actor).toBe('p2');
  });

  it('拒绝发动=原路径零变化(自己的杀正常结算,零代出窗)', async () => {
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    const p5HpBefore = p5.hp;
    const scripted = makeScriptedProvider(confirmDeclineScript);
    game.setResponseProvider(scripted.provider);

    const result = await game.useCard('p1', lbSlash.id, ['p5']);
    expect(result.success).toBe(true);

    expect(p1.hand).toHaveLength(0); // 自己的杀正常消耗
    expect(p2.hand).toHaveLength(1); // 关羽手牌零扰动
    expect(p5.hp).toBe(p5HpBefore - 1);
    expect(getSlashUsed(game, 'p1')).toBe(1);
    expect(scripted.prompts.some((r) => r.prompt.title === '激将')).toBe(false);
    expect(hooked.some((e) => e.skillId === 'jijiang')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-6:拆除钉——现状伪广播(cardUsed 自动链)翻红转绿
// ---------------------------------------------------------------------------

describe('F046 批1 AC-6:拆除钉', () => {
  it('AC-6a 任意角色使用杀→零「势力请求」广播(现状伪发拆除)', async () => {
    const game = makeFactionGame();
    const slash = makeCard('p2_slash', '杀', 'basic', 'spade', 7);
    const p2 = game.getPlayer('p2')!;
    p2.hand = [slash];
    game.getPlayer('p1')!.hand = [];
    const hooked: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => hooked.push(e.data as Record<string, unknown>));
    game.getPhaseMachine().jumpTo('play');

    await game.useCard('p2', slash.id, ['p1']);

    const broadcasts = hooked.filter((e) => e.skillName === '势力请求');
    expect(broadcasts).toHaveLength(0);
  });

  it('AC-6b trigger 装饰化:jijiang 不再挂 cardUsed 时机轴(载具换相,门语义由 f042 钉族守护)', () => {
    const game = makeFactionGame();
    const p1 = game.getPlayer('p1')!;
    expect(p1.identity).toBe('lord');
    const resolver = game.getSkillResolver();
    expect(resolver.canTrigger('jijiang', cardUsedEvent('p2', '杀'), p1.id, game)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-8①:无杀手动入口——play 相位 useSkill{jijiang,targetIds}→扇出窗链(发起即发动)
// ---------------------------------------------------------------------------

describe('F046 批1 AC-8①:无杀手动入口', () => {
  it('刘备无杀 play 相位手动发动→扇出窗链出现→虚拟杀落原选目标', async () => {
    const game = makeFactionGame();
    const gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p1.hand = []; // 无杀——招牌场景
    p2.hand = [gySlash];
    p5.hand = [];
    const p5HpBefore = p5.hp;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const played = await game.activateFactionPlayManual('p1', 'jijiang', ['p5']);
    expect(played).toBe(true);

    // 发起即发动:零 confirm 窗(v2 定案7),扇出窗直达蜀活体
    expect(scripted.prompts.some((r) => r.prompt.type === 'optionalConfirm')).toBe(false);
    expect(scripted.prompts.some((r) => r.prompt.title === '激将')).toBe(true);
    // 虚拟杀按声明目标结算,使用计数记刘备名下
    expect(p5.hp).toBe(p5HpBefore - 1);
    expect(getSlashUsed(game, 'p1')).toBe(1);
    expect(p2.hand).toHaveLength(0);
  });

  it('fail-closed:非 manual 轴技(zhu 无 actor 的救援)手动入口恒拒(AC-8② 引擎面)', async () => {
    const game = makeFactionGame();
    const played = await (game as unknown as {
      activateFactionPlayManual?: (h: string, s: string, t: string[]) => Promise<boolean>;
    }).activateFactionPlayManual?.('p1', 'jiuyuan', ['p2']);
    expect(played).toBe(false);
  });

  it('fail-closed:非 play 相位手动入口拒(AC-8④ 相位轴)', async () => {
    const game = makeFactionGame();
    game.getPhaseMachine().jumpTo('draw');
    const played = await (game as unknown as {
      activateFactionPlayManual?: (h: string, s: string, t: string[]) => Promise<boolean>;
    }).activateFactionPlayManual?.('p1', 'jijiang', ['p5']);
    expect(played).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-5(绿钉):身份门/触发界零窗——放行侧防回归,实现后不得翻红
// ---------------------------------------------------------------------------

describe('F046 批1 AC-5:身份门与触发界零窗', () => {
  it('非主公刘备(loyalist)决斗问杀→零发动窗零代出窗(身份门面,f042 谓词同源)', async () => {
    const game = makeFactionGame();
    const p1 = game.getPlayer('p1')!;
    p1.identity = 'loyalist'; // 门禁目标面(seat0 确定性主公位覆写)
    const gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    game.getPlayer('p2')!.hand = [gySlash];
    p1.hand = [];
    const scripted = makeScriptedProvider(jijiangScript(gySlash)); // 若误发窗,脚本会应答=翻红
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const duel = makeCard('duel_3', '决斗', 'trick', 'spade', 1);
    game.getPlayer('p2')!.hand = [gySlash, duel];
    await game.useCard('p2', duel.id, ['p1']);

    expect(scripted.prompts.some((r) => r.prompt.type === 'optionalConfirm')).toBe(false);
    expect(scripted.prompts.some((r) => r.prompt.title === '激将')).toBe(false);
  });

  it('无 zhu 技玩家被问杀→零窗(触发有界面:决斗问孙权无任何激将交互)', async () => {
    const game = makeFactionGame();
    const p3 = game.getPlayer('p3')!;
    p3.hand = [];
    const scripted = makeScriptedProvider(() => undefined);
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const duel = makeCard('duel_4', '决斗', 'trick', 'spade', 1);
    game.getPlayer('p2')!.hand = [duel];
    await game.useCard('p2', duel.id, ['p3']);

    expect(scripted.prompts.some((r) => r.prompt.type === 'optionalConfirm')).toBe(false);
    expect(scripted.prompts.some((r) => r.prompt.title === '激将')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-4(绿相落):全员未出=未发动——回退轴三面(决斗受伤/手动入口零状态/AC-8③ 零双窗)
// ---------------------------------------------------------------------------

describe('F046 批1 AC-4:全员未出回退 + AC-8③ 零双窗', () => {
  it('决斗发动但蜀活体全员未出(物理无杀)→刘备回退自身窗→无杀按无杀受伤(官方未发动语义)', async () => {
    const game = makeFactionGame();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [];
    // 批3 翻新(AI 轴 OQ-C 开闸):「全员未出」构造从「AI 拒绝」改「候选物理无杀」
    // ——批3 后 AI 候选手有杀即代出(帮己方),未出仅来自无牌;AC-4 回退轴语义不变
    p2.hand = [makeCard('gy_dodge', '闪', 'dodge', 'heart', 8)]; // 非杀哨兵:留手=零扰动可见
    const p1HpBefore = p1.hp;
    const hooked: Array<Record<string, unknown>> = [];
    game.getEventBus().on('skillTriggered', (e) => hooked.push(e.data as Record<string, unknown>));
    // 发动窗=发动;代出窗走 Auto fallback:候选无杀=none(全员未出)
    const scripted = makeScriptedProvider((prompt, player) => {
      if (prompt.type === 'optionalConfirm' && player.id === 'p1') {
        return { type: 'none', skillId: 'jijiang' };
      }
      return undefined;
    });
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const duel = makeCard('duel_5', '决斗', 'trick', 'spade', 1);
    p2.hand = [makeCard('gy_dodge', '闪', 'dodge', 'heart', 8), duel];
    await game.useCard('p2', duel.id, ['p1']);

    // 全员未出=未发动:零 skillTriggered,关羽手牌零扰动(决斗牌留手),刘备按无杀吃决斗伤
    expect(hooked.some((e) => e.skillId === 'jijiang')).toBe(false);
    expect(p2.hand).toHaveLength(1);
    expect(p1.hp).toBe(p1HpBefore - 1);
  });

  it('手动入口全员未出(候选物理无杀)→false 零状态变化(代出者手牌/目标血量/使用计数全不动)', async () => {
    const game = makeFactionGame();
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p1.hand = [];
    p2.hand = [makeCard('gy_dodge2', '闪', 'dodge', 'heart', 9)]; // 批3 翻新:物理无杀=全员未出(闪留手=零扰动可见)
    const p5HpBefore = p5.hp;
    const scripted = makeScriptedProvider(() => undefined); // 代出窗 Auto fallback=无杀拒
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    const played = await game.activateFactionPlayManual('p1', 'jijiang', ['p5']);
    expect(played).toBe(false);
    expect(p2.hand).toHaveLength(1);
    expect(p5.hp).toBe(p5HpBefore);
    expect(getSlashUsed(game, 'p1')).toBe(0);
    // 发起即发动:零 confirm 窗;扇出窗问过(有界拒绝)
    expect(scripted.prompts.some((r) => r.prompt.type === 'optionalConfirm')).toBe(false);
    expect(scripted.prompts.some((r) => r.prompt.title === '激将')).toBe(true);
  });

  it('AC-8③ 零双窗:拦截代出成功后同相位手动入口被限一次门拒(结构互斥+计数守护)', async () => {
    const game = makeFactionGame();
    const lbSlash = makeCard('lb_slash', '杀', 'basic', 'heart', 5);
    const gySlash = makeCard('gy_slash', '杀', 'basic', 'spade', 7);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p5 = game.getPlayer('p5')!;
    p1.hand = [lbSlash];
    p2.hand = [gySlash];
    p5.hand = [];
    const p5HpAfterFirst = p5.hp;
    const scripted = makeScriptedProvider(jijiangScript(gySlash));
    game.setResponseProvider(scripted.provider);
    game.getPhaseMachine().jumpTo('play');

    // 第一路:声明拦截代出成功(虚拟杀落 p5)
    await game.useCard('p1', lbSlash.id, ['p5']);
    expect(p5.hp).toBe(p5HpAfterFirst - 1);
    expect(getSlashUsed(game, 'p1')).toBe(1);
    const fanoutCount = scripted.prompts.filter((r) => r.prompt.title === '激将').length;

    // 第二路(同一次声明的手动入口不可达):限一次门(slashUsed=1)fail-closed
    const playedAgain = await game.activateFactionPlayManual('p1', 'jijiang', ['p5']);
    expect(playedAgain).toBe(false);
    // 零第二窗链:扇出窗数不增(同一次声明单窗链,定案8)
    expect(scripted.prompts.filter((r) => r.prompt.title === '激将')).toHaveLength(fanoutCount);
  });
});
