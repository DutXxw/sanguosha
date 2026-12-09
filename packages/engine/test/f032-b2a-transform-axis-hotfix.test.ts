// F032 批2a 热修(operator 000092 目验退回):素材名轴 + 声明通道 fail-close
// 根因(双源实锤):①声明式 playAs 通道(SkillResolver)素材池只滤颜色不滤名轴,
// candidates[0]=全手牌任意首张改名烧掉且无目标——operator「任意牌当杀+不选目标」;
// ②authorizeTransform 同病(只查目标轴+cost 颜色,不查素材逆名轴)——闪窗桃当闪。
// 修法:授权/推导/声明三处同源逆名轴 axes.filter(a=>a!==目标),声明通道仅
// 「桃+濒死」自足语义可自动结算,其余零烧牌 no-op。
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

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p4', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 除指定玩家外清空其余人手牌(防随机起手牌干扰应答链) */
function clearHandsExcept(game: Game, keepIds: string[]): void {
  for (const p of game.getAlivePlayers()) {
    if (!keepIds.includes(p.id)) p.hand = [];
  }
}

function discardHas(game: Game, id: string): boolean {
  return (game.getState().discardPile as Card[]).some((c) => c.id === id);
}

describe('F032 批2a 热修:响应窗素材名轴(authorizeTransform 逆轴)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
    clearHandsExcept(game, ['p1']);
  });

  it('红:龙胆闪窗素材名轴——桃当闪拒绝(素材名∉逆轴[杀]),真牌不误耗——旧码授权成立', async () => {
    const peach = makeCard('pe1', '桃', 'basic', undefined, 'heart', 7);
    game.getPlayer('p1')!.hand = [peach];

    const consumed = await game.takeResponseCard('p1', 'pe1', { types: ['dodge'] }, '闪');

    expect(consumed).toBeUndefined(); // 旧码:authorizeTransform 只查颜色轴(龙胆无)→ 桃被授权当闪
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });

  it('红:龙胆闪窗素材名轴——无懈当闪同样拒绝(逆轴外一概 fail-closed)', async () => {
    const nullify = makeCard('nu1', '无懈可击', 'trick', undefined, 'spade', 3);
    game.getPlayer('p1')!.hand = [nullify];

    expect(await game.takeResponseCard('p1', 'nu1', { types: ['dodge'] }, '闪')).toBeUndefined();
    expect(game.getPlayer('p1')!.hand).toHaveLength(1);
  });

  it('钉(正路保持):闪当杀(slash 请求窗)逆轴[闪]命中仍有效——双向语义不受热修收窄', async () => {
    const dodge = makeCard('d9', '闪', 'basic', undefined, 'heart', 2);
    game.getPlayer('p1')!.hand = [dodge];

    const consumed = await game.takeResponseCard('p1', 'd9', { types: ['slash'] }, '杀');

    expect(consumed).toBeDefined();
    expect(consumed!.name).toBe('杀');
    expect(discardHas(game, 'd9')).toBe(true);
  });

  it('红:deriveTransformOptions 选项携带 materialNames(素材名轴下行单源)——龙胆闪窗=[杀]', () => {
    expect(game.deriveTransformOptions('p1', { types: ['dodge'] })).toEqual([
      { skillId: 'longdan', skillName: '龙胆', asName: '闪', materialNames: ['杀'] },
    ]);
  });

  it('红:龙胆杀窗选项 materialNames=[闪];武圣单轴逆集为空→不挂字段(颜色轴同族不变)', () => {
    expect(game.deriveTransformOptions('p1', { types: ['slash'] })).toEqual([
      { skillId: 'longdan', skillName: '龙胆', asName: '杀', materialNames: ['闪'] },
    ]);
    expect(game.deriveTransformOptions('p3', { types: ['slash'] })).toEqual([
      { skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red', zones: ['hand', 'equip'] },
    ]);
  });
});

describe('F032 批2a 热修:声明式 playAs 通道 fail-close(operator 000092 主诉)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红:出牌阶段点龙胆——任意牌不再被烧(executed:false+手牌零损+零 cardUsed)——旧码烧全手牌首张改名杀且无目标', async () => {
    const peach = makeCard('pe2', '桃', 'basic', undefined, 'heart', 7);
    const slash = makeCard('sl2', '杀', 'basic', undefined, 'club', 5);
    game.getPlayer('p1')!.hand = [peach, slash];
    const cardUsedEvents: unknown[] = [];
    game.getEventBus().on('cardUsed', (e) => cardUsedEvents.push(e));

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve('longdan', game, game.getPlayer('p1')!, {
      type: 'phaseStart',
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    });

    expect(result.executed).toBe(false); // 旧码 true(伪使用)
    expect(game.getPlayer('p1')!.hand).toHaveLength(2); // 旧码:首张被烧
    expect(game.getState().discardPile).toHaveLength(0); // 零入堆
    expect(cardUsedEvents).toHaveLength(0); // 零伪 cardUsed
  });

  it('红:武圣同构 fail-close——出牌阶段点武圣零烧牌(红素材过 cost 校验后仍不烧)——旧码烧首张红牌改名杀且无目标', async () => {
    // 红素材(心桃)让 cost color=red 校验通过——旧码会一路烧到 playAs 效果
    const peach = makeCard('pe3', '桃', 'basic', undefined, 'heart', 7);
    game.getPlayer('p3')!.hand = [peach];

    const resolver = game.getSkillResolver();
    const result = await resolver.resolve('wusheng', game, game.getPlayer('p3')!, {
      type: 'phaseStart',
      data: { phase: 'play' },
      timestamp: Date.now(),
      cancelled: false,
    });

    expect(result.executed).toBe(false);
    expect(game.getPlayer('p3')!.hand).toHaveLength(1);
  });
});

describe('F032 批2a 热修:AI 三 provider 尊重 materialNames(与授权单点同源)', () => {
  const dodgePromptNamed = (transformOptions: unknown): GamePrompt => ({
    type: 'respondCard',
    message: 'test-dodge-named',
    cardFilter: { types: ['dodge'] },
    transformOptions: transformOptions as GamePrompt['transformOptions'],
    timeout: 30,
  });
  const NAMED = [{ skillId: 'longdan', skillName: '龙胆', asName: '闪', materialNames: ['杀'] }];

  it('红:三 provider 手牌仅桃(名∉materialNames)→ 不再桃当闪,type none——旧码烧桃', async () => {
    const auto = await new AutoResponseProvider().askForResponse(
      dodgePromptNamed(NAMED),
      ({
        id: 'ai1',
        name: '赵云AI',
        hand: [makeCard('ai_pe', '桃', 'basic', undefined, 'heart', 7)],
      }) as unknown as Player,
      {} as Game,
    );
    expect(auto.type).toBe('none');
    expect(auto.asName).toBeUndefined();

    const ai = await new AIResponseProvider().askForResponse(
      dodgePromptNamed(NAMED),
      ({
        id: 'ai2',
        name: '赵云AI',
        hand: [makeCard('ai_pe2', '桃', 'basic', undefined, 'heart', 7)],
      }) as unknown as Player,
      {} as Game,
    );
    expect(ai.type).toBe('none');

    const game = makeGame();
    const offline = await new OfflineAIProvider(game).askForResponse(
      dodgePromptNamed(NAMED),
      ({
        id: 'ai3',
        name: '赵云AI',
        hand: [makeCard('ai_pe3', '桃', 'basic', undefined, 'heart', 7)],
      }) as unknown as Player,
      game,
    );
    expect(offline.type).toBe('none');
  });

  it('钉(正路保持):materialNames 命中(杀∈[杀])→ provider 照常转化出闪', async () => {
    const r = await new AutoResponseProvider().askForResponse(
      dodgePromptNamed(NAMED),
      ({
        id: 'ai1',
        name: '赵云AI',
        hand: [makeCard('ai_s9', '杀', 'basic', undefined, 'club', 5)],
      }) as unknown as Player,
      {} as Game,
    );
    expect(r.type).toBe('dodge');
    expect(r.asName).toBe('闪');
  });
});
