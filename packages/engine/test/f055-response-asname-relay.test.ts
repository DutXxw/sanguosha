/**
 * F055 复审 R2 修单——杀/闪响应窗转化应答 asName 透传(端到端红相)
 * spec: docs/features/F055-transform-equip-material.md §7.5(砚砚 delta 复审发现清单)
 *
 * 背景(砚砚 R2, P1 功能, F032 批2 遗留——非 F055 引入,但正落在同族审计范围):
 * CardEffectResolver.askSlashWithFactionPlay(:1914)/askDodgeWithFactionPlay(:1935)
 * 是决斗/南蛮/借刀/杀首闪/无双次闪/万箭全部杀/闪响应窗的共用回退轴,其对
 * takeResponseCard 的调用为三参形态,response.asName 在调用点被丢弃——
 * 龙胆「杀当闪」/武圣「红牌当杀」的响应窗「打出」面端到端从不成立(F032 批2
 * 的钉只直调 takeResponseCard+断言 prompt 注入+provider 返回形状,无一穿过真实
 * 调用点;git 史显示三参形态自 F046 重构前即如此)。内置 AI provider 自产的
 * 转化应答同样被丢(A1b 同根)。F056 已把武圣 zones 扩到装备——不修 R2,
 * 「使用或打出」的打出半边依旧死。
 *
 * 修法(砚砚已在 main 验通方向,本批落地):两处调用点补第 4 参 response.asName。
 * H2 两刀(具名窗 gate+虚拟牌复检)在场,透传安全:杀/闪窗均具名(types 非空非
 * 'all'),真名应答 asName=undefined 走原路零迁移。
 *
 * OQ(§7.5 记档,不在本批):青龙偃月刀窗(:1735)双重阻断(真名杀预门+asName 丢弃
 * +无 transformOptions 下发),官方「打出一张杀」按理可转化,修法需预门扩面+窗
 * 注入,独立小批;势力代出窗是否开 transformOptions 属规则/产品面,operator gate。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';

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

/** 座次0=关羽(无主公技→激将/护驾窗不触发,F056 夹具教训);赵云=龙胆双轴载体 */
function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p2', name: '赵云', heroId: 'zhaoyun', faction: 'qun' },
    { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
    { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

function handHas(game: Game, playerId: string, cardId: string): boolean {
  return game.getPlayer(playerId)!.hand.some((c) => c.id === cardId);
}

type StubHandler = (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined;

/** 桩 provider:按 handler 序首个命中者应答,全不命中=none */
function makeStubProvider(handlers: StubHandler[]): ResponseProvider {
  return {
    askForResponse: async (prompt, player) => {
      for (const h of handlers) {
        const r = h(prompt, player);
        if (r) return { playerId: player.id, ...r } as CardResponse;
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

describe('F055 复审 R2:杀/闪响应窗 asName 透传(端到端)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红:杀首闪窗龙胆「杀当闪」端到端——asName 被丢,实体杀当不了闪,伤害落地', async () => {
    const slash = makeCard('s1', '杀', 'basic', undefined, 'spade', 7);
    const zySlash = makeCard('zy-s', '杀', 'basic', undefined, 'club', 8);
    setHand(game, 'p1', [slash]);
    setHand(game, 'p2', [zySlash]);
    const hpBefore = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('dodge')
            ? { type: 'respondCard', card: zySlash, asName: '闪' }
            : undefined,
      ]),
    );
    await game.useCard('p1', 's1', ['p2']);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore); // 旧码:asName 丢弃→杀≠闪→未出闪→掉血
    expect(handHas(game, 'p2', 'zy-s')).toBe(false); // 旧码:应答被拒,素材杀滞留手牌
  });

  it('钉(对照):真名闪应答照常——夹具有效性护栏(修前修后均绿)', async () => {
    const slash = makeCard('s1', '杀', 'basic', undefined, 'spade', 7);
    const realDodge = makeCard('zy-d', '闪', 'basic', undefined, 'heart', 3);
    setHand(game, 'p1', [slash]);
    setHand(game, 'p2', [realDodge]);
    const hpBefore = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('dodge')
            ? { type: 'respondCard', card: realDodge }
            : undefined,
      ]),
    );
    await game.useCard('p1', 's1', ['p2']);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore);
    expect(handHas(game, 'p2', 'zy-d')).toBe(false);
  });

  it('红:决斗窗武圣「红闪当杀」端到端——响应被丢,胜负翻转+双素材滞留', async () => {
    const duel = makeCard('duel1', '决斗', 'trick', undefined, 'spade', 1);
    const redShan = makeCard('gy-shan', '闪', 'basic', undefined, 'heart', 3);
    const zySlash = makeCard('zy-s', '杀', 'basic', undefined, 'club', 8);
    setHand(game, 'p2', [duel, zySlash]);
    setHand(game, 'p1', [redShan]);
    const gyHp = game.getPlayer('p1')!.hp;
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        // 关羽杀窗:红闪当杀(武圣);素材离手后本 handler 因真手牌 gate 自然失效
        (prompt, player) =>
          player.id === 'p1' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('slash')
            ? { type: 'respondCard', card: redShan, asName: '杀' }
            : undefined,
        // 赵云杀窗:真名杀首答
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('slash')
            ? { type: 'respondCard', card: zySlash }
            : undefined,
      ]),
    );
    await game.useCard('p2', 'duel1', ['p1']);
    // relay 修单批:关羽虚拟杀成立→赵云真杀响应→双方素材双消耗(本钉核心轴)。
    // F055r2 C1 决斗次序修后(官方轮流 T,S,T,S):资源相同时目标先断——关羽=目标
    // (useCard('p2',duel,['p1']))次轮被问手空=败者→关羽掉血(旧钉「赵云掉血」
    // 只在 T,S,S,T 边界连问 bug 下成立,随批翻转至官方语义)。
    expect(game.getPlayer('p1')!.hp).toBe(gyHp - 1);
    expect(game.getPlayer('p2')!.hp).toBe(zyHp);
    expect(handHas(game, 'p1', 'gy-shan')).toBe(false); // 旧码:红闪滞留(红)
    expect(handHas(game, 'p2', 'zy-s')).toBe(false); // 旧码:赵云杀根本没被问过(红)
  });

  it('红:南蛮窗武圣「红闪当杀」端到端——响应被丢,伤害落地+素材滞留', async () => {
    const nanman = makeCard('nm1', '南蛮入侵', 'trick', undefined, 'spade', 7);
    const redShan = makeCard('gy-shan', '闪', 'basic', undefined, 'heart', 3);
    setHand(game, 'p2', [nanman]);
    setHand(game, 'p1', [redShan]);
    const gyHp = game.getPlayer('p1')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p1' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('slash')
            ? { type: 'respondCard', card: redShan, asName: '杀' }
            : undefined,
      ]),
    );
    await game.useCard('p2', 'nm1', ['p1', 'p3', 'p4', 'p5']);
    expect(game.getPlayer('p1')!.hp).toBe(gyHp); // 旧码:asName 丢弃→未出杀→掉血
    expect(handHas(game, 'p1', 'gy-shan')).toBe(false); // 旧码:红闪滞留(红)
  });

  it('红:万箭窗龙胆「杀当闪」端到端——响应被丢,伤害落地+素材滞留', async () => {
    const wanjian = makeCard('wj1', '万箭齐发', 'trick', undefined, 'heart', 1);
    const zySlash = makeCard('zy-s', '杀', 'basic', undefined, 'club', 8);
    setHand(game, 'p1', [wanjian]);
    setHand(game, 'p2', [zySlash]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('dodge')
            ? { type: 'respondCard', card: zySlash, asName: '闪' }
            : undefined,
      ]),
    );
    await game.useCard('p1', 'wj1', ['p2', 'p3', 'p4', 'p5']);
    expect(game.getPlayer('p2')!.hp).toBe(zyHp); // 旧码:asName 丢弃→未出闪→掉血
    expect(handHas(game, 'p2', 'zy-s')).toBe(false); // 旧码:杀滞留(红)
  });
});
