/**
 * operator 实测(2026-09-05 02:19,BACKLOG):「貂蝉的闭月没有生效」。
 * 根因(管家族观察命中:触发型技能链路系统性缺口,与奸雄 payload 断层同族):
 * Game 构造器 triggerSkills 只挂 damageAfter/cardResolved/healAfter/judgeBefore/
 * judgeAfter 五事件——phaseStart/phaseEnd 从未挂载,一切 phase 触发型技能
 * (闭月 phaseEnd:discard/英姿 phaseStart:draw)在真实对局流中静默不触发
 * (与 V2-D 判定锦囊「监听改显式调用」可达性缺口同构)。
 *
 * 本批三修:①挂载 phaseStart/phaseEnd → triggerSkills;②triggerSkills 加
 * active/limited 门禁——手动技(离间/反间/缔盟/好施 trigger 仅是时机装饰,
 * 靠 useSkill 手动通道)不可被自动触发,防挂载后 phaseStart:play 全族乱发;
 * ③闭月建模纠正:type active→passive(官方「结束阶段开始时你可以摸一张牌」
 * 是触发技非主动技,无玩家点击语义)+trigger 对齐官方口径 phaseStart:end。
 *
 * 语义留观:v1 无可选询问窗基建,「你可以」自动必发(先生效,精细化留后,
 * 与 AI v1 不发动观星留痕同款哲学)。
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/Game.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { PlayerConfig } from '../src/core/types.js';

function twoPlayerGame(heroA: string, heroB: string): Game {
  const players: PlayerConfig[] = [
    { id: 'p0', name: 'A', heroId: heroA, faction: 'shu' },
    { id: 'p1', name: 'B', heroId: heroB, faction: 'wei' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  game.start();
  return game;
}

/** 推进当前玩家的弃牌相位到结束相位(闭月官方触发点=结束阶段开始时) */
function advanceToDiscardEnd(game: Game): void {
  game.getPhaseMachine().jumpTo('discard');
  game.getPhaseMachine().nextPhase(); // discard exitPhase(phaseEnd:discard 旧口径) → enterPhase(end)(phaseStart:end 新口径)
}

describe('闭月真流(operator 实测:没生效)', () => {
  it('RED:结束阶段开始时貂蝉自动摸1(旧码 phaseStart/phaseEnd 未挂载,静默不触发)', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const before = diaochan.hand.length;

    advanceToDiscardEnd(game);

    expect(diaochan.hand.length).toBe(before + 1);
  });

  it('end 相位终态单次语义:进入后机器 ended,二次推进 no-op 不重复摸牌', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const before = diaochan.hand.length;

    advanceToDiscardEnd(game);
    expect(diaochan.hand.length).toBe(before + 1);

    // PhaseMachine.nextPhase 对 end 是终态分支(enterPhase(end) 后立即
    // exitPhase + state='ended'),后续 jumpTo/nextPhase 被状态守卫拦为
    // no-op——闭月至多摸一次,引擎结构上不存在重复触发面
    advanceToDiscardEnd(game);
    expect(diaochan.hand.length).toBe(before + 1);
    expect(game.getPhaseMachine().isRunning()).toBe(false);
  });
});

describe('phase 事件面手动技门禁(挂载后 active/zhu 不被自动触发)', () => {
  it('好施(active/phaseStart:draw/无 cost)不被自动摸牌——门禁首拦直钉(突变检测器)', () => {
    // 好施无 cost,effect 直通 resolveFromDefinition:门禁删掉即自动+2,
    // 是门禁语义的有效突变检测器(handler 轴校验兜不了底)
    const game = twoPlayerGame('lusu', 'caocao');
    const lusu = game.getPlayer('p0')!;
    const before = lusu.hand.length;

    game.getPhaseMachine().jumpTo('draw'); // emit phaseStart{draw}

    expect(lusu.hand.length).toBe(before); // 门禁在:好施不自动发
  });

  it('离间(active/带 cost)不被自动结算——挂载后 phaseStart:play 零行为痕迹', () => {
    const game = twoPlayerGame('diaochan', 'caocao');
    const diaochan = game.getPlayer('p0')!;
    const handBefore = [...diaochan.hand.map((c) => c.id)];
    const others = game.getAlivePlayers().filter((p) => p.id !== 'p0');

    // 挂载后 phaseStart:play 会派发给 triggerSkills——离间若被自动 resolve,
    // 会自动弃牌+自动选男性目标强制决斗(行为灾难);双保险:canTrigger 门禁
    // 首拦,handler 五轴校验兜底(自动触发无目标输入,目标轴必拒)
    game.getPhaseMachine().jumpTo('play');

    expect(diaochan.hand.map((c) => c.id)).toEqual(handBefore); // 零弃牌
    for (const p of others) {
      expect(p.isDead).toBe(false); // 无强制决斗结算痕迹
    }
  });
});
