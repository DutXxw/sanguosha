// F043 批3:AI 交牌人策略(spec OQ-C 兑现——「AI 交牌人策略(给不给/给哪张)另批立项」)
// 批1/批2 后黄天 human 全链已通(引擎 giveCard 交牌人轴+client 交牌入口),
// 但 AIDecisionEngine.decideSkillUsage 是 owner-centric(只遍历自己 hero 的
// skills),黄天=张角主公技,交牌人侧零候选=AI 永远不发动,离线局黄天对 AI
// 群角色仍是死技。
//
// 设计定型(实勘 2026-09-28):
// - 资格轴单源=engine checkActorAxisGate 原样复用(mode_gate/phase_gate/no_owner/
//   self_submit 全在内)——AI 层零镜像漂移,引擎权威不复制
// - faction 预过滤(player.faction==='qun'):官方「群势力」轴在 canTrigger 的
//   matchFilter 层,不在 gate——AI 不预过滤则每次 do-loop 20 轮空转
// - once 态预检(ONCE_PER_TURN_KEY,zhihengUsed 同构):once 拒绝不烧额度,不预检
//   同样 do-loop
// - 策略轴①身份意愿:反贼不资敌(张角主公=反贼的胜利障碍,交闪=资敌);忠臣给;
//   内奸给(filterEnemies「先帮主公清场」既有策略同构)
// - 策略轴②选牌:闪电优先(cardValue=1 近乎死牌,shouldPlayLightning 赌雷门严苛,
//   交出=卸雷+资主);闪需冗余(hand≥2 闪)且 hp>2(discardValue lowHp 保防御同构)
//
// 红相预期(实现前):decideHuangtianGive 不存在+decidePlayPhase 无 hook = 全红;
// 红先绿后纪律:每钉先红后绿。
import { describe, it, expect } from 'vitest';
import { Game, AIDecisionEngine } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';
import { ONCE_PER_TURN_KEY } from '../src/skills/SkillResolver.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  suit: Card['suit'] = 'heart',
  number = 1,
): Card {
  return { id, name, suit, number, type };
}

const FACTIONS: Record<string, string> = {
  zhangjiao: 'qun',
  huatuo: 'qun',
  lvbu: 'qun',
  guanyu: 'shu',
  caocao: 'wei',
  sunquan: 'wu',
};

/** 身份局确定性:shuffleIdentities 缺省 false → seat0=lord,
 * IDENTITY_5=[lord,loyalist,rebel,rebel,spy](f043 批1 夹具同源)。 */
function makeGame(mode: 'identity-5' | '1v1', heroIds: string[]): Game {
  const players: PlayerConfig[] = heroIds.map((heroId, i) => ({
    id: `p${i}`,
    name: heroId,
    heroId,
    faction: FACTIONS[heroId] ?? 'qun',
  }));
  const game = new Game({ players, mode });
  game.start();
  return game;
}

/** F1:p1=华佗(qun,loyalist) p2=曹操(wei,rebel) p3=孙权(wu,rebel) p4=吕布(qun,spy) */
const F1 = ['zhangjiao', 'huatuo', 'caocao', 'sunquan', 'lvbu'];
/** F2:p1=关羽(shu,loyalist)——非群势力交牌人轴 */
const F2 = ['zhangjiao', 'guanyu', 'huatuo', 'sunquan', 'caocao'];
/** F3:p2=吕布(qun,rebel)——群势力反贼(策略意愿轴隔离面) */
const F3 = ['zhangjiao', 'huatuo', 'lvbu', 'caocao', 'sunquan'];

describe('F043 批3:黄天 AI 交牌人策略——给不给(资格+意愿轴)', () => {
  it('反贼不资敌:群势力反贼手握闪电也 → null(张角主公=胜利障碍)', () => {
    const game = makeGame('identity-5', F3);
    game.getPhaseMachine().jumpTo('play');
    const p2 = game.getPlayer('p2')!; // lvbu qun rebel
    expect(p2.identity).toBe('rebel');
    expect(p2.faction).toBe('qun');
    p2.hand = [makeCard('ai_t5_sd', '闪电', 'basic', 'spade', 1)];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p2)).toBeNull();
  });

  it('非群势力 → null(官方「群势力」轴;AI 预过滤防 canTrigger 层 do-loop)', () => {
    const game = makeGame('identity-5', F2);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!; // guanyu shu loyalist
    expect(p1.identity).toBe('loyalist');
    expect(p1.faction).toBe('shu');
    p1.hand = [makeCard('ai_t7_sd', '闪电', 'basic', 'spade', 1)];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });

  it('once 键已占用 → null(once 拒绝不烧额度,预检防 do-loop,zhihengUsed 同构)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ai_t8_sd', '闪电', 'basic', 'spade', 1)];
    const seeded =
      (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string> | undefined) ?? new Set<string>();
    seeded.add('p1:huangtian');
    game.setExtraState(ONCE_PER_TURN_KEY, seeded);

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });

  it('张角已死 → null(资格门 no_owner,findSkillOwner 单源)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p0 = game.getPlayer('p0')!;
    const p1 = game.getPlayer('p1')!;
    p0.isDead = true;
    p1.hand = [makeCard('ai_t9_sd', '闪电', 'basic', 'spade', 1)];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });

  it('1v1 → null(资格门 mode_gate,F042 OQ-A gate 前维持死技不抢跑)', () => {
    const game = makeGame('1v1', ['zhangjiao', 'huatuo']);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ai_t10_sd', '闪电', 'basic', 'spade', 1)];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });
});

describe('F043 批3:黄天 AI 交牌人策略——给哪张(选牌轴)', () => {
  it('内奸帮主公:群势力内奸手握闪电 → 发动(filterEnemies 先帮主公策略同构)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p4 = game.getPlayer('p4')!; // lvbu qun spy
    expect(p4.identity).toBe('spy');
    const shandian = makeCard('ai_t6_sd', '闪电', 'basic', 'spade', 1);
    p4.hand = [shandian];

    const engine = new AIDecisionEngine(game);
    const action = engine.decideHuangtianGive(p4);
    expect(action).not.toBeNull();
    expect(action!.skillId).toBe('huangtian');
    expect(action!.cardIds).toEqual([shandian.id]);
  });

  it('忠臣+手握闪和闪电:闪电优先(cardValue=1 卸雷,不占赌雷门)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!; // huatuo qun loyalist
    const shan = makeCard('ai_t1_shan', '闪', 'basic');
    const shandian = makeCard('ai_t1_sd', '闪电', 'basic', 'spade', 1);
    p1.hand = [shan, shandian];

    const engine = new AIDecisionEngine(game);
    const action = engine.decideHuangtianGive(p1);
    expect(action).not.toBeNull();
    expect(action!.skillId).toBe('huangtian');
    expect(action!.cardIds).toEqual([shandian.id]); // 闪电优先于闪
  });

  it('忠臣+冗余闪(≥2):给一张(hp>2 防御底仓保全)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    const shan1 = makeCard('ai_t2_s1', '闪', 'basic');
    const shan2 = makeCard('ai_t2_s2', '闪', 'basic', 'diamond', 2);
    p1.hand = [shan1, shan2];

    const engine = new AIDecisionEngine(game);
    const action = engine.decideHuangtianGive(p1);
    expect(action).not.toBeNull();
    expect(action!.cardIds).toEqual([shan1.id]);
  });

  it('忠臣+单闪 → null(防御底仓不破,自己还要留闪应敌)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ai_t3_shan', '闪', 'basic')];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });

  it('忠臣低血量(hp≤2)+冗余闪 → null(discardValue lowHp 保防御同构)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    p1.hp = 1;
    p1.hand = [
      makeCard('ai_t4_s1', '闪', 'basic'),
      makeCard('ai_t4_s2', '闪', 'basic', 'diamond', 2),
    ];

    const engine = new AIDecisionEngine(game);
    expect(engine.decideHuangtianGive(p1)).toBeNull();
  });
});

describe('F043 批3:decidePlayPhase 挂钩(出牌循环前交牌,零扰动回归)', () => {
  it('忠臣手握闪电:decidePlayPhase 返回黄天交牌(优先于自己赌雷出牌)', () => {
    const game = makeGame('identity-5', F1);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    const shandian = makeCard('ai_t11_sd', '闪电', 'basic', 'spade', 1);
    p1.hand = [shandian];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p1);
    expect(action.type).toBe('useSkill');
    expect(action.skillId).toBe('huangtian');
    expect(action.cardIds).toEqual([shandian.id]);
  });

  it('1v1 局 decidePlayPhase 零扰动:hook 恒 null,走原路径(不返回黄天)', () => {
    const game = makeGame('1v1', ['zhangjiao', 'huatuo']);
    game.getPhaseMachine().jumpTo('play');
    const p1 = game.getPlayer('p1')!;
    p1.hand = [makeCard('ai_t12_sd', '闪电', 'basic', 'spade', 1)];

    const engine = new AIDecisionEngine(game);
    const action = engine.decidePlayPhase(p1);
    expect(action.skillId).not.toBe('huangtian');
  });
});
