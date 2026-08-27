/**
 * F006 F2 复审项: 空房间 GC。
 *
 * 匹配成局创建的是 0 人空房——若双方都在 room:join 前断开,
 * disconnect 路径永远不会触发 rooms.delete,房间对象永久泄漏。
 *
 * 纯函数 + 快照输入,便于单测;index.ts 负责定时构建快照并执行删除。
 */

export interface RoomSnapshot {
  roomId: string;
  /** 已就座且在线的玩家数(getPlayerCount 语义) */
  playerCount: number;
  /** 座位槽总数(含断线占位)。>0 表示此房间已进入有人生命周期,由 disconnect 流程管理 */
  playerSlots: number;
  createdAt: number;
}

/**
 * 找出应当回收的"从未入座的陈旧空房"。
 * 规则: 空队(playerSlots === 0) 且 存活时长 >= ttlMs 才回收;
 * 一旦有座位(哪怕全断线),生命周期交给既有 disconnect 删除路径,永不误删。
 */
export function findStaleEmptyRoomIds(
  snapshots: RoomSnapshot[],
  now: number,
  ttlMs: number,
): string[] {
  return snapshots
    .filter((s) => s.playerSlots === 0 && now - s.createdAt >= ttlMs)
    .map((s) => s.roomId);
}
