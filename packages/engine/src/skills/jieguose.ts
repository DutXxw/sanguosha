/**
 * 国色界版(界大乔技)——F053 界限武将批3(2026-12-05)。
 * 官方语义(BWIKI 一手,spec §官方口径;OQ 裁定 reviewer 000051 落面):
 *   出牌阶段限一次,你可以选择一张♦️牌并选择一名其他角色,
 *   若其判定区有【乐不思蜀】,则你弃置此♦️牌并弃置其判定区里的【乐不思蜀】,
 *   否则你将此♦️牌当【乐不思蜀】对其使用。若如此做,你摸一张牌。
 *
 * 实现要点:
 * - 「条件双分支+摸牌交错」非声明式 effect 可表达——自定义 handler(fanjian/lijian/
 *   dimeng/yijue 同款骨架构造器);def 在 standardHeroes 在案,handler 注册于 Game 构造。
 * - B2 显式设计定案:不声明 playAs——声明式直连「♦→乐」对界大乔 fail-closed
 *   (authorizeTransform 不见 playAs 轴即拒,AC-10 防绕行钉);转化走 useCard+asName
 *   权威通道(Game.useCard effectiveName 通道),继承相位守卫(b540e20)/F001 判定区
 *   同名守卫/义绝封手钩点①(nit3 定案)。
 * - OQ1(reviewer 000051 裁定):「若如此做,你摸一张牌」=双分支均摸 1(「如此做」=
 *   发动国色整体动作);摸牌时点(B3)=「使用」成立即摸——转化分支被无懈抵消仍摸 1,
 *   只有 useCard 拒绝才整技拒(useCard 拒在耗牌前=零部分执行)。
 * - OQ2:素材=手牌 only(cost 声明 playCard 与标准 guose 同判;handler 花色轴权威校验)。
 * - 双弃分支:同结算零响应窗(官方无窗口语义),discardCards 三区单点(判定区乐弃置
 *   F052 批2 亲核面);判定区乐无归属语义——按存在判,自己的/他人放的均可被双弃。
 * - 限一次走 def.limitOncePerTurn 通用轴(F021 声明式收口,resolve 入口统一门+成功
 *   路径自动占用),handler 不自查不重复 mark;零部分执行自动成立(拒路径 executed:false
 *   不占用)。
 * - V2-A provider 不可信原则:server useSkill 路由不校验持有者/回合——持有/存活/
 *   目标/cost 轴权威校验收口在本 handler,先验证后变更(伪造 cost/死亡目标/自指
 *   一律在弃置之前拒绝)。相位轴口径(nit-2 措辞对齐):真实通道由真相位→canTrigger
 *   收口(F044,事件谎报相位不可达);handler 轴1 自己回合为纵深——双弃分支无
 *   useCard 相位守卫兜底(显式驱动家族惯例,yijue 同形),非「全部」收口在 handler。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';

export const JIEGUOSE_SKILL_ID = 'jieguose';

export function createJieguoseHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的回合(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴3 目标:恰一名其他存活角色(「一名其他角色」;国色不看目标手牌)
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 1) return { executed: false };
    const target = game.getPlayer(targetIds[0]!);
    if (!target || target.id === player.id || target.isDead) return { executed: false };

    // 轴2 cost:恰一张 ∈ 自己手牌 且 ♦(OQ2 手牌 only;伪造/非♦一律拒零副作用,
    // AI 载荷=cardIds 缔盟先例,缺载荷拒)
    const costIds = (event.data.cardIds as string[]) ?? [];
    if (!Array.isArray(costIds) || costIds.length !== 1) return { executed: false };
    const costId = costIds[0]!;
    const cost = player.hand.find((c) => c.id === costId);
    if (!cost || cost.suit !== 'diamond') return { executed: false };

    // 分支判定(先验后变):目标判定区有【乐不思蜀】(按存在判,无归属过滤)
    const hasLe = target.judgeCards.some((c) => c.name === '乐不思蜀');

    if (hasLe) {
      // ── 双弃分支:cost + 判定区乐 双弃(同结算零响应窗,官方无窗口语义)──
      // 验证段到此为止(轴0/1/2/3+分支判定全部先验后变);变更段自此向下不回滚
      // (义绝「变更段起不回滚」同款契约,nit4d 对齐:变更段内不再声明 executed:false
      // ——cost 已弃后谎报零执行比 fail-loud 更糟;第二弃的判定区乐已由分支 find
      // 验在,discardCards 三区查找不可能脱靶,无防御返回,emit 非空断言=不可达面
      // 炸响不静默[discardBefore/After 零监听器,reviewer 000102 nit 实勘])。
      const discardedCost = game.discardCards(player.id, [costId]);
      if (discardedCost.length !== 1) return { executed: false }; // 防御性:手牌查无(轴2 已验,弃置未发生=诚实零执行)
      const leCard = target.judgeCards.find((c) => c.name === '乐不思蜀')!;
      const discardedLe = game.discardCards(target.id, [leCard.id]);
      game.drawCards(player.id, 1); // OQ1 裁定:双分支均摸 1
      game.getEventBus().emit('skillTriggered', {
        skillId: def.id,
        skillName: def.name,
        player: player.id,
        target: target.id,
        branch: 'discard',
        discardedCostId: discardedCost[0]!.id,
        discardedLeId: discardedLe[0]!.id,
      });
      return { executed: true, data: { target: target.id, branch: 'discard' } };
    }

    // ── 转化分支:useCard+asName 权威通道(B2 定案)──
    // useCard 内继承:play 相位守卫(b540e20)/义绝封手钩点①(nit3)/F001 判定区
    // 同名守卫(转化后目标判定区无乐,分支条件互证天然过)。拒绝路径(相位外/封手/
    // 守卫拒)全部发生在耗牌之前=零部分执行,整技拒(不摸牌不占限一次)。
    // 实勘修正(spec B2 证据链勘误):useCard+asName 并非「不经 authorizeTransform」
    // ——canUseCard→prepareAsPlay 双授权源会判 playAs 声明;jieguose 无 playAs
    // (B2 显式定案)故须走 handler 归属显式授权轴(handlerTransformSkill),公共
    // 通道不可达该字段=AC-10 三参防绕行钉语义不变;归属轴作用域护栏=只认已注册
    // handler 技(SkillResolver.hasCustomHandler,修单-3,P3 实锤后收口)。
    const r = await game.useCard(player.id, costId, [target.id], {
      asName: '乐不思蜀',
      handlerTransformSkill: def.id,
    });
    if (!r.success) return { executed: false };
    // B3 时点语义:「使用」成立即摸——无懈抵消不回滚「使用」(useCard success 已成立),仍摸 1
    game.drawCards(player.id, 1);
    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      target: target.id,
      branch: 'transform',
      materialCardId: costId,
    });
    return { executed: true, data: { target: target.id, branch: 'transform' } };
  };
}

export function registerJieguoseHandler(resolver: SkillResolver): void {
  resolver.registerHandler(JIEGUOSE_SKILL_ID, createJieguoseHandler());
}
