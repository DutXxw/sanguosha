/**
 * F026 批2:庞统双技——连环(转化+重铸)+ 涅槃(限定技,执行面在 Game.askForPeach)。
 *
 * 官方口径(sanguosha.cn hero-detail-36 亲读,reviewer 独立复核全中):
 *   连环:「你可以将一张梅花手牌当【铁索连环】使用，或重铸一张梅花手牌。」
 *   涅槃:「限定技，当你处于濒死状态时，你可以弃置你的区域里的所有牌，然后复原
 *         你的武将牌，摸三张牌，将体力回复至3点。」
 *
 * 实现要点:
 * - 双模分诊:targetIds 空=重铸(弃1梅花手牌摸1);1-2=转化当铁索连环(真结算链)。
 *   client 按选目标数天然区分,零新协议面(skillTargeting lianhuan spec 同义)。
 * - 重铸语义(reviewer note#2 坑记在案):官方重铸=置入弃牌堆**非弃置**——本批
 *   「弃1摸1」等价建模放行前提=当前无「弃置时」触发族;discardCards 通道会误发
 *   discardBefore 家族事件的技能尚未存在,引入时须复核本通道。
 * - 转化走 CardEffectResolver.resolve 真结算链(蛇矛 asName 同构):无懈窗/
 *   resolveIronChain 横置/主卡入堆全继承(F010 交付面复用)。素材手牌 splice 离手,
 *   虚拟铁索(素材 id+花色)经 resolve 统一 discardToPile——蛇矛 prepareAsPlay 同款
 *   落账单点,无双计入堆。
 * - V2-A provider 不可信:持有权/回合/存活/手牌/花色/目标数全在本 handler
 *   先验后变,零部分执行(离间五轴同族)。
 * - 涅槃 def 仅声明面(trigger 'enterDying' 无对应 TimingEvent,不进 EventBus
 *   自动结算链);真实执行收口 Game.askForPeach 濒死本人窗(OQ① 合并窗定案,
 *   自救桃/酒/涅槃并存),发动资格 nirvanaAvailable 单源(本文件)。
 */
import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill, isOncePerGameUsed } from './SkillResolver.js';
// F052 nit4c:义绝失效轴单源谓词(值依赖;yijue 仅值依赖 SkillResolver,本导入不新增环;
// standardHeroes 纯数据模块零反向依赖,getHeroById 导入无环——heroHasSkill 同源查找链)
import { isSkillInvalidated } from './yijue.js';
import { getHeroById } from '../heroes/standardHeroes.js';

export const LIANHUAN_SKILL_ID = 'lianhuan';
export const NIRVANA_SKILL_ID = 'nirvana';

/** 涅槃发动资格单源:持有(def 在案,registry fallback 同 heroHasSkill 查找链) +
 * 限定技未消耗 + 未被义绝失效(F052 nit4 补口,nit4c 迁单源谓词——涅槃是显式驱动窗
 * 不经 canTrigger 失效 gate,门收口在本单源,濒死窗选项下发 Game.askForPeach 与
 * 执行复检双路同源封闭;义绝黑牌「所有非锁定技失效」语义覆盖限定技涅槃
 * [nirvana 非 locked,谓词 locked 豁免不触及],本回合内不可发动) */
export function nirvanaAvailable(game: Game, player: Player): boolean {
  const hero = getHeroById(player.heroId) ?? game.getHeroRegistry()?.getHero(player.heroId);
  const def = hero?.skills.find((s) => s.id === NIRVANA_SKILL_ID);
  return (
    !!def &&
    !isOncePerGameUsed(game, player.id, NIRVANA_SKILL_ID) &&
    !isSkillInvalidated(game, player.id, def)
  );
}

export function createLianhuanHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的出牌阶段(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 cost:恰一张**手牌**且梅花(官方「一张梅花手牌」——装备区不可)。provider
    // 不可信:外来/他人/跨区 id 一律拒绝,零部分执行。
    const cardIds = (event.data.cardIds as string[]) ?? [];
    if (cardIds.length !== 1) return { executed: false };
    const material = player.hand.find((c) => c.id === cardIds[0]);
    if (!material || material.suit !== 'club') return { executed: false };

    // 轴3 双模分诊:targetIds 空=重铸;1-2=转化;越界拒
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length > 2) return { executed: false };

    if (targetIds.length === 0) {
      // ── 重铸:置入弃牌堆并摸一张牌(规则集口径;discardCards=真实落账单点) ──
      const discarded = game.discardCards(player.id, [material.id]);
      if (discarded.length !== 1) return { executed: false }; // 权威弃牌失败=未重铸
      game.drawCards(player.id, 1);
      game.getEventBus().emit('skillTriggered', {
        skillId: def.id,
        skillName: def.name,
        player: player.id,
        mode: 'recast',
        cardId: material.id,
      });
      return { executed: true, data: { mode: 'recast' } };
    }

    // ── 转化:梅花手牌当铁索连环(真结算链,无懈窗/横置/入堆全继承) ──
    const targets = targetIds
      .map((id) => game.getPlayer(id))
      .filter((p): p is Player => !!p && !p.isDead);
    if (targets.length !== targetIds.length) return { executed: false };

    // §7.6(P1):预虚拟化直传 resolve——rawCtx.card=本虚拟牌,中央入堆读 materialCard
    // 回归实体素材(旧码弃堆=「铁索连环」名漂移)。
    const virtual: Card = { ...material, name: '铁索连环', type: 'trick', subType: 'immediate', materialCard: material };
    // 目标合法性权威校验(1-2 目标/含自己合法——铁索不在 SELF_TARGET_FORBIDDEN)
    const effectResolver = game.getCardEffectResolver();
    if (!effectResolver.canUseCard(player, virtual, targets)) return { executed: false };

    // ── 变更段(校验全过):素材手牌 splice 离手(蛇矛主卡同款,虚拟铁索经
    // resolve 统一 discardToPile 落账,无双计入堆) ──
    const idx = player.hand.findIndex((c) => c.id === material.id);
    if (idx === -1) return { executed: false };
    player.hand.splice(idx, 1);

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      mode: 'convert',
      cardId: material.id,
      targetIds,
    });

    // cancelled(被无懈)时转化仍算发动成功——离间 resolveForcedDuel 同款语义
    await effectResolver.resolve({ source: player, card: virtual, targets, responses: [] });
    return { executed: true, data: { mode: 'convert', targetIds } };
  };
}

export function registerLianhuanHandler(resolver: SkillResolver): void {
  resolver.registerHandler(LIANHUAN_SKILL_ID, createLianhuanHandler());
}
