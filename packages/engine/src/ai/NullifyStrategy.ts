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
 * 设计要点(spec v1.1,reviewer 终审修单后放行;F050 target-set 语义升级):
 * - 锦囊分类单源表:表外新锦囊默认 neutral(fail-closed,扩卡显式入表);
 * - multiTarget 类(F050 v2 正解,替代 v1.1 P1 恒 none):卡级单窗 + 引擎按
 *   resolve 分支语义下发受影响集(NullifyCtx.affectedPlayerIds)——南蛮/万箭
 *   harmful 极性在集有己方(含自保)则反;桃园/五谷 beneficial 极性全敌才反
 *   (anti-self-harm;五谷 set=全员恒含己方 → 恒不反,公式推出记档,OQ2);
 *   集缺失/极性表外 → none 保守回落(F049 旧钉保持绿零改写);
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
  // multiTarget(F050):真多目标牌,受影响集语义(极性表 MULTI_TARGET_POLARITY
  // 同步扩展——键集须与本类全等,结构钉防漂移)
  南蛮入侵: 'multiTarget',
  万箭齐发: 'multiTarget',
  桃园结义: 'multiTarget',
  五谷丰登: 'multiTarget',
  // neutral:收益中立/立场无关,v1 永不接
  铁索连环: 'neutral',
  缔盟: 'neutral',
};

/**
 * F050:multiTarget 极性表(与 NULLIFY_TRICK_CLASS 平行,键集须与其 multiTarget
 * 类全等——扩卡同步纪律,测试结构钉钉住)。极性=锦囊效果方向:
 * - 'harmful'(南蛮/万箭):伤害面,受影响集内己方(含自己)→ 反=自保/护友;
 * - 'beneficial'(桃园/五谷):收益面,受影响集全敌才反(有任何己方受益即不反
 *   =anti-self-harm,F049 守卫语义在集表达下的延续)。
 * 表外键 fail-closed:multiTarget 类但查无极性 → none(与分类表同源扩展纪律,
 * 结构钉防漂移)。
 */
export const MULTI_TARGET_POLARITY: Record<string, 'harmful' | 'beneficial'> = {
  南蛮入侵: 'harmful',
  万箭齐发: 'harmful',
  桃园结义: 'beneficial',
  五谷丰登: 'beneficial',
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

  if (trickClass === 'multiTarget') {
    // F050 target-set 语义(v2 正解兑现,F049 §v2 记档头号项):
    // 受影响集缺失 → none(保守回落,同 nullifyCtx 缺失纪律——F049 旧钉全靠
    // 此轴保持绿零改写);极性表外 → none(fail-closed)。
    // P2 销账修单(2026-12-02 reviewer 空集边界探针实证):空集([])与缺失同归
    // none——?.length 守卫。空集两形态:harmful=全场藤甲(南蛮无可伤)/beneficial=
    // 无人受伤(桃园零效果);修前 beneficial 空集落 !hasFriendly=true → AI 烧无懈
    // 反一张零效果桃园(违背「诚实集:无可护不浪费」;AI-vs-AI 可达:桃园 canUseCard
    // 恒真+AI 出牌无受伤门禁)。零效果面不浪费=矩阵「不反」原则的空集推论。
    if (!ctx.affectedPlayerIds?.length) return false;
    const polarity = MULTI_TARGET_POLARITY[ctx.trickName];
    if (!polarity) return false;
    // hasFriendly=集含 responder 或集含任一己方(relation 单源,spy 清场期
    // 动态翻转继承 F049;集外/不可辨 id 不算友——保守)。
    const hasFriendly = ctx.affectedPlayerIds.some((id) => {
      if (id === responder.id) return true;
      const member = aliveOthers.find((p) => p.id === id);
      return member ? !isEnemyOf(responder, member, aliveOthers) : false;
    });
    // harmful 极性:在集有己方 → 反(卡级窗抵消护全场己方,含自保);
    // beneficial 极性:集全敌才反(卡级窗连己方收益一起 deny,有任何己方
    // 受益即不反=anti-self-harm;五谷 set=全员恒含己方 → 恒不反,公式推出记档)。
    return polarity === 'harmful' ? hasFriendly : !hasFriendly;
  }

  // 根窗:targetPlayerId 精确定位承受者(target=自己时不在 aliveOthers,单独回落;
  // id 不可辨=保守 none)
  const target =
    ctx.targetPlayerId === responder.id
      ? responder
      : aliveOthers.find((p) => p.id === ctx.targetPlayerId);
  if (!target) return false;

  if (trickClass === 'harmful')
    return target.id === responder.id || !isEnemyOf(responder, target, aliveOthers); // 护己方(含自救);自救无条件——isEnemyOf(spy,spy) 非自反(relation 终局分支 return true,reviewer 终审知悉1硬化)
  if (trickClass === 'beneficial') return isEnemyOf(responder, target, aliveOthers); // 反敌方收益
  return false; // neutral
}
