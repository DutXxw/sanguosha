/**
 * 批②自 App.tsx 迁出的跨屏视图类型与文案映射(2026-09-02)。
 * MenuScreen / HeroSelectOverlay / App 共用;纯数据无行为。
 */

export interface HeroInfo {
  id: string;
  name: string;
  faction: string;
  maxHp: number;
  skills: { id: string; name: string; description: string; type: string }[];
}

export interface RoomSummary {
  roomId: string;
  mode: string;
  playerCount: number;
  maxPlayers: number;
  gameStarted: boolean;
}

export type MatchStatus = 'idle' | 'queued' | 'rejected';

export type OfflineMode = 'identity-5' | 'identity-8' | '1v1';

export const MODE_LABELS: Record<string, string> = {
  '1v1': '单挑',
  'identity-5': '5人身份',
  'identity-8': '8人身份',
};

export const FACTION_NAMES: Record<string, string> = {
  wei: '魏',
  shu: '蜀',
  wu: '吴',
  qun: '群',
  god: '神',
};
