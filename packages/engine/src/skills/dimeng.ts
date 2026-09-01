/**
 * 乙·缔盟(鲁肃技)——Decision Packet 乙项,2026-09-02。
 * 官方语义(双源:sanguosha.cn 官网鲁肃页一手 + 4399 三国杀OL 攻略):
 * 出牌阶段限一次,你可以选择两名其他角色并弃置X张牌(X为这两名角色手牌数的差),
 * 然后令这两名角色交换手牌。
 *
 * 实现要点:
 * - def 在 standardHeroes 在案但旧文案是无成本免费换——按官方口径修正为
 *   动态 X=手牌差;X=0 免弃;不足支付不能发动(官方"弃置X张牌"语境)。
 * - 弃置的是"牌"非"手牌"(官网措辞):手牌或装备区均可支付,判定区不参与
 *   (无官方口径支持主动弃判定区);discardCards 三区单点已支持,此处仅
 *   收窄 membership 校验面。
 * - 交换=两个目标 hand 数组引用互换,牌对象原样易主(零拷贝零 id 变动,
 *   server game:state 广播自然带出新归属)。
 * - 校验五轴与离间同构(持有权/回合存活/限一次/目标/cost),变更段零部分执行。
 * - 无响应链(缔盟不可被无懈,官方口径;亦无杀/闪交互)——handler 仍 async
 *   与 SkillHandler 契约同形,调用方 await 通路零特殊化。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler } from './SkillResolver.js';
import { heroHasSkill, markOncePerTurn, ONCE_PER_TURN_KEY } from './SkillResolver.js';
import type { SkillResolver } from './SkillResolver.js';

export const DIMENG_SKILL_ID = 'dimeng';

export function createDimengHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的出牌阶段(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 限一次(通用 oncePerTurnSkills 态,nextTurn 重置)
    const once = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
    if (once.has(`${player.id}:${def.id}`)) return { executed: false };

    // 轴3 目标:恰两名互异的存活"其他角色"(官方无性别轴)
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 2) return { executed: false };
    const [aId, bId] = targetIds;
    if (aId === bId || aId === player.id || bId === player.id) return { executed: false };
    const a = game.getPlayer(aId);
    const b = game.getPlayer(bId);
    if (!a || !b || a.isDead || b.isDead) return { executed: false };

    // 轴4 cost:X=|两名目标手牌数的差|;X=0 免弃;X>0 弃置恰 X 张自己的牌
    // (手牌或装备区;判定区不参与)。去重后数量必须精确等于 X——多弃/少弃/
    // 部分支付/伪 id 一律整体拒绝(provider 不可信,零部分执行)。
    const x = Math.abs(a.hand.length - b.hand.length);
    const rawIds = (event.data.cardIds as string[]) ?? [];
    const cardIds = [...new Set(rawIds)];
    if (cardIds.length !== x) return { executed: false };
    if (x > 0) {
      const ownIds = new Set<string>(player.hand.map((c) => c.id));
      for (const equip of Object.values(player.equipment)) {
        if (equip) ownIds.add(equip.id);
      }
      if (!cardIds.every((id) => ownIds.has(id))) return { executed: false };
    }

    // ── 变更段(校验全过,零部分执行自此向下)──
    if (x > 0) {
      const discarded = game.discardCards(player.id, cardIds);
      if (discarded.length !== x) return { executed: false }; // 权威弃牌失败=未弃置,不继续
    }
    markOncePerTurn(game, player.id, def.id);

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      targetA: a.id,
      targetB: b.id,
      discardedCount: x,
    });

    // 交换手牌:数组引用互换,牌对象原样易主
    const tmp = a.hand;
    a.hand = b.hand;
    b.hand = tmp;

    return {
      executed: true,
      data: { targetA: a.id, targetB: b.id, swappedCount: a.hand.length, discardedCount: x },
    };
  };
}

export function registerDimengHandler(resolver: SkillResolver): void {
  resolver.registerHandler(DIMENG_SKILL_ID, createDimengHandler());
}
