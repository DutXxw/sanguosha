/**
 * F006 快速匹配队列
 *
 * 纯逻辑类，不依赖 socket.io——房间创建通过 createRoom 回调注入，
 * 与 GameRoom 的 emitToPlayer/emitToRoom 注入风格一致，便于单测。
 *
 * Phase 1：1v1（groupSize=2 特例，第二人触发成局）。
 * Phase 3：groupSize 参数化——语义为「该 mode 的满编成局人数」，
 * 队列凑满即整批出局开房；非"组队"概念，与不做技能/分数匹配的边界一致。
 *
 * 设计要点不变：匹配成功只负责"创建空房 + 返回 N 个 socketIds"，
 * 玩家入座仍由客户端走 F002 已有的 room:join 路径（断线重连/选将/ready 全部免费继承）。
 */

export interface QueuedPlayer {
  socketId: string;
  name: string;
}

export type QueueResult =
  | { status: 'queued' }
  | { status: 'matched'; roomId: string; socketIds: string[] };

/** 生产 mode → 满编成局人数（identity-8 由 F006 后续阶段放行，见 spec Open Questions 账目） */
const MODE_GROUP_SIZES: Record<string, number> = {
  '1v1': 2,
  kof: 2, // F008:KOF 三武将轮换独立成局(双队列,与 '1v1' 互不干扰)
  'identity-5': 5,
  'identity-8': 8,
};

export class MatchQueue {
  /** mode → 排队中的玩家（FIFO） */
  private queues = new Map<string, QueuedPlayer[]>();
  private seq = 0;

  constructor(
    private readonly createRoom: (roomId: string, mode: string) => void,
    private readonly roomIdPrefix = 'match',
    private readonly groupSizes: Record<string, number> = MODE_GROUP_SIZES,
  ) {}

  private groupSizeFor(mode: string): number {
    const size = this.groupSizes[mode];
    // 反静默降级：未知 mode 缺 groupSize 就抛错，绝不 fallback 到 2 人成局
    if (!size || size < 2) {
      throw new Error(`mode "${mode}" 未登记 groupSize，拒绝匹配`);
    }
    return size;
  }

  /**
   * 加入匹配队列。
   * - 排队不足 groupSize → queued
   * - 凑满 → 成局：创建房间并整批返回 N 个 socketIds + 共享 roomId
   * - 同一 socketId 重复加入幂等（不占第二个队列位）
   */
  join(socketId: string, name: string, mode = '1v1'): QueueResult {
    const size = this.groupSizeFor(mode);
    let q = this.queues.get(mode);
    if (!q) {
      q = [];
      this.queues.set(mode, q);
    }

    if (!q.some((p) => p.socketId === socketId)) {
      q.push({ socketId, name });
    }

    if (q.length < size) {
      return { status: 'queued' };
    }

    const batch = q.splice(0, size); // FIFO 整批出队（幂等保证 length ≤ size）
    const roomId = `${this.roomIdPrefix}_${++this.seq}`;
    this.createRoom(roomId, mode);
    return { status: 'matched', roomId, socketIds: batch.map((p) => p.socketId) };
  }

  /**
   * 取消排队 / 断线清理（match:cancel 与 disconnect 共用）。
   * 返回被移除者所在的 mode，未在任何队列则返回 null，
   * 供 handler 发 match:canceled ack。
   */
  cancel(socketId: string): string | null {
    for (const [mode, q] of this.queues) {
      const idx = q.findIndex((p) => p.socketId === socketId);
      if (idx >= 0) {
        q.splice(idx, 1);
        return mode;
      }
    }
    return null;
  }

  getQueueLength(mode = '1v1'): number {
    return this.queues.get(mode)?.length ?? 0;
  }
}
