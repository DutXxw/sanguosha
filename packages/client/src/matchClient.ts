import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from './apiBase';

/**
 * F006 Phase 4: 匹配队列客户端。
 * 只负责 match:join/cancel 排队生命周期;匹配成功后断开,
 * 由既有 SocketClient 走常规 room:join 入座(断线重连/选将免费继承)。
 */
export interface MatchClientHandlers {
  onQueued?: () => void;
  onMatched?: (roomId: string, mode: string) => void;
  onRejected?: (reason: string) => void;
  onCanceled?: (mode: string | null) => void;
  /**
   * F006 P4: 排队中连接意外断开。服务端在 disconnect 时已将其出队，
   * 重连也不会恢复排队位——上层应复位 UI 并提示重新匹配。
   * 注意：主动 teardown（removeAllListeners 后 disconnect）不会触发本回调。
   */
  onDisconnected?: () => void;
}

export class MatchClient {
  private socket: Socket;
  /** 连接建立前发起的 join 缓存,connect 后补发 */
  private pendingJoin: (() => void) | null = null;

  constructor(
    private handlers: MatchClientHandlers,
    serverUrl: string = SOCKET_URL,
  ) {
    this.socket = io(serverUrl, { path: '/socket.io/' });
    this.bind();
  }

  private bind(): void {
    this.socket.on('match:queued', () => this.handlers.onQueued?.());
    this.socket.on('match:matched', (data: { roomId: string; mode: string }) =>
      this.handlers.onMatched?.(data.roomId, data.mode),
    );
    this.socket.on('match:rejected', (data: { reason: string }) =>
      this.handlers.onRejected?.(data.reason),
    );
    this.socket.on('match:canceled', (data: { mode: string | null }) =>
      this.handlers.onCanceled?.(data.mode),
    );
    this.socket.on('disconnect', () => this.handlers.onDisconnected?.());
    this.socket.on('connect', () => {
      if (this.pendingJoin) {
        const send = this.pendingJoin;
        this.pendingJoin = null;
        send();
      }
    });
  }

  joinQueue(name: string, mode = '1v1'): void {
    const send = () => this.socket.emit('match:join', { name, mode });
    if (this.socket.connected) {
      send();
    } else {
      this.pendingJoin = send;
    }
  }

  cancel(): void {
    this.pendingJoin = null;
    if (this.socket.connected) {
      this.socket.emit('match:cancel');
    }
  }

  disconnect(): void {
    this.socket.removeAllListeners();
    this.socket.disconnect();
  }
}
