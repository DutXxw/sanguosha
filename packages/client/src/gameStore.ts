import { create } from 'zustand';
import { Card, GamePrompt } from './socketClient';

export interface PlayerState {
  id: string;
  name: string;
  heroId: string;
  faction: string;
  hp: number;
  maxHp: number;
  hand: Card[];
  handCount: number;
  equip?: Card[];
  judgeCards: Card[];
  isCurrentPlayer: boolean;
  /** 甲·离间:技能目标轴前置引导用(game:state 随 engine Player 全量 spread 已下发,此处显式声明) */
  gender?: string;
  /**
   * F032 批6:出牌阶段可出性权威集合(引擎 derivePlayableCardIds 单源,server 投影层
   * 时机门随 viewer 状态下行)——HandArea 据此置灰不可直出牌;缺省 undefined=旧 server
   * 载荷零置灰(向后兼容)。置灰=advisory affordance,可点击,引擎授权校验兜底。
   */
  playableCardIds?: string[];
  /** F010 批3:连环状态(铁索横置)——PlayerSeat 🔗 标记消费;wire 随 engine Player 全量 spread */
  isChained?: boolean;
  /** F036 批4a:翻面状态(背面朝上)——PlayerSeat 背面标记消费;缺省 false=旧载荷零污染 */
  isTurnedOver?: boolean;
  /**
   * F015:阵亡亮身份——isDead=死亡标记(徽标渲染条件);identity=真实身份牌值。
   * 注意:identity 仅在「死亡者/自己/主公」三面为真实值(在线防作弊投影
   * GameRoom.broadcastGameState per-socket),其余为 'unknown'——徽标渲染须
   * isDead && identity 双条件 + showIdentityLabels 门禁,勿单看 identity。
   */
  isDead?: boolean;
  identity?: string;
}

export interface PlayCardOpts {
  asCardName?: string;
  materialCardIds?: string[];
}

/** 终局态(胜利面板+输入禁用的单源;winner=引擎 Identity 阵营值,lord/rebel/spy) */
export interface GameOverState {
  winner: string;
}

export interface GameStore {
  players: PlayerState[];
  phase: string;
  currentPlayerId: string;
  myPlayerId: string;
  promptQueue: GamePrompt[];
  error: string | null;
  /** operator 实测(2026-09-05):终局交互缺失——game:over 落终局态,胜利面板据此渲染,输入面据此禁用 */
  gameOver: GameOverState | null;
  setGameOver: (over: GameOverState | null) => void;
  /** F001 #6: 多选目标(方天画戟多目标杀;普通牌 UI 层提示性限 1,权威校验在 server) */
  selectedPlayerIds: string[];
  selectedCardId: string | null;
  /** F001 #6: 丈八蛇矛"当杀"转化模式——选中主卡后点其他手牌作素材 */
  asCardMode: boolean;
  materialCardIds: string[];
  /** F032 批3:出牌阶段技能转化模式(单素材,cardId 即素材)——选中牌的可用转化轴
   * 目标牌名(如'杀'/'过河拆桥'),提交 playCard{asCardName}。与蛇矛 asCardMode 互斥;
   * 授权合法性引擎权威校验,客户端推导仅 affordance */
  transformMode: string | null;
  setTransformMode: (mode: string | null) => void;
  /**
   * F036 批4b 修单 OQ②:双雄授权态(引擎 skillTriggered judgeColor 下行的 client
   * 镜像)——shuangxiongTransformOption 动态入口 affordance 数据源。生命周期=授权者
   * 回合内:下一回合 prepare 相位/终局时清零(App 接线,与引擎 nextTurn 边界清零
   * 同轨);out-of-band 不校验,授权合法性引擎权威单点兜底。
   */
  shuangxiongJudgeColor: { playerId: string; color: string } | null;
  setShuangxiongJudgeColor: (auth: { playerId: string; color: string } | null) => void;
  /** operator bug④:技能 cost 弃牌多选集合(制衡等 discardCards 类;权威校验在 server/engine) */
  skillCostCardIds: string[];
  /** F012 批B:弃牌阶段多选集合(与 selectedCardId 出牌单选/skillCostCardIds 技能 cost 三语义隔离) */
  discardSelection: string[];
  /** F012 批B:门禁在纯函数 discardSelection.ts(App 拥有可测逻辑),store 只存 */
  setDiscardSelection: (ids: string[]) => void;
  setMyPlayerId: (id: string) => void;
  setPlayers: (players: PlayerState[]) => void;
  addPlayer: (player: PlayerState) => void;
  updatePlayer: (playerId: string, updates: Partial<PlayerState>) => void;
  setPhase: (phase: string) => void;
  setCurrentPlayerId: (currentPlayerId: string) => void;
  enqueuePrompt: (prompt: GamePrompt) => void;
  dequeuePrompt: () => void;
  clearPrompts: () => void;
  setError: (error: string | null) => void;
  togglePlayerSelection: (playerId: string) => void;
  /** 甲·离间:技能目标轴有序选区整组替换 */
  setSelectedPlayers: (ids: string[]) => void;
  clearTargetSelection: () => void;
  toggleAsCardMode: () => void;
  selectMaterialCard: (cardId: string) => void;
  toggleSkillCostCard: (cardId: string) => void;
  clearSkillCostCards: () => void;
  selectCard: (cardId: string | null) => void;
  playCard: (cardId: string, targetIds: string[], opts?: PlayCardOpts) => void;
  discardCard: (cardIds: string[]) => void;
  pass: () => void;
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  players: [],
  phase: 'prepare',
  currentPlayerId: '',
  myPlayerId: '',
  promptQueue: [],
  error: null,
  gameOver: null,
  selectedPlayerIds: [],
  selectedCardId: null,
  asCardMode: false,
  materialCardIds: [],
  transformMode: null,
  skillCostCardIds: [],
  discardSelection: [],
  shuangxiongJudgeColor: null,
  setMyPlayerId: (id) => set({ myPlayerId: id }),

  // F036 批4b 修单:双雄授权态记录/清零(生命周期接线在 App——prepare 相位/终局清)
  setShuangxiongJudgeColor: (auth) => set({ shuangxiongJudgeColor: auth }),

  setPlayers: (players) => set({ players }),

  addPlayer: (player) =>
    set((state) => ({
      players: [...state.players, player],
    })),

  updatePlayer: (playerId, updates) =>
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, ...updates } : p
      ),
    })),

  setPhase: (phase) => set({ phase }),

  setCurrentPlayerId: (currentPlayerId) => set({ currentPlayerId }),

  // F054 N1 修单(回审 000173):新窗挂载即清残留选区。promptClosed 只清队列不
  // 清选区(reviewer 真实 <App/> 探针实证)→ 上一窗残留 selectedPlayerIds 滞留:
  // 带候选集的窗里候选外残留 × 镜像门 = 选区不可清(唯一出口「放弃」白耗限定技窗),
  // 候选内残留可零点击直接确认成真实技能目标。选区是窗交互的临时态,新窗到来即
  // 旧交互态作废——离线 poll 与在线 socket 两路 enqueue 都过本 action,单源收口。
  enqueuePrompt: (prompt) =>
    set((state) => ({
      promptQueue: [...state.promptQueue, prompt],
      selectedPlayerIds: [],
    })),

  dequeuePrompt: () =>
    set((state) => ({
      promptQueue: state.promptQueue.slice(1),
    })),

  clearPrompts: () => set({ promptQueue: [] }),

  setError: (error) => set({ error }),

  setGameOver: (over) => set({ gameOver: over }),

  togglePlayerSelection: (playerId) =>
    set((state) => ({
      selectedPlayerIds: state.selectedPlayerIds.includes(playerId)
        ? state.selectedPlayerIds.filter((id) => id !== playerId)
        : [...state.selectedPlayerIds, playerId],
    })),

  clearTargetSelection: () => set({ selectedPlayerIds: [] }),

  /** 甲·离间:技能目标轴有序选区(点击序=协议序),整组替换 */
  setSelectedPlayers: (ids: string[]) => set({ selectedPlayerIds: ids }),

  toggleAsCardMode: () =>
    set((state) => ({
      asCardMode: !state.asCardMode,
      materialCardIds: [],
      transformMode: null, // F032 批3:蛇矛两牌流与技能转化单素材流互斥
    })),

  // F032 批3:「当X使用」按钮切换(transformMode 二态);再点同轴=退出
  setTransformMode: (mode) =>
    set((state) => ({
      transformMode: state.transformMode === mode ? null : mode,
      asCardMode: false, // 互斥:进入技能转化态即退出蛇矛当杀态
      materialCardIds: [],
    })),

  selectMaterialCard: (cardId) =>
    set((state) => ({
      materialCardIds: state.materialCardIds.includes(cardId)
        ? state.materialCardIds.filter((id) => id !== cardId)
        : [...state.materialCardIds, cardId],
    })),

  // operator bug④:技能待发动时点手牌进 cost 多选集合(再点取消),与出牌单选互不干扰
  toggleSkillCostCard: (cardId) =>
    set((state) => ({
      skillCostCardIds: state.skillCostCardIds.includes(cardId)
        ? state.skillCostCardIds.filter((id) => id !== cardId)
        : [...state.skillCostCardIds, cardId],
    })),

  clearSkillCostCards: () => set({ skillCostCardIds: [] }),

  // F012 批B:弃牌多选集合(门禁在纯函数 discardSelection.ts,App 拥有可测逻辑,store 只存)
  setDiscardSelection: (ids) => set({ discardSelection: ids }),

  selectCard: (cardId) =>
    set((state) => ({
      selectedCardId: state.selectedCardId === cardId ? null : cardId,
      materialCardIds: [],
      transformMode: null, // F032 批3:转化轴绑定选中牌,换牌即清
    })),

  playCard: (cardId, targetIds, _opts) => {
    // operator bug⑦:原实现 promptQueue 为空时整段 return——正常出牌(通常无 prompt)导致
    // 选区状态永不清理,残留 selectedPlayerIds 遇 toggle 语义(点已选=移除)使下一次点击
    // 同一目标变成"取消选择",表现为"经常无法选中武将"(operator 实测)。修法:出牌类
    // 动作永远清理选区;dequeue 仅在有 prompt 时执行。
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length > 0) dequeuePrompt();
    set({ selectedCardId: null, selectedPlayerIds: [], asCardMode: false, materialCardIds: [], transformMode: null, skillCostCardIds: [] });
  },

  discardCard: (cardIds) => {
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length > 0) dequeuePrompt();
    set({ selectedCardId: null, selectedPlayerIds: [], materialCardIds: [], asCardMode: false, transformMode: null, skillCostCardIds: [] });
  },

  pass: () => {
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length > 0) dequeuePrompt();
    set({
      selectedCardId: null,
      selectedPlayerIds: [],
      asCardMode: false,
      materialCardIds: [],
      transformMode: null,
      skillCostCardIds: [],
    });
  },

  resetGame: () =>
    set({
      players: [],
      phase: 'prepare',
      currentPlayerId: '',
      promptQueue: [],
      error: null,
      gameOver: null,
      selectedPlayerIds: [],
      selectedCardId: null,
      asCardMode: false,
      materialCardIds: [],
      transformMode: null,
      skillCostCardIds: [],
      discardSelection: [],
      shuangxiongJudgeColor: null,
    }),
}));

export const getPlayerById = (players: PlayerState[], playerId: string): PlayerState | undefined => {
  return players.find((p) => p.id === playerId);
};

export const maskOpponentHand = (players: PlayerState[], myPlayerId: string): PlayerState[] => {
  return players.map((p) => {
    if (p.id === myPlayerId) {
      return { ...p, handCount: p.hand.length };
    }
    return {
      ...p,
      hand: [],
      handCount: p.hand.length,
    };
  });
};
