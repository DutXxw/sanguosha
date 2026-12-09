/**
 * F055 复审 R3 修单——使用轴弃堆归实体素材牌(虚拟牌身份漂移收口,红相)
 * spec: docs/features/F055-transform-equip-material.md §7.5(砚砚 delta 复审发现 3)
 *
 * 背景(砚砚 R3, P2 规则保真, F032 批3 遗留——非 F055 引入,reviewer 授权 dev 自决立项):
 * resolve() 中央 discardToPile(虚拟牌)——transform 使用后入堆的是改名虚拟牌对象,
 * 双重规则保真违反:
 *   C3b 曹操奸雄拿到手的是可打的「杀」(实体 ♥3 闪,当回合可见非洗牌边缘);
 *   C1  青釭剑♠6 经奇袭当过拆洗回牌堆变「过河拆桥♠6」,全场青釭剑归零(身份漂移)。
 *
 * 官方口径(F218 信源台账,多源一致):
 * - 三国杀官方规则集3.0 专题二「虚拟牌与实体牌」:转化使用=触发使用事件,「将该实体牌
 *   置入弃牌堆,但结算的牌名是『杀』,实体牌本身并不会『变成』杀」;
 * - 奸雄 FAQ 多源一致(百度百科/国战FAQ官方书面版/知乎疑难):获得的实体牌=那张闪
 *   (「别用闪去砍曹操」经典结论),界赵云龙胆同理;
 * - 打出轴(takeResponseCard)既有行为已合规:手牌 discardCards/装备 unequip+discardOne
 *   均弃原牌——本修把使用轴中央口对齐,双轴统一。
 *
 * 修法(砚砚建议方向):resolve() 三处入堆(nullified 路/中央路/铁索重铸路)改弃
 * rawCtx.card(实体素材)。虚拟牌 id 继承素材(C5 spread)——奸雄 claim 按
 * damage.cardId 登记、discardToPile 按 id 移交,换实体牌后路由不受扰;无 transform
 * 时 card===rawCtx.card 零差;keeper 虚拟(国色→乐不思蜀判定区)不在本口零扰动。
 * B1 修法自洽不回退(equip 卸槽不落堆+中央恰一次入堆守恒),唯 f055-authorization-gate
 * B1 钉 type==='trick' 断言随批翻转为 equip(其断言面=本修杀掉的虚拟牌形态)。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/index.js';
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

/** 座次0=甘宁(无主公技→激将/护驾窗不触发);p2=曹操(奸雄载体);p3=关羽(武圣载体) */
function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '甘宁', heroId: 'ganning', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
    { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function discardPile(game: Game): Card[] {
  return game.getState().discardPile as Card[];
}

/**
 * 夹具确定性(F056 教训同款):清空随机起手——起手牌含无懈可击时,checkNullify 从
 * rootCtx 构造 nullifyCtx 下发+Auto shouldNullify(势力逻辑)会自动无懈,过拆/南蛮
 * 走 nullified 路而非中央路。修法下两路都弃实体(恒绿),但红相/突变归因路径漂移;
 * 显式清手 = 路径钉死,无懈面为零。
 */
function clearRandomHands(game: Game, hands: Record<string, Card[]>): void {
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
    game.getPlayer(id)!.hand = hands[id] ?? [];
  }
}

describe('F055 复审 R3:使用轴弃堆=实体素材牌', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红(C1 身份漂移):奇袭♠青釭剑当过拆 → 弃堆该 id 是「青釭剑」实体,非「过河拆桥」', async () => {
    const p1 = game.getPlayer('p1')!;
    const qinggang = makeCard('qg1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p1.equipment.weapon = qinggang;
    clearRandomHands(game, { p2: [makeCard('t1', '杀', 'basic', undefined, 'club', 5)] }); // 无懈面清零+过拆有牌可弃

    const r = await game.useCard('p1', 'qg1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true);
    const entries = discardPile(game).filter((c) => c.id === 'qg1');
    expect(entries).toHaveLength(1); // B1 守恒不变:恰一次入堆
    expect(entries[0]?.name).toBe('青釭剑'); // 旧码:「过河拆桥」(虚拟牌落堆=身份漂移)
    expect(entries[0]?.type).toBe('equip'); // 旧码:'trick'
    expect(entries[0]?.suit).toBe('spade');
    expect(entries[0]?.number).toBe(6);
  });

  it('红(C3b 奸雄):关羽♥闪当杀伤害曹操 → 奸雄获得的是那张「闪」,非可打的「杀」', async () => {
    const redShan = makeCard('gy-s', '闪', 'basic', undefined, 'heart', 3);
    game.getPlayer('p3')!.hand = [redShan];
    game.getPlayer('p2')!.hand = []; // 曹操空手:无闪可应答,伤害必落
    const hpBefore = game.getPlayer('p2')!.hp;

    const r = await game.useCard('p3', 'gy-s', ['p2'], { asName: '杀' });

    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore - 1); // 伤害落地
    // 奸雄自动领取(damageAfter gainDamageCard):获得的实体牌=♥3 闪
    const gained = game.getPlayer('p2')!.hand.find((c) => c.id === 'gy-s');
    expect(gained?.name).toBe('闪'); // 旧码:「杀」(可打的杀=当回合可见规则违反)
    expect(gained?.suit).toBe('heart');
    expect(discardPile(game).some((c) => c.id === 'gy-s')).toBe(false); // claim 移交不滞堆
  });

  it('钉(打出轴原牌入堆,双轴统一护栏):南蛮窗武圣红闪当杀打出 → 弃堆是「闪」实体', async () => {
    const nanman = makeCard('nm1', '南蛮入侵', 'trick', undefined, 'spade', 7);
    const redShan = makeCard('gy-s', '闪', 'basic', undefined, 'heart', 3);
    clearRandomHands(game, { p1: [nanman], p3: [redShan] }); // 无懈面清零(路径钉死)
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (
          player.id === 'p3' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('slash')
        ) {
          return { playerId: 'p3', type: 'respondCard', card: redShan, asName: '杀' } as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });

    await game.useCard('p1', 'nm1', ['p2', 'p3', 'p4', 'p5']);

    const entries = discardPile(game).filter((c) => c.id === 'gy-s');
    expect(entries).toHaveLength(1);
    expect(entries[0]?.name).toBe('闪'); // 打出轴既有合规形态(修前修后均绿)
    expect(entries[0]?.suit).toBe('heart');
  });
});
