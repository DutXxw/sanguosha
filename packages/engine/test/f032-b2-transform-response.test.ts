// F032 批2:响应窗转化技全栈能力(asName 显式转化通道+transformOptions 下行)
// spec: docs/features/F032-card-highlight.md(已放行 ae02a35,两补正 d1b47d6;
//       OQ 四裁:新字段/保守 v1/并列渲染/急救并批)
// 旧码红因:takeResponseCard 轴2 按真名校验(Game.ts:664)——拿杀应闪=undefined=按放弃;
// 无转化授权推导;响应窗 prompt 无 transformOptions;龙胆 DSL 单向(仅闪当杀)。
// claim:C1 龙胆双轴/C2 武圣红牌+急救红牌(仅使用轴)/C3 转化源技能特定禁泛化/
//        C4 拼点真牌语义/C5 虚拟牌 subType 置空+suit 继承。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game, AutoResponseProvider } from '../src/index.js';
import { AIResponseProvider } from '../src/ai/AIResponseProvider.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType };
}

interface RecordedPrompt {
  playerId: string;
  title?: string;
  types?: string[];
  transformOptions?: unknown;
}

/** 录制型桩 provider:按名册应答(支持 asName 转化应答),prompt 全量录制 */
function makeRecordingProvider(responders: Record<string, { card: Card; asName?: string } | 'none'>) {
  const prompts: RecordedPrompt[] = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      prompts.push({
        playerId: player.id,
        title: prompt.title,
        types: prompt.cardFilter?.types,
        transformOptions: prompt.transformOptions,
      });
      if (prompt.title === '拼点') {
        const best = player.hand[0];
        if (best) return { playerId: player.id, type: 'respondCard' as const, card: best };
      }
      const spec = responders[player.id];
      if (spec && spec !== 'none') {
        const responseType = prompt.cardFilter?.types?.includes('dodge')
          ? ('dodge' as const)
          : prompt.cardFilter?.types?.includes('slash')
            ? ('slash' as const)
            : ('peach' as const);
        if (player.hand.some((c) => c.id === spec.card.id)) {
          return {
            playerId: player.id,
            type: responseType,
            card: spec.card,
            ...(spec.asName ? { asName: spec.asName } : {}),
          };
        }
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { provider, prompts };
}

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

/** 除指定玩家外清空其余人手牌(防随机起手牌干扰应答链) */
function clearHandsExcept(game: Game, keepIds: string[]): void {
  for (const p of game.getAlivePlayers()) {
    if (!keepIds.includes(p.id)) p.hand = [];
  }
}

describe('F032 批2:AC-1 转化响应合法性(引擎单点权威,fail-closed)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('红:赵云手牌仅杀,闪窗应答 {cardId, asName:闪} → 有效(虚拟闪返回+杀离手入堆)——旧码轴2真名不符返回 undefined', async () => {
    const slash = makeCard('s1', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p1')!.hand = [slash];

    const consumed = await game.takeResponseCard('p1', 's1', { types: ['dodge'] }, '闪');

    expect(consumed).toBeDefined(); // 旧码 undefined(红因:响应被拒=按放弃)
    expect(consumed!.name).toBe('闪'); // 按闪结算(C5 虚拟牌)
    expect(game.getPlayer('p1')!.hand).toHaveLength(0); // 素材离手
    expect(discardHas(game, 's1')).toBe(true); // 入弃牌堆
  });

  it('钉(负面 baseline 绿):无转化技玩家伪造 asName → fail-closed 无效(C3 禁泛化;实现若开全局白名单此条红)', async () => {
    const slash = makeCard('s2', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p2')!.hand = [slash];

    const consumed = await game.takeResponseCard('p2', 's2', { types: ['dodge'] }, '闪');

    expect(consumed).toBeUndefined();
    expect(game.getPlayer('p2')!.hand).toHaveLength(1); // 真牌不误耗
  });

  it('钉(负面 baseline 绿):赵云伪造无授权轴 asName:桃 → 无效(龙胆无当桃轴)', async () => {
    const slash = makeCard('s3', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p1')!.hand = [slash];

    const consumed = await game.takeResponseCard('p1', 's3', { types: ['peach'] }, '桃');

    expect(consumed).toBeUndefined();
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });

  it('回归钉:真名牌应答走原路(asName 缺省)——真闪消耗返回真闪,零扰动', async () => {
    const dodge = makeCard('d1', '闪', 'basic', undefined, 'heart', 2);
    game.getPlayer('p1')!.hand = [dodge];

    const consumed = await game.takeResponseCard('p1', 'd1', { types: ['dodge'] });

    expect(consumed).toBeDefined();
    expect(consumed!.name).toBe('闪');
    expect(discardHas(game, 'd1')).toBe(true);
  });
});

describe('F032 批2:AC-2 颜色轴(武圣 cost.filter color=red,C3 逐技能授权)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p5', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('红:关羽红闪当杀(决斗窗)→ 有效——旧码轴2真名不符 undefined', async () => {
    const redDodge = makeCard('rd1', '闪', 'basic', undefined, 'heart', 3);
    game.getPlayer('p1')!.hand = [redDodge];

    const consumed = await game.takeResponseCard('p1', 'rd1', { types: ['slash'] }, '杀');

    expect(consumed).toBeDefined();
    expect(consumed!.name).toBe('杀');
  });

  it('钉(负面,bug 藏处):关羽黑牌当杀 → 拒(cost.filter color=red 不满足;旧码绿 baseline,实现漏颜色轴此条红)', async () => {
    const blackDodge = makeCard('bd1', '闪', 'basic', undefined, 'spade', 3);
    game.getPlayer('p1')!.hand = [blackDodge];

    const consumed = await game.takeResponseCard('p1', 'bd1', { types: ['slash'] }, '杀');

    expect(consumed).toBeUndefined();
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });
});

describe('F032 批2:AC-3 打出轴+克己记账单点(F021 打出一张杀含转化牌)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '华佗', heroId: 'huatuo', faction: 'qun' },
      { id: 'p5', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('红:转化打出杀 → slashPlayedThisTurn_p1 计 +1(旧码:响应被拒且计数 0,双红)', async () => {
    const redDodge = makeCard('rd2', '闪', 'basic', undefined, 'diamond', 3);
    game.getPlayer('p1')!.hand = [redDodge];

    const consumed = await game.takeResponseCard('p1', 'rd2', { types: ['slash'] }, '杀');

    expect(consumed).toBeDefined();
    expect(game.getExtraState('slashPlayedThisTurn_p1')).toBe(1); // 漏转化记账即红
  });

  it('钉:记账单点不双记——转化一次恰 +1;真名路径与转化路径同单点', async () => {
    const redDodge = makeCard('rd3', '闪', 'basic', undefined, 'heart', 3);
    game.getPlayer('p1')!.hand = [redDodge];

    await game.takeResponseCard('p1', 'rd3', { types: ['slash'] }, '杀');
    expect(game.getExtraState('slashPlayedThisTurn_p1')).toBe(1); // 不双记

    const realSlash = makeCard('rs1', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p1')!.hand = [realSlash];
    await game.takeResponseCard('p1', 'rs1', { types: ['slash'] });
    expect(game.getExtraState('slashPlayedThisTurn_p1')).toBe(2); // 真名同单点累计
  });

  it('钉:闪窗转化不触发杀记账(dodge 窗无 slash 轴)', async () => {
    const slash = makeCard('s4', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p1')!.hand = [slash];

    await game.takeResponseCard('p1', 's4', { types: ['dodge'] }, '闪');

    expect(game.getExtraState('slashPlayedThisTurn_p1')).toBeUndefined();
  });
});

describe('F032 批2:AC-4 虚拟牌语义(C5:subType 置空+suit/number 继承素材)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p1']);
  });

  it('红:火杀当闪 → 虚拟牌 subType 置空+suit/number 继承(官方:元素不随素材转移)', async () => {
    const fireSlash = makeCard('fs1', '杀', 'basic', 'fire', 'heart', 7);
    game.getPlayer('p1')!.hand = [fireSlash];

    const consumed = await game.takeResponseCard('p1', 'fs1', { types: ['dodge'] }, '闪');

    expect(consumed).toBeDefined();
    expect(consumed!.name).toBe('闪');
    expect(consumed!.subType).toBeUndefined(); // 漏置空即红(火闪不存在)
    expect(consumed!.suit).toBe('heart'); // 继承素材
    expect(consumed!.number).toBe(7);
  });
});

describe('F032 批2:AC-5 窗型分诊(transformOptions 推导:filter 驱动非窗型白名单)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
  });

  it('红:闪窗对赵云注入 transformOptions=[{longdan,闪}]——旧码无推导方法', () => {
    const options = game.deriveTransformOptions('p1', { types: ['dodge'] });
    expect(options).toEqual([
      { skillId: 'longdan', skillName: '龙胆', asName: '闪', materialNames: ['杀'] },
    ]);
  });

  it('红:决斗/南蛮打出窗对赵云注入 [{longdan,杀}]', () => {
    const options = game.deriveTransformOptions('p1', { types: ['slash'] });
    expect(options).toEqual([{ skillId: 'longdan', skillName: '龙胆', asName: '杀', materialNames: ['闪'] }]);
  });

  it('红:决斗窗对关羽注入 [{wusheng,杀,color:red,zones}]', () => {
    const options = game.deriveTransformOptions('p3', { types: ['slash'] });
    // 批2a:materialNames 下行不改单轴技形状(逆集空=不挂字段)
    // F056:zones 随轴下发(cost.zones 含 equip 才挂,官方 FAQ 装备区红牌可武圣)
    expect(options).toEqual([{ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red', zones: ['hand', 'equip'] }]);
  });

  it('钉(C4 红线):拼点窗(无 cardFilter)恒空——拼点真牌语义,持龙胆也不注入', () => {
    expect(game.deriveTransformOptions('p1', undefined)).toEqual([]);
  });

  it("钉(R2):['all'] 通配窗(鬼才替换/火攻弃牌)不注入——非具名请求窗", () => {
    expect(game.deriveTransformOptions('p1', { types: ['all'] })).toEqual([]);
  });

  it('钉(R2):无懈窗天然空集——无标准转化技目标为无懈(filter 驱动非白名单的未来兼容)', () => {
    expect(game.deriveTransformOptions('p1', { types: ['nullify'] })).toEqual([]);
  });

  it('钉(零污染):无转化技玩家恒空集', () => {
    expect(game.deriveTransformOptions('p2', { types: ['dodge'] })).toEqual([]);
  });

  it('钉(filter 驱动):关羽闪窗不注入(当杀轴与闪窗不匹配)', () => {
    expect(game.deriveTransformOptions('p3', { types: ['dodge'] })).toEqual([]);
  });

  it('红(集成):杀响应窗 prompt 携带 transformOptions 下行——旧码 prompt 无此字段', async () => {
    // 攻击者 p2(曹操,无转化技)→ 防御者 p1(赵云,持龙胆):防御者窗才注入
    clearHandsExcept(game, ['p1']);
    const slash = makeCard('atk1', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p2')!.hand = [slash];
    const dodge = makeCard('df1', '闪', 'basic', undefined, 'heart', 2);
    game.getPlayer('p1')!.hand = [dodge];
    const { provider, prompts } = makeRecordingProvider({ p1: { card: dodge } });
    game.setResponseProvider(provider);

    await game.useCard('p2', 'atk1', ['p1']);

    const dodgeAsk = prompts.find((p) => p.playerId === 'p1' && p.types?.includes('dodge'));
    expect(dodgeAsk).toBeDefined();
    expect(dodgeAsk!.transformOptions).toEqual([
      { skillId: 'longdan', skillName: '龙胆', asName: '闪', materialNames: ['杀'] },
    ]); // 旧码 undefined(红因:client 无从渲染 affordance);批2a:+素材名轴
  });

  it('钉(集成,C4):拼点窗 prompt 恒无 transformOptions——真牌语义红线', async () => {
    clearHandsExcept(game, ['p1', 'p2']);
    game.getPlayer('p1')!.hand = [makeCard('pd1', '杀', 'basic', undefined, 'club', 9)];
    game.getPlayer('p2')!.hand = [makeCard('pd2', '闪', 'basic', undefined, 'heart', 3)];
    const { provider, prompts } = makeRecordingProvider({});
    game.setResponseProvider(provider);

    await game.pindian('p1', 'p2');

    const pindianAsks = prompts.filter((p) => p.title === '拼点');
    expect(pindianAsks.length).toBe(2); // 双方各一窗
    for (const ask of pindianAsks) {
      expect(ask.transformOptions).toBeUndefined(); // 持龙胆也不注入
    }
  });
});

describe('F032 批2:AC-6 急救濒死窗(并批 OQ4:asName 机制同源,验证位点 askForPeach)', () => {
  let game: Game;

  beforeEach(() => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '曹操', heroId: 'caocao', faction: 'wei' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
      { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
    ];
    game = new Game({ players, mode: 'identity-5' });
    game.start();
    clearHandsExcept(game, ['p5', 'p2']);
  });

  it('红:华佗(回合外)红牌当桃求桃 → 有效救人——旧码 peachLike 真名轴拒,孙权死亡', async () => {
    const redCard = makeCard('rc1', '闪', 'basic', undefined, 'diamond', 5);
    game.getPlayer('p5')!.hand = [redCard];
    const dying = game.getPlayer('p2')!;
    dying.hp = 1;
    const { provider } = makeRecordingProvider({ p5: { card: redCard, asName: '桃' } });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(dying.isDead).toBe(false); // 旧码红因:转化应答无效 → 死亡
    expect(dying.hp).toBe(1); // heal +1
    expect(game.getPlayer('p5')!.hand).toHaveLength(0); // 素材消耗
    expect(discardHas(game, 'rc1')).toBe(true);
  });

  it('钉(负面 baseline 绿):华佗黑牌当桃 → 拒(急救 cost color=red;实现漏颜色轴此条红)', async () => {
    const blackCard = makeCard('bc1', '闪', 'basic', undefined, 'spade', 5);
    game.getPlayer('p5')!.hand = [blackCard];
    const dying = game.getPlayer('p2')!;
    dying.hp = 1;
    const { provider } = makeRecordingProvider({ p5: { card: blackCard, asName: '桃' } });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p1', target: 'p2', amount: 1 });

    expect(dying.isDead).toBe(true); // 黑牌不授权 → 死亡流
    expect(game.getPlayer('p5')!.hand).toHaveLength(1); // 素材不误耗
  });

  it('钉(负面 baseline 绿):非急救玩家 asName:桃 → 拒(C3 逐技能授权)', async () => {
    const redCard = makeCard('rc2', '闪', 'basic', undefined, 'heart', 5);
    const caocao = game.getPlayer('p1')!;
    caocao.hand = [redCard];
    const dying = game.getPlayer('p2')!;
    dying.hp = 1;
    const { provider } = makeRecordingProvider({ p1: { card: redCard, asName: '桃' } });
    game.setResponseProvider(provider);

    await game.damage({ source: 'p3', target: 'p2', amount: 1 });

    expect(dying.isDead).toBe(true);
  });

  it('红:桃窗对华佗(回合外)推导注入 [{jijiu,桃,color:red}]——outOfTurn 轴放行他人回合', () => {
    // 主局:开局默认 p1(曹操)回合,华佗=回合外 → 授权成立
    clearHandsExcept(game, ['p5']);
    game.getPlayer('p5')!.hand = [makeCard('rc3', '闪', 'basic', undefined, 'heart', 5)];
    const options = game.deriveTransformOptions('p5', { types: ['peach'] });
    // F032 批4 演进:zones 轴随选项下发(cost.zones=['hand','equip'] 含 equip 才挂,
    // 装备素材选牌授权信息源)——批2 原形状无 zones
    expect(options).toEqual([
      { skillId: 'jijiu', skillName: '急救', asName: '桃', color: 'red', zones: ['hand', 'equip'] },
    ]);
  });

  it('钉(outOfTurn 负面轴):华佗自己回合内桃窗推导为空(官方「你的回合外」;实现漏轴此条红)', () => {
    // 独立局:华佗=首位=开局当前回合玩家 → outOfTurn 轴拦截自家回合转化
    const own = new Game({
      players: [
        { id: 'p1', name: '华佗', heroId: 'huatuo', faction: 'qun' },
        { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
        { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
        { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
        { id: 'p5', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      ],
      mode: 'identity-5',
    });
    own.start();
    expect(own.deriveTransformOptions('p1', { types: ['peach'] })).toEqual([]);
  });
});

describe('F032 批2:AC-7 provider 一致性(保守转化:真牌优先,无真牌才转化)', () => {
  const dodgePrompt = (transformOptions: unknown): GamePrompt => ({
    type: 'respondCard',
    message: 'test-dodge',
    cardFilter: { types: ['dodge'] },
    transformOptions: transformOptions as GamePrompt['transformOptions'],
    timeout: 30,
  });
  const playerWith = (hand: Card[]): Player =>
    ({ id: 'ai1', name: '赵云AI', hand }) as unknown as Player;

  const TRANSFORM = [{ skillId: 'longdan', skillName: '龙胆', asName: '闪' }];

  it('红:AutoResponseProvider 无真闪有杀 → 转化出闪 {card:杀, asName:闪}——旧码 type none', async () => {
    const provider = new AutoResponseProvider();
    const r = await provider.askForResponse(
      dodgePrompt(TRANSFORM),
      playerWith([makeCard('ai_s', '杀', 'basic', undefined, 'club', 5)]),
      {} as Game,
    );
    expect(r.type).toBe('dodge');
    expect(r.card?.name).toBe('杀');
    expect(r.asName).toBe('闪'); // 旧码字段不存在(红)
  });

  it('钉(保守策略 baseline 绿):有真闪优先真牌,不耗转化(asName 缺省)', async () => {
    const provider = new AutoResponseProvider();
    const dodge = makeCard('ai_d', '闪', 'basic', undefined, 'heart', 2);
    const r = await provider.askForResponse(
      dodgePrompt(TRANSFORM),
      playerWith([dodge, makeCard('ai_s2', '杀', 'basic', undefined, 'club', 5)]),
      {} as Game,
    );
    expect(r.type).toBe('dodge');
    expect(r.card?.id).toBe('ai_d');
    expect(r.asName).toBeUndefined();
  });

  it('红:OfflineAIProvider 无真闪有杀 → 转化出闪——旧码 type none', async () => {
    const game = new Game({
      players: [
        { id: 'a', name: '甲', heroId: 'caocao', faction: 'wei' },
        { id: 'b', name: '乙', heroId: 'sunquan', faction: 'wu' },
        { id: 'c', name: '丙', heroId: 'huatuo', faction: 'qun' },
        { id: 'd', name: '丁', heroId: 'zhaoyun', faction: 'shu' },
        { id: 'e', name: '戊', heroId: 'guanyu', faction: 'shu' },
      ],
      mode: 'identity-5',
    });
    game.start();
    const provider = new OfflineAIProvider(game);
    const r = await provider.askForResponse(
      dodgePrompt(TRANSFORM),
      playerWith([makeCard('oi_s', '杀', 'basic', undefined, 'club', 5)]),
      game,
    );
    expect(r.type).toBe('dodge');
    expect(r.asName).toBe('闪');
  });

  it('红:AIResponseProvider 无真闪有杀 → 转化出闪——旧码 type none', async () => {
    const provider = new AIResponseProvider();
    const r = await provider.askForResponse(
      dodgePrompt(TRANSFORM),
      playerWith([makeCard('ar_s', '杀', 'basic', undefined, 'club', 5)]),
      {} as Game,
    );
    expect(r.type).toBe('dodge');
    expect(r.asName).toBe('闪');
  });

  it('钉(三 provider 一致):无 transformOptions 的窗零转化(零污染)', async () => {
    const player = playerWith([makeCard('np_s', '杀', 'basic', undefined, 'club', 5)]);
    const bare: GamePrompt = {
      type: 'respondCard',
      message: 'test',
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    expect((await new AutoResponseProvider().askForResponse(bare, player, {} as Game)).type).toBe('none');
    expect((await new AIResponseProvider().askForResponse(bare, player, {} as Game)).type).toBe('none');
  });

  it('钉(颜色轴):AutoResponseProvider 转化只取满足 color 轴的素材(武圣 red 窗不耗黑牌)', async () => {
    const provider = new AutoResponseProvider();
    const blackCard = makeCard('blk_s', '闪', 'basic', undefined, 'spade', 5);
    const r = await provider.askForResponse(
      {
        type: 'respondCard',
        message: 'test-slash',
        cardFilter: { types: ['slash'] },
        transformOptions: [{ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red' }],
        timeout: 30,
      },
      playerWith([blackCard]),
      {} as Game,
    );
    expect(r.type).toBe('none'); // 黑牌不满足 red 轴 → 不转化
    expect(r.asName).toBeUndefined();
  });
});
