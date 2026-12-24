/**
 * F064:界司马懿——界反馈(受每 1 点伤害各自可发动,区选获得来源一张牌)。
 * 界鬼才 zones 轴为纯 DSL 配置(standardHeroes cost.zones),本文件只承载界反馈
 * 的 handler 注册面。
 *
 * 官方一手(BWIKI 界司马懿页面 2026-12-24 直读 + 4399 OL 攻略/百度百科双源核对):
 *   〖反馈〗 当你受到1点伤害后，你可以获得伤害来源的一张牌。
 *   〖鬼才〗 当一名角色的判定牌生效前，你可以打出一张牌代替之。
 *
 * 实现要点:
 * - 每点触发:「受到1点伤害后」按伤害**点数**各自成立(amount=2→至多 2 张),
 *   对照标准反馈按伤害事件单发(F059 探针 F7 钉面)。damageAfter 按事件单发
 *   (Game.damage L1882 载荷带实际总额)→ per-point 循环只能由 handler 表达,
 *   DSL effect 无循环分支(刚烈先例 DSL 无 choose/loop,F060 同款定性)。
 * - 零新窗型:每点直接复用 Game.askZoneCardGain 单点(F059 收官面)——区选协议
 *   (HAND_RANDOM_PICK 哨兵随机手牌/装备区点名自选)+前置/后置门组
 *   fankuiGainGateOpen(局 running/技主活非濒死/来源活)+实时 hand/liveSlots
 *   重算+两区皆空零窗零副作用**全部内建**,即 per-point 循环的纵深守卫
 *   (F060 同族:每窗等待期中途态不可信,由 askZoneCardGain 每次调用自行复检,
 *   handler 不另设第二套门)。
 * - 激活权:v1 沿用标准反馈 auto 激活惯例(F059 reviewer 复审接受留观,「你可以」
 *   可选确认窗=同族留观延续;两版本行为一致性优先,界版单开确认窗会造成标准/界
 *   同名技交互分裂)。
 * - handler 注册面零改动纪律(F062 声明同款):jiefankui effect=[] 空数组+
 *   registerHandler 路由(放逐 caopi.ts damageAfter 标准被动路由同构);
 *   'jiefankui' 新 id 防 handler 注册表污染标准 'fankui' DSL 路径。
 * - skillTriggered 汇总发射(逐窗不逐点刷屏):windowsFired/gained 总账一次上报,
 *   供日志 formatter/测试计数。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';

export const JIEFANKUI_SKILL_ID = 'jiefankui';

export function createJiefankuiHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权(canTrigger damageAfter holder 过滤已保证仅被打者本人,双保险=界奸雄同款)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };
    if (player.isDead) return { executed: false };

    // 每 1 点伤害各自可发动——循环上限=实际伤害额(含藤甲+1 的 dealtAmount,
    // Game.damage 载荷口径:官方「受到 X 点伤害后」按实际伤害响应)。
    const amount = typeof event.data.amount === 'number' ? event.data.amount : 0;
    const sourceId = event.data.source as string | undefined;
    const source = sourceId ? game.getPlayer(sourceId) : undefined;

    let gained = 0;
    // 逐点循环;来源死/两区皆空/非运行局由 askZoneCardGain 前置门单点短路
    // (返回 undefined=该点零窗跳过,循环继续——后续点若来源复归不可能,但门
    // 每次调用自行复检,本层不做跨点状态缓存=N-F059-1 活态重算同纪律)。
    if (amount > 0 && source) {
      for (let i = 0; i < amount; i++) {
        if (await game.askZoneCardGain(player, source)) gained++;
      }
    }

    // N-F064-1(P2,reviewer 判定书 0001798114487836):零窗零获得不发射——
    // 来源死/来源两区皆空/无来源伤害(闪电,source undefined)时 gained=0,
    // 原实现仍 emit skillTriggered → formatSkillTriggeredLog 通用兜底文案
    // 在 client GameLog 渲染假「发动了反馈」(F054 修单-1「可见日志」同口径;
    // 对照:jiecaocao 只在窗1 确认后真实执行路径发射,标准反馈零发射)。
    // executed 随之如实(false=未发动),零获得=技能未发生。
    if (gained === 0) return { executed: false };

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      data: { gained, damageAmount: amount },
    });
    return { executed: true, data: { gained } };
  };
}

export function registerJiesimayiHandlers(resolver: SkillResolver): void {
  resolver.registerHandler(JIEFANKUI_SKILL_ID, createJiefankuiHandler());
}
