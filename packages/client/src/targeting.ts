// 丙·UI镜像:出牌自指门控与引擎 SELF_TARGET_FORBIDDEN 跨包单源(2026-08-31)。
// 旧态:client 对"点自己当目标"零门控,非法性全靠引擎 useCard 拒绝——误选后点
// 出牌被静默吞掉,操作者无提前反馈。镜像后目标轴在 UI 层与引擎同一名单,无效
// 交互不发生(canUseCard 权威校验保留为纵深防御,名单以引擎为单一事实源)。
import { SELF_TARGET_FORBIDDEN } from '@sanguosha/engine';

/**
 * 出牌目标轴:该主卡能否选自己为目标。
 * @param cardName 已选主卡名(undefined = 未选主卡,选人无涉出牌自指轴,放行)
 * @param asName   蛇矛转化出牌时的名义牌(如 '杀')——按转化后牌约束,素材名不参判
 */
export function canTargetSelf(cardName: string | undefined, asName?: string): boolean {
  const effective = asName ?? cardName;
  if (!effective) return true;
  return !SELF_TARGET_FORBIDDEN.has(effective);
}
