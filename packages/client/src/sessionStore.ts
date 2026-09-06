/**
 * F024 断线重连增强——刷新自愈存档(spec §方案要点 7)。
 *
 * Why sessionStorage 非 localStorage:按 tab 隔离=「刷新本 tab 回到本局」语义;
 * localStorage 跨 tab 共享会在「主动退菜单」后于新 tab 误触发自动重入。
 *
 * Why 注入式 storage:node 测试环境无 window.sessionStorage,生产由 App 注入
 * window.sessionStorage,测试注入 Map fake——同一逻辑面双端可测。
 */

export interface OnlineSession {
  roomId: string;
  name: string;
  token: string;
}

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'sgs-online-session';

let storage: SessionStorageLike | null = null;

/** App 装载时注入 window.sessionStorage;测试注入 fake。null=禁用(不存档) */
export function setSessionStorage(s: SessionStorageLike | null): void {
  storage = s;
}

export function saveSession(session: OnlineSession): void {
  storage?.setItem(KEY, JSON.stringify(session));
}

/** 三字段齐全才算有效会话——损坏 JSON/形状不完整(旧版存档)一律视为无会话 */
export function loadSession(): OnlineSession | null {
  const raw = storage?.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OnlineSession> | null;
    if (
      parsed &&
      typeof parsed.roomId === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.token === 'string'
    ) {
      return { roomId: parsed.roomId, name: parsed.name, token: parsed.token };
    }
    return null;
  } catch {
    return null;
  }
}

/** 主动退菜单 / 自动重连失败(房已散)时清档 */
export function clearSession(): void {
  storage?.removeItem(KEY);
}
