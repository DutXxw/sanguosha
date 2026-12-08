// @vitest-environment jsdom
/**
 * F054 卫生小批 nit-a:在线 socket 通道清选区契约钉——离线 poll 通道已由
 * f054-app-wiring 钉住(N1a/b/c),本文件补在线通道同构面(000209 销账改判:
 * 可执行缺口按 F052/F053 先例归卫生小批,配方=reviewer 000196 rev3)。
 *
 * 守护面(App.tsx 在线 socket effect,砍掉任一清口本文件翻红、离线钉不翻
 * ——通道专属判别力):
 * - handlePromptClosed: clearPrompts + clearTargetSelection(N1c 在线版)
 * - handlePrompt → store.enqueuePrompt:窗挂载单源清选区(N1a 在线版,走同一
 *   store action,离线/在线同构)
 *
 * 驱动路径=刷新自愈(F024):sessionStore 注入存档 → App 装载 effect 检测到
 * 存量会话自动 handleConnect → SocketClient(mock)进 state → 在线 effect
 * 挂载注册 handler。SocketClient mock 只实现 App 调用面(constructor 回调
 * 参数式/getToken/getSocket);fake socket 用注册表捕获 handler,fire 直接
 * 调用(等价 socket.io 分发,handler 内 setState 走 act)。
 *
 * 环境事实:NODE_ENV 已由 vite.config test.env config 层钉死(裸 pnpm test
 * 可用);jsdom 桩同 f054-app-wiring(fetch 路由/scrollIntoView)。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';
import { useGameStore, type PlayerState } from './gameStore';
import { setSessionStorage } from './sessionStore';
import type { GamePrompt } from './socketClient';

// sessionStore.KEY 是模块私有 const——此处硬编码与 saveSession 同键(App 挂载
// effect 会 setSessionStorage(window.sessionStorage) 覆盖任何注入,故存档必须
// 塞 jsdom 真 sessionStorage,注入式 fake 对刷新自愈路径无效)
const SESSION_KEY = 'sgs-online-session';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = function () {
    /* no-op */
  };
}

const { socketHandlers, FakeSocketClient } = vi.hoisted(() => {
  type Handler = (data: unknown) => void;
  const socketHandlers = new Map<string, Handler>();
  const fakeSocket = {
    on: (ev: string, fn: Handler) => {
      socketHandlers.set(ev, fn);
    },
    off: () => {},
    removeListener: () => {},
    removeAllListeners: () => socketHandlers.clear(), // App.tsx 在线 effect cleanup 调用面
    emit: () => {},
    disconnect: () => {},
    connected: true,
    id: 'fake-socket-id',
  };
  /** App 调用面存根:constructor(room, name, onAssigned?, _?, mode?, token?, onJoinFailed?)/getToken()/getSocket()/emit() */
  class FakeSocketClient {
    getToken(): string {
      return 'fake-token';
    }
    getSocket(): typeof fakeSocket {
      return fakeSocket;
    }
    emit(): void {}
    disconnect(): void {}
  }
  return { socketHandlers, FakeSocketClient };
});

vi.mock('./socketClient', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./socketClient')>();
  return { ...mod, SocketClient: FakeSocketClient };
});

const HEROES = [
  { id: 'liubei', name: '刘备', faction: 'shu', maxHp: 4, skills: [{ id: 'rende', name: '仁德', description: '', type: 'active' }] },
  { id: 'guanyu', name: '关羽', faction: 'shu', maxHp: 4, skills: [{ id: 'wusheng', name: '武圣', description: '', type: 'active' }] },
  { id: 'zhangfei', name: '张飞', faction: 'shu', maxHp: 4, skills: [{ id: 'paoxiao', name: '咆哮', description: '', type: 'passive' }] },
  { id: 'zhugeliang', name: '诸葛亮', faction: 'shu', maxHp: 3, skills: [{ id: 'guanxing', name: '观星', description: '', type: 'active' }] },
  { id: 'zhaoyun', name: '赵云', faction: 'shu', maxHp: 4, skills: [{ id: 'longdan', name: '龙胆', description: '', type: 'active' }] },
];

const mkPlayers = (): PlayerState[] =>
  ['liubei', 'guanyu', 'zhangfei', 'zhugeliang', 'zhaoyun'].map((heroId, i) => ({
    id: `p${i}`,
    name: `玩家${i}`,
    heroId,
    faction: 'shu',
    hp: 4,
    maxHp: 4,
    hand: [],
    handCount: 0,
    equip: [],
    judgeCards: [],
    isCurrentPlayer: i === 0,
  }));

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn(async (input: any) => {
  const url = typeof input === 'string' ? input : (input?.url ?? String(input));
  if (url.endsWith('/health')) return json({ ok: true });
  if (url.endsWith('/api/heroes')) return json(HEROES);
  if (url.endsWith('/api/rooms')) return json({ rooms: [] });
  if (url.endsWith('/api/debug/enabled')) return json({ enabled: false });
  return json({});
});

const fenweiPrompt: GamePrompt = {
  type: 'chooseTarget',
  message: '是否发动【奋威】',
  minTargets: 1,
  maxTargets: 3,
  allowSelfTarget: true,
  candidateTargetIds: ['p1', 'p2', 'p3'],
  timeout: 30,
  remainingMs: 30000,
};

/** fake socket handler 分发:handler 未注册即 throw(防 effect 未挂载的假绿) */
const fire = (ev: string, data: unknown) => {
  const h = socketHandlers.get(ev);
  if (!h) throw new Error(`handler not registered: "${ev}"(在线 effect 未挂载?)`);
  act(() => {
    h(data);
  });
};

const sel = () => [...useGameStore.getState().selectedPlayerIds];
const queueLen = () => useGameStore.getState().promptQueue.length;
const logs = () =>
  Array.from(container?.querySelectorAll('.sg-log__entry') ?? []).map((e) =>
    (e.textContent ?? '').replace(/^\s*\d{1,2}:\d{2}(:\d{2})?\s*/, ''),
  );

let container: HTMLDivElement | null = null;
let root: Root | null = null;

const flush = async (ms = 0) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

/** 挂载即刷新自愈:sessionStore 存档已在 beforeEach 注入,装载 effect 自动重连 */
async function mountOnline() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<App />);
  });
  await flush(10);
  // 自愈已走 handleConnect:App 应处于在线模式(日志「自动重连房间」在案)
  if (!logs().some((l) => l.includes('自动重连房间'))) {
    throw new Error('refresh self-heal did not trigger handleConnect(log missing)');
  }
}

beforeEach(() => {
  socketHandlers.clear();
  // App 挂载 effect 首行 setSessionStorage(window.sessionStorage)——刷新自愈读
  // jsdom 真 sessionStorage,存档直接塞 KEY(saveSession 此时未生效,手动写同形 JSON)
  window.sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ roomId: 'room_nit_a', name: '宪宪', token: 'tok-1' }),
  );
  setSessionStorage(null); // 抵消其他用例可能的模块单例残留(App 挂载会再注入 jsdom)
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  useGameStore.getState().resetGame();
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.sessionStorage.removeItem(SESSION_KEY); // 防跨用例误重入
  setSessionStorage(null); // 模块单例防跨文件残留
  await flush(0);
  if (root) {
    const r = root;
    root = null;
    act(() => r.unmount());
  }
  container?.remove();
  container = null;
});

describe('F054 卫生小批 nit-a:在线 socket 通道清选区钉(真实 <App /> 刷新自愈驱动)', () => {
  it('N1c-online: fire game:promptClosed(timeout) 同步清队列+选区(与离线 poll 通道同构)', async () => {
    await mountOnline();
    // 造残留:窗在位 + 选区残留(上一窗超时刚走出的形态)
    act(() => {
      useGameStore.setState({ players: mkPlayers(), myPlayerId: 'p2', currentPlayerId: 'p0', phase: 'play' });
      useGameStore.getState().enqueuePrompt(fenweiPrompt);
      useGameStore.getState().togglePlayerSelection('p1');
    });
    expect(queueLen()).toBe(1);
    expect(sel()).toEqual(['p1']);

    fire('game:promptClosed', { reason: 'timeout' });

    expect(queueLen()).toBe(0);
    expect(sel()).toEqual([]); // ← 在线通道专属守护:砍 App.tsx handlePromptClosed 内 clearTargetSelection 本钉翻红
    expect(logs().some((l) => l.includes('应答超时'))).toBe(true);
  });

  it('N1a-online: fire game:prompt(带候选集)窗挂载清残留选区(store enqueuePrompt 单源,双通道同 action)', async () => {
    await mountOnline();
    act(() => {
      useGameStore.setState({ players: mkPlayers(), myPlayerId: 'p2', currentPlayerId: 'p0', phase: 'play' });
      useGameStore.getState().togglePlayerSelection('p0'); // 造残留(候选外)
    });
    expect(sel()).toEqual(['p0']);

    fire('game:prompt', fenweiPrompt);

    expect(queueLen()).toBe(1);
    expect(sel()).toEqual([]); // 窗挂载即清(store 单源——离线通道 N1a 已钉同一 action,本钉证在线 fire 点接线在位)
  });

  it('effect 活性对照: fire game:state 后 store players 同步(fake socket handler 真实挂在 App 上)', async () => {
    await mountOnline();
    const players = mkPlayers();
    fire('game:state', { players, currentPlayerId: 'p1', phase: 'draw' });
    expect(useGameStore.getState().players.map((p) => p.id)).toEqual(players.map((p) => p.id));
    expect(useGameStore.getState().currentPlayerId).toBe('p1');
    expect(useGameStore.getState().phase).toBe('draw');
  });
});
