import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from './apiBase';

export interface Card {
  id: string;
  suit: 'spade' | 'heart' | 'club' | 'diamond';
  number: number;
  name: string;
  type: 'basic' | 'trick' | 'equip';
  /** F028 前哨(002292 属性杀可观测性):军争属性轴(火杀=fire/雷杀=thunder),
   *  协议面既有(shared Card.subType),client 面补齐——显示层映射火杀/雷杀。 */
  subType?: string;
}

export interface RoomPlayer {
  id: string;
  playerId: string;
  name: string;
  heroId: string;
  faction: string;
  hp: number;
  maxHp: number;
  hand: Card[];
  equip?: Card[];
  judgeCards: Card[];
}

export interface PromptCardView {
  id: string;
  name: string;
  suit: string;
  number: number;
  /** operator 6连:chooseFromZone 窗中牌所在区域(equipment/judge),UI 分组标注用 */
  zone?: string;
  type?: string;
  subType?: string;
}

export interface GamePrompt {
  /** F036 批4b:'optionalConfirm'=技能确认窗(双雄「你可以」二选一表态;发动=useSkill skillId,放弃=pass) */
  type: 'playCard' | 'respondCard' | 'useSkill' | 'discard' | 'chooseTarget' | 'viewTopRearrange' | 'chooseFromRevealed' | 'chooseFromZone' | 'optionalConfirm' | 'chooseSuit';
  message: string;
  /** F010 批2:结构化选牌窗标题(火攻展示窗区分五谷缺省;缺省=面板内置默认) */
  title?: string;
  cardFilter?: { types?: string[]; suits?: string[] };
  minTargets?: number;
  maxTargets?: number;
  /** F034:chooseTarget 窗可否指向自己(节命含自己;雷击族缺省 false 零变化) */
  allowSelfTarget?: boolean;
  /**
   * F054 B2(回审勘正):chooseTarget 窗候选集——present 时 client 点选面收窄到
   * 该集合(chooseTargetPromptEligibleIds 交集);缺省 undefined=不收窄,存量窗零
   * 迁移。合法性权威仍在引擎(越界 fail-closed 视为放弃)。双镜像纪律:与 shared
   * protocol GamePrompt 同形同步。
   */
  candidateTargetIds?: string[];
  minCards?: number;
  maxCards?: number;
  timeout?: number;
  /**
   * F045:server provider 注入的剩余毫秒(B1 相对量,双镜像 N3:本类型系手抄副本,
   * shared 侧新增字段须两处同步)。字段在场性=可执法窗标记(B4 gate),缺席=无 bar,
   * client 不做时长模式猜测。
   */
  remainingMs?: number;
  /** F001 #9 观星:viewTopRearrange 专用——本次观看张数 X */
  count?: number;
  /** F001 #9 观星:被查看牌面(UI 渲染用),最顶在前 */
  cards?: PromptCardView[];
  /** operator 6连:chooseFromZone 专用——目标有不可见手牌时提供"随机手牌"选项 */
  allowHandPick?: boolean;
  /** F026 批2:窗内技能选项(涅槃濒死窗)——引擎权威过滤后下发,发动走 useSkill 应答 */
  skillOptions?: Array<{ skillId: string; skillName: string }>;
  /**
   * F032 批2:响应窗转化素材选项(OQ1 已裁=新字段)——引擎按「玩家技能×窗 filter」
   * 推导注入;client 据此给素材牌挂「当X」affordance,点击发 {cardId, asName}。
   * 拼点窗(真牌语义)/['all'] 通配窗不注入。
   */
  transformOptions?: Array<{
    skillId: string;
    skillName: string;
    asName: string;
    /** F032 批2a:素材名轴(逆轴非空时素材牌名必须命中;缺省=颜色轴同族) */
    materialNames?: string[];
    color?: string;
    /** F032 批4:素材区轴(仅含 'equip' 时下发;缺省=hand-only 同判) */
    zones?: string[];
  }>;
}

export interface GameState {
  players: RoomPlayer[];
  phase: string;
  currentPlayerId: string;
  winner?: string;
}

export interface GameAction {
  /** F039 攒批:declinePrompt=窗弃权专用语义(与回合「过」pass 分离,见 shared protocol) */
  type: 'playCard' | 'useSkill' | 'respond' | 'discard' | 'pass' | 'declinePrompt';
  cardId?: string;
  skillId?: string;
  targetIds?: string[];
  cardIds?: string[];
  /** F001 #6: 丈八蛇矛显式转化出牌——cardId + materialCardIds 两张手牌当作 asCardName 使用 */
  asCardName?: string;
  materialCardIds?: string[];
  /**
   * F032 批2: 响应窗显式转化应答——cardId 素材牌当作 asName 使用/打出(如闪窗中
   * 杀当闪),与出牌阶段 asCardName 同族。合法性(技能授权+cost 逐轴+素材在手)
   * 引擎单点权威校验,伪造/越权 asName 无效应答按放弃处理。
   */
  asName?: string;
  /** F001 #9 观星响应:放回顶部/底部的牌 ID(有序,合法性权威校验在引擎) */
  topIds?: string[];
  bottomIds?: string[];
  /** 反间:chooseSuit 窗应答——选择的花色(非法值引擎确定性兜底,零副作用) */
  suit?: string;
}

export class SocketClient {
  private socket: Socket | null = null;
  private playerId: string = '';
  private reconnected: boolean = false;
  private onPlayerIdAssigned?: (playerId: string) => void;
  /** F023 观战批1:'spectate'=room:spectate 挂载,不持座(playerId 恒空) */
  private mode: 'play' | 'spectate';
  /** F024:座位 bearer credential——room:joined 捕获,瞬断重连/刷新重入时随 room:join 上行 */
  private token?: string;
  /** F024:重连被拒(Reconnect token mismatch 等)透传——App 清档回菜单防卡空在线态 */
  private onJoinFailed?: (reason: string) => void;

  constructor(
    roomId: string,
    name: string,
    onPlayerIdAssigned?: (playerId: string) => void,
    serverUrl: string = SOCKET_URL,
    mode: 'play' | 'spectate' = 'play',
    token?: string,
    onJoinFailed?: (reason: string) => void,
  ) {
    this.onPlayerIdAssigned = onPlayerIdAssigned;
    this.mode = mode;
    this.token = token;
    this.onJoinFailed = onJoinFailed;
    this.connect(roomId, name, serverUrl);
  }

  /** F024:App 在 room:joined 回调里读走,持久化到 sessionStorage(刷新自愈存档) */
  getToken(): string | undefined {
    return this.token;
  }

  private connect(roomId: string, name: string, serverUrl: string): void {
    this.socket = io(serverUrl, {
      path: '/socket.io/',
    });

    this.socket.on('connect', () => {
      console.log('[SocketClient] Connected', this.socket!.id);
      if (this.mode === 'spectate') {
        this.socket!.emit('room:spectate', { roomId, name });
      } else {
        // F024:持 token 即凭据认领(瞬断自愈/刷新重入),无 token=首join(server 下发)
        this.socket!.emit(
          'room:join',
          this.token ? { roomId, name, token: this.token } : { roomId, name },
        );
      }
    });

    this.socket.on('room:joined', (data: { roomId: string; playerId: number; reconnected?: boolean; token?: string }) => {
      // F023:观战模式不持座——防御性跳过(观战者本不该收到 per-socket room:joined,
      // 结构上已保证;此守卫防未来协议漂移静默持座)
      if (this.mode === 'spectate') {
        console.warn('[SocketClient] spectator received room:joined (unexpected), ignored');
        return;
      }
      this.playerId = `player_${data.playerId}`;
      this.reconnected = data.reconnected ?? false;
      if (data.token) this.token = data.token; // F024:捕获座位凭据(重连不轮换,幂等覆写)
      console.log('[SocketClient] Joined room', data.roomId, 'as', this.playerId, data.reconnected ? '(reconnected)' : '');
      this.onPlayerIdAssigned?.(this.playerId);
    });

    this.socket.on('room:joinFailed', (data: { reason: string }) => {
      console.error('[SocketClient] Join failed:', data.reason);
      this.onJoinFailed?.(data.reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('[SocketClient] Connection error:', error);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[SocketClient] Disconnected:', reason);
    });
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  getPlayerId(): string {
    return this.playerId;
  }

  isReconnected(): boolean {
    return this.reconnected;
  }

  setReady(ready: boolean = true): void {
    this.socket?.emit('room:ready');
  }

  selectHero(heroId: string): void {
    this.socket?.emit('room:selectHero', { heroId });
  }

  /** F007 批4:1v1 有序编队确认(协议正路;老 client selectHero 合成降级由 server 保留兼容) */
  selectLineup(lineup: string[]): void {
    this.socket?.emit('room:selectLineup', { lineup });
  }

  emit(action: GameAction): void {
    if (!this.socket) {
      console.error('[SocketClient] Socket not connected');
      return;
    }
    this.socket.emit('game:action', action);
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
