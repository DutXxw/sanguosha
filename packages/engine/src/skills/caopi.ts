/**
 * F039 批5c:曹丕——放逐(受伤令一名其他角色翻面并摸X张,X=已损失体力值)。
 * 行殇(killPlayer 显式拦截)与颂威(performJudge 显式驱动)的驱动器在 Game 本体
 * (doXingshangWindow/doSongweiWindow,据守 doJushouWindow 同形态)——本文件只承载
 * 放逐的 handler 注册面(节命 xunyu.ts 同构:damageAfter 标准被动路由)。
 *
 * 官方口径(operator 000475 一手贴文,spec 定案#4/#7):
 *   放逐:「当你受到伤害后，你可以令一名其他角色翻面，并令其摸X张牌（X为你已损失体力值）。」
 *   行殇:「当其他角色死亡时，你可以获得其所有牌。」(三区全夺,OQ2 定案)
 *   颂威:「主公技，当其他魏势力角色的黑色判定牌生效后，其可以令你摸一张牌。」
 *
 * 实现要点:
 * - 放逐:damageAfter V2-H holder 过滤既有族(仅被打者本人触发,零 SkillResolver 改动);
 *   单窗单发(官方「受到伤害后」每伤害事件一发,非节命逐点循环——贴文无「每当」);
 *   X=maxHp-hp handler 时点快照(受伤结算后,AC-3 钉);翻面=turnOver toggle 同构
 *   (F003 :802-808 已翻面目标再翻=翻回,官方翻面 toggle 语义);窗=chooseTarget 复合窗
 *   (节命 F034 修正同款:「你可以」=可选+自由选,目标=其他角色故 allowSelfTarget 省略),
 *   放弃/超时/缺省/多应答/非法目标=不发动(V2-A provider 不可信引擎权威复检)。
 * - AI:F034 保守——三 provider 对 chooseTarget default 早退=不发动,零新增 AI 代码。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { GamePrompt } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';

export const FANGZHU_SKILL_ID = 'fangzhu';

export function createFangzhuHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权(canTrigger damageAfter holder 过滤已保证仅被打者本人,双保险=节命同款)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };
    if (player.isDead) return { executed: false };
    // F060 纵深守卫:非运行局不开窗(D1b 终局形态纵深;根因修后致死路径已不发
    // damageAfter,本门防其余漂移路径)
    if (game.getStatus() !== 'running') return { executed: false };

    // X 快照:已损失体力值=handler 时点 maxHp-hp(受伤结算后,AC-3)
    const x = player.maxHp - player.hp;

    // 发动+选目标复合窗(节命 F034 修正同款):「你可以令一名其他角色」=可选发动+
    // 玩家自由选目标;目标=其他角色,allowSelfTarget 省略(client 可点集不含自己)。
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `是否发动【放逐】？点击一名其他角色，其翻面并摸X张牌（X为你已损失的体力值：${x}）。（放弃则不发动）`,
      minTargets: 1,
      maxTargets: 1,
      timeout: 30,
    };
    const resp = await game.getResponseManager().getProvider().askForResponse(prompt, player, game);
    // F060 纵深守卫(N-F058-G M-G1 同构):窗等待期中途断局/被打者死亡漂移不可信,
    // post-await 复检,漂移一律不发动(D1a 死人弹窗形态的纵深防线)
    if (game.getStatus() !== 'running' || player.isDead) {
      return { executed: true, data: { declined: true } };
    }
    // 放弃/超时/缺省/多应答=不发动(雷击 askForSkillTarget 严格 length===count 同判)
    const targetIds = resp.targetIds ?? [];
    if (targetIds.length !== 1) return { executed: true, data: { declined: true } };
    // provider 不可信(V2-A):死人/自己/不存在 id 零副作用不发动
    const target = game.getPlayer(targetIds[0]);
    if (!target || target.isDead || target.id === player.id) {
      return { executed: true, data: { declined: true } };
    }

    // 翻面 toggle(F003 turnOver 原语同构:置反+turnedOver 载荷经 skillTriggered 下发)
    target.isTurnedOver = !target.isTurnedOver;
    // 摸X张(X=快照值;受伤后恒≥1,防御 0/负值零副作用)
    let drew = 0;
    if (x > 0) {
      drew = game.drawCards(target.id, x).length;
    }
    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      target: target.id,
      turnedOver: target.isTurnedOver,
      data: { x, drew, targetId: target.id },
    });
    return { executed: true, data: { x, drew, targetId: target.id } };
  };
}

export function registerCaopiHandlers(resolver: SkillResolver): void {
  resolver.registerHandler(FANGZHU_SKILL_ID, createFangzhuHandler());
}
