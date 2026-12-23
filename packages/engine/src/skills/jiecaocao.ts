/**
 * F062:界曹操——界奸雄(伤害后三态选择:摸一张牌/获得造成此伤害的牌)。
 * 界护驾与标准 hujia 同 id 复用(def 在 standardHeroes,机制=F046 factionPlay
 * 既有轴,本文件只承载界奸雄的 handler 注册面)。
 *
 * 官方口径(规则集 3.0 PDF 2026-12-24 亲读,身份模式·界限突破篇 L8901 一手):
 *   〖奸雄〗 当你受到伤害后，你可选择一项：1．摸一张牌；2．获得造成此伤害的牌。
 *
 * 实现要点:
 * - 三态(不发动/摸牌/获得牌)非 DSL effect 可表达(刚烈先例:DSL 无 choose 分支,
 *   F060 同款定性)→ handler(放逐 caopi.ts damageAfter 标准被动路由同构)。
 * - 两窗串联零新窗型零 client 改动:窗1 askForSkillConfirm=发动权(官方「你可」,
 *   放弃/超时/缺省=不发动,F036 批4b optionalConfirm 契约:三 AI provider default
 *   不发动=保守纪律,jiejianxiong 不在 AI 开闸名单零新增 AI 代码);窗2 askForSkillConfirm
 *   hint 表达二选一(官方「选择一项」):确认=获得牌,放弃=改为摸一张牌。
 * - 无牌伤害(cardId 缺失,如无来源技能伤害):获得牌选项效果无法执行=官方不能选择
 *   该项(规则集 L4461 选择权条款「一个选项的所有效果都无法执行,该角色不能选择执行
 *   该项效果」)→窗2 跳过直接摸牌(发动权窗1 仍开:摸牌选项仍可执行)。
 * - N-F062-1(r11 A1/A4 实证):牌已被先结算者 claim(先写优先 Game.claimDamageCard,
 *   双曹操同局 AOE/铁索同牌)→获得项同样不可执行→同款跳窗2直接摸牌
 *   (L5019「不在处理区里,不能发动」;标准 DSL 侧 claim 落空=no-op 零改动)。
 * - 获得牌选项=SkillResolver gainDamageCard case 内联同构(弃堆取真牌或挂起 claim
 *   双路,F061 收口;3 行重复不动 SkillResolver——handler 注册面零改动纪律,caopi.ts
 *   同款声明);claim 时序与标准奸雄逐位一致(damageAfter 时牌在结算流→discardToPile
 *   单一收口移交;已落账→弃堆取真牌)。
 * - F060 纵深守卫两处(放逐同款):handler 入口局态门+每窗 post-await 复检(漂移一律
 *   不发动,防等待期中途断局/死亡)。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { Card } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';

export const JIEJIANXIONG_SKILL_ID = 'jiejianxiong';

export function createJiejianxiongHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权(canTrigger damageAfter holder 过滤已保证仅被打者本人,双保险=放逐同款)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };
    if (player.isDead) return { executed: false };
    // F060 纵深守卫:非运行局不开窗(放逐同款)
    if (game.getStatus() !== 'running') return { executed: false };

    // 窗1 发动权(官方「你可」;放弃/超时/缺省/异技 id=不发动,V2-A 引擎权威复检)。
    // hint 显式:三态语境下缺省文案「放弃则正常摸牌」不准确(双雄/涅槃全族共用
    // 缺省,不改 ResponseManager 通用文案,本技 hint 局部修正)
    const resp1 = await game.getResponseManager().askForSkillConfirm(player, game, {
      skillId: def.id,
      skillName: def.name,
      hint: '（确认=发动；放弃=不发动）',
    });
    if (game.getStatus() !== 'running' || player.isDead) {
      return { executed: true, data: { declined: true } };
    }
    if (resp1.skillId !== def.id) return { executed: true, data: { declined: true } };

    // 官方「选择一项」:1.摸一张牌;2.获得造成此伤害的牌。
    // cardId 缺失→获得牌选项效果无法执行,官方不能选择该项→跳过窗2直接摸牌。
    const cardId = event.data.cardId as string | undefined;
    let gainedCard: Card | undefined;
    let drew = 0;
    // N-F062-1 可执行性检查(§5.25 L4461 同款口径,r11 A1/A4):牌已被先结算者
    // claim 登记(先写优先,Game.claimDamageCard)→落账时移交他人,本角色获得项
    // 不可执行=官方不能选择该项(L5019「不在处理区里,不能发动」)→与无 cardId
    // 分支同构跳窗2直接摸牌。=本人时幂等(同牌重复 damageAfter,归属不变照常开窗)。
    const existingClaimant = cardId ? game.getDamageCardClaimant(cardId) : undefined;
    if (cardId && existingClaimant !== undefined && existingClaimant !== player.id) {
      drew = game.drawCards(player.id, 1).length;
    } else if (cardId) {
      // 窗2 二选一(确认=获得牌;放弃=改为摸一张牌;hint 表达选项语义)
      const resp2 = await game.getResponseManager().askForSkillConfirm(player, game, {
        skillId: def.id,
        skillName: def.name,
        hint: '确认=获得造成此伤害的牌；放弃=改为摸一张牌',
      });
      if (game.getStatus() !== 'running' || player.isDead) {
        return { executed: true, data: { declined: true } };
      }
      if (resp2.skillId === def.id) {
        // 获得牌选项:gainDamageCard resolve 内联同构(弃堆取真牌或挂起 claim 双路)
        const [claimed] = game.removeFromDiscard([cardId]);
        if (claimed) {
          player.hand.push(claimed);
          gainedCard = claimed;
        } else {
          game.claimDamageCard(cardId, player.id);
        }
      } else {
        drew = game.drawCards(player.id, 1).length;
      }
    } else {
      // 无牌伤害:仅摸牌选项可执行(选择权条款 L4461)
      drew = game.drawCards(player.id, 1).length;
    }

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      data: { gainedCardId: gainedCard?.id, drew },
    });
    return { executed: true, data: { gainedCardId: gainedCard?.id, drew } };
  };
}

export function registerJiecaocaoHandlers(resolver: SkillResolver): void {
  resolver.registerHandler(JIEJIANXIONG_SKILL_ID, createJiejianxiongHandler());
}
