import type { Player } from '../core/types.js';
import { isEnemyOf } from './relation.js';
import type { NullifyCtx } from '@sanguosha/shared';

/**
 * F049:无懈可击 AI 策略——阵营感知响应窗决策核(纯函数)。
 *
 * F001 审计 L176 注册排队项「AI 无懈策略(智能自救/反制)」兑现;F046(OQ-C 代出窗)
 * /F047(faction play)/F048(观星 v3)阵营感知 AI 家族收尾面。
 *
 * 家风(同 F004/F047/F048):「简单可测非最优」——确定性规则、首张真无懈、
 * 转化素材不烧、经济启发式留 v2;无外部双源 gate(本家启发式非官方规则解释)。
 *
 * 设计要点(spec v1.1,reviewer 终审修单后放行):
 * - 锦囊分类单源表:表外新锦囊默认 neutral(fail-closed,扩卡显式入表);
 * - multiTarget 类(P1 修单):卡级单窗 + AOE targets 恒空(useCard 原样透传 +
 *   findBestTargets default [])→ targets[0]??source 对 AOE 退化为 source,
 *   按 targetPlayerId 判阵营双向出错(敌方桃园/五谷→AI 确定性自伤;敌方南蛮/
 *   万箭→AI 不自保)——v1 恒 none(零行为优于确定性行为错误),target-set 语义留 v2;
 * - 无中生有留 beneficial:targets=[] 退化 target=source 恰好正确语义
 *   (beneficial-on-敌方 source=反制敌方摸牌);
 * - counter 层:仅 counterPlayerId 来自本层(逐层变),trickName/sourcePlayerId/
 *   targetPlayerId 恒取根上下文(防递归镜像错位);不反己方(OQ1 已裁:不背刺
 *   己方决策——确定性规则下己方 AI 永不会背离阵营,「应反己方」无合法触发面;
 *   人类队友打错=v2 经济启发式)。
 */

export type NullifyTrickClass = 'harmful' | 'beneficial' | 'multiTarget' | 'neutral';

/** 锦囊分类单源表(键=卡牌名,与卡池名面同源) */
export const NULLIFY_TRICK_CLASS: Record<string, NullifyTrickClass> = {
  // harmful:单目标伤害/控制锦囊(target=承受者,阵营判定有意义)
  乐不思蜀: 'harmful',
  兵粮寸断: 'harmful',
  闪电: 'harmful',
  过河拆桥: 'harmful',
  顺手牵羊: 'harmful',
  决斗: 'harmful',
  火攻: 'harmful',
  借刀杀人: 'harmful',
  // beneficial:无中生有(targets=[] 退化 target=source,退化语义恰好正确——P1 修单裁定)
  无中生有: 'beneficial',
  // multiTarget(P1 修单):真多目标牌,v1 恒 none fail-closed(target-set 留 v2)
  南蛮入侵: 'multiTarget',
  万箭齐发: 'multiTarget',
  桃园结义: 'multiTarget',
  五谷丰登: 'multiTarget',
  // neutral:收益中立/立场无关,v1 永不接
  铁索连环: 'neutral',
  缔盟: 'neutral',
};

/**
 * 无懈窗决策核(纯函数,三 provider 同源消费)。
 *
 * @param responder  应答者(收窗玩家)
 * @param ctx        引擎下发的无懈窗上下文(prompt.nullifyCtx)
 * @param aliveOthers 除 responder 外的存活玩家(isEnemyOf 观察集,spy 动态分支上下文)
 * @returns 是否应出无懈(牌选择「首张真无懈」由 provider 侧执行——找不到真牌=none,
 *          转化素材不烧 AC-5)
 */
export function shouldNullify(responder: Player, ctx: NullifyCtx, aliveOthers: Player[]): boolean {
  // 表外新锦囊 fail-closed(扩卡显式入表)
  const trickClass = NULLIFY_TRICK_CLASS[ctx.trickName] ?? 'neutral';

  if (ctx.layer === 'counter') {
    // 反无懈窗:counterPlayerId=上层无懈使用者(本层数据,非 rootCtx——reviewer
    // OQ1 精度裁定)。敌方在抵消我方利益向的无懈/根锦囊 → 反之;己方或未知 → none。
    if (!ctx.counterPlayerId) return false; // 保守:counter 轴缺失 → none(fail-closed)
    const counter = aliveOthers.find((p) => p.id === ctx.counterPlayerId);
    if (!counter) return false; // counter 身份不可辨 → none(fail-closed)
    return isEnemyOf(responder, counter, aliveOthers);
  }

  // 根窗:targetPlayerId 精确定位承受者(target=自己时不在 aliveOthers,单独回落;
  // id 不可辨=保守 none)
  const target =
    ctx.targetPlayerId === responder.id
      ? responder
      : aliveOthers.find((p) => p.id === ctx.targetPlayerId);
  if (!target) return false;

  if (trickClass === 'multiTarget') return false; // v1.1 P1:恒 none fail-closed
  if (trickClass === 'harmful')
    return target.id === responder.id || !isEnemyOf(responder, target, aliveOthers); // 护己方(含自救);自救无条件——isEnemyOf(spy,spy) 非自反(relation 终局分支 return true,reviewer 终审知悉1硬化)
  if (trickClass === 'beneficial') return isEnemyOf(responder, target, aliveOthers); // 反敌方收益
  return false; // neutral
}
