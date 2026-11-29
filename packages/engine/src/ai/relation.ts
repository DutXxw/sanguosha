import type { Player } from '../core/types.js';

/**
 * F048 观星 AI v3:敌我关系单源(纯函数)。
 *
 * 与 AIDecisionEngine.filterEnemies 逐语义同构——filterEnemies 已委托本函数,
 * 敌我判定单源一处,防双轴镜像漂移(OQ-1:不自造第二份关系语义)。
 *
 * 语义(与 filterEnemies 原分支一致):
 * - lord/loyalist:敌 = rebel + spy
 * - rebel:敌 = lord + loyalist
 * - spy:动态——主公存活且反/忠存活(清场期)敌 = rebel + loyalist(帮主公清场);
 *        仅剩主公(终局期)敌 = lord;主公已死敌 = 全员
 * - 其余(未知身份防御缺省):全员为敌(镜像原 return others)
 *
 * aliveOthers = 除 self 外的存活玩家(观察集,spy 动态分支的上下文)。
 */
export function isEnemyOf(self: Player, other: Player, aliveOthers: Player[]): boolean {
  const myIdentity = self.identity;
  if (myIdentity === 'lord' || myIdentity === 'loyalist') {
    return other.identity === 'rebel' || other.identity === 'spy';
  }
  if (myIdentity === 'rebel') {
    return other.identity === 'lord' || other.identity === 'loyalist';
  }
  if (myIdentity === 'spy') {
    const lordAlive = aliveOthers.some((p) => p.identity === 'lord');
    if (isSpyClearingPhase(aliveOthers)) {
      // 清场期:帮主公清反贼/忠臣
      return other.identity === 'rebel' || other.identity === 'loyalist';
    }
    if (lordAlive) {
      // 终局期:单挑主公
      return other.identity === 'lord';
    }
    // 主公已死:全员为敌(镜像 filterEnemies return others)
    return true;
  }
  // 未知身份防御缺省(镜像 filterEnemies 末尾 return others)
  return true;
}

/**
 * F048 修单(P2,管家终审):spy 清场期窗口判定单源——谓词分支(isEnemyOf)与数组序恢复
 * (AIDecisionEngine.filterEnemies)共用,防两处条件镜像漂移。
 * 清场期 = 主公存活且反/忠仍有存活(帮主公清场的窗口)。
 * F048 观察②收口:窗口判定与观察者无关(任意 spy 看到的清场期条件相同),
 * 无 self 参数——调用方自带身份分支(spy 分支内),无需此处重复校验。
 */
export function isSpyClearingPhase(aliveOthers: Player[]): boolean {
  return (
    aliveOthers.some((p) => p.identity === 'lord') &&
    aliveOthers.some((p) => p.identity === 'rebel' || p.identity === 'loyalist')
  );
}
