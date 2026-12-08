/**
 * 义绝(界关羽技)——F052 批2,F051 OQ3 拆批定案兑现(2026-12-02)。
 * 官方语义(BWIKI 修改记录页正式版,spec §官方口径 勘正1):
 *   出牌阶段限一次,你可以弃置一张牌,令一名其他角色展示一张手牌。
 *   若此牌为红色,你获得此牌且你可以令其回复1点体力;
 *   若此牌为黑色,本回合:其所有非锁定技失效且不能使用或打出手牌、
 *   你使用♥️【杀】对其造成的伤害+1。
 *
 * 实现要点:
 * - def 在 standardHeroes 在案但「弃置→展示→双分支」交错交互流非声明式 effect
 *   可表达——走自定义 handler(fanjian/lijian/dimeng 同款骨架)。
 * - 展示窗=目标自选(OQ1 定案,火攻 askForFireAttackShow 同构窗型);必须展示
 *   (官方无弃权语义),缺省/非法兜底首张(据守/流离强制结算纪律)。
 * - 限一次走 def.limitOncePerTurn 通用轴(F021 声明式收口,resolve 入口统一门
 *   +成功路径自动占用),handler 不自查不重复 mark。
 * - V2-A provider 不可信原则:server useSkill 路由不校验持有者/回合——全部权威
 *   校验收口在本 handler,先验证后变更(零部分执行:目标无手牌/伪造 cost 一律
 *   在弃置之前拒绝)。
 * - 黑牌三态 extra-state 本回合生效,nextTurn 清理点同挂(slashUsedThisTurn_${id}
 *   per-player 先例;♥️+1 用 pair 集合键——双界关羽边角下加成只归锁定发起者)。
 * - 三轴消费点(本文件外):失效=SkillResolver.canTrigger 单点 gate(自动链/手动/AI
 *   三路同源);封手=Game.useCard/takeResponseCard/askForPeach 三钩点;
 *   ♥️+1=CardEffectResolver.resolveSlashSingleTarget 加性展开(实勘c)。
 */
import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';
import { heroDisplayNameOf } from '../core/heroDisplayName.js';

export const YIJUE_SKILL_ID = 'yijue';

/** 黑牌三态契约键(f052-yijue.test.ts 字面量同源,slashUsedThisTurn_${id} 先例) */
export const yijueSkillDisabledKey = (playerId: string): string => `yijueSkillDisabled_${playerId}`;
export const yijueHandLockedKey = (playerId: string): string => `yijueHandLocked_${playerId}`;
/** ♥️杀+1 pair 集合键:元素=`${发起者}:${目标}`——加成只归锁定发起者(双界关羽边角) */
export const YIJUE_BONUS_PAIRS_KEY = 'yijueSlashBonusPairs';

export function isYijueSkillDisabled(game: Game, playerId: string): boolean {
  return game.getExtraState(yijueSkillDisabledKey(playerId)) === true;
}

/**
 * F052 nit4c:失效轴单源谓词——「holder 被义绝黑牌禁技 且 skill 非锁定」=整技不可用
 * (官方「其所有非锁定技失效」,locked 豁免与 canTrigger gate 同形)。
 * 全仓失效判定收口:canTrigger 单点(SkillResolver)是自动链/手动/AI 三路权威;
 * **显式驱动器**(playAs 授权·下发/涅槃资格/流离/颂威/行殇)不经 canTrigger,一律
 * 先过本谓词再开窗/授权——新增显式驱动窗接这里,禁止再手写键名判定(spec
 * 「驱动器×失效门」矩阵关账)。
 */
export function isSkillInvalidated(
  game: Game,
  playerId: string,
  skill: Pick<SkillDefinition, 'type'>,
): boolean {
  return skill.type !== 'locked' && isYijueSkillDisabled(game, playerId);
}

export function isYijueHandLocked(game: Game, playerId: string): boolean {
  return game.getExtraState(yijueHandLockedKey(playerId)) === true;
}

function bonusPairs(game: Game): Set<string> {
  return (game.getExtraState(YIJUE_BONUS_PAIRS_KEY) as Set<string>) ?? new Set<string>();
}

export function markYijueBonusPair(game: Game, sourceId: string, targetId: string): void {
  const pairs = new Set(bonusPairs(game));
  pairs.add(`${sourceId}:${targetId}`);
  game.setExtraState(YIJUE_BONUS_PAIRS_KEY, pairs);
}

export function hasYijueBonusPair(game: Game, sourceId: string, targetId: string): boolean {
  return bonusPairs(game).has(`${sourceId}:${targetId}`);
}

export function createYijueHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的回合(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴3 目标:恰一名其他存活角色+有手牌(「展示一张手牌」前提;不成立=整体拒
    // 零副作用,cost 不弃——限一次态未被占用,可换目标重发)
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 1) return { executed: false };
    const target = game.getPlayer(targetIds[0]!);
    if (!target || target.id === player.id || target.isDead) return { executed: false };
    if (target.hand.length === 0) return { executed: false };

    // 轴2 cost:恰一张,∈自己手牌∪装备区(官方「弃置一张牌」无限定,OQ5 zones
    // ['hand','equipment'];AI 载荷=cardIds 缔盟先例,缺载荷/伪造一律拒零副作用)
    const costIds = (event.data.cardIds as string[]) ?? [];
    if (!Array.isArray(costIds) || costIds.length !== 1) return { executed: false };
    const costId = costIds[0]!;
    const inHand = player.hand.some((c) => c.id === costId);
    let inEquip = false;
    for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
      if (player.equipment[slot]?.id === costId) {
        inEquip = true;
        break;
      }
    }
    if (!inHand && !inEquip) return { executed: false };

    // ── 变更段(零部分执行自此向下;技能已发动,窗应答缺省走确定性兜底而非回滚)──
    const responseManager = game.getResponseManager();

    // cost 弃置:discardCards 三区单点(手牌/装备同入口,装备卸槽+equipLost 链完整)
    const discarded = game.discardCards(player.id, [costId]);
    if (discarded.length !== 1) return { executed: false }; // 防御性:三区查无(理论不可达)

    // 窗:目标自选展示一张手牌(OQ1;必须展示,缺省/非法兜底首张)
    const { shownCard } = await responseManager.askForYijueShow(target, game);
    if (!shownCard) return { executed: false }; // 防御性:目标手牌已验非空

    const isRed = shownCard.suit === 'heart' || shownCard.suit === 'diamond';

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      target: target.id,
      costDiscarded: discarded[0]!.name,
      shownCardId: shownCard.id,
      shownCardName: shownCard.name,
      shownCardSuit: shownCard.suit,
      branch: isRed ? 'red' : 'black',
    });

    if (isRed) {
      // 红:获得此牌(真牌单源 splice+push;展示牌移交发起者手牌)
      const idx = target.hand.findIndex((c) => c.id === shownCard.id);
      let gainedId = shownCard.id;
      if (idx !== -1) {
        const [gained] = target.hand.splice(idx, 1);
        player.hand.push(gained);
        gainedId = gained.id;
      }
      // 可选回复:「你可以令其回复1点体力」——受伤才开窗(满血免窗免噪声),
      // 拒/超时=只获得不回复(askForSkillConfirm 可选窗先例,F034 纪律)
      let healed = false;
      if (target.hp < target.maxHp) {
        const resp = await responseManager.askForSkillConfirm(player, game, {
          skillId: def.id,
          skillName: def.name,
          hint: `（展示牌【${shownCard.name}】为红色，已获得。是否令 ${heroDisplayNameOf(target, game)} 回复1点体力？）`,
        });
        if (resp.skillId === def.id) {
          game.heal({ source: player.id, target: target.id, amount: 1 });
          healed = true;
        }
      }
      return {
        executed: true,
        data: { target: target.id, branch: 'red', gainedCardId: gainedId, healed },
      };
    }

    // 黑:三态本回合生效(nextTurn 回合域清理单点同挂;展示牌留目标手中——
    // 官方文本无获得语义,与红分支获得轴分叉)
    game.setExtraState(yijueSkillDisabledKey(target.id), true);
    game.setExtraState(yijueHandLockedKey(target.id), true);
    markYijueBonusPair(game, player.id, target.id);
    return { executed: true, data: { target: target.id, branch: 'black' } };
  };
}

export function registerYijueHandler(resolver: SkillResolver): void {
  resolver.registerHandler(YIJUE_SKILL_ID, createYijueHandler());
}
