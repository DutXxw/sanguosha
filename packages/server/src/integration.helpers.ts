import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';

/**
 * Integration/E2E 测试事件预算——全仓唯一真相源（flake 家族 #3/#4/#7/#8/#9 收口）。
 *
 * Why 独立成模块：三个 integration 文件曾各持一份 5s 硬编码 connect/waitFor 副本，
 * 030e236（flake #4 对策）上调了外层 vi.setConfig testTimeout 却没同步内层副本——
 * 三份拷贝漂移，#7/#8/#9 三次同签名红（identity5 `waitFor("game:state")` 5s 贴边，
 * 5020/5024/5060ms）全部打在这个漂移上。预算只有一份真相源，今后调整只动本文件。
 *
 * 取值依据（2026-09-04 定）：
 * - 单跑基线 145ms，连跑资源竞争放大 ≥35×，#8/#9 实测死在 ~5.02s（事件未达）；
 *   10s ≈ 2× 观测最坏点，留足竞争余量；
 * - 必须严格低于各文件外层 testTimeout（20s），真失败时错误才可归因到具体事件
 *   （`timeout waiting "game:state"`）而非泛化的 vitest 测试超时。
 */
export const CONNECT_TIMEOUT_MS = 10_000;
export const EVENT_TIMEOUT_MS = 10_000;

/** 建连并注册进 registry（测试文件 afterAll 统一断连），超时/连接错误即 reject */
export function connectClient(url: string, registry: ClientSocket[]): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const c = ioClient(url, { transports: ['websocket'], reconnection: false });
    registry.push(c);
    const timer = setTimeout(() => reject(new Error('connect timeout')), CONNECT_TIMEOUT_MS);
    c.on('connect', () => {
      clearTimeout(timer);
      resolve(c);
    });
    c.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

/**
 * 等待 socket 单发事件（once 语义）。「先听后发」的调用姿势由调用方保证——
 * 入座/开局类事件在注册前已逝则永不再触发（identity5/8 setup 内有教训注释在案）。
 */
export function waitFor(
  socket: ClientSocket,
  event: string,
  timeoutMs: number = EVENT_TIMEOUT_MS,
): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting "${event}"`)), timeoutMs);
    socket.once(event, (data: Record<string, any>) => {
      clearTimeout(timer);
      resolve(data ?? {});
    });
  });
}
