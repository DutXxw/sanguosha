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

/** F008 批2:'kof'=三武将轮换独立入口;'1v1' 归位单武将单挑(legacy 恢复) */
export type OfflineMode = 'identity-5' | 'identity-8' | '1v1' | 'kof';

export const MODE_LABELS: Record<string, string> = {
  '1v1': '单挑',
  kof: 'KOF',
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

/** 引擎 PhaseMachine.PHASE_ORDER 的阶段中文名(日志展示用,未知值回退原值) */
export const PHASE_LABELS: Record<string, string> = {
  prepare: '准备',
  judge: '判定',
  draw: '摸牌',
  play: '出牌',
  discard: '弃牌',
  end: '结束',
};
