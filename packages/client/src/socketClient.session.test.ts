import { describe, it, expect, vi, beforeEach } from 'vitest';
import { io } from 'socket.io-client';
import { SocketClient } from './socketClient.js';

// apiBase 顶层读 window.location(node 测试环境无 window)——transport 测试
// 隔离掉连接基址依赖(mock 本依赖,不动生产模块)
vi.mock('./apiBase.js', () => ({ SOCKET_URL: 'http://test-url' }));

// socket.io-client mock 成事件注册表(静态 import 经 vi.mock 替换为 vi.fn)
vi.mock('socket.io-client', () => ({ io: vi.fn() }));

/**
 * F024 断线重连增强——SocketClient token 面(spec §方案要点 6/8)。
 * transport 层唯一职责:捕获 room:joined 下发的座位 token,瞬断(connect 事件)
 * 重发 room:join 时带上;刷新自愈由构造器直入 token(挂点);joinFailed 透传回调。
 * socket.io-client mock 成事件注册表,node 环境可测(无需真实 ws)。
 */

type Handler = (data?: unknown) => void;


function makeFakeSocket() {
  const handlers = new Map<string, Handler>();
  const emits: { event: string; data?: Record<string, unknown> }[] = [];
  return {
    handlers,
    emits,
    socket: {
      id: 'fake-socket-id',
      on: vi.fn((event: string, cb: Handler) => void handlers.set(event, cb)),
      emit: vi.fn((event: string, data?: Record<string, unknown>) =>
        emits.push({ event, data }),
      ),
      removeAllListeners: vi.fn(),
      disconnect: vi.fn(),
    },
    fire: (event: string, data?: unknown) => handlers.get(event)?.(data),
    joinEmits: () => emits.filter((e) => e.event === 'room:join'),
  };
}

let fake: ReturnType<typeof makeFakeSocket>;

describe('F024 SocketClient:座位凭据传输面', () => {
  beforeEach(() => {
    fake = makeFakeSocket();
    vi.mocked(io).mockReset();
    vi.mocked(io).mockImplementation(() => fake.socket as never);
  });

  it('AC-6 首次连接 room:join 不带 token;room:joined 捕获后瞬断重发带 token', () => {
    const client = new SocketClient('room-1', 'Alpha');
    fake.fire('connect');
    expect(fake.joinEmits()[0].data).toStrictEqual({ roomId: 'room-1', name: 'Alpha' });

    fake.fire('room:joined', { roomId: 'room-1', playerId: 0, token: 'tok-abc' });
    expect(client.getToken()).toBe('tok-abc');

    fake.fire('connect'); // socket.io 瞬断重连再入
    expect(fake.joinEmits()[1].data).toStrictEqual({
      roomId: 'room-1',
      name: 'Alpha',
      token: 'tok-abc',
    });
  });

  it('构造器直入 token(刷新自愈挂点):首个 room:join 即带凭据', () => {
    new SocketClient('room-1', 'Alpha', undefined, undefined, 'play', 'tok-preset');
    fake.fire('connect');
    expect(fake.joinEmits()[0].data).toStrictEqual({
      roomId: 'room-1',
      name: 'Alpha',
      token: 'tok-preset',
    });
  });

  it('getToken:捕获前 undefined(未持座/观战态不误发凭据)', () => {
    const client = new SocketClient('room-1', 'Alpha');
    expect(client.getToken()).toBeUndefined();
  });

  it('AC-2 拒绝面透传:room:joinFailed → onJoinFailed 回调携带 reason', () => {
    const onJoinFailed = vi.fn();
    new SocketClient('room-1', 'Alpha', undefined, undefined, 'play', undefined, onJoinFailed);
    fake.fire('room:joinFailed', { reason: 'Reconnect token mismatch' });
    expect(onJoinFailed).toHaveBeenCalledWith('Reconnect token mismatch');
  });
});
