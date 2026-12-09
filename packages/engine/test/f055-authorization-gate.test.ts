// F055 回审修单批:引擎授权洞家族 B1/B2/B3a/B3b(砚砚 000266 探针实证——判定因
// 429 未落盘,发现清单自 thread 外化;单一根因面=useCard 素材域守门不足)。
// spec: docs/features/F055-transform-equip-material.md(修单批节)。
//
// 洞清单(全部「伪造载荷可达」,client handleEquipClick 门不是授权防线):
// - B2(最重):useCard(已装备牌, 无 asName) 真名使用装备区素材放行——consume 分支
//   unequip+discardOne 后 resolve 装备分支(keeper)又装回槽位=牌仍装备+弃堆复制;
//   连发 N 次=弃堆 N 份复制(装备无限复制洞)。
// - B1:装备素材 asName 转化消耗分支 discardOne(unequipped) 与 resolve 中央
//   discardToPile(虚拟牌)双写=弃牌堆同 id 两条(equip 原型+trick 虚牌),正常
//   结算与被无懈抵消两路同病;手牌对照(存量行为)=恰 1 条虚牌。
// - B3a:authorizeTransform 双雄动态分支缺 materialZone 判(官方「一张手牌」)——
//   装备区素材伪造载荷可达授权(静态循环 zones 轴有判,动态分支漏)。
// - B3b:prepareAsPlay 蛇矛分支①只验 extras 在手,主素材 rawCard 未验——蛇矛自身
//   当主素材=自毁入堆;八卦阵+手牌当杀=越权消耗装备(武器是蛇矛即可)。
//
// 修法(引擎单点权威,四刀):①useCard equip 素材无 asName 拒(官方「使用」恒手牌
// 语义;据守「弃手牌若为装备牌改为使用之」素材在手不受扰)②equip 消耗分支去
// discardOne(入堆由 resolve 中央单点)③双雄动态分支 materialZone==='hand' gate
// ④蛇矛分支 materialZone gate(轴判非位置判:canUseCard/resolve 双调用时点主素材
// 已离手,F032 批3 教训)。
// 正向护栏:奇袭黑装当过拆(合法 zones 轴转化)不误伤;双雄异色手牌当决斗存量链
// (f036-shuangxiong.test.ts)与急救红装当桃(f032-b4-transform-zones)全量回归守。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, Player, PlayerConfig } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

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

function discardEntriesOf(game: Game, id: string): Card[] {
  return (game.getState().discardPile as Card[]).filter((c) => c.id === id);
}

function makeGanningGame(): Game {
  const players: PlayerConfig[] = [
    { id: 'p1', name: '甘宁', heroId: 'ganning', faction: 'wu' },
    { id: 'p2', name: '曹操', heroId: 'caocao', faction: 'wei' },
    { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    { id: 'p4', name: '赵云', heroId: 'zhaoyun', faction: 'shu' },
    { id: 'p5', name: '华佗', heroId: 'huatuo', faction: 'qun' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  for (const p of game.getAlivePlayers()) p.hand = [];
  game.getPlayer('p2')!.hand = [makeCard('v1', '无中生有', 'trick', 'immediate', 'heart', 7)]; // 过拆合法目标(f055-transform-equip 同款)
  return game;
}

function makeRecordingProvider(responders: Record<string, { card: Card }>) {
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const spec = responders[player.id];
      if (spec && player.hand.some((c) => c.id === spec.card.id)) {
        // 无懈窗契约:checkNullify 显式判 response.type === 'nullify'(askForNullify
        // 路由 provider.askForResponse,filter types ['nullify'])
        return { playerId: player.id, type: 'nullify' as const, card: spec.card };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { provider };
}

describe('F055 修单批 B2:装备区素材真名使用拒(伪造 useCard 零副作用)', () => {
  it('红(砚砚 B2 实证):无转化技玩家 useCard(已装备牌, 无 asName) → 拒+装备不动+弃堆零复制', async () => {
    const game = makeGanningGame();
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    p2.hand = []; // 清掉夹具 v1,隔离变量
    const eq = makeCard('eq_caocao', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p2.equipment.weapon = eq;
    const hpBefore = p3.hp;
    const pileBefore = (game.getState().discardPile as Card[]).length;

    // 连发三次(砚砚探针形态):旧码全部 success+牌仍装备+弃堆 3 份复制
    for (let i = 0; i < 3; i++) {
      const r = await game.useCard('p2', 'eq_caocao', ['p3']);
      expect(r.success).toBe(false); // 旧码 true(真名使用装备区素材放行)
    }

    expect(p2.equipment.weapon).toBeDefined(); // 牌仍装备(旧码同,但旧码还复制)
    expect(discardEntriesOf(game, 'eq_caocao')).toHaveLength(0); // 旧码 3 条复制
    expect((game.getState().discardPile as Card[]).length).toBe(pileBefore); // 弃堆零增长
    expect(p3.hp).toBe(hpBefore); // 目标零扰动
  });

  it('钉(据守不受扰):手牌装备类卡真名「改为使用之」走 hand 命中优先,gate 不误伤', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    const crossbow = makeCard('cb1', '诸葛连弩', 'equip', 'weapon', 'club', 1);
    p1.hand = [crossbow];

    const r = await game.useCard('p1', 'cb1', [], { allowOutsidePlayPhase: true });

    expect(r.success).toBe(true); // 据守链形态:手牌装备类卡改用→装备区
    expect(p1.hand).toHaveLength(0);
    expect(p1.equipment.weapon?.id).toBe('cb1'); // 装备分支 keeper:换区不弃
  });
});

describe('F055 修单批 B1:装备素材转化入堆恰一次(双写修复)', () => {
  it('红(砚砚 B1 实证·正常结算):奇袭黑装当过拆 → 弃堆该 id 恰 1 条且 type=trick', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    const eq1 = makeCard('eq1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p1.equipment.weapon = eq1;

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true);
    expect(p1.equipment.weapon).toBeUndefined(); // 恰离区一次
    const entries = discardEntriesOf(game, 'eq1');
    expect(entries).toHaveLength(1); // 旧码 2 条(equip 原型+trick 虚牌)
    // F055 复审 R3 翻转(规则变更随批更新):旧断言 type='trick' 钉的是虚拟牌落堆形态
    // ——R3 收口后入堆=实体素材牌(官方规则集3.0 专题二「实体牌不会变成虚拟牌名」),
    // 本钉守恒断言(恰 1 条)不变,形态断言随批翻转。
    expect(entries[0]?.type).toBe('equip'); // 中央 discardToPile 落的是实体素材牌(R3)
  });

  it('红(砚砚 B1 实证·被无懈抵消路):过拆被无懈 → 弃堆该 id 仍恰 1 条', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    const eq1 = makeCard('eq1', '青釭剑', 'equip', 'weapon', 'spade', 6);
    p1.equipment.weapon = eq1;
    const wx = makeCard('wx1', '无懈可击', 'trick', 'immediate', 'heart', 1);
    game.getPlayer('p2')!.hand = [wx];
    const { provider } = makeRecordingProvider({ p2: { card: wx } });
    game.setResponseProvider(provider);

    const r = await game.useCard('p1', 'eq1', ['p2'], { asName: '过河拆桥' });

    expect(r.success).toBe(true);
    expect((r.result as { cancelled?: boolean })?.cancelled).toBe(true); // 抵消成立
    expect(p1.equipment.weapon).toBeUndefined(); // 素材仍被消耗(打出即消耗,无懈只抵效果)
    const entries = discardEntriesOf(game, 'eq1');
    expect(entries).toHaveLength(1); // 旧码 2 条
    expect(entries[0]?.type).toBe('equip'); // F055 复审 R3 翻转:入堆=实体素材牌
  });
});

describe('F055 修单批 B3b:蛇矛双素材模型主素材限手牌', () => {
  it('红(砚砚 B3b-1 实证):蛇矛自身当主素材 → 拒+蛇矛不毁(自毁洞)', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    const spear = makeCard('spear1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12);
    p1.equipment.weapon = spear;
    const handCard = makeCard('b1', '桃', 'basic', undefined, 'heart', 3);
    p1.hand = [handCard];

    const r = await game.useCard('p1', 'spear1', ['p2'], {
      asName: '杀',
      extraMaterialIds: ['b1'],
    });

    expect(r.success).toBe(false); // 旧码 true(蛇矛被卸槽入堆=自毁)
    expect(p1.equipment.weapon?.id).toBe('spear1'); // 蛇矛仍在装备区
    expect(p1.hand).toHaveLength(1); // extras 不动(整单拒绝零副作用)
    expect(discardEntriesOf(game, 'spear1')).toHaveLength(0);
  });

  it('红(砚砚 B3b-2 实证):武器是蛇矛+八卦阵当主素材 → 拒+八卦阵不越权消耗', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('spear1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12);
    p1.equipment.armor = makeCard('bagua1', '八卦阵', 'equip', 'armor', 'spade', 2);
    const handCard = makeCard('b1', '桃', 'basic', undefined, 'heart', 3);
    p1.hand = [handCard];
    const p2 = game.getPlayer('p2')!;
    const hpBefore = p2.hp;

    const r = await game.useCard('p1', 'bagua1', ['p2'], {
      asName: '杀',
      extraMaterialIds: ['b1'],
    });

    expect(r.success).toBe(false); // 旧码 true(八卦阵被消耗+对方掉血=越权成立)
    expect(p1.equipment.armor?.id).toBe('bagua1'); // 八卦阵仍在
    expect(p1.hand).toHaveLength(1);
    expect(p2.hp).toBe(hpBefore);
  });

  it('钉(合法链不误伤):蛇矛+两张手牌当杀照常(主素材在手)', async () => {
    const game = makeGanningGame();
    const p1 = game.getPlayer('p1')!;
    p1.equipment.weapon = makeCard('spear1', '丈八蛇矛', 'equip', 'weapon', 'spade', 12);
    const m1 = makeCard('m1', '桃', 'basic', undefined, 'heart', 3);
    const m2 = makeCard('m2', '闪', 'basic', undefined, 'diamond', 5);
    p1.hand = [m1, m2];

    const r = await game.useCard('p1', 'm1', ['p2'], { asName: '杀', extraMaterialIds: ['m2'] });

    expect(r.success).toBe(true);
    expect(p1.hand).toHaveLength(0); // 双素材均消耗
    expect(p1.equipment.weapon?.id).toBe('spear1'); // 蛇矛本体不动
  });
});

describe('F055 修单批 B3a:双雄动态当决斗授权素材域限手牌', () => {
  // 双雄夹具(f036-shuangxiong 同构):1v1+optionalConfirm activate 脚本
  async function makeShuangxiongGame(): Promise<{ game: Game; judgeColor: string }> {
    const players: PlayerConfig[] = [
      { id: 'p0', name: '先手', heroId: 'yanliangwenchou', faction: 'qun' },
      { id: 'p1', name: '后手', heroId: 'caocao', faction: 'wei' },
    ];
    const game = new Game({ players, mode: '1v1' });
    game.setResponseProvider({
      askForResponse: async (prompt, player) => {
        if (player.id === 'p0' && prompt.type === 'optionalConfirm') {
          return { playerId: player.id, type: 'none', skillId: 'shuangxiong' };
        }
        return { playerId: player.id, type: 'none' };
      },
    });
    await game.start();
    const judgeColor = game.getExtraState('shuangxiongJudgeColor_p0') as string;
    return { game, judgeColor };
  }

  it('红(砚砚 B3a 实证):装备区异色牌伪造当决斗 → 拒+装备不动(静态循环有 zones 判,动态分支旧码漏)', async () => {
    const { game, judgeColor } = await makeShuangxiongGame();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const otherSuit = judgeColor === 'red' ? 'spade' : 'heart';
    const eq = makeCard('eq_dual', '青釭剑', 'equip', 'weapon', otherSuit, 6);
    p0.equipment.weapon = eq;
    const hpBefore = p1.hp;

    const r = await game.useCard('p0', 'eq_dual', ['p1'], { asName: '决斗' });

    expect(r.success).toBe(false); // 旧码 true(动态分支无 materialZone 判,装备被消耗+决斗结算)
    expect(p0.equipment.weapon?.id).toBe('eq_dual');
    expect(p1.hp).toBe(hpBefore);
  });

  it('钉(合法链不误伤):手牌异色当决斗照常(存量 f036 链同构)', async () => {
    const { game, judgeColor } = await makeShuangxiongGame();
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    const suit = judgeColor === 'red' ? 'spade' : 'heart';
    // makeCard 六参签名(id,name,type,subType,suit,number)——suit 传第 5 位(f036
    // 四参签名 id,name,type,suit 风格会把 suit 落进 subType,花色错位=同色假阳)
    const mat = makeCard('mat_h', '杀', 'basic', undefined, suit);
    p0.hand = [mat];
    const hpBefore = p1.hp;

    const r = await game.useCard('p0', 'mat_h', ['p1'], { asName: '决斗' });

    expect(r.success).toBe(true);
    expect(p0.hand).toHaveLength(0);
    expect(p1.hp).toBe(hpBefore - 1); // 桩 provider 不出杀 → 决斗伤害落地(存量语义)
  });
});
