/**
 * F006 Phase 1: 快速匹配队列 (1v1)
 *
 * 纯逻辑类，不依赖 socket.io——房间创建通过 createRoom 回调注入，
 * 与 GameRoom 的 emitToPlayer/emitToRoom 注入风格一致，便于单测。
 *
 * 设计要点：匹配成功只负责"创建空房 + 返回双方 socketIds"，
 * 玩家入座仍由客户端走 F002 已有的 room:join 路径（断线重连/选将/ready 全部免费继承）。
 */

export interface QueuedPlayer {
  socketId: string;
  name: string;
}

export type QueueResult =
  | { status: 'queued' }
  | { status: 'matched'; roomId: string; socketIds: [string, string] };

export class MatchQueue {
  /** mode → 排队中的玩家（FIFO） */
  private queues = new Map<string, QueuedPlayer[]>();
  private seq = 0;

  constructor(
    private readonly createRoom: (roomId: string, mode: string) => void,
    private readonly roomIdPrefix = 'match',
  ) {}

  /**
   * 加入匹配队列。
   * - 无人等待（或已在排队）→ queued
   * - 有人等待 → 成局：创建房间并返回双方 socketIds + 共享 roomId
   */
  join(socketId: string, name: string, mode = '1v1'): QueueResult {
    let q = this.queues.get(mode);
    if (!q) {
      q = [];
      this.queues.set(mode, q);
    }

    // 同一 socketId 幂等
    if (q.some((p) => p.socketId === socketId)) {
      return { status: 'queued' };
    }

    if (q.length === 0) {
      q.push({ socketId, name });
      return { status: 'queued' };
    }

    const partner = q.shift()!;
    const roomId = `${this.roomIdPrefix}_${++this.seq}`;
    this.createRoom(roomId, mode);
    return { status: 'matched', roomId, socketIds: [partner.socketId, socketId] };
  }

  /**
   * 取消排队 / 断线清理（match:cancel 与 disconnect 共用）。
   * F006 F3 复审项：返回被移除者所在的 mode，未在任何队列则返回 null，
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
