/**
 * 甲·离间(貂蝉技)——Decision Packet 甲项,2026-09-01。
 * 官方语义:出牌阶段限一次,你可以弃置一张牌并选择两名男性角色,
 * 视为对其中一名男性角色使用一张【杀】。
 *
 * 实现要点:
 * - def 在 standardHeroes L448 在案但 applyCost 的 chooseTarget 只验候选不收集目标,
 *   强制出牌链也非声明式 effect 可表达——走自定义 handler(本文件)。
 * - 协议约定:targetIds[0]=出杀者(被迫视为使用杀),targetIds[1]=被杀者。
 *   点击序即角色序,client 有同序提示。
 * - handler 为 async:杀的闪/八卦阵/贯石斧/青龙偃月刀响应链必须 await
 *   (V2-K await 闭环教训——fire-and-forget 会让 server 拿到中间态)。
 * - V2-A provider 不可信原则:server useSkill 路由不校验持有者/回合——
 *   全部权威校验收口在本 handler,先验证后变更(零部分执行)。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { getHeroById } from '../heroes/standardHeroes.js';

export const LIJIAN_SKILL_ID = 'lijian';

/** 通用"出牌阶段限一次"态——键为 `${playerId}:${skillId}`,nextTurn 整体重置。
 *  制衡等后续限一次技能可直接复用,不再各自造轮子。 */
export const ONCE_PER_TURN_KEY = 'oncePerTurnSkills';

export function markOncePerTurn(game: Game, playerId: string, skillId: string): void {
  const set = new Set<string>(
    ((game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? []) as Iterable<string>,
  );
  set.add(`${playerId}:${skillId}`);
  game.setExtraState(ONCE_PER_TURN_KEY, set);
}

function holderHasSkill(game: Game, player: Player, skillId: string): boolean {
  const hero = getHeroById(player.heroId) ?? game.getHeroRegistry()?.getHero(player.heroId);
  return !!hero?.skills.some((s) => s.id === skillId);
}

export function createLijianHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!holderHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的出牌阶段(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 限一次(通用 oncePerTurnSkills 态,nextTurn 重置)
    const once = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
    if (once.has(`${player.id}:${def.id}`)) return { executed: false };

    // 轴3 目标:恰两名互异的存活男性"其他角色";[0]=出杀者 [1]=被杀者
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 2) return { executed: false };
    const [strikerId, victimId] = targetIds;
    if (strikerId === victimId) return { executed: false };
    if (strikerId === player.id || victimId === player.id) return { executed: false };
    const striker = game.getPlayer(strikerId);
    const victim = game.getPlayer(victimId);
    if (!striker || !victim || striker.isDead || victim.isDead) return { executed: false };
    if (striker.gender !== 'male' || victim.gender !== 'male') return { executed: false };
    // 空城族:被杀者不能成为杀的目标(cannotBeTarget 修改器,官方离间 FAQ 同口径)
    const effectResolver = game.getCardEffectResolver();
    if (!effectResolver.canBeSlashTargetForced(victim)) return { executed: false };

    // 轴4 cost:恰一张手牌(先验证,尚未变更)
    const cardIds = (event.data.cardIds as string[]) ?? [];
    if (cardIds.length !== 1) return { executed: false };
    const costId = cardIds[0];
    if (!player.hand.some((c) => c.id === costId)) return { executed: false };

    // ── 变更段(校验全过,零部分执行自此向下)──
    const discarded = game.discardCards(player.id, [costId]);
    if (discarded.length !== 1) return { executed: false }; // 权威弃牌失败=未弃置,不继续
    markOncePerTurn(game, player.id, def.id);

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      slashSource: striker.id,
      slashTarget: victim.id,
    });

    await effectResolver.resolveForcedSlash(striker, victim);
    return {
      executed: true,
      data: { slashSource: striker.id, slashTarget: victim.id, discardedCount: 1 },
    };
  };
}

export function registerLijianHandler(resolver: SkillResolver): void {
  resolver.registerHandler(LIJIAN_SKILL_ID, createLijianHandler());
}
