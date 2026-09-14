/**
 * 反间(周瑜技)——operator 000333 实测「与官网不一致」红先绿后,2026-09-14。
 * 官方语义(三国杀官网标准版文本,co-creator 一手贴文+搜索双源核实):
 *   出牌阶段限一次,你可以令一名其他角色选择一种花色,
 *   然后该角色获得你的一张手牌并展示之,
 *   若此牌的花色与其所选的花色不同,则你对其造成1点伤害。
 *
 * 诊断背景:旧 def 描述抄自界周瑜(界限突破版,「展示一张手牌→弃同花色牌/
 * 失去体力」是另一个技能)且本体效果从未实现——resolveFromDefinition 对无
 * effect 定义直接 executed:false,发动后零结算=空壳。
 *
 * 实现要点:
 * - def 在 standardHeroes 在案但「选花色×获牌×异色致伤」交错交互流非声明式
 *   effect 可表达——走自定义 handler(lijian/dimeng 同款骨架)。
 * - 结算序(官方 FAQ 口径):周瑜选牌在前(暗选,窗只下发周瑜本人),对方选花色
 *   在后(盲猜博弈核心);展示=skillTriggered 全载荷广播(全桌可见)。
 * - 花色应答为必须动作(官方无弃权语义):超时/缺省/非法值引擎确定性兜底
 *   'spade',对局不卡死;选牌缺省兜底首张(技能已发动不可撤,必须给牌)。
 * - 限一次走 def.limitOncePerTurn 通用轴(F021 声明式收口,resolve 入口统一
 *   门+成功路径自动占用),handler 不自查不重复 mark。
 * - V2-A provider 不可信原则:server useSkill 路由不校验持有者/回合——
 *   全部权威校验收口在本 handler,先验证后变更(零部分执行)。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';

export const FANJIAN_SKILL_ID = 'fanjian';

const FANJIAN_SUIT_FALLBACK = 'spade' as const;

/** 花色值域白名单——非法应答(伪造/越权/乱码)一律落兜底 */
function isLegalSuit(suit: unknown): suit is 'spade' | 'heart' | 'club' | 'diamond' {
  return suit === 'spade' || suit === 'heart' || suit === 'club' || suit === 'diamond';
}

export function createFanjianHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的回合(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 官方「若你有手牌」前提:无牌可给不成立
    if (player.hand.length === 0) return { executed: false };

    // 轴3 目标:恰一名其他存活角色
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 1) return { executed: false };
    const target = game.getPlayer(targetIds[0]!);
    if (!target || target.id === player.id || target.isDead) return { executed: false };

    // ── 交互段(校验全过;技能已发动,窗应答缺省走确定性兜底而非回滚)──
    const responseManager = game.getResponseManager();

    // 窗1 周瑜选牌(暗选):窗只下发周瑜本人,对方不可见
    const { givenCard } = await responseManager.askForFanjianGive(player, game);
    if (!givenCard) return { executed: false }; // 手牌轴已验非空,防御性(理论不可达)

    // 窗2 对方选花色(必须动作):超时/缺省/非法值兜底 spade
    const suitResponse = await responseManager.askForFanjianSuit(target, game);
    const chosenSuit = isLegalSuit(suitResponse.suit) ? suitResponse.suit : FANJIAN_SUIT_FALLBACK;

    // ── 变更段(零部分执行自此向下)──
    // 移牌:周瑜手牌 → 对方手牌(giveCards cost case 同款直改,gained 语义无
    // 单独事件——展示走 skillTriggered 全载荷广播)
    const idx = player.hand.findIndex((c) => c.id === givenCard.id);
    if (idx === -1) return { executed: false }; // 防御性:窗应答与结算间手牌被异动
    player.hand.splice(idx, 1);
    target.hand.push(givenCard);

    const matched = givenCard.suit === chosenSuit;
    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      target: target.id,
      cardName: givenCard.name,
      cardSuit: givenCard.suit,
      chosenSuit,
      matched,
    });

    // 官方:花色不同 → 造成1点伤害(走 game.damage 官方管道,刚烈/遗计/连环族
    // damageBefore/Taken/After 链完整触发)
    if (!matched) {
      await game.damage({
        source: player.id,
        target: target.id,
        amount: 1,
        element: 'normal',
      });
    }

    return {
      executed: true,
      data: {
        target: target.id,
        cardName: givenCard.name,
        cardSuit: givenCard.suit,
        chosenSuit,
        matched,
        damageDealt: matched ? 0 : 1,
      },
    };
  };
}

export function registerFanjianHandler(resolver: SkillResolver): void {
  resolver.registerHandler(FANJIAN_SKILL_ID, createFanjianHandler());
}
