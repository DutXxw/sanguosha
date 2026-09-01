/**
 * 甲·离间(貂蝉技)——Decision Packet 甲项;review P1 退回修单,2026-09-02。
 * 官方语义(三国杀官网貂蝉页一手,review 双源核实):
 *   出牌阶段限一次,你可以弃置一张牌并选择两名其他男性角色,
 *   然后令其中一名男性角色视为对另一名男性角色使用一张【决斗】。
 * (退回版曾实现为"视为使用杀"——pre-existing def 描述写错,主效果未做双源核实;
 *   决斗=双方轮流打出杀先断者受伤,杀=单向攻击+闪,机制级差异。)
 *
 * 实现要点:
 * - def 在 standardHeroes 在案但 applyCost 的 chooseTarget 只验候选不收集目标,
 *   决斗博弈链也非声明式 effect 可表达——走自定义 handler(本文件)。
 * - 协议约定:targetIds[0]=出决斗者(被迫视为使用决斗),targetIds[1]=决斗目标。
 *   点击序即角色序,client 有同序提示。
 * - handler 为 async:决斗轮流打杀链必须 await(V2-K await 闭环教训)。
 * - cost 官方口径"弃置一张牌"含装备区(P2a 修正,同缔盟 ownIds 范式)。
 * - V2-A provider 不可信原则:server useSkill 路由不校验持有者/回合——
 *   全部权威校验收口在本 handler,先验证后变更(零部分执行)。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill, markOncePerTurn, ONCE_PER_TURN_KEY } from './SkillResolver.js';

export const LIJIAN_SKILL_ID = 'lijian';

// ONCE_PER_TURN_KEY / markOncePerTurn / heroHasSkill 已晋升 SkillResolver 共享
// (乙·缔盟为第二个消费者,单一真相源;本文件仅消费不再本地定义)

export function createLijianHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的出牌阶段(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 限一次(通用 oncePerTurnSkills 态,nextTurn 重置)
    const once = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
    if (once.has(`${player.id}:${def.id}`)) return { executed: false };

    // 轴3 目标:恰两名互异的存活男性"其他角色";[0]=出决斗者 [1]=决斗目标
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 2) return { executed: false };
    const [duelistId, victimId] = targetIds;
    if (duelistId === victimId) return { executed: false };
    if (duelistId === player.id || victimId === player.id) return { executed: false };
    const duelist = game.getPlayer(duelistId);
    const victim = game.getPlayer(victimId);
    if (!duelist || !victim || duelist.isDead || victim.isDead) return { executed: false };
    if (duelist.gender !== 'male' || victim.gender !== 'male') return { executed: false };
    // 空城族:决斗目标不能成为决斗的目标(cannotBeTarget 决斗轴;
    // 出决斗者是使用者非目标,不受空城限制)
    const effectResolver = game.getCardEffectResolver();
    if (!effectResolver.canBeForcedDuelTarget(victim)) return { executed: false };

    // 轴4 cost:恰一张自己的牌(手牌或装备区;官方"弃置一张牌"任意牌口径,
    // 判定区不参与)。provider 不可信:外来/他人 id 一律拒绝。
    const cardIds = (event.data.cardIds as string[]) ?? [];
    if (cardIds.length !== 1) return { executed: false };
    const costId = cardIds[0];
    const ownIds = new Set<string>(player.hand.map((c) => c.id));
    for (const equip of Object.values(player.equipment)) {
      if (equip) ownIds.add(equip.id);
    }
    if (!ownIds.has(costId)) return { executed: false };

    // ── 变更段(校验全过,零部分执行自此向下)──
    const discarded = game.discardCards(player.id, [costId]);
    if (discarded.length !== 1) return { executed: false }; // 权威弃牌失败=未弃置,不继续
    markOncePerTurn(game, player.id, def.id);

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      duelSource: duelist.id,
      duelTarget: victim.id,
    });

    // 无懈只抵决斗效果,不回滚离间本身(限一次已消耗/cost 已弃)——
    // resolveForcedDuel 返回 cancelled 时技能仍算发动成功
    await effectResolver.resolveForcedDuel(duelist, victim);
    return {
      executed: true,
      data: { duelSource: duelist.id, duelTarget: victim.id, discardedCount: 1 },
    };
  };
}

export function registerLijianHandler(resolver: SkillResolver): void {
  resolver.registerHandler(LIJIAN_SKILL_ID, createLijianHandler());
}
