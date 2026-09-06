import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveSession,
  loadSession,
  clearSession,
  setSessionStorage,
  type SessionStorageLike,
} from './sessionStore.js';

/**
 * F024 断线重连增强——刷新自愈存档面(spec §方案要点 7)。
 * sessionStorage 按 tab 隔离=「刷新本 tab 回到本局」语义;storage 注入式设计
 * (node 测试环境无 jsdom,生产注入 window.sessionStorage)。
 */

function makeFakeStorage(): SessionStorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
    removeItem: (k) => void store.delete(k),
  };
}

describe('F024 sessionStore:刷新自愈存档', () => {
  beforeEach(() => {
    setSessionStorage(makeFakeStorage());
  });

  it('save→load 往返:三字段完整保真', () => {
    saveSession({ roomId: 'room-1', name: 'Alpha', token: 'tok-abc' });
    expect(loadSession()).toEqual({ roomId: 'room-1', name: 'Alpha', token: 'tok-abc' });
  });

  it('clear 后 load → null(退菜单/重连失败清档)', () => {
    saveSession({ roomId: 'room-1', name: 'Alpha', token: 'tok-abc' });
    clearSession();
    expect(loadSession()).toBeNull();
  });

  it('损坏 JSON → null 不抛(存档半写/被外部污染容错)', () => {
    const storage = makeFakeStorage();
    storage.setItem('sgs-online-session', '{not-json');
    setSessionStorage(storage);
    expect(loadSession()).toBeNull();
  });

  it('形状不完整(缺 token)→ null(旧版存档/手改容错)', () => {
    const storage = makeFakeStorage();
    storage.setItem('sgs-online-session', JSON.stringify({ roomId: 'room-1', name: 'Alpha' }));
    setSessionStorage(storage);
    expect(loadSession()).toBeNull();
  });
});
