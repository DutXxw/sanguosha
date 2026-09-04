import { STANDARD_HEROES, getHeroById } from '@sanguosha/engine';

/**
 * F007 批2:1v1 三武将轮换制编队协议助手(单一真相源)。
 * spec §二:从 roster 有序选 3 名(官方二-3 固定顺序制,lineup 对对战方保密);
 * 官方二-4:出场武将与出场顺序均对对战方保密(投影面在 GameRoom/OfflineGameMode 下行通道)。
 */

export const ROTATION_LINEUP_SIZE = 3;

/** 编队选择池 = 标准武将 + 自定义武将(F003 同款并集) */
export function getLineupPool(customHeroIds: string[] = []): string[] {
  return [...STANDARD_HEROES.map((h) => h.id), ...customHeroIds];
}

/**
 * 有序编队校验:恰 3 名、互异、全在池内。合法返回编队副本,非法返回 null
 * (协议层不可信,服务端单点权威——与引擎 V2-A 原则同构)。
 */
export function validateLineup(lineup: unknown, pool: string[]): string[] | null {
  if (!Array.isArray(lineup) || lineup.length !== ROTATION_LINEUP_SIZE) return null;
  if (!lineup.every((id) => typeof id === 'string')) return null;
  if (new Set(lineup).size !== ROTATION_LINEUP_SIZE) return null;
  const poolSet = new Set(pool);
  if (!lineup.every((id) => poolSet.has(id))) return null;
  return [...lineup] as string[];
}

/**
 * 老客户端优雅降级:1v1 房内旧 selectHero 单选路径 → 服务端补齐 2 名随机异将合成
 * 编队(顺序=所选将首发)。批 4 client 选将窗上线后走 room:selectLineup 有序正路,
 * 本合成路径保留为向后兼容面(不可删除——旧 client 无编队 UI)。
 */
export function synthLineup(chosenHeroId: string, pool: string[]): string[] {
  const others = pool.filter((id) => id !== chosenHeroId);
  const shuffled = [...others].sort(() => Math.random() - 0.5);
  return [chosenHeroId, ...shuffled.slice(0, ROTATION_LINEUP_SIZE - 1)];
}

/** 首发将 faction(编队换将不换玩家 faction——1v1 无身份语义,review 批1观察②不动) */
export function lineupFaction(firstHeroId: string): 'shu' | 'wei' | 'wu' | 'qun' {
  return (getHeroById(firstHeroId)?.faction ?? 'qun') as 'shu' | 'wei' | 'wu' | 'qun';
}
