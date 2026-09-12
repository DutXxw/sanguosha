/**
 * 批②自 App.tsx 迁出的跨屏视图类型与文案映射(2026-09-02)。
 * MenuScreen / HeroSelectOverlay / App 共用;纯数据无行为。
 */

export interface HeroInfo {
  id: string;
  name: string;
  faction: string;
  maxHp: number;
  skills: {
    id: string;
    name: string;
    description: string;
    type: string;
    /** F032 批2a(operator 000092):效果集仅含 playAs 的转化技——出牌阶段技能面板隐藏
     * (声明通道已 fail-close,交互式转化属批3;响应窗转化不经此面板) */
    playAsOnly?: boolean;
    /** F032 批3:出牌阶段转化 affordance 轴(server deriveHeroTransformAxes 下行,静态
     * 授权轴摘要)——client 数据驱动「当X使用」按钮,引擎授权唯一权威 */
    transformAxes?: {
      asName: string;
      materialNames?: string[];
      color?: string;
      outOfTurn?: boolean;
    }[];
  }[];
}

export interface RoomSummary {
  roomId: string;
  mode: string;
  playerCount: number;
  maxPlayers: number;
  gameStarted: boolean;
  /** F023 观战批1:在场观战者数 */
  spectatorCount: number;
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

/** F019(体验优化⑯):势力色单源(PlayerSeat avatar 底色/选将纹章色共用,原 PlayerSeat 私有表收编) */
export const FACTION_COLORS: Record<string, string> = {
  wei: '#3498db',
  shu: '#e74c3c',
  wu: '#2ecc71',
  qun: '#95a5a6',
  god: '#f1c40f',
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
