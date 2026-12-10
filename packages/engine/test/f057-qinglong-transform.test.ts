/**
 * F057 青龙偃月刀窗转化轴——F055 §7.5 OQ 独立小批兑现
 * spec: docs/features/F057-qinglong-transform-slash.md
 *
 * 背景(reviewer 画定的三阻断,§7.5 OQ 原文):
 * CardEffectResolver.tryQinglongSlash——
 * ①真名杀 hand.findIndex 预门:手无真名杀=窗不开(武圣/龙胆载体被拒之门外;
 *   使用轴素材在 resolve 前已 splice 出手[Game.useCard 消耗分支],窗时手牌
 *   恒无已用杀——「手里只剩红牌」的关羽连窗都进不去);
 * ②窗 prompt 无 transformOptions 下发(client 无转化入口,F032 批2 杀/闪/桃
 *   三窗同族形态缺位);
 * ③takeResponseCard 三参形态:response.asName 在调用点被丢弃(R2 同款病灶,
 *   f055-response-asname-relay 同族——该批已修杀/闪五窗,青龙窗留观)。
 *
 * F218 信源(spec §二 claim ledger,一手 gltjk 官方规则集3.0):
 * 装备牌页青龙条目「每当你使用的【杀】被目标角色使用的【闪】抵消时,你可以
 * 对其使用【杀】(无距离限制)」+太史慈例「对A再使用一张【杀】……A使用【闪】
 * 进行响应,太史慈可以再次发动」=追杀是完整一次使用事件(目标可再闪+可链式
 * 再追);武圣 FAQ(F056 台账)红牌当杀使用合法。追杀=「使用一张【杀】」,
 * 转化杀与真名杀同判,零「限真名」条款。
 *
 * 结算偏差外化(spec §三,不在本批):现实现追杀成功=dodged=false(原杀伤害
 * 直接落地,不再问目标第二张闪,不可链式再追)——官方语义=完整再使用。本文件
 * damage 断言只选「目标手空」形态,使断言在两种结算语义下均成立,将来结算批
 * 不翻转本文件。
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

/** 座次0=关羽(无主公技→激将窗不触发,F056 夹具教训);p3=曹仁=无技负守卫载体 */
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

function pileHas(game: Game, id: string): boolean {
  return game.getDiscardPile().some((c) => c.id === id);
}

function equipWeapon(game: Game, playerId: string, weapon: Card): void {
  game.getPlayer(playerId)!.equipment.weapon = weapon;
}

type StubHandler = (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined;

/** 桩 provider:按 handler 序首个命中者应答,全不命中=none;capture 只录青龙追杀窗(其余窗零污染) */
function makeStubProvider(handlers: StubHandler[], capture?: GamePrompt[]): ResponseProvider {
  return {
    askForResponse: async (prompt, player) => {
      const isQinglong =
        prompt.type === 'respondCard' &&
        prompt.message?.includes('青龙偃月刀触发') === true &&
        prompt.cardFilter?.types?.includes('slash') === true;
      for (const h of handlers) {
        const r = h(prompt, player);
        if (r) {
          if (isQinglong) capture?.push(prompt);
          return { playerId: player.id, ...r } as CardResponse;
        }
      }
      return { playerId: player.id, type: 'none' };
    },
  };
}

describe('F057 青龙偃月刀窗转化轴(端到端红相)', () => {
  let game: Game;
  let qinglongPrompts: GamePrompt[];

  beforeEach(() => {
    game = makeGame();
    qinglongPrompts = [];
  });

  /** 是否发给 playerId 的青龙追杀窗(消息含「青龙偃月刀触发」且 filter 为杀轴) */
  const isQinglongAsk = (prompt: GamePrompt, player: Player, playerId: string) =>
    player.id === playerId &&
    prompt.type === 'respondCard' &&
    prompt.message?.includes('青龙偃月刀触发') === true &&
    prompt.cardFilter?.types?.includes('slash') === true;

  it('红①:窗下发面——关羽手无真杀(红闪在手)窗不开,transformOptions 无从下发', async () => {
    const slash = makeCard('k1', '杀', 'basic', undefined, 'spade', 7);
    const redShan = makeCard('gy-shan', '闪', 'basic', undefined, 'heart', 3);
    equipWeapon(game, 'p1', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p1', [slash, redShan]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    game.setResponseProvider(
      makeStubProvider(
        [
          // p2 真名闪应答(被杀窗;龙胆选项在场但本钉走真名对照)
          (prompt, player) =>
            player.id === 'p2' &&
            prompt.type === 'respondCard' &&
            prompt.cardFilter?.types?.includes('dodge')
              ? { type: 'respondCard', card: game.getPlayer('p2')!.hand[0] }
              : undefined,
          // p1 青龙窗:应答红闪当杀(武圣)——旧码窗不开,handler 自然不命中
          (prompt, player) =>
            isQinglongAsk(prompt, player, 'p1') ? { type: 'respondCard', card: redShan, asName: '杀' } : undefined,
        ],
        qinglongPrompts,
      ),
    );
    await game.useCard('p1', 'k1', ['p2']);
    // 期望(官方+修后):窗开且 transformOptions 下发武圣选项(asName=杀/color=red/zones 含 equip)
    expect(qinglongPrompts.length).toBe(1); // 旧码:预门 findIndex(杀)===-1,窗根本不开
    const opts = qinglongPrompts[0]?.transformOptions ?? [];
    const wusheng = opts.find((o) => o.skillId === 'wusheng');
    expect(wusheng).toBeDefined();
    expect(wusheng?.asName).toBe('杀');
    expect(wusheng?.color).toBe('red');
    expect(wusheng?.zones).toEqual(['hand', 'equip']);
  });

  it('红②:武圣红闪当杀端到端——素材消耗+追杀生效(目标手空形态,结算语义无关)', async () => {
    const slash = makeCard('k1', '杀', 'basic', undefined, 'spade', 7);
    const redShan = makeCard('gy-shan', '闪', 'basic', undefined, 'heart', 3);
    equipWeapon(game, 'p1', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p1', [slash, redShan]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('dodge')
            ? { type: 'respondCard', card: game.getPlayer('p2')!.hand[0] }
            : undefined,
        (prompt, player) =>
          isQinglongAsk(prompt, player, 'p1') ? { type: 'respondCard', card: redShan, asName: '杀' } : undefined,
      ]),
    );
    await game.useCard('p1', 'k1', ['p2']);
    // 期望:红闪经武圣轴消耗入弃牌堆,追杀生效掉血(旧码:预门不开,红闪滞留+零伤害)
    expect(handHas(game, 'p1', 'gy-shan')).toBe(false); // 旧码红:滞留手牌
    expect(pileHas(game, 'gy-shan')).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(zyHp - 1); // 旧码红:hp 不变
  });

  it('红③:asName 透传面——真名杀在场预门开窗,转化应答被三参调用丢弃', async () => {
    const slash = makeCard('k1', '杀', 'basic', undefined, 'spade', 7);
    const trueSlash = makeCard('k2', '杀', 'basic', undefined, 'club', 8);
    const redShan = makeCard('gy-shan', '闪', 'basic', undefined, 'heart', 3);
    equipWeapon(game, 'p1', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p1', [slash, trueSlash, redShan]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider(
        [
          (prompt, player) =>
            player.id === 'p2' &&
            prompt.type === 'respondCard' &&
            prompt.cardFilter?.types?.includes('dodge')
              ? { type: 'respondCard', card: game.getPlayer('p2')!.hand[0] }
              : undefined,
          (prompt, player) =>
            isQinglongAsk(prompt, player, 'p1') ? { type: 'respondCard', card: redShan, asName: '杀' } : undefined,
        ],
        qinglongPrompts,
      ),
    );
    await game.useCard('p1', 'k1', ['p2']);
    // 旧码:窗开(k2 真名杀过预门)但三参调用丢 asName→红闪≠杀→应答拒→素材滞留+零伤害
    expect(qinglongPrompts.length).toBe(1); // 窗确实开了(预门有真名杀)
    expect(handHas(game, 'p1', 'gy-shan')).toBe(false); // 旧码红:滞留
    expect(game.getPlayer('p2')!.hp).toBe(zyHp - 1); // 旧码红:hp 不变
    expect(handHas(game, 'p1', 'k2')).toBe(true); // 真名杀不被误耗(应答的是红闪)
  });

  it('红④:龙胆轴——赵云「闪当杀」追杀端到端(名轴技同族覆盖)', async () => {
    const slash = makeCard('zs1', '杀', 'basic', undefined, 'spade', 7);
    const zyShan = makeCard('zy-shan', '闪', 'basic', undefined, 'heart', 3);
    equipWeapon(game, 'p2', makeCard('ql2', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p2', [slash, zyShan]);
    setHand(game, 'p1', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const gyHp = game.getPlayer('p1')!.hp;
    game.setResponseProvider(
      makeStubProvider(
        [
          (prompt, player) =>
            player.id === 'p1' &&
            prompt.type === 'respondCard' &&
            prompt.cardFilter?.types?.includes('dodge')
              ? { type: 'respondCard', card: game.getPlayer('p1')!.hand[0] }
              : undefined,
          (prompt, player) =>
            isQinglongAsk(prompt, player, 'p2') ? { type: 'respondCard', card: zyShan, asName: '杀' } : undefined,
        ],
        qinglongPrompts,
      ),
    );
    await game.useCard('p2', 'zs1', ['p1']);
    // 期望:龙胆闪当杀追杀成立(旧码:预门见手无杀不开窗,闪滞留+零伤害)
    expect(qinglongPrompts.length).toBe(1);
    expect(handHas(game, 'p2', 'zy-shan')).toBe(false); // 旧码红:滞留
    expect(game.getPlayer('p1')!.hp).toBe(gyHp - 1); // 旧码红:hp 不变
  });

  it('红⑤:武圣装备素材轴——红马当杀追杀(zones equip 轴穿过武器窗)', async () => {
    const slash = makeCard('k1', '杀', 'basic', undefined, 'spade', 7);
    const redHorse = makeCard('gy-horse', '绝影', 'equip', 'horsePlus', 'heart', 5);
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3);
    p1.equipment.horsePlus = redHorse;
    setHand(game, 'p1', [slash]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider(
        [
          (prompt, player) =>
            player.id === 'p2' &&
            prompt.type === 'respondCard' &&
            prompt.cardFilter?.types?.includes('dodge')
              ? { type: 'respondCard', card: game.getPlayer('p2')!.hand[0] }
              : undefined,
          (prompt, player) =>
            isQinglongAsk(prompt, player, 'p1') ? { type: 'respondCard', card: redHorse, asName: '杀' } : undefined,
        ],
        qinglongPrompts,
      ),
    );
    await game.useCard('p1', 'k1', ['p2']);
    // 期望:窗开(transformOptions.zones 含 equip)→装备素材卸槽入堆→追杀生效
    expect(qinglongPrompts.length).toBe(1); // 旧码:手无杀预门不开
    expect(p1.equipment.horsePlus).toBeUndefined(); // 旧码红:马仍在槽
    expect(pileHas(game, 'gy-horse')).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(zyHp - 1); // 旧码红:hp 不变
  });

  it('钉(对照):真名杀应答照常——修前修后均绿的夹具有效性护栏', async () => {
    const slash = makeCard('k1', '杀', 'basic', undefined, 'spade', 7);
    const trueSlash = makeCard('k2', '杀', 'basic', undefined, 'club', 8);
    equipWeapon(game, 'p1', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p1', [slash, trueSlash]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt, player) =>
          player.id === 'p2' &&
          prompt.type === 'respondCard' &&
          prompt.cardFilter?.types?.includes('dodge')
            ? { type: 'respondCard', card: game.getPlayer('p2')!.hand[0] }
            : undefined,
        (prompt, player) =>
          isQinglongAsk(prompt, player, 'p1') ? { type: 'respondCard', card: trueSlash } : undefined,
      ]),
    );
    await game.useCard('p1', 'k1', ['p2']);
    expect(handHas(game, 'p1', 'k2')).toBe(false);
    expect(pileHas(game, 'k2')).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(zyHp - 1);
  });

  it('钉(负守卫):无技载体手无真杀——窗不开,素材不被误耗(修前修后均绿)', async () => {
    const slash = makeCard('k3', '杀', 'basic', undefined, 'spade', 7);
    const shan = makeCard('cr-shan', '闪', 'basic', undefined, 'heart', 3);
    equipWeapon(game, 'p3', makeCard('ql3', '青龙偃月刀', 'equip', 'weapon', 'spade', 5, 3));
    setHand(game, 'p3', [slash, shan]);
    setHand(game, 'p2', [makeCard('d1', '闪', 'basic', undefined, 'heart', 4)]);
    const zyHp = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([], qinglongPrompts),
    );
    await game.useCard('p3', 'k3', ['p2']);
    // 曹仁手无真杀+无转化技:预门拒,窗不开(p2 真名闪应答走 Auto? 不——
    // provider 全不命中=none,p2 没出闪→杀直接命中掉血;负守卫断言只看窗与素材)
    expect(qinglongPrompts.length).toBe(0); // 窗不开
    expect(handHas(game, 'p3', 'cr-shan')).toBe(true); // 素材不被误耗
    expect(game.getPlayer('p2')!.hp).toBe(zyHp - 1); // p2 未出闪(provider none)→命中
  });
});
