/**
 * F062 界曹操入库——界奸雄三态(官方规则集 3.0 PDF L8901 一手):
 *   〖奸雄〗 当你受到伤害后，你可选择一项：1．摸一张牌；2．获得造成此伤害的牌。
 *
 * 钉面:
 * - T1 获得牌路:窗1 确认+窗2 确认→杀经 claim 收口入手(damageAfter 时点杀仍在
 *   useCard 结算流=claim 挂起路径,useCard 尾部 discardToPile 单一收口移交,F061
 *   同构)+弃堆零残留(单一真相源);
 * - T2 摸牌路:窗2 放弃=改为摸一张牌(官方「选择一项」2 项互斥),杀正常落弃堆;
 * - T3 不发动路:窗1 放弃=零副作用(官方「你可」发动权);
 * - T4 同 id 污染防护钉:标准曹操 'jianxiong' 走 DSL effect gainDamageCard 直取,
 *   界 handler 不拦(异 id 设计判据:handler 注册表全局单例,若未来误将
 *   jiejianxiong 改名 jianxiong 或标准侧误注册 handler,本钉复红)。
 * - 窗识别协议:askForSkillConfirm→optionalConfirm prompt,skillOptions[0].skillId
 *   识别+message 含窗2 hint 文案区分两窗。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import type { ResponseProvider } from '../src/effects/ResponseManager.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 1): Card {
  return { id, name, suit, number, type };
}

/** 界奸雄窗桩:confirm1=窗1 发动权;confirm2=窗2 二选一(仅窗2 会问)。
 *  confirmCount 记录 jiejianxiong 窗总数(T4 零窗判定)。 */
function makeProvider(
  game: Game,
  confirm1: boolean,
  confirm2: boolean,
  counter: { n: number },
): void {
  const provider: ResponseProvider = {
    async askForResponse(prompt, player) {
      const sid = (prompt as unknown as { skillOptions?: { skillId?: string }[] }).skillOptions?.[0]?.skillId;
      if (sid === 'jiejianxiong') {
        counter.n += 1;
        if (prompt.message.includes('确认=获得')) {
          // 窗2 二选一:确认=获得牌(skillId 透传=发动应答契约),放弃=改为摸牌
          return confirm2
            ? { playerId: player.id, type: 'none' as const, skillId: 'jiejianxiong' }
            : { playerId: player.id, type: 'none' as const };
        }
        // 窗1 发动权
        return confirm1
          ? { playerId: player.id, type: 'none' as const, skillId: 'jiejianxiong' }
          : { playerId: player.id, type: 'none' as const };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  game.setResponseProvider(provider);
}

function makeGame(p2Hero: string, p2Name: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '刘备', heroId: 'liubei', faction: 'shu' },
    { id: 'p2', name: p2Name, heroId: p2Hero, faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

describe('F062 界奸雄三态(真流出杀命中)', () => {
  let game: Game;
  let counter: { n: number };

  beforeEach(() => {
    counter = { n: 0 };
    game = makeGame('jiecaocao', '界曹操');
  });

  it('T1 窗1确认+窗2确认:获得造成伤害的杀(claim 收口入手,弃堆零残留)', async () => {
    makeProvider(game, true, true, counter);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jcc_slash', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'jcc_slash', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1); // 杀命中前置确认
    expect(counter.n).toBe(2); // 窗1+窗2 双窗(无牌伤害才跳窗2,本例有 cardId)
    expect(p2.hand.some((c) => c.id === 'jcc_slash')).toBe(true); // 获得选项生效
    expect(game.getDiscardPile().some((c) => c.id === 'jcc_slash')).toBe(false); // 单一真相源
  });

  it('T2 窗1确认+窗2放弃:改为摸一张牌,杀正常落弃堆', async () => {
    makeProvider(game, true, false, counter);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jcc_slash2', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'jcc_slash2', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1);
    expect(counter.n).toBe(2);
    expect(p2.hand.some((c) => c.id === 'jcc_slash2')).toBe(false); // 未获得
    expect(game.getDiscardPile().some((c) => c.id === 'jcc_slash2')).toBe(true); // 杀正常落账
    expect(p2.hand.length).toBe(1); // 摸一张牌(改为选项;开局清手后唯一来源)
  });

  it('T3 窗1放弃:零副作用(手牌不变,杀留弃堆)', async () => {
    makeProvider(game, false, false, counter);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const slash = makeCard('jcc_slash3', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];
    const hpBefore = p2.hp;

    await game.useCard('p1', 'jcc_slash3', ['p2']);

    expect(p2.hp).toBe(hpBefore - 1);
    expect(counter.n).toBe(1); // 仅窗1(放弃后不开窗2)
    expect(p2.hand.length).toBe(0); // 零摸牌零获得
    expect(game.getDiscardPile().some((c) => c.id === 'jcc_slash3')).toBe(true);
  });

  it('T4 同 id 污染防护钉:标准曹操走 DSL effect 直取零窗', async () => {
    const stdGame = makeGame('caocao', '曹操');
    const stdCounter = { n: 0 };
    makeProvider(stdGame, false, false, stdCounter); // 即使 provider 全拒,DSL effect 无窗直取
    const p1 = stdGame.getPlayer('p1')!;
    const p2 = stdGame.getPlayer('p2')!;
    const slash = makeCard('jcc_std', '杀', 'basic');
    p1.hand = [slash];
    p2.hand = [];

    await stdGame.useCard('p1', 'jcc_std', ['p2']);

    expect(stdCounter.n).toBe(0); // 界 handler 未拦标准曹操(异 id 判据)
    expect(p2.hand.some((c) => c.id === 'jcc_std')).toBe(true); // 标准奸雄 DSL effect 直取
  });
});
