/**
 * F055 回审修单批·同族审计——响应窗 takeResponseCard 单点轴洞(H1/H2)红相
 * spec: docs/features/F055-transform-equip-material.md §七(砚砚 429 死前遗留同类面
 * 疑点的实证收口,本文件为发现清单第 7/8 项的修单钉)
 *
 * 背景:砚砚 delta 复审探针死于 429,遗留疑点「F055 素材双查对所有 zones 含 equip 的
 * 技能生效,解围/鬼道/急救都会被打开 useCard 通道」未实证即断线。本批完成矩阵收口:
 *
 * 干净面(既有钉在场,零改动):
 * - 鬼道黑装改判 = 专用路径(zones 逐技读取+颜色谓词+equipLost 事件),operator-bugfix2
 *   「张角① 鬼道装备改判」钉死,不经 takeResponseCard;
 * - 拼点 = 服务端 hand.find 单点强制手牌(Game.pindian L1752),本文件 M1 补装备伪造钉;
 * - 急救濒死窗红装当桃 / 解围无懈窗 equip transform / 奇袭 useCard zones gate =
 *   F032 批3 子块B / F039 / F055 修单批(f055-authorization-gate)钉在场。
 *
 * 真洞(本批修单两刀,均在 takeResponseCard 共用单点):
 *
 * H1 真名轴装备可达:F039 批5a-2 素材双查(hand→equip slots)为解围 transform 开的
 *   装备区查找无条件作用于全部响应窗——['all']+suits 通配窗(火攻弃牌窗)旧码真名放行
 *   装备区牌(cardMatchesResponseFilter 'all' 分支放行任意牌)。官方火攻「弃置一张
 *   手牌」=装备不可;且 unequipCard 只卸槽不弃堆、火攻调用方仅以真值消费返回值
 *   =牌体出游戏成 limbo(规则+数据完整性双违反)。装备真名应答不存在合法面(闪/杀/
 *   无懈/代出 token 窗装备名恒不匹配;鬼道走专用路径)→ 真名轴 hand 限定收口。
 *
 * H2 transform 轴不绑窗约束:旧码只在真名轴查 material vs filter,transform 分支
 *   授权后从不复检窗轴 → 错花色手牌+伪造 asName(武圣红牌当杀)顶替火攻「弃置一张
 *   同花色手牌」约束。修法与下发面 deriveTransformOptions 同源同判两刀:
 *   ①transform 仅具名请求窗(types 非空且非 'all'——L1568 分诊谓词授权面镜像,C4
 *     真牌语义红线['all']/无 filter 窗不注入);
 *   ②授权成立虚拟牌对窗 filter 复检(name 轴=asName 重组天然满足[RESPONSE_TOKEN_
 *     TO_NAME 映射],suits 轴绑定素材继承 suit;named+suits 未来窗同族轴洞防御钉)。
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

function makeGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    { id: 'p2', name: '曹仁', heroId: 'caoren', faction: 'wei' },
    { id: 'p3', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
    { id: 'p4', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    { id: 'p5', name: '刘备', heroId: 'liubei', faction: 'shu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

function setHand(game: Game, playerId: string, cards: Card[]): void {
  game.getPlayer(playerId)!.hand = cards;
}

function equipTo(game: Game, playerId: string, card: Card): void {
  (game.getPlayer(playerId)!.equipment as Record<string, Card | undefined>).weapon = card;
}

type StubHandler = (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined;

/** 桩 provider:按 handler 序首个命中者应答,全不命中=none(无懈窗默认放弃) */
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

describe('F055 同族审计 H1:真名轴装备可达(火攻窗)', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红:火攻弃牌窗 filter{all+suits} 直调 takeResponseCard 装备真名消耗——官方「弃手牌」+limbo 双违反', async () => {
    equipTo(game, 'p1', makeCard('eq-h', '麒麟弓', 'equip', 'weapon', 'heart', 5));
    // ['all']+suits 通配窗形态 = askForFireAttackDiscard cardFilter 原样(L800)
    const r = await game.takeResponseCard('p1', 'eq-h', { types: ['all'], suits: ['heart'] });
    expect(r).toBeUndefined(); // 旧码:返回卡=装备真名消耗放行
    expect(game.getPlayer('p1')!.equipment.weapon?.id).toBe('eq-h'); // 旧码:槽位被清空
  });

  it('红:火攻端到端伪造弃装备 id → 旧码卸槽+伤害;修后零弃牌零伤害装备不动', async () => {
    const fa = makeCard('fa1', '火攻', 'trick', undefined, 'heart', 2);
    setHand(game, 'p1', [fa]);
    setHand(game, 'p2', [makeCard('t-show', '闪', 'basic', undefined, 'heart', 3)]);
    equipTo(game, 'p1', makeCard('eq-h', '麒麟弓', 'equip', 'weapon', 'heart', 5));
    const hpBefore = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        // 展示窗(chooseFromRevealed):目标展示 ♥ 闪
        (prompt) =>
          prompt.type === 'chooseFromRevealed'
            ? { type: 'respondCard', chosenCardId: 't-show' }
            : undefined,
        // 弃牌窗(respondCard all+♥):伪造提交装备区 ♥ 武器 id
        (prompt) =>
          prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('all')
            ? { type: 'respondCard', card: makeCard('eq-h', '麒麟弓', 'equip', 'weapon', 'heart', 5) }
            : undefined,
      ]),
    );
    const r = await game.useCard('p1', 'fa1', ['p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore); // 旧码:装备顶替弃牌 → 1 点火焰伤害
    expect(game.getPlayer('p1')!.equipment.weapon?.id).toBe('eq-h'); // 旧码:卸槽+limbo(不入弃堆)
  });
});

describe('F055 同族审计 H2:transform 轴不绑窗约束', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('红:all+suits 通配窗错花色手牌+伪造 asName(武圣红牌当杀)——授权后不复检窗 suits 轴', async () => {
    setHand(game, 'p1', [makeCard('h-d', '桃', 'basic', undefined, 'diamond', 9)]);
    // ♦ 素材对 ♠ 弃牌窗:真名轴不过 → transform 轴(武圣授权成立)→ 旧码放行
    const r = await game.takeResponseCard('p1', 'h-d', { types: ['all'], suits: ['spade'] }, '杀');
    expect(r).toBeUndefined(); // 旧码:返回虚拟杀=错花色顶替同花色弃牌
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'h-d')).toBe(true); // 旧码:素材被耗
  });

  it('红:火攻端到端伪造 {错花色手牌, asName:杀} → 旧码消耗+伤害;修后零消耗零伤害', async () => {
    const fa = makeCard('fa1', '火攻', 'trick', undefined, 'heart', 2);
    const diamondTao = makeCard('h-d', '桃', 'basic', undefined, 'diamond', 9);
    setHand(game, 'p1', [fa, diamondTao]);
    setHand(game, 'p2', [makeCard('t-show', '闪', 'basic', undefined, 'spade', 3)]);
    const hpBefore = game.getPlayer('p2')!.hp;
    game.setResponseProvider(
      makeStubProvider([
        (prompt) =>
          prompt.type === 'chooseFromRevealed'
            ? { type: 'respondCard', chosenCardId: 't-show' }
            : undefined,
        (prompt) =>
          prompt.type === 'respondCard' && prompt.cardFilter?.types?.includes('all')
            ? { type: 'respondCard', card: diamondTao, asName: '杀' }
            : undefined,
      ]),
    );
    const r = await game.useCard('p1', 'fa1', ['p2']);
    expect(r.success).toBe(true);
    expect(game.getPlayer('p2')!.hp).toBe(hpBefore); // 旧码:♦当杀顶替 ♠ 弃牌 → 伤害
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'h-d')).toBe(true); // 旧码:素材离手入堆
  });

  // 砚砚复审 tradeoff③:K3(单删②)/K4(单删①)各存活 7/7——①②互补互掩,此前无任何钉
  // 能单独守住任一刀。以下两条直调钉各杀死单刀:钉①(all 窗+同花色+伪造 asName,H2①
  // 单删即红——②的 suits 复检对同花色素材不设防);钉②(named+suits 窗异花色+合法
  // asName,H2② 单删即红——①的具名窗 gate 对 named 窗放行)。当下均绿。
  it('钉(直调,守 H2①):all+suits 通配窗装备素材+伪造 asName → 具名窗 gate 拒(K4 单删①即红)', async () => {
    // 可达面=装备素材:H1 后装备跳过真名分支(materialZone==='hand' 条件)直落 transform;
    // 手牌同花色形不可达 transform(轴2 真名优先,「asName 存在也被忽略」)——reviewer
    // 建议的手牌形钉无解,装备形才是 ①all-子句的单刀观测点。p2 曹仁解围(equip 轴)
    // ♥装对 ♥弃牌窗:②虚拟牌继承 ♥ 对同花色不设防,唯 ①「仅具名请求窗」拒 all 窗。
    (game.getPlayer('p2')!.equipment as Record<string, Card | undefined>).armor = makeCard(
      'eq-jw', '八卦阵', 'equip', 'armor', 'heart', 2,
    );
    const r = await game.takeResponseCard('p2', 'eq-jw', { types: ['all'], suits: ['heart'] }, '无懈可击');
    expect(r).toBeUndefined(); // K4(只删①)本例放行=红
    expect(game.getPlayer('p2')!.equipment.armor?.id).toBe('eq-jw'); // K4 下:卸槽+入堆
  });

  it('钉(直调,守 H2②):named+suits 具名窗素材异花色+合法 asName → 虚拟牌 suits 复检拒(K3 单删②即红)', async () => {
    // ♥闪对 ♠杀窗(named slash):①具名窗 gate 放行,武圣(red)授权成立,
    // 唯 ②「虚拟牌继承素材花色 vs 窗 suits 复检」拒(♥≠♠)。K3(只删②)本例放行=红。
    // 载体必须真持授权技——本文件 makeGame 无赵云(龙胆),假绿陷阱(F056 f032-b3
    // 换错座次同款):授权层拒≠②拒,突变 K3 亲跑 9/9 全绿实锤后换武圣载体。
    // named+suits 窗当下无活调用方(火攻=all/无懈窗无 suits)——未来窗防御钉。
    setHand(game, 'p1', [makeCard('gy-s', '闪', 'basic', undefined, 'heart', 3)]);
    const r = await game.takeResponseCard('p1', 'gy-s', { types: ['slash'], suits: ['spade'] }, '杀');
    expect(r).toBeUndefined(); // K3(只删②)本例放行=红
    expect(game.getPlayer('p1')!.hand.some((c) => c.id === 'gy-s')).toBe(true);
  });
});

describe('F055 同族审计 绿钉:干净面回归护栏', () => {
  let game: Game;

  beforeEach(() => {
    game = makeGame();
  });

  it('钉(拼点):伪造装备区 id 应答 → 服务端 hand.find 单点拒,pindian null', async () => {
    setHand(game, 'p1', [makeCard('h-s', '杀', 'basic', undefined, 'spade', 7)]);
    setHand(game, 'p2', [makeCard('h-s2', '闪', 'basic', undefined, 'heart', 4)]);
    equipTo(game, 'p1', makeCard('eq-s', '青釭剑', 'equip', 'weapon', 'spade', 6));
    game.setResponseProvider(
      makeStubProvider([
        (prompt) =>
          prompt.title === '拼点'
            ? { type: 'respondCard', card: makeCard('eq-s', '青釭剑', 'equip', 'weapon', 'spade', 6) }
            : undefined,
      ]),
    );
    const r = await game.pindian('p1', 'p2');
    expect(r).toBeNull(); // pickPindianCard hand.find 不中装备 id → 发起方选牌失败
    expect(game.getPlayer('p1')!.equipment.weapon?.id).toBe('eq-s');
  });

  it('钉(解围 M2):无懈窗具名 transform 装备素材合法链不破——卸槽+入堆恰 1 条', async () => {
    equipTo(game, 'p2', makeCard('eq-s', '青釭剑', 'equip', 'weapon', 'spade', 6));
    const discardBefore = game.getState().discardPile.length;
    const r = await game.takeResponseCard('p2', 'eq-s', { types: ['nullify'] }, '无懈可击');
    expect(r?.name).toBe('无懈可击'); // C5 虚拟牌 name 轴
    expect(r?.suit).toBe('spade'); // C5 suit 继承素材
    expect(game.getPlayer('p2')!.equipment.weapon).toBeUndefined(); // 卸槽
    expect(game.getState().discardPile.length).toBe(discardBefore + 1); // 素材入堆恰 1 条
  });

  it('钉(解围 M3):无懈窗具名 transform 手牌素材拒(zones=[equip] 不含 hand)', async () => {
    setHand(game, 'p2', [makeCard('h-s', '杀', 'basic', undefined, 'spade', 7)]);
    const r = await game.takeResponseCard('p2', 'h-s', { types: ['nullify'] }, '无懈可击');
    expect(r).toBeUndefined();
    expect(game.getPlayer('p2')!.hand.some((c) => c.id === 'h-s')).toBe(true); // 零消耗
  });
});
