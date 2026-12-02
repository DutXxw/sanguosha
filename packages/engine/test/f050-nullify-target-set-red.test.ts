// F050 批1 红相——无懈可击 target-set 语义(多目标锦囊 AI 反制正解)
// scope: docs/features/F050-nullify-target-set.md(spec v1,co-creator 000264「继续开发」
//        委托落码——spec review 与实现并行,verdict 后补审)
// 立项根基(F049 §v2 记档头号项):multiTarget 类(南蛮/万箭/桃园/五谷)v1.1 恒 none
// fail-closed——敌方群体锦囊对 AI 完全不设防(受害 AI 干挨/敌群体收益零反制)。
// 红轴(修前行为实证,全部走真 OfflineAIProvider 决策;纯函数/helper 直钉在绿批
// ——helper 未存在,红相 import 即编译失败,红/绿测试族分离纪律):
//   红1 受害自保主钉(AC-3):lord 出南蛮入侵,rebel AI 受害持无懈 → 修后
//     harmful 极性+hasFriendly(集含自己)→ 反制整卡不吃伤;现状:multiTarget
//     恒 none → 干挨吃 1 伤 → 红。此钉即 F049 miss-守卫钉的行为翻转实证
//     (AC-4:翻转=spec 记档非放水,旧钉在 f049 测试族,绿批翻转勘定)。
//   红2 beneficial 反制钉(AC-3):rebel 残血+loyalist 满血,lord 出桃园结义
//     → 受影响集={rebel}(hp<maxHp 门禁,loyalist 满血不入)全敌 → beneficial
//     极性全敌才出 → loyalist 反制 deny 敌方回血;现状:none → rebel 回血 → 红。
//   红3 B 轴错轴钉(AC-5):lord 借刀杀人 targets=[rebel 持械者, loyalist 被杀者]
//     → 现状 rootCtx.targetPlayerId=targets[0]=持械者(harmful-on-enemy 对
//     loyalist responder 不触发)→ 不反,武器被夺;修后承受者轴 targets[1]
//     =harmful-on-己方 → 自保反制 → 红。
//   红4 空集钉(P2 销账修单,reviewer 空集边界探针):全员满血出桃园=受影响集空
//     → 修前 beneficial 落 !hasFriendly=true 烧无懈反零效果牌;修后 ?.length
//     守卫空集两极性均 none(诚实集纪律)。
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import { OfflineAIProvider } from '../src/ai/OfflineAIProvider.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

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

// identity-5 身份表不洗牌 seat0=lord(Game.ts L183 确定性前提):
// p0=lord / p1=loyalist / p2=p3=rebel / p4=spy
const PLAYERS: PlayerConfig[] = [
  { id: 'p0', name: '主公', heroId: 'liubei', faction: 'shu' },
  { id: 'p1', name: '忠臣', heroId: 'caocao', faction: 'wei' },
  { id: 'p2', name: '反贼', heroId: 'sunquan', faction: 'wu' },
  { id: 'p3', name: '反贼二', heroId: 'zhangfei', faction: 'shu' },
  { id: 'p4', name: '内奸', heroId: 'huatuo', faction: 'qun' },
];

describe('F050 批1 红相:multiTarget 恒 none + 借刀错轴(修前行为实证,真 OfflineAIProvider)', () => {
  let game: Game;

  beforeEach(() => {
    game = new Game({ players: PLAYERS, mode: 'identity-5' });
    game.start();
    // 密闭化:清全场手牌(F049 红相同款——零资格零窗,防随机发牌带入无懈)
    for (const p of game.getAlivePlayers()) p.hand = [];
  });

  function pileHas(id: string): boolean {
    return (game.getState().discardPile as Card[]).some((c) => c.id === id);
  }

  it('红1 受害自保主钉(AC-3):lord 出南蛮入侵,rebel AI 受害持无懈应反制整卡', async () => {
    const p0 = game.getPlayer('p0')!;
    const p2 = game.getPlayer('p2')!;
    const nn = makeCard('nn_r1', '南蛮入侵', 'trick', 'immediate');
    const wx = makeCard('wx_r1', '无懈可击', 'trick', 'immediate');
    p0.hand = [nn];
    p2.hand = [wx];
    game.setResponseProvider(new OfflineAIProvider(game));
    const hpBefore = p2.hp;

    await game.useCard('p0', 'nn_r1', []);

    // 修后:受影响集=存活−source−藤甲(含 p2)→ harmful 极性 hasFriendly(p2 在集)
    // → 反制整卡 cancelled → 不进杀窗不吃伤,无懈消耗入堆;
    // 现状(修前):multiTarget 恒 none → p2 无杀干挨 1 伤,无懈在手 → 红
    expect(p2.hp).toBe(hpBefore);
    expect(p2.hand.some((c) => c.id === 'wx_r1')).toBe(false); // 无懈被消耗
    expect(pileHas('wx_r1')).toBe(true);
    expect(pileHas('nn_r1')).toBe(true); // 主卡打出即消耗(F001 #7/O1)
  });

  it('红2 beneficial 反制钉(AC-3):lord 出桃园,集全敌(rebel 残血+loyalist 满血)应反制', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const ty = makeCard('ty_r2', '桃园结义', 'trick', 'immediate');
    const wx = makeCard('wx_r2', '无懈可击', 'trick', 'immediate');
    p0.hand = [ty];
    p1.hand = [wx];
    p2.hp = p2.hp - 1; // 受影响集=存活∩hp<maxHp={p2}——loyalist 全员满血不入集
    game.setResponseProvider(new OfflineAIProvider(game));
    const hpBefore = p2.hp;

    await game.useCard('p0', 'ty_r2', []);

    // 修后:集={p2}=全敌(p1 视角)→ beneficial 极性全敌才出 → 反制 → p2 不回血;
    // 现状:none → p2 回 1 血 → 红
    expect(p2.hp).toBe(hpBefore);
    expect(p1.hand.some((c) => c.id === 'wx_r2')).toBe(false); // 无懈被消耗
    expect(pileHas('ty_r2')).toBe(true);
  });

  it('红3 B 轴错轴钉(AC-5):借刀 targets=[敌持械者,己方被杀者],己方 AI 应反制', async () => {
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const jd = makeCard('jd_r3', '借刀杀人', 'trick', 'immediate');
    const wx = makeCard('wx_r3', '无懈可击', 'trick', 'immediate');
    const wp = makeCard('wp_r3', '诸葛连弩', 'equip', 'weapon');
    p0.hand = [jd];
    p1.hand = [wx];
    p2.equipment.weapon = wp; // 持械者=p2(rebel),被杀者=p1(loyalist)
    game.setResponseProvider(new OfflineAIProvider(game));

    await game.useCard('p0', 'jd_r3', ['p2', 'p1']);

    // 修后:承受者轴 targetPlayerId=targets[1]=p1 → harmful-on-己方(自保)→
    // 反制整卡 → p2 武器保留,p1 无懈消耗;
    // 现状(错轴):targetPlayerId=targets[0]=p2=harmful-on-enemy → p1 不反 →
    // 借刀链推进:p1 无杀 → 武器被夺至 p0 → 红
    expect(p2.equipment.weapon?.id).toBe('wp_r3'); // 武器未被夺
    expect(p1.hand.some((c) => c.id === 'wx_r3')).toBe(false); // 无懈被消耗
    expect(pileHas('jd_r3')).toBe(true);
  });

  it('红4 空集钉(P2 销账修单,reviewer 空集边界探针实证):全员满血出桃园=受影响集空,beneficial 落 none 不烧无懈', async () => {
    // 空集可达性双轴:桃园 canUseCard 恒真(无人受伤可打出)+ AI 打桃园无受伤门禁
    // (AIDecisionEngine 静态估值直出)——AI-vs-AI 早期全员满血即触发,非仅人类误触。
    // 修前:beneficial 空集 !hasFriendly=true → loyalist 烧无懈反一张零效果桃园;
    // 修后:?.length 守卫 → 空集两极性均 none(诚实集:零效果面不浪费)。
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const ty = makeCard('ty_r4', '桃园结义', 'trick', 'immediate');
    const wx = makeCard('wx_r4', '无懈可击', 'trick', 'immediate');
    p0.hand = [ty];
    p1.hand = [wx]; // 全员满血(beforeEach 只清手牌不动 hp)→ 受影响集=[]
    game.setResponseProvider(new OfflineAIProvider(game));

    await game.useCard('p0', 'ty_r4', []);

    expect(p1.hand.some((c) => c.id === 'wx_r4')).toBe(true); // 无懈留存不烧
    expect(pileHas('ty_r4')).toBe(true); // 桃园结算完成(零效果:全员满血无人回血)
  });
});
