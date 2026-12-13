/**
 * F027:荀彧双技——驱虎(限一次拼点)+ 节命(受伤令一名角色摸至X张)。
 *
 * 官方口径(sanguosha.cn hero-detail-35 + x.sanguosha.com hero/36 双官方源一手亲读,
 * reviewer 独立复核全中,spec claim ledger 在案):
 *   驱虎:「出牌阶段限一次，你可以与一名体力值大于你的角色拼点。若你赢，该角色
 *         对其攻击范围内你选择的一名角色造成1点伤害；若你没赢，该角色对你造成
 *         1点伤害。」
 *   节命:「当你受到1点伤害后，你可以令一名角色将手牌摸至X张（X为其体力上限且
 *         最多为5）。」
 *
 * 实现要点:
 * - 拼点执行面收口 Game.pindian(债5 机制单点,驱虎是首个消费者):串行双选窗
 *   (respondCard + title='拼点' 结构化窗标识,F010 先例)+揭示后统一落账
 *   (discardCards 咽喉单点,reviewer OQ③ 倾向)。坑记:官方拼点牌置入弃牌堆
 *   **非弃置**(重铸同族 note#2)——本通道走 discardCards 会 emit discard 族,
 *   前提=当前无「弃置时」触发技(F026 spec 坑记在案,引入该族须复核两通道)。
 * - 驱虎五轴(lianjuan/lijian 同族):持有权/回合存活/恰1目标(hp>自己+存活+
 *   有手牌)/自己有手牌/limitOncePerTurn 声明式轴(resolve 入口门+成功收口,
 *   F021 通用轴,handler 零手动标记)。零部分执行:全部校验先于变更段。
 * - 赢面二次选目标:chooseTarget 窗,候选=拼点对手攻击范围内存活角色
 *   (CardEffectResolver.isInRange 权威);候选空(极端理论面)或应答越权=
 *   无伤害落定(fail-closed,引擎权威,spec 坑记在案)。伤害 source=拼点对手
 *   非荀彧(AC-2③ 负面断言钉死——节命触发轴/反馈面的关键语义)。
 * - 节命:passive+trigger damageAfter(V2-H holder 过滤既有族,canTrigger 零改动,
 *   仅被打者本人触发)。「每当」逐点(v1 裁定 1,reviewer 放行:源2 显式「每当」+
 *   damageTaken amount 载荷支持+遗计族官方裁定同构)——N 点伤害=N 次窗。
 *   F034 修正(operator 实测推翻 v1「自动必发+手牌最少」裁定):每点弹「发动+选
 *   目标」复合窗(chooseTarget,雷击 askForSkillTarget 族同型;官方「你可以令
 *   一名角色」=可选+自由选,含自己 allowSelfTarget 下行),放弃/死人id=本点
 *   不发动(V2-A provider 不可信)。X=min(其体力上限,5) 补齐语义(drawTo 非
 *   drawN);手牌已≥X 该点零效果但发动留痕(skillTriggered 照发)。
 * - 荀彧 3 血两源页面均未明示(留观②,庞统同款 provenance 缺口;标准 3 勾玉,
 *   AC-4 钉,冲突则一行 DSL 改)。
 */
import type { Game } from '../core/Game.js';
import type { Player } from '../core/types.js';
import type { GameEvent } from '../events/EventBus.js';
import type { SkillDefinition } from '@sanguosha/shared';
import type { GamePrompt } from '@sanguosha/shared';
import type { SkillHandler, SkillResolver } from './SkillResolver.js';
import { heroHasSkill } from './SkillResolver.js';
import { heroDisplayNameOf } from '../core/heroDisplayName.js';

export const QUIHU_SKILL_ID = 'quihu';
export const JIEMING_SKILL_ID = 'jieming';

/** 拼点窗结构化标题(F010 title 语义,三 provider 与 client 文案双路同源) */
export const PINDIAN_PROMPT_TITLE = '拼点';

export function createQuihuHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权:发动者武将必须真的拥有此技能(server 不校验持有者)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };

    // 轴1 回合与存活:自己的出牌阶段(当前回合角色)+未阵亡
    if (player.isDead || game.getCurrentPlayer()?.id !== player.id) return { executed: false };

    // 轴2 目标门:恰 1 目标,体力值>荀彧(官方「体力值大于你的角色」),存活,有手牌
    // (拼点前提)。provider 不可信:死人/低血/无手牌目标一律拒,零部分执行。
    const targetIds = (event.data.targetIds as string[]) ?? [];
    if (targetIds.length !== 1) return { executed: false };
    const target = game.getPlayer(targetIds[0]);
    if (!target || target.isDead || target.hp <= player.hp) return { executed: false };
    if (target.hand.length === 0) return { executed: false };

    // 轴3 拼点前提:发起方自己有手牌(0 手牌不可发起;AI 驱虎发动门同轴,AC-5)
    if (player.hand.length === 0) return { executed: false };

    game.getEventBus().emit('skillTriggered', {
      skillId: def.id,
      skillName: def.name,
      player: player.id,
      targetIds,
    });

    // ── 拼点(Game.pindian 机制单点:串行双选窗+揭示+落账) ──
    const result = await game.pindian(player.id, target.id);
    if (!result) return { executed: false }; // 前提权威复检失败=未发动(限一次门未消耗,resolve 不 mark)

    if (result.initiatorWins) {
      // ── 赢:该角色对其攻击范围内荀彧选择的一名角色造成 1 点伤害 ──
      const effectResolver = game.getCardEffectResolver();
      const candidates = game
        .getAlivePlayers()
        .filter((p) => effectResolver.isInRange(target, p));
      if (candidates.length === 0) {
        // 极端理论面(对手被 -1 马全隔离):范围内无角色,无伤害落定(fail-closed)
        return { executed: true, data: { mode: 'win', damageDealt: false } };
      }
      const prompt: GamePrompt = {
        type: 'chooseTarget',
        message: `请选择 ${heroDisplayNameOf(target, game)} 攻击范围内的一名角色,其受到 1 点伤害`,
        minTargets: 1,
        maxTargets: 1,
      };
      const response = await game.getResponseManager().getProvider().askForResponse(prompt, player, game);
      // 严格计数(雷击 triggerAskTargetSkills 同判,Game L438):多应答属越权应答形态
      // (F034 顺手池,reviewer note)——同 fail-closed 无伤害落定,不静默取 [0]
      const responseIds = response.targetIds ?? [];
      const chosenId = responseIds.length === 1 ? responseIds[0] : undefined;
      const chosen = chosenId === undefined ? undefined : candidates.find((p) => p.id === chosenId);
      if (!chosen) {
        // 应答越权(不在候选集/数量≠1):恶意/故障 provider 一律 fail-closed,无伤害落定
        return { executed: true, data: { mode: 'win', damageDealt: false } };
      }
      // 伤害 source=拼点对手(官方「该角色对…造成伤害」)非荀彧——节命触发轴的关键语义
      await game.damage({ source: target.id, target: chosen.id, amount: 1, element: 'normal' });
      return { executed: true, data: { mode: 'win', damageDealt: true, targetIds: [chosen.id] } };
    }

    // ── 没赢(含平局,官方「没赢」=非赢即输):该角色对荀彧造成 1 点伤害 ──
    await game.damage({ source: target.id, target: player.id, amount: 1, element: 'normal' });
    return { executed: true, data: { mode: 'lose' } };
  };
}

export function createJiemingHandler(): SkillHandler {
  return async (game: Game, player: Player, event: GameEvent, def: SkillDefinition) => {
    // 轴0 持有权(canTrigger damageAfter holder 过滤已保证仅被打者本人,双保险)
    if (!heroHasSkill(game, player, def.id)) return { executed: false };
    if (player.isDead) return { executed: false };
    // F060 纵深守卫:非运行局不开窗(D2b 终局形态纵深;根因修后致死路径已不发
    // damageAfter,本门防其余漂移路径)
    if (game.getStatus() !== 'running') return { executed: false };

    // 「每当」逐点:N 点伤害=N 次窗(v1 裁定 1 保留,spec 显式声明+reviewer 放行)
    const amount = Number(event.data.amount ?? 1);
    if (!Number.isFinite(amount) || amount < 1) return { executed: false };

    for (let point = 0; point < amount; point++) {
      // F034(operator 实测「节命没法选择目标」)发动+选目标复合窗——askForSkillTarget
      // 雷击族同型(通道不含规则只编组,放弃/超时=cancelled → 本点不发动)。官方口径
      // 「你可以令一名角色」=可选发动+玩家自由选目标(含自己,allowSelfTarget 下行
      // 驱动 client 可点集扩);v1「自动必发+手牌最少」裁定经 operator 实测推翻:
      // 玩家没有选择就不是「你可以」。
      const prompt: GamePrompt = {
        type: 'chooseTarget',
        message: `是否发动【节命】？点击一名角色（可含自己），其将手牌摸至X张（X为其体力上限且最多为5）。（放弃则不发动）`,
        minTargets: 1,
        maxTargets: 1,
        timeout: 30,
        allowSelfTarget: true,
      };
      const resp = await game.getResponseManager().getProvider().askForResponse(prompt, player, game);
      // F060 纵深守卫(N-F058-G M-G1 同构):逐点窗 await 期间中途断局/被打者死亡
      // 漂移不可信,post-await 复检,漂移后剩余点一律不开(D2a 连弹 2 窗形态纵深)
      if (game.getStatus() !== 'running' || player.isDead) break;
      // 放弃/超时/缺省/多应答=不发动本点(官方「你可以」;雷击 triggerAskTargetSkills
      // 严格 length===count 同判——F034 顺手池 reviewer note:宽松取[0]对齐严格计数)
      const targetIds = resp.targetIds ?? [];
      if (targetIds.length !== 1) continue;
      const targetId = targetIds[0];
      // provider 不可信(V2-A):死人不复活、不存在 id 零副作用不发动
      const target = game.getPlayer(targetId);
      if (!target || target.isDead) continue;
      // X=min(其体力上限,5),补齐语义(drawTo 非 drawN——AC-3⑥ 差值断言)
      const x = Math.min(target.maxHp, 5);
      const deficit = x - target.hand.length;
      if (deficit > 0) {
        game.drawCards(target.id, deficit);
      }
      game.getEventBus().emit('skillTriggered', {
        skillId: def.id,
        skillName: def.name,
        player: player.id,
        targetIds: [target.id],
        data: { point: point + 1, drawTo: x, drew: Math.max(deficit, 0) },
      });
    }
    return { executed: true };
  };
}

export function registerXunyuHandlers(resolver: SkillResolver): void {
  resolver.registerHandler(QUIHU_SKILL_ID, createQuihuHandler());
  resolver.registerHandler(JIEMING_SKILL_ID, createJiemingHandler());
}
