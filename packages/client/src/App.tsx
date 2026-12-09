/**
 * App 根组件——状态/网络/处理器容器(批②拆分后,2026-09-02)。
 * 三屏组合:主菜单 MenuScreen(暗色大厅)/ 编辑器 / 对局屏(GameToolbar +
 * HeroSelectOverlay + GameBoard + GameLog 侧栏)。
 * 批②只动表现:JSX 迁往 components/{MenuScreen,GameToolbar,HeroSelectOverlay},
 * 内联样式迁往 styles/screens.css;全部状态、副作用与处理器保持原语义。
 */
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';

// F009 批1:动画推进用 layout 时序——飞入起点必须先于首帧实测(useEffect 在
// paint 后跑,首帧会拿上一张的 origin 造成跨帧跳变);SSR 渲染契约(零 jsdom)
// 走 useEffect 分支避开 React 的 useLayoutEffect SSR 警告。
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import { GameBoard } from './components/GameBoard';
import { GuanxingPanel } from './components/GuanxingPanel';
import { ChooseCardPanel } from './components/ChooseCardPanel';
import { HeroEditor } from './components/HeroEditor';
import { GameLog } from './components/GameLog';
import { DebugPanel } from './components/DebugPanel';
import { ReplayScreen } from './components/ReplayScreen';
import { RecordsScreen } from './components/RecordsScreen';
import { MenuScreen } from './components/MenuScreen';
import { GameToolbar } from './components/GameToolbar';
import { HeroSelectOverlay } from './components/HeroSelectOverlay';
import { LineupSelectOverlay } from './components/LineupSelectOverlay';
import { RespondPanel } from './components/RespondPanel';
import { SuitSelectPanel } from './components/SuitSelectPanel';
import { SkillTargetPanel } from './components/SkillTargetPanel';
import { VictoryOverlay } from './components/VictoryOverlay';
import { CardAnimationLayer } from './components/CardAnimationLayer';
import { JudgeAnimationLayer } from './components/JudgeAnimationLayer';
import { DrawAnimationLayer } from './components/DrawAnimationLayer';
import { useGameStore, PlayerState } from './gameStore';
import { SocketClient, GameState, GamePrompt, Card as CardType } from './socketClient';
import { toPlayerStates } from './playerStateView';
import { saveSession, loadSession, clearSession, setSessionStorage } from './sessionStore';
import { MatchClient } from './matchClient';
import { API_BASE } from './apiBase';
import { parseHeroesResponse } from './heroesFetch';
import { canTargetSelf } from './targeting';
import { getSkillTargetSpec, applySkillTargetPick, resolveSkillCostCount, isPlayerEligibleForTargetSpec, isPanelSkillVisible, activeTransformOptionOf, playPhaseTransformHints, chooseTargetPromptEligibleIds, hasCostCardAxis, shuangxiongTransformOption, huangtianGiverEligible, isCostCardAllowed, isCostCardSuitAllowed, isChooseTargetWindowMountable, isChooseTargetCountSatisfied, isChooseTargetSelectionValid, HUANGTIAN_TOOLBAR_SKILL } from './skillTargeting';
import { transformOptionOf } from './components/Card';
import { toggleForDiscard, canConfirmDiscard, discardProgressLabel } from './discardSelection';
import { isLineupMode, toggleLineupPick, formatHeroReplacedLog, buildOfflineStartBody, resolveToolbarHeroId, LINEUP_PICK_SIZE } from './lineupUi';
import { debugEndpointUrl, debugPanelVisible } from './debugUrl';
import type { LogEntry } from './logPresentation';
import {
  CARD_ANIM_CONFIG,
  CardAnimArrowTarget,
  CardAnimState,
  CardUsedPayload,
  cardAnimDuration,
  emptyCardAnimState,
  enqueueCardUsed,
  finishCurrentCardAnim,
  measureArrowTargets,
  measureSeatCenterOffset,
} from './cardAnimation';
import { JudgeAnimPayload, JudgeAnimState, emptyJudgeAnimState, enqueueJudge, judgeAnimExpiredOnTurnAdvance } from './judgeAnimation';
import { DrawAnimPayload, DrawAnimState, emptyDrawAnimState, enqueueDraw, DRAW_ANIM_DURATION_MS } from './drawAnimation';
import { DamageAnimPayload, DamageAnimState, emptyDamageAnimState, enqueueDamage, DAMAGE_ANIM_DURATION_MS } from './damageAnimation';
import {
  formatPhaseLog,
  formatCardUsedLog,
  formatCardRecastLog,
  formatDamageLog,
  formatHealLog,
  formatDrawLog,
  formatDeathLog,
  formatJudgeLog,
  formatSkillTriggeredLog,
  type JudgeLogPayload,
} from './logPresentation';
import type { HeroInfo, MatchStatus, OfflineMode, RoomSummary } from './types';

type GameMode = 'menu' | 'online' | 'offline' | 'editor' | 'replays' | 'records';

function App() {
  const [appMode, setAppMode] = useState<GameMode>('menu');
  // F017 批2:在线调试面板门禁——probe /api/debug/enabled 的镜像态(服务端
  // SANGUOSHA_DEBUG 显式开才 true;失败回落 false 安全默认,生产零面板零噪音);
  // connectedRoom=实际已连房间(match 房间号与输入框 roomId 可能不同,URL 必须用真值)
  const [onlineDebugEnabled, setOnlineDebugEnabled] = useState(false);
  const [connectedRoom, setConnectedRoom] = useState('');
  const [socketClient, setSocketClient] = useState<SocketClient | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [name, setName] = useState<string>(`玩家${Math.floor(Math.random() * 1000)}`);
  const [roomId, setRoomId] = useState<string>('');
  /** F025:战绩明细跳复盘的预选局(file=`日期/文件` 复合 id)——''=无预选 */
  const [replayFile, setReplayFile] = useState<string>('');
  const [offlineMode, setOfflineMode] = useState<OfflineMode>('identity-5');
  const [connected, setConnected] = useState(false);
  const [heroes, setHeroes] = useState<HeroInfo[]>([]);
  const [selectedHero, setSelectedHero] = useState<string>('liubei');
  const [heroChoices, setHeroChoices] = useState<string[]>([]);
  const [heroConfirmed, setHeroConfirmed] = useState(false);
  // F007 批4:1v1 有序编队选将会话态——roomMode 由 server heroChoices 载荷单源下发
  //(P4,客户端不靠候选数量推断);lineup=本地已选出场序(确认前可改序)
  const [roomMode, setRoomMode] = useState<string>('');
  const [lineup, setLineup] = useState<string[]>([]);
  // 体验优化⑧:离线 KOF 编队窗开关(menu 屏渲染 LineupSelectOverlay,确认后携带 lineup 开局)
  const [showOfflineLineup, setShowOfflineLineup] = useState(false);
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  // F009 批1:出牌动画指令队列(C2 中央展示;离线 poll/在线 socket 双通道同点入队,
  // 纯函数规则见 cardAnimation.ts;origin=C1 座位飞入起点,当前指令更替时实测)
  const [cardAnim, setCardAnim] = useState<CardAnimState>(emptyCardAnimState);
  const [cardAnimOrigin, setCardAnimOrigin] = useState<{ dx: number; dy: number } | null>(null);
  // F009 批2:C3 箭头终点几何(与 origin 同 effect 实测,未解析座位已剔除)
  const [cardAnimTargets, setCardAnimTargets] = useState<CardAnimArrowTarget[]>([]);
  // F011 批1:判定动画单槽(与出牌动画队列独立——后到优先,spec 方案决策)
  // ⑰:驻留语义升级(1000ms 瞬闪→中央驻留至回合推进)——ref 记录上一回合主语,
  // 清槽时机在双通道 phaseStart 接线(judgeAnimExpiredOnTurnAdvance)
  const [judgeAnim, setJudgeAnim] = useState<JudgeAnimState>(emptyJudgeAnimState);
  const lastJudgeTurnRef = useRef<string | null>(null);
  // F013 批B:摸牌动画单槽(三动画层互相独立——牌背中央→座位单向飞行)
  const [drawAnim, setDrawAnim] = useState<DrawAnimState>(emptyDrawAnimState);
  // F020:掉血受击动画(单槽,PlayerSeat 内联受击层——无独立 Layer,同族异构)
  const [damageAnim, setDamageAnim] = useState<DamageAnimState>(emptyDamageAnimState);
  const [selectedSkill, setSelectedSkill] = useState<string>('');
  const playerIdRef = useRef<string>('');
  // F006 P2/P4: 房间大厅 + 快速匹配
  const [roomSummaries, setRoomSummaries] = useState<RoomSummary[]>([]);
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('idle');
  const [matchMessage, setMatchMessage] = useState<string>('');
  const matchClientRef = useRef<MatchClient | null>(null);

  const setMyPlayerId = useGameStore((state) => state.setMyPlayerId);
  const setPlayers = useGameStore((state) => state.setPlayers);
  const setPhase = useGameStore((state) => state.setPhase);
  const setCurrentPlayerId = useGameStore((state) => state.setCurrentPlayerId);
  const enqueuePrompt = useGameStore((state) => state.enqueuePrompt);
  const clearPrompts = useGameStore((state) => state.clearPrompts);
  const resetGame = useGameStore((state) => state.resetGame);
  const error = useGameStore((state) => state.error);
  const setError = useGameStore((state) => state.setError);
  const selectCard = useGameStore((state) => state.selectCard);
  const togglePlayerSelection = useGameStore((state) => state.togglePlayerSelection);
  const setSelectedPlayers = useGameStore((state) => state.setSelectedPlayers);
  const toggleAsCardMode = useGameStore((state) => state.toggleAsCardMode);
  const selectMaterialCard = useGameStore((state) => state.selectMaterialCard);
  // operator bug④:技能 cost 弃牌多选(制衡)
  const skillCostCardIds = useGameStore((state) => state.skillCostCardIds);
  const toggleSkillCostCard = useGameStore((state) => state.toggleSkillCostCard);
  const clearSkillCostCards = useGameStore((state) => state.clearSkillCostCards);
  // F012 批B:弃牌多选(门禁在纯函数 discardSelection.ts,store 只存)
  const discardSelection = useGameStore((state) => state.discardSelection);
  const setDiscardSelection = useGameStore((state) => state.setDiscardSelection);
  const clearTargetSelection = useGameStore((state) => state.clearTargetSelection);
  const playCard = useGameStore((state) => state.playCard);
  const pass = useGameStore((state) => state.pass);
  const selectedCardId = useGameStore((state) => state.selectedCardId);
  const selectedPlayerIds = useGameStore((state) => state.selectedPlayerIds);
  const asCardMode = useGameStore((state) => state.asCardMode);
  const materialCardIds = useGameStore((state) => state.materialCardIds);
  // F032 批3:出牌阶段技能转化模式(「当X使用」affordance→一步式 asCardName 提交)
  const transformMode = useGameStore((state) => state.transformMode);
  const setTransformMode = useGameStore((state) => state.setTransformMode);
  // F036 批4b 修单 OQ②:双雄授权态(skillTriggered judgeColor 下行)——「当决斗」
  // 动态入口 affordance 数据源;生命周期接线在事件 handler(prepare 相位/终局清零)
  const shuangxiongAuth = useGameStore((state) => state.shuangxiongJudgeColor);
  const setShuangxiongJudgeColor = useGameStore((state) => state.setShuangxiongJudgeColor);
  const players = useGameStore((state) => state.players);
  const phase = useGameStore((state) => state.phase);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const myPlayerId = useGameStore((state) => state.myPlayerId);
  const promptQueue = useGameStore((state) => state.promptQueue);
  const dequeuePrompt = useGameStore((state) => state.dequeuePrompt);
  // 批②终局交互:game:over 落终局态,胜利面板+输入禁用据此渲染
  const gameOver = useGameStore((state) => state.gameOver);
  const setGameOver = useGameStore((state) => state.setGameOver);

  // F012 批B:弃牌派生量(req 单源 promptQueue AC-4;取不到=0=降级态多选不激活)。
  // 定义在 handleCardClick 之前(handleCardClick 引用,TDZ)
  const discardReq = promptQueue[0]?.type === 'discard' ? (promptQueue[0].minCards ?? 0) : 0;
  const isMyDiscardPhase = phase === 'discard' && currentPlayerId === myPlayerId;
  const discardModeActive = isMyDiscardPhase && discardReq > 0;

  const addLogEntry = useCallback((entry: string) => {
    // 体验优化⑥批2:结构化 LogEntry——ts 在唯一生产点打,调用方零感知
    setGameLog((prev) => [...prev.slice(-50), { text: entry, ts: Date.now() }]);
  }, []);

  // 体验优化⑥批3:日志主语武将名化——事件 handler 闭包读 ref 免依赖 players
  //(socket listener 不随 players 变化重挂,防丢事件窗口);渲染期同步即最新快照
  const playersRef = useRef<PlayerState[]>([]);
  playersRef.current = players;

  // F015:identity 呈现门禁(AC-5)——仅身份局(identity-5/8)亮身份;KOF/1v1 换将
  // 阵亡同走 game:playerDied(引擎一律附载)但不得呈现身份词。ref 同 playersRef
  // 范式:离线 poll effect deps 不含 offlineMode(陈旧闭包前例),在线 socket
  // listener 同理——渲染期算好存 ref,事件时读即时值
  const identityGate = (appMode === 'offline' ? offlineMode : roomMode).startsWith('identity');
  const identityGateRef = useRef(false);
  identityGateRef.current = identityGate;

  // ③孙权 KOF 技能错位:技能按钮武将源单源化到 game state(引擎 lineup[0] 权威
  // 值随 game:state 双通道下发)——单选残值 selectedHero 仅作未进局时的回落预览
  const myHeroId = resolveToolbarHeroId({ players, myPlayerId, selectedHero });

  // 砚砚 UX 修单①:挂载时探测本地服务(/health 经 vite 代理),不可达立即挂横幅——
  // 把「点开始游戏才在日志里炸 Failed to fetch」提前到进页面就明示。
  // 仅探测一次:服务后起的场景由开局/操作时的可行动错误文案兜底。
  const [serverUnreachable, setServerUnreachable] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/health`)
      .then((res) => {
        if (alive) setServerUnreachable(!res.ok);
      })
      .catch(() => {
        if (alive) setServerUnreachable(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // 武将是静态数据(STANDARD_HEROES,与模式无关):mount 时加载一次。
  // 曾被 appMode==='offline' 门槛锁死,导致在线选将面板只剩裸 heroId 可渲染
  // 硬化⑤(BACKLOG 体验优化项⑤):两失败形态——网络/解析抛错、非数组响应
  // (parseHeroesResponse 抛错,旧码连 console 痕迹都没有)——都显式落错置
  // heroesError,不再静默回落;失败期间 MenuScreen 显式提示+「重试」补拉,
  // 删除假「刘备」兜底(operator 实测僵尸进程场景被伪装成「列表只有刘备」)。
  // 注:错误面挂在 heroes 加载自身而非 serverUnreachable(/health 探测)——
  // 僵尸场景实证 /health 经劫持面可 200 而 /api/heroes 挂,健康面接不住。
  const [heroesError, setHeroesError] = useState(false);
  const loadHeroes = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/heroes`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = parseHeroesResponse(await res.json());
      setHeroes(data);
      setHeroesError(false);
    } catch (err) {
      setHeroesError(true);
      console.warn('[App] /api/heroes 加载失败(服务未连接或响应异常),可在菜单点「重试」补拉', err);
    }
  }, []);

  useEffect(() => {
    void loadHeroes();
  }, [loadHeroes]);

  // F006 P2: 大厅轮询开放房间(4s)。过滤 playerCount===0 的房——
  // 手动建房只在首个玩家连入时产生(必有座),0 人房只会是匹配幽灵房(GC 待回收)
  useEffect(() => {
    if (appMode !== 'menu') return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rooms`);
        if (!res.ok) return;
        const data = await res.json();
        // 过滤 playerCount===0:手动建房必有座,0 人房只会是 GC 待回收的匹配幽灵房
        if (alive && Array.isArray(data.rooms)) {
          setRoomSummaries(data.rooms.filter((r: RoomSummary) => r.playerCount > 0));
        }
      } catch {
        // server 未启动等情况静默
      }
    };
    load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [appMode]);

  useEffect(() => {
    if (appMode !== 'offline' || !playerIdRef.current) return;

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/offline/state/${playerIdRef.current}`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.state) {
          const state = data.state as any;
          // F030:双通道 PlayerState 投影单源化(playerStateView)——两处内联白名单
          // 曾漂移漏 gender 轴(离间选男性误报,002419);新 wire 轴在单源处补,
          // 双通道自动继承(operator bug① equip / F015 阵亡亮身份等白名单史一并收编)
          {
            const nextPlayers = toPlayerStates(state.players, state.currentPlayerId as string | undefined);
            setPlayers(nextPlayers);
            // F031:同批事件格式化用新玩家表——开局批(state 落地与事件同批到达)
            // 旧码只 setPlayers,ref 待重渲染才同步 → 同 tick 事件用旧表格式化,
            // resolvePlayerLabel 查无 heroId 回退裸 playerId(operator 000090 实锤)。
            playersRef.current = nextPlayers;
          }
          if (state.currentPhase) setPhase(state.currentPhase);
          if (state.currentPlayerId) setCurrentPlayerId(state.currentPlayerId);
        }

        if (data.events && Array.isArray(data.events)) {
          for (const ev of data.events) {
            if (ev.event === 'game:prompt') {
              enqueuePrompt(ev.data as GamePrompt);
            } else if (ev.event === 'game:phaseStart') {
              const d = ev.data as { phase?: string; player?: string };
              // ⑰:判定牌中央驻留清槽时机(离线 poll 通道,与在线 handlePhaseStart
              // 各自接线调同一纯函数,F009/F011 双点先例)
              if (judgeAnimExpiredOnTurnAdvance(lastJudgeTurnRef.current, d.player)) {
                setJudgeAnim(emptyJudgeAnimState());
              }
              if (d.player) lastJudgeTurnRef.current = d.player;
              // F036 批4b 修单:双雄授权态生命周期(prepare 清零),在线通道同构
              if (d.phase === 'prepare') setShuangxiongJudgeColor(null);
              // 体验优化②(BACKLOG): 阶段名中文化;批3:主语武将名化(formatter 单源)
              if (d.phase) addLogEntry(formatPhaseLog(playersRef.current, d));
            } else if (ev.event === 'game:skillTriggered') {
              // F036 批4b 修单 OQ②:双雄授权态记录+发动日志(与在线 socket 通道同构,家规)
              // F054 修单-1:奋威载荷 trickName/skippedIds(formatter 渲染牌名+被跳过目标)
              const d = ev.data as {
                skillId?: string;
                skillName?: string;
                player?: string;
                judgeColor?: string;
                trickName?: string;
                skippedIds?: string[];
              };
              if (d.skillId === 'shuangxiong' && d.judgeColor && d.player) {
                setShuangxiongJudgeColor({ playerId: d.player, color: d.judgeColor });
              }
              addLogEntry(formatSkillTriggeredLog(playersRef.current, d));
            } else if (ev.event === 'game:cardUsed') {
              const d = ev.data as CardUsedPayload;
              addLogEntry(formatCardUsedLog(playersRef.current, d));
              // F009 批1:动画入队(wire 实含 targetIds——spec 通道事实修正案,批1 不消费)
              setCardAnim((s) => enqueueCardUsed(s, d));
            } else if (ev.event === 'game:cardRecast') {
              // F028:重铸日志(官方「重铸≠使用」独立事件面,formatter 与在线同源)
              addLogEntry(
                formatCardRecastLog(playersRef.current, ev.data as { source?: string; cardName?: string }),
              );
            } else if (ev.event === 'game:damage') {
              // F028 前哨:element 上 wire(engine damage emit 既有),日志显示火焰/雷电伤害
              addLogEntry(formatDamageLog(playersRef.current, ev.data as { source?: string; target?: string; amount?: number; element?: string }));
              // F020:掉血动画入队(离线 poll 接线点——与在线 handler 各自接线
              // 调同一纯函数,F009/F011/F013 双点先例;缺字段恒等返回安全)
              setDamageAnim((s) => enqueueDamage(s, ev.data as DamageAnimPayload));
            } else if (ev.event === 'game:heal') {
              addLogEntry(formatHealLog(playersRef.current, ev.data as { target?: string; amount?: number }));
            } else if (ev.event === 'game:draw') {
              addLogEntry(formatDrawLog(playersRef.current, ev.data as { player?: string; count?: number }));
              // F013 批B:摸牌动画入队(离线 poll 接线点——与在线 handler 各自接线
              // 调同一纯函数,F009/F011 双点先例;缺字段恒等返回安全)
              setDrawAnim((s) => enqueueDraw(s, ev.data as DrawAnimPayload));
            } else if (ev.event === 'game:judgeAfter') {
              // 判定可见性批(operator 2026-09-05「没有判定阶段?判定牌没生效」上报):
              // V2-D 装配化后 judge 相位从不进入+judgeAfter 从不上 wire,判定全程
              // 零呈现(引擎机械正常)。服务端显式通知(promptClosed 同族修法),
              // 与在线 socket 通道同构(家规)
              addLogEntry(formatJudgeLog(playersRef.current, ev.data as JudgeLogPayload));
              // F011 批1:判定动画入队(离线 poll 接线点——与在线 handler 各自接线
              // 调同一纯函数,F009 handleCardUsed 双点先例;恒等返回安全)
              setJudgeAnim((s) => enqueueJudge(s, ev.data as JudgeAnimPayload));
            } else if (ev.event === 'game:playerDied') {
              // F015:身份词门禁在调用层(AC-5)——KOF/1v1 换将阵亡同样发 playerDied
              //(引擎一律附载),非身份局传 undefined 回退纯阵亡文案
              const d = ev.data as { player?: string; identity?: string };
              addLogEntry(formatDeathLog(playersRef.current, {
                ...d,
                identity: identityGateRef.current ? d.identity : undefined,
              }));
            } else if (ev.event === 'game:heroReplaced') {
              // F007 批4:换将呈现 offline 轮询通道(与在线 socket 通道同构,家规)
              addLogEntry(formatHeroReplacedLog(ev.data as { playerId: string; prevHeroId: string; newHeroId: string; remaining: number }));
            } else if (ev.event === 'game:promptClosed') {
              // operator 实测 bug(2026-09-04)修复:询问窗 30s 超时自动弃权原是客户端
              // 不可见事件,陈旧窗滞留 → "闪询问时莫名摸 2"误读+迟到点击落穿成幽灵动作。
              // 服务端显式通知窗已关闭,同步清窗(与在线 socket 通道同构,家规)
              clearPrompts();
              // F054 N1 修单(回审 000173):同步清选区——只清队列会残留 selectedPlayerIds
              // 与座位高亮,滞留到下一窗(reviewer 真实 <App/> 探针 P5 实证)
              clearTargetSelection();
              if ((ev.data as { reason?: string })?.reason === 'timeout') {
                addLogEntry('⌛ 应答超时，已自动放弃');
              }
            } else if (ev.event === 'game:over') {
              const d = ev.data as { winner?: string };
              clearPrompts();
              setShuangxiongJudgeColor(null); // F036 批4b 修单:终局清授权态(在线通道同构)
              addLogEntry(`🏆 游戏结束！胜方: ${d.winner || '?'}`);
              // 批②终局交互:落终局态(胜利面板+输入禁用),与在线 socket 通道同构
              if (d.winner) setGameOver({ winner: d.winner });
            } else if (ev.event === 'game:actionResult') {
              const d = ev.data as { success?: boolean };
              if (!d.success) addLogEntry('❌ 操作失败');
            }
          }
        }
      } catch {
        // ignore poll errors
      }
    }, 1000);

    return () => clearInterval(poll);
  }, [appMode, setPlayers, setPhase, setCurrentPlayerId, enqueuePrompt, clearPrompts, clearTargetSelection, setGameOver, addLogEntry, setShuangxiongJudgeColor]);

  // F009 批1:动画指令推进——当前指令驻留到期后出队拉下一张(AC-3 串行;OQ2 积压紧缩)。
  // 依赖 curAnim.seq:仅当前指令更替时重设计时器,pending 追加不重置(防连发饿死推进)。
  // layout 时序:起点实测先于首帧(见 useIsoLayoutEffect 注)。
  const curAnim = cardAnim.current;
  useIsoLayoutEffect(() => {
    if (!curAnim) return;
    setCardAnimOrigin(measureSeatCenterOffset(curAnim.sourcePlayerId));
    // F009 批2:C3 箭头终点(与 origin 同坐标系;SSR/座位缺失逐个剔除降级)
    setCardAnimTargets(measureArrowTargets(curAnim.targetIds));
    const ms = cardAnimDuration(cardAnim, CARD_ANIM_CONFIG);
    const timer = setTimeout(() => setCardAnim(finishCurrentCardAnim), ms);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curAnim?.seq]);

  // F011 批1:判定动画单槽——⑰(operator 点名)驻留语义升级:F011 OQ1 预留口子
  // (operator 目验后单点调)兑现,目验结论=1000ms 瞬闪不可读(「判定牌看不到
  // 具体的点数和花色」),改为中央驻留至回合推进。清槽时机在双通道 phaseStart
  // 接线(judgeAnimExpiredOnTurnAdvance 纯函数);下一次判定覆盖仍由入队单槽
  // 直接替换承接,无队列无紧缩。

  // F013 批B:摸牌动画驻留计时——单槽驻留(飞行 500+错峰+缓冲,常量契约
  // drawAnimation.test 钉死)后整层清空;覆盖由入队时直接替换承接(F011 同款)。
  const curDraw = drawAnim.current;
  useEffect(() => {
    if (!curDraw) return;
    const timer = setTimeout(() => setDrawAnim(emptyDrawAnimState), DRAW_ANIM_DURATION_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curDraw?.seq]);

  // F020:掉血受击层驻留清空(三动画层惯例齐)——CSS 动画播完本就归零,
  // 清空只为卸载受击 span 保 DOM 干净;覆盖由入队时直接替换承接(F011 同款)。
  const curDamage = damageAnim.current;
  useEffect(() => {
    if (!curDamage) return;
    const timer = setTimeout(() => setDamageAnim(emptyDamageAnimState), DAMAGE_ANIM_DURATION_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curDamage?.seq]);

  useEffect(() => {
    if (!socketClient) return;

    const socket = socketClient.getSocket();
    if (!socket) return;

    const handleGameState = (state: GameState) => {
      // F030:在线通道同走 playerStateView 单源投影(F015 三面真实注释迁彼处:
      // identity 仅死亡者/自己/主公为真值,徽标渲染 isDead && identity 双条件)
      const nextPlayers = toPlayerStates(state.players, state.currentPlayerId);
      setPlayers(nextPlayers);
      playersRef.current = nextPlayers; // F031:同批事件用新表(离线 poll 同款修)
      if (state.phase) setPhase(state.phase);
      if (state.currentPlayerId) setCurrentPlayerId(state.currentPlayerId);
    };

    const handlePhaseStart = (data: { phase: string; player?: string }) => {
      if (data.phase) setPhase(data.phase);
      // ⑰:判定牌中央驻留清槽时机——回合主语变更=上一回合判定语境过期
      if (judgeAnimExpiredOnTurnAdvance(lastJudgeTurnRef.current, data.player)) {
        setJudgeAnim(emptyJudgeAnimState());
      }
      if (data.player) lastJudgeTurnRef.current = data.player;
      // F036 批4b 修单:双雄授权态生命周期——下一回合装配开始(prepare)清零,
      // 与引擎 nextTurn 边界清零同轨(授权只在本回合内有效)
      if (data.phase === 'prepare') setShuangxiongJudgeColor(null);
      // 体验优化②(BACKLOG): 阶段名中文化;批3:主语武将名化(formatter 单源)
      if (data.player) addLogEntry(formatPhaseLog(playersRef.current, data));
    };

    // F036 批4b 修单 OQ②:skillTriggered 下行接线——双雄授权态记录(「当决斗」
    // 动态入口 affordance 数据源)+发动日志可见性(formatter 单源,双通道同构)
    // F054 修单-1:行内类型补奋威载荷(trickName/skippedIds,离线通道同构)
    const handleSkillTriggered = (data: {
      skillId?: string;
      skillName?: string;
      player?: string;
      judgeColor?: string;
      trickName?: string;
      skippedIds?: string[];
    }) => {
      if (data.skillId === 'shuangxiong' && data.judgeColor && data.player) {
        setShuangxiongJudgeColor({ playerId: data.player, color: data.judgeColor });
      }
      addLogEntry(formatSkillTriggeredLog(playersRef.current, data));
    };

    const handlePrompt = (prompt: GamePrompt) => {
      enqueuePrompt(prompt);
    };

    // operator 实测 bug(2026-09-04)修复:询问窗被服务端超时/取消关闭时显式清窗
    // (陈旧窗滞留="闪询问时莫名摸 2"误读+幽灵动作根源;与 offline 轮询通道同构,家规)
    const handlePromptClosed = (data: { reason?: string }) => {
      clearPrompts();
      // F054 N1 修单(回审 000173):同步清选区(offline 通道同构)——残留 selectedPlayerIds
      // 与座位高亮滞留到下一窗,候选集镜像门下不可清
      clearTargetSelection();
      if (data?.reason === 'timeout') {
        addLogEntry('⌛ 应答超时，已自动放弃');
      }
    };

    const handleError = (error: { error: string; message: string }) => {
      setError(error.message);
      addLogEntry(`❌ ${error.message}`);
    };

    const handleCardUsed = (data: { source: string; cardName: string; targetIds?: string[] }) => {
      addLogEntry(formatCardUsedLog(playersRef.current, data));
      // F009 批1:动画入队(在线通道,与离线 poll 同点同构)
      setCardAnim((s) => enqueueCardUsed(s, data));
    };

    // F028:重铸日志(在线通道;官方「重铸≠使用」独立事件面,formatter 与离线同源)
    const handleCardRecast = (data: { source?: string; cardName?: string }) => {
      addLogEntry(formatCardRecastLog(playersRef.current, data));
    };

    const handleDamage = (data: { source: string; target: string; amount: number }) => {
      addLogEntry(formatDamageLog(playersRef.current, data));
      // F020:掉血动画入队(在线 socket 接线点,与离线 poll 调同一纯函数)
      setDamageAnim((s) => enqueueDamage(s, data));
    };

    const handleHeal = (data: { source: string; target: string; amount: number }) => {
      addLogEntry(formatHealLog(playersRef.current, data));
    };

    const handleDraw = (data: { player: string; count?: number }) => {
      addLogEntry(formatDrawLog(playersRef.current, data));
      // F013 批B:摸牌动画入队(在线 socket 接线点——双点之二,漏此点=在线模式
      // 零动画,管家 001739 B1 同款定案)
      setDrawAnim((s) => enqueueDraw(s, data as DrawAnimPayload));
    };

    // 判定可见性批(operator 2026-09-05「没有判定阶段?判定牌没生效」上报):
    // 判定结果落日志(离线 poll 通道同构;V2-D 装配化后 judge 相位不进,
    // 本事件是判定过程唯一呈现面,promptClosed 同族服务端显式通知)
    const handleJudgeAfter = (data: JudgeLogPayload) => {
      addLogEntry(formatJudgeLog(playersRef.current, data));
      // F011 批1:判定动画入队(在线 socket 接线点——双点之二,漏此点=在线模式
      // 零动画,管家 001739 B1 定案)
      setJudgeAnim((s) => enqueueJudge(s, data as JudgeAnimPayload));
    };

    const handlePlayerDied = (data: { player: string; identity?: string }) => {
      // F015:身份词门禁同离线通道(identityGateRef 即时读,AC-5)
      addLogEntry(formatDeathLog(playersRef.current, {
        ...data,
        identity: identityGateRef.current ? data.identity : undefined,
      }));
    };

    // F007 批4:换将呈现——日志可见性(武将名 registry 单源解析);新将数据刷新由
    // 紧随其后的 game:state 全量同步承接(heroId/maxHp/hp 随状态下发,PlayerSeat 自刷新)
    const handleHeroReplaced = (data: { playerId: string; prevHeroId: string; newHeroId: string; remaining: number }) => {
      addLogEntry(formatHeroReplacedLog(data));
    };

    const handleGameOver = (data: { winner?: string }) => {
      clearPrompts();
      setShuangxiongJudgeColor(null); // F036 批4b 修单:终局清授权态
      if (data?.winner) {
        // 胜方通知走日志(🏆)——error 通道是错误语义,正常终局走红横幅会误导(砚砚 F1 修单)
        addLogEntry(`🏆 游戏结束！胜方: ${data.winner}`);
        // 批②终局交互:落终局态(胜利面板+输入禁用),与离线轮询通道同构
        setGameOver({ winner: data.winner });
      }
    };

    socket.on('game:state', handleGameState);
    socket.on('game:phaseStart', handlePhaseStart);
    socket.on('game:prompt', handlePrompt);
    socket.on('game:promptClosed', handlePromptClosed);
    socket.on('game:error', handleError);
    socket.on('game:cardUsed', handleCardUsed);
    socket.on('game:cardRecast', handleCardRecast);
    socket.on('game:damage', handleDamage);
    socket.on('game:heal', handleHeal);
    socket.on('game:draw', handleDraw);
    socket.on('game:judgeAfter', handleJudgeAfter);
    socket.on('game:skillTriggered', handleSkillTriggered);
    socket.on('game:playerDied', handlePlayerDied);
    socket.on('game:heroReplaced', handleHeroReplaced);
    socket.on('game:over', handleGameOver);

    // 游戏开始：初始化棋盘状态
    socket.on('game:start', (data: { players: any[]; mode: string }) => {
      addLogEntry(`🎮 游戏开始！模式: ${data.mode}`);
      resetGame();
      // ⑰:新局不继承上局残留判定牌(驻留语义下泄漏窗口为真——首回合
      // lastTurnPlayer=null 不触发回合推进清槽,须显式复位)
      setJudgeAnim(emptyJudgeAnimState());
      lastJudgeTurnRef.current = null;
      if (data.players) {
        const players: PlayerState[] = data.players.map((p) => ({
          id: p.id || p.playerId,
          name: p.name,
          heroId: p.heroId,
          faction: p.faction,
          hp: p.hp,
          maxHp: p.maxHp,
          hand: [],
          handCount: p.handCount || p.hand?.length || 0,
          equip: p.equip || [],
          judgeCards: p.judgeCards || [],
          isCurrentPlayer: false,
        }));
        setPlayers(players);
      }
    });

    // 回合开始：日志提示
    socket.on('game:roundStart', (data: { round: number }) => {
      addLogEntry(`🔄 第 ${data.round} 回合开始`);
    });

    // 操作结果:只报失败,对齐离线轮询器语义;成功的本地回显由 handlePlayCard/handlePass 自行记录,
    // 这里再记一遍是双重日志噪音
    socket.on('game:actionResult', (data: { action: string; success: boolean; result?: any }) => {
      if (!data.success) {
        addLogEntry(`❌ 操作失败: ${data.action}`);
      }
    });

    // 房间事件：玩家加入/离开/准备
    socket.on('room:playerJoined', (data: { playerId: string; name: string; playerCount: number; maxPlayers: number }) => {
      addLogEntry(`👤 ${data.name} 加入房间 (${data.playerCount}/${data.maxPlayers})`);
    });

    socket.on('room:playerLeft', (data: { playerId: string; playerCount: number }) => {
      addLogEntry(`🚪 玩家离开 (${data.playerCount} 人)`);
    });

    socket.on('room:playerReady', (data: { playerId: string; ready: boolean }) => {
      addLogEntry(`${data.ready ? '✅' : '❌'} 玩家 ${data.playerId} ${data.ready ? '已准备' : '取消准备'}`);
    });

    socket.on('room:heroChoices', (data: { heroChoices: string[]; mode?: string }) => {
      setHeroChoices(data.heroChoices);
      setHeroConfirmed(false);
      setSelectedHero('');
      setLineup([]); // 批4:编队选将会话态复位
      setRoomMode(data.mode ?? '');
    });

    socket.on('room:heroSelected', (data: { playerId: string; heroId: string }) => {
      if (data.playerId === playerIdRef.current) {
        setHeroConfirmed(true);
      }
      addLogEntry(`📝 ${data.playerId} 选择了武将`);
    });

    socket.on('room:playerDisconnected', (data: { playerId: string }) => {
      addLogEntry(`⚠️ ${data.playerId} 断线`);
    });

    socket.on('room:playerReconnected', (data: { playerId: string; name: string }) => {
      addLogEntry(`✅ ${data.name} 重连`);
    });

    return () => {
      socket.removeAllListeners();
    };
  }, [socketClient, setPlayers, setPhase, setCurrentPlayerId, enqueuePrompt, clearPrompts, clearTargetSelection, resetGame, setError, setGameOver, addLogEntry, setShuangxiongJudgeColor]);

  const handleConnect = useCallback((roomOverride?: string, reconnect?: { name: string; token: string }) => {
    const targetRoom = roomOverride || roomId;
    const targetName = reconnect?.name || name;
    if (!targetRoom || !targetName) return;
    const autoRejoining = Boolean(reconnect); // F024:凭据重入=自动重连(失败兜底回菜单)
    const client = new SocketClient(
      targetRoom,
      targetName,
      (assignedId) => {
        playerIdRef.current = assignedId;
        setPlayerId(assignedId);
        setMyPlayerId(assignedId);
        // F024:座位凭据落档(sessionStorage 按 tab 隔离)——刷新本 tab 自动凭据重入
        const token = client.getToken(); // 同作用域 const,回调异步触发时已初始化
        if (token) saveSession({ roomId: targetRoom, name: targetName, token });
      },
      undefined,
      'play',
      reconnect?.token,
      (reason) => {
        // F024:joinFailed 兜底——自动重连遭拒(房已散/凭据失效)清档回菜单不卡空在线态;
        // 手动入座失败仅清档(无有效会话可清,幂等)
        clearSession();
        if (autoRejoining) {
          setAppMode('menu');
          setConnected(false);
          setSocketClient(null);
          addLogEntry(`⚠️ 自动重连失败(${reason}),已返回主菜单`);
        }
      },
    );
    setSocketClient(client);
    setConnected(true);
    setConnectedRoom(targetRoom); // 批2:调试 URL 用实际房间号(match 房≠输入框值)
    setAppMode('online');
    addLogEntry(autoRejoining ? `🔄 自动重连房间 ${targetRoom}(${targetName})` : `🔗 已连接到房间 ${targetRoom}`);
  }, [roomId, name, setMyPlayerId, addLogEntry]);

  // F006: 匹配成功回调里调 handleConnect,用 ref 规避闭包依赖环
  const handleConnectRef = useRef(handleConnect);
  useEffect(() => {
    handleConnectRef.current = handleConnect;
  }, [handleConnect]);

  // F024:刷新自愈——装载时注入 sessionStorage 并检测存量会话,凭据自动重连。
  // sessionStorage 按 tab 隔离=「刷新本 tab 回到本局」,新 tab 不误重入;
  // 失败由 handleConnect 内 onJoinFailed 兜底(清档+回菜单)。
  useEffect(() => {
    setSessionStorage(window.sessionStorage);
    const saved = loadSession();
    if (saved) handleConnectRef.current(saved.roomId, { name: saved.name, token: saved.token });
    // 装载期一次性自愈;后续连接走菜单/匹配显式路径
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // F023 观战批1(spec §What-3):以观战身份进房——SocketClient spectate 模式
  // (room:spectate 挂载,不持座);myPlayerId 置空=操作面天然只读(当前回合归属
  // 判定 currentPlayerId===myPlayerId 恒假,结构保证非补丁拦截)。
  const handleSpectate = useCallback((targetRoom: string) => {
    if (!targetRoom) return;
    const client = new SocketClient(targetRoom, name || '觀戰', undefined, undefined, 'spectate');
    setSocketClient(client);
    setConnected(true);
    setConnectedRoom(targetRoom);
    setMyPlayerId('');
    setAppMode('online');
    addLogEntry(`👁 已进入观战 ${targetRoom}(只读实况,牌面蒙版)`);
  }, [name, setMyPlayerId, addLogEntry]);

  // F017 批2:进在线局 probe 调试开关(服务端 SANGUOSHA_DEBUG 显式开的镜像)。
  // effect 内 fetch(renderToString 不跑 effect,零测试环境风险);非 2xx/异常一律
  // 回落 false 安全默认(默认关=生产在线局零面板,与服务端默认关同哲学)。
  useEffect(() => {
    if (appMode !== 'online') return;
    let cancelled = false;
    fetch(`${API_BASE}/api/debug/enabled`)
      .then((r) => (r.ok ? (r.json() as Promise<{ enabled?: boolean }>) : { enabled: false }))
      .then((j) => {
        if (!cancelled) setOnlineDebugEnabled(!!j.enabled);
      })
      .catch(() => {
        if (!cancelled) setOnlineDebugEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [appMode]);

  // 体验优化⑧:离线开局两段式——handleStartOffline 在 KOF 模式下先弹编队窗
  // (MenuScreen 单选下拉已隐藏,编队首位=主将),确认后 startOfflineGame 携带
  // lineup 载荷;其余模式直开(单选下拉路径零变化)。载荷形状由 buildOfflineStartBody
  // 纯函数单源(KOF 满 3:heroId=lineup[0]+lineup;否则单选,server synthLineup 降级)。
  const startOfflineGame = useCallback(
    async (lineupArg?: string[]) => {
      if (!name) return;
      const offlinePlayerId = `human_${Date.now()}`;
      playerIdRef.current = offlinePlayerId;
      setPlayerId(offlinePlayerId);
      setMyPlayerId(offlinePlayerId);
      setConnected(true);
      setAppMode('offline');

      const body = buildOfflineStartBody({
        playerId: offlinePlayerId,
        name,
        mode: offlineMode,
        selectedHero,
        lineup: lineupArg,
      });
      addLogEntry(`🎮 开始离线游戏，选择武将: ${body.heroId}`);

      try {
        const res = await fetch(`${API_BASE}/api/offline/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (data.success) {
          addLogEntry('✅ 离线游戏已启动');
        }
      } catch (err) {
        // 网络层失败(后端未启动/不可达)与服务端错误分开提示,给可行动指引
        setError('无法连接游戏服务:请确认后端已启动(pnpm dev:server)后重试');
        addLogEntry(`❌ 离线游戏启动失败: ${err}(后端不可达?请运行 pnpm dev:server)`);
      }
    },
    [name, selectedHero, offlineMode, setMyPlayerId, addLogEntry, setError],
  );

  const handleStartOffline = useCallback(() => {
    if (offlineMode === 'kof') {
      setLineup([]); // 干净编队起点(复用编队会话态,handleBackToMenu 复位同源)
      setShowOfflineLineup(true);
      return;
    }
    void startOfflineGame();
  }, [offlineMode, startOfflineGame]);

  const handleConfirmOfflineLineup = useCallback(() => {
    if (lineup.length !== LINEUP_PICK_SIZE) return;
    setShowOfflineLineup(false);
    const names = lineup.map((id) => heroes.find((h) => h.id === id)?.name ?? id).join(' → ');
    addLogEntry(`📋 编队确认(出场序):${names}`);
    void startOfflineGame(lineup);
  }, [lineup, heroes, addLogEntry, startOfflineGame]);

  const handleCancelOfflineLineup = useCallback(() => {
    setShowOfflineLineup(false);
    setLineup([]);
  }, []);

  const handleOfflineAction = useCallback(async (action: { type: string; cardId?: string; skillId?: string; targetIds?: string[]; cardIds?: string[]; topIds?: string[]; bottomIds?: string[] }) => {
    if (appMode !== 'offline') return;
    try {
      await fetch(`${API_BASE}/api/offline/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: playerIdRef.current, action }),
      });
    } catch (err) {
      addLogEntry(`❌ 操作失败: ${err}(后端不可达?请运行 pnpm dev:server)`);
    }
  }, [appMode, addLogEntry]);

  const handleCardClick = useCallback((cardId: string) => {
    // operator bug④:技能待发动时点手牌 = 技能 cost 多选(制衡等),优先于出牌/素材路径
    if (selectedSkill) {
      // F035:零 cost 选牌轴技能(驱虎 needCostCards=0 显式声明)点手牌不进 cost
      // 多选——此前误选会被缔盟式校验误报「两名目标手牌数相同」且永堵发动
      const spec = getSkillTargetSpec(selectedSkill);
      if (!hasCostCardAxis(spec)) {
        addLogEntry(`「${spec!.name}」无需选牌,直接点目标后发动`);
        return;
      }
      // F043 批2:cost 牌名轴(黄天「一张【闪】或【闪电】」)——非轴内牌名不进
      // cost 多选(点必中;引擎 giveCard cardNames 权威兜底,与提交镜像同源单判)
      const costCard = playersRef.current
        .find((p) => p.id === myPlayerId)
        ?.hand.find((c) => c.id === cardId);
      if (spec && costCard && !isCostCardAllowed(spec, costCard.name)) {
        addLogEntry(`⚠️ ${spec.name}:只能交${(spec.costCardNames ?? []).join('/')}`);
        return;
      }
      // F053 遗留 nit:cost 花色轴(国色界版「一张♦️牌」)——非轴内花色不进 cost
      // 多选(点必中;引擎 handler 花色权威兜底,与提交镜像同源单判)
      if (spec && costCard && !isCostCardSuitAllowed(spec, costCard.suit)) {
        addLogEntry(`⚠️ ${spec.name}:只能交${spec.costSuit === 'diamond' ? '方片' : spec.costSuit}花色牌`);
        return;
      }
      toggleSkillCostCard(cardId);
      return;
    }
    // F012 批B:弃牌阶段点手牌 = 弃牌多选(req 单源 promptQueue,超选门禁纯函数)。
    // 优先于 selectCard(弃牌阶段无出牌语义);req 取不到=降级态不激活(AC-4)
    if (discardModeActive) {
      const { selected: next, rejected } = toggleForDiscard(discardSelection, cardId, discardReq);
      if (rejected) {
        addLogEntry(`⚠️ 最多弃 ${discardReq} 张`);
        return;
      }
      setDiscardSelection(next);
      return;
    }
    // F001 #6 丈八蛇矛: 当杀模式下,主卡已选时点其他手牌 = 选素材
    if (asCardMode && selectedCardId && cardId !== selectedCardId) {
      selectMaterialCard(cardId);
      return;
    }
    selectCard(cardId);
  }, [selectedSkill, toggleSkillCostCard, selectCard, asCardMode, selectedCardId, selectMaterialCard, discardModeActive, discardSelection, discardReq, setDiscardSelection, addLogEntry, myPlayerId]);

  const handlePlayerSelect = useCallback((targetId: string) => {
    // 甲·离间:技能目标轴优先——选中带目标规格的技能时,点座位=按序选技能目标
    // (点击序即协议序:[出杀者,被杀者]);合法性权威校验在引擎,此处仅前置引导
    const skillSpec = getSkillTargetSpec(selectedSkill);
    if (skillSpec) {
      if (currentPlayerId !== myPlayerId || phase !== 'play') return;
      const target = players.find((p) => p.id === targetId);
      if (!target) return;
      // 华佗②:allowSelf 豁免自指门(青囊自救);离间/缔盟保持「其他角色」排除自己
      if (target.id === myPlayerId && !skillSpec.allowSelf) return;
      if (skillSpec.gender && target.gender !== skillSpec.gender) {
        addLogEntry(`⚠️ ${skillSpec.name}:目标须为${skillSpec.gender === 'male' ? '男性' : '女性'}角色`);
        return;
      }
      // 华佗②:injured 前置镜像——满血目标不可选(引擎同轴权威校验兜底)
      if (skillSpec.injured && target.hp >= target.maxHp) {
        addLogEntry(`⚠️ ${skillSpec.name}:目标须为已受伤角色`);
        return;
      }
      // F027 驱虎:hpHigherThanSelf 前置镜像——体力≤自己的目标不可选(引擎同轴权威校验兜底)
      const selfPlayer = players.find((p) => p.id === myPlayerId);
      if (skillSpec.hpHigherThanSelf && selfPlayer && target.hp <= selfPlayer.hp) {
        addLogEntry(`⚠️ ${skillSpec.name}:目标体力值须大于你`);
        return;
      }
      setSelectedPlayers(applySkillTargetPick(selectedPlayerIds, targetId, skillSpec.count));
      return;
    }
    const currentPrompt = promptQueue[0];
    const isChooseTarget = currentPrompt?.type === 'chooseTarget';
    // F001 #6: 出牌阶段放宽——轮到我出牌且已选主卡时允许点选目标(旧码锁死 chooseTarget,
    // playCard 永远带空 targetIds,在线 UI 根本出不了杀)
    const isMyPlayPhase = phase === 'play' && currentPlayerId === myPlayerId && !!selectedCardId;
    if (!isChooseTarget && !isMyPlayPhase) return;
    // F054 修单-4(AC-10,回审 000166):候选集镜像门(丙·UI镜像 :899-906 同款先例)
    // ——chooseTarget 窗带 candidateTargetIds(奋威窗,B2 字段)时,候选集外座位点选
    // 直接拒绝并留日志。高亮收窄(chooseTargetPromptEligibleIds)只是引导面,点击此前
    // 无条件 toggle:点错+确认=「🎯 已确认」假象,引擎 AC-8 fail-closed 静默判放弃,
    // 玩家误以为限定技已发动。存量窗不带该字段零迁移(雷击/涯角/流离族)。
    // N1 修单(回审 000173):点击「已选中」的候选外 id 放行取消(toggle 掉)——镜像门
    // 只拦「拒入」不拦「退出」;N1a 清残留+拒入后此路径常态不可达,防未来路径塞入
    // 候选外 id 时玩家仍有自救出口(防御纵深,无 UI 级可达状态故不落钉)。
    if (
      isChooseTarget &&
      currentPrompt.candidateTargetIds &&
      !currentPrompt.candidateTargetIds.includes(targetId) &&
      !selectedPlayerIds.includes(targetId)
    ) {
      addLogEntry('⚠️ 该目标不在本技能可选范围内');
      return;
    }
    // 多选仅对方天画戟多目标杀与借刀杀人双目标开放(UI 层宽松提示,合法性权威校验在
    // server canUseCard):方天=装备方天画戟+杀是最后一张手牌;借刀=官方双目标
    // [持械者,被杀者]。其余情况保持至多 1 个目标(再点其他玩家=替换)。
    const me = players.find((p) => p.id === myPlayerId);
    const selectedCard = me?.hand.find((c) => c.id === selectedCardId);
    // 丙·UI镜像:自指出牌单源门控(引擎 SELF_TARGET_FORBIDDEN 镜像)——出牌轴
    // 误选自己直接拒绝并留日志,不再等引擎 useCard 静默吞。chooseTarget 选区窗
    // 不涉出牌自指轴(技能目标合法性引擎权威校验),不受此限。
    const effectiveCardName = asCardMode ? '杀' : transformMode ?? selectedCard?.name;
    if (!isChooseTarget && effectiveCardName && !canTargetSelf(effectiveCardName) && targetId === myPlayerId) {
      addLogEntry(`⚠️ ${effectiveCardName} 不能对自己使用`);
      return;
    }
    const hasFangtian = !!me?.equip?.some((c) => c.name === '方天画戟');
    const fangtianMulti = hasFangtian && me?.hand?.length === 1 && selectedCard?.name === '杀';
    const jiedaoDouble = selectedCard?.name === '借刀杀人';
    // F010 批3:铁索连环 1-2 目标(可含自己——canTargetSelf 白名单外,引擎默认放行)
    const tiesuoMulti = selectedCard?.name === '铁索连环';
    if (!isChooseTarget && !fangtianMulti && !jiedaoDouble && !tiesuoMulti && selectedPlayerIds.length >= 1 && !selectedPlayerIds.includes(targetId)) {
      togglePlayerSelection(selectedPlayerIds[0]); // 先移除旧的
    }
    togglePlayerSelection(targetId);
  }, [promptQueue, phase, currentPlayerId, myPlayerId, selectedCardId, selectedPlayerIds, players, togglePlayerSelection, asCardMode, addLogEntry, selectedSkill, setSelectedPlayers]);

  const handlePlayCard = useCallback(() => {
    if (!selectedCardId) return;
    const targetIds = selectedPlayerIds;
    // F001 #6 丈八蛇矛: 当杀模式出牌携带显式转化字段(server GameRoom 已透传)
    // F032 批3: 技能转化模式(单素材,cardId 即素材)——transformMode 非空时提交
    // {asCardName},materialCardIds 空;授权合法性引擎权威校验(prepareAsPlay 技能分支)
    const opts = asCardMode && materialCardIds.length > 0
      ? { asCardName: '杀', materialCardIds }
      : transformMode
        ? { asCardName: transformMode }
        : undefined;

    // F032 批2:响应窗转化应答(D1 一步式素材选择)——选中牌不过窗 filter(真名轴
    // 未过)但满足 transformOptions 素材轴(颜色) → 携带 asName 出转化应答;真名牌
    // 走原路无 asName(asName 仅素材路径携带)。合法性引擎权威校验,伪造无效应答。
    // F032 批4:素材查找扩至装备区(急救红装当桃)——按实际所在区声明 zone 判
    // zones 轴(server marshal asName 门控扩宽后装备素材可达引擎消费路径)。
    const respondPrompt = promptQueue[0]?.type === 'respondCard' ? promptQueue[0] : undefined;
    const me = players.find((p) => p.id === myPlayerId);
    const handCard = me?.hand.find((c) => c.id === selectedCardId);
    const equipCard = handCard ? undefined : me?.equip?.find((c) => c.id === selectedCardId);
    const selectedCard = handCard ?? equipCard;
    const transformOpt =
      selectedCard && respondPrompt
        ? transformOptionOf(selectedCard, respondPrompt, equipCard ? 'equip' : 'hand')
        : undefined;
    // F055 回审修单批(B4a,reviewer 000266 探针实证):装备区选中牌 × 无转化声明
    // → 快路径拒发。旧码把裸 playCard(无 asCardName)直接发出去——正好踩引擎 B2
    // 旧复制洞(现已引擎 gate 兜底,但 UI 不该发出注定失败的载荷)。放行面=「当X
    // 使用」两步(transformMode 提交链,对照钉守)或响应窗 transformOpt 转化应答
    // (asNameField,急救红装当桃族——故本 gate 在 transformOpt 计算之后)。
    // 选区保留=玩家可直接继续两步,不被清选中。
    const hasTransformDecl =
      (asCardMode && materialCardIds.length > 0) || !!transformMode;
    if (equipCard && !hasTransformDecl && !transformOpt) {
      addLogEntry('⚠️ 装备区牌不能直接出牌——请点「当X使用」声明转化目标');
      return;
    }
    const asNameField = transformOpt ? { asName: transformOpt.asName } : {};

    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'playCard', cardId: selectedCardId, targetIds, ...asNameField, ...opts });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'playCard', cardId: selectedCardId, targetIds, ...asNameField, ...opts });
    }

    playCard(selectedCardId, targetIds, opts);
    const asLabel = opts
      ? transformMode
        ? `(当${transformMode})`
        : '(当杀)'
      : transformOpt
        ? `(当${transformOpt.asName})`
        : '';
    addLogEntry(`🃏 出牌: ${selectedCardId}${asLabel}${targetIds.length ? ` → ${targetIds.join(', ')}` : ''}`);
  }, [socketClient, selectedCardId, selectedPlayerIds, asCardMode, materialCardIds, transformMode, playCard, appMode, handleOfflineAction, addLogEntry, promptQueue, players, myPlayerId]);

  const handlePass = useCallback(() => {
    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'pass' });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'pass' });
    }
    pass();
    addLogEntry('⏭️ 跳过');
  }, [socketClient, pass, appMode, handleOfflineAction, addLogEntry]);

  // F001 #9 观星窗提交:两模式同 GameAction 通道(respond+topIds/bottomIds;pass=不发动),
  // 划分合法性权威校验在引擎,UI 层零重复校验(非法响应引擎零副作用回落)
  const handleGuanxingSubmit = useCallback((topIds: string[], bottomIds: string[]) => {
    const action = { type: 'respond' as const, topIds, bottomIds };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry(`🌟 观星:顶 ${topIds.length} 张 / 底 ${bottomIds.length} 张`);
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // F039 攒批(000464 收口注记#2):窗弃权统一 declinePrompt 专用语义——与工具栏
  // 「跳过」(pass=回合「过」)分离,迟到/漏发的窗弃权永不误终出牌阶段。
  const handleGuanxingSkip = useCallback(() => {
    const action = { type: 'declinePrompt' as const };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry('🌟 观星:不发动');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // 体验优化⑦:响应询问窗专钮「放弃响应」——与工具栏「跳过」语义分离(operator
  // 指示:跳过=出牌阶段跳过,放弃=不作答本次响应)。declinePrompt 被 server
  // SocketResponseProvider.handleResponse 窗内归一化为放弃应答,流程继续。
  const handleGiveUpResponse = useCallback(() => {
    const action = { type: 'declinePrompt' as const };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry('🚫 放弃响应');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // F026 批2:窗内技能发动(涅槃濒死窗 OQ① 合并窗)——useSkill action 被 server
  // SocketResponseProvider.handleResponse pending 拦截转 skillId 应答(窗外技能
  // 伪造=无效应答),合法性(本人窗/限定技未消耗)引擎权威校验。
  const handleRespondSkill = useCallback(
    (skillId: string) => {
      const action = { type: 'useSkill' as const, skillId };
      if (appMode === 'online' && socketClient) {
        socketClient.emit(action);
      } else if (appMode === 'offline') {
        handleOfflineAction(action);
      }
      dequeuePrompt();
      addLogEntry(`🔥 发动窗内技能(${skillId})`);
    },
    [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry],
  );

  // operator 6连:选牌窗应答(五谷 chooseFromRevealed / 过拆顺牵 chooseFromZone)。
  // 通道同观星:provider 按 pending prompt 类型分支,cardId(或 HAND_RANDOM_PICK 哨兵)
  // 由引擎权威校验。面板渲染在对局屏 JSX 条件挂载处。
  const handleChooseCard = useCallback((cardId: string) => {
    const action = { type: 'respond' as const, cardId };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry(cardId === '__HAND_RANDOM__' ? '🎯 选牌:随机手牌' : '🎯 选牌完成');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // 反间·花色选择窗应答(chooseSuit)——通道同选牌窗(respond+suit,双模式同
  // GameAction);官方「选择一种花色」=必须动作,窗无放弃钮(超时引擎兜底)。
  const handleChooseSuit = useCallback((suit: string) => {
    const action = { type: 'respond' as const, suit };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    dequeuePrompt();
    addLogEntry('🎴 花色已选择');
  }, [appMode, socketClient, handleOfflineAction, dequeuePrompt, addLogEntry]);

  // F014:askTarget 选目标窗提交(雷击)——通道同观星(respond+targetIds / pass,
  // 双模式同 GameAction,合法性引擎权威校验);提交后清目标选择(座位点选态不残留)。
  // F054 B2:确认门区间化单源(isChooseTargetCountSatisfied,[min,max];min===max
  // 存量窗零差;奋威子集窗 min1/maxn 承载「任意名 1..n」,放弃走下方 giveUp 通道)。
  const handleSkillTargetConfirm = useCallback(() => {
    const prompt = promptQueue[0];
    if (prompt?.type !== 'chooseTarget') return;
    // F054 修单-4(AC-10,回审 000166):确认门升级计数+成员单源谓词
    // (isChooseTargetSelectionValid)——成员越界(残留选区)拒绝提交并留日志,消除
    // 「🎯 已确认」假象(引擎 AC-8 会判放弃,client 假象=玩家以为发动了限定技);
    // 计数不足保持静默(按钮禁用态,旧语义零迁移)。
    if (!isChooseTargetSelectionValid(selectedPlayerIds, prompt)) {
      if (isChooseTargetCountSatisfied(selectedPlayerIds.length, prompt.minTargets, prompt.maxTargets)) {
        addLogEntry('⚠️ 已选目标不在本技能可选范围内,已取消提交');
      }
      return;
    }
    const action = { type: 'respond' as const, targetIds: selectedPlayerIds };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    clearTargetSelection();
    dequeuePrompt();
    addLogEntry('🎯 技能目标已确认');
  }, [promptQueue, selectedPlayerIds, appMode, socketClient, handleOfflineAction, clearTargetSelection, dequeuePrompt, addLogEntry]);

  const handleSkillTargetGiveUp = useCallback(() => {
    // F039 攒批:技能目标窗放弃=窗弃权,declinePrompt 专用语义(同观星 skip/放弃响应)
    const action = { type: 'declinePrompt' as const };
    if (appMode === 'online' && socketClient) {
      socketClient.emit(action);
    } else if (appMode === 'offline') {
      handleOfflineAction(action);
    }
    clearTargetSelection();
    dequeuePrompt();
    addLogEntry('🚫 不发动');
  }, [appMode, socketClient, handleOfflineAction, clearTargetSelection, dequeuePrompt, addLogEntry]);

  // operator 6连:装备牌点选(技能 cost 选牌模式)——仅自己座位、且技能待发动时生效,
  // 与手牌 cost 多选同通道(toggleSkillCostCard),引擎侧按 cost.zones 权威校验。
  // F018:spec.costZones 前置镜像(仁德官方限手牌)——点装备即拒留提示,不等引擎吞。
  // F032 批4:响应窗装备素材选牌——transformOptions zones 轴含 equip 才可选(急救
  // 红装当桃),zones 轴与引擎授权同判(点必中引导;伪造提交引擎拒零副作用)。
  const handleEquipClick = useCallback((ownerId: string, cardId: string) => {
    if (ownerId !== myPlayerId) return;
    if (selectedSkill) {
      const spec = getSkillTargetSpec(selectedSkill);
      if (spec?.costZones && !spec.costZones.includes('equipment')) {
        addLogEntry(`⚠️ ${spec.name}:只能选新手牌`);
        return;
      }
      toggleSkillCostCard(cardId);
      return;
    }
    const respondPrompt = promptQueue[0]?.type === 'respondCard' ? promptQueue[0] : undefined;
    if (respondPrompt) {
      const me = players.find((p) => p.id === myPlayerId);
      const card = me?.equip?.find((c) => c.id === cardId);
      if (card && transformOptionOf(card, respondPrompt, 'equip')) {
        selectCard(cardId);
      } else {
        addLogEntry('⚠️ 该装备不能用于本次响应');
      }
      return;
    }
    // F055:出牌阶段转化素材点选(奇袭黑装当过拆)——zones 轴命中才可选中(zones
    // 缺省 hand-only 技装备牌拒,「引擎拒的面不让点」批2a 同源);选中与手牌选区同态
    // (selectedCardId),「当X使用」按钮/transformMode 提交链零改复用。合法性引擎
    // 权威兜底(useCard 双查+authorizeTransform zones 轴,伪造提交零副作用)。
    // F055 回审修单批(B4b,reviewer 000266 探针实证):窗挂起期装备选择拒——skill-cost
    // 与 respondCard 两分支在上方分流后,其余窗态(chooseTarget/askForPeach 族)旧码
    // 直落本分支被选中;挂起窗语境的选区与出牌快路径正交=误选残留(窗关后残留
    // selectedCardId 还能踩快路径)。出牌阶段自由出牌=promptQueue 空,这是本分支
    // 的语境前提;窗清后恢复可选(对照钉守,F055 既有行为零迁移)。
    if (phase === 'play' && currentPlayerId === myPlayerId) {
      if (promptQueue.length > 0) {
        addLogEntry('⚠️ 有待处理询问窗,暂不能选装备作素材');
        return;
      }
      const me = players.find((p) => p.id === myPlayerId);
      const card = me?.equip?.find((c) => c.id === cardId);
      const hero = heroes.find((h) => h.id === myHeroId);
      const axis =
        card && hero ? activeTransformOptionOf(card, hero.skills, true, 'equip') : undefined;
      if (axis) {
        selectCard(cardId);
      } else {
        addLogEntry('⚠️ 该装备不能作为技能素材');
      }
    }
  }, [
    myPlayerId, selectedSkill, toggleSkillCostCard, addLogEntry, promptQueue, players, selectCard,
    phase, currentPlayerId, heroes, myHeroId,
  ]);

  const handleSelectHero = useCallback((heroId: string) => {
    setSelectedHero(heroId);
    socketClient?.selectHero(heroId);
  }, [socketClient]);

  // F007 批4:1v1 有序编队选将(交互逻辑在 lineupUi.toggleLineupPick 纯函数,组件纯展示)
  const handleToggleLineup = useCallback((heroId: string) => {
    setLineup((prev) => toggleLineupPick(prev, heroId));
  }, []);

  const handleConfirmLineup = useCallback(() => {
    if (lineup.length !== LINEUP_PICK_SIZE) return;
    socketClient?.selectLineup(lineup);
    // 本地编队自见面(对手投影 server 已剥离,官方二-4):日志回显自己的出场序
    const names = lineup.map((id) => heroes.find((h) => h.id === id)?.name ?? id).join(' → ');
    addLogEntry(`📋 编队确认(出场序):${names}`);
  }, [lineup, socketClient, heroes, addLogEntry]);

  const handleUseSkill = useCallback(() => {
    if (!selectedSkill) return;
    const targetIds = selectedPlayerIds;
    // operator bug④:cost 弃牌类技能(制衡)带上 client 显式多选的牌,引擎权威校验
    const cardIds = skillCostCardIds;
    // 甲·离间/乙·缔盟:带目标规格技能的前置完整性引导(引擎仍权威校验,此处省一次必败往返)
    const spec = getSkillTargetSpec(selectedSkill);
    if (spec) {
      // F026 批2:minCount 区间轴(连环 0-2 目标:0=重铸/1-2=转化)——缺省=恰 count
      // (离间/青囊等既有规格零迁移)
      const minTargets = spec.minCount ?? spec.count;
      if (selectedPlayerIds.length < minTargets || selectedPlayerIds.length > spec.count) {
        addLogEntry(`⚠️ ${spec.hint}`);
        return;
      }
      if (spec.minCostCards !== undefined) {
        // F018 仁德:任意数量轴——至少 min 张(上限=手牌数,多选天然封顶;引擎
        // giveCards 同轴权威校验兜底)
        if (skillCostCardIds.length < spec.minCostCards) {
          addLogEntry(`⚠️ ${spec.name}:请先点选至少 ${spec.minCostCards} 张手牌`);
          return;
        }
      } else if (hasCostCardAxis(spec)) {
        // 乙·缔盟:cost 牌数动态=两名目标手牌数之差,须点满目标后求值
        // (handCount 与引擎同式;差为 0 时免弃牌可直接发动)
        // F035 守卫:零选牌轴 spec(驱虎 needCostCards=0)跳过——cost 槽恒空,
        // 数量校验无意义且缔盟语境文案误导(「无需弃牌可直接发动」却 return 拒发)
        const handCounts = selectedPlayerIds.map(
          (id) => players.find((p) => p.id === id)?.handCount ?? 0,
        );
        const needCost = resolveSkillCostCount(spec, handCounts);
        if (skillCostCardIds.length !== needCost) {
          addLogEntry(
            needCost === 0
              ? `⚠️ ${spec.name}:两名目标手牌数相同,无需弃牌,可直接发动`
              : `⚠️ ${spec.name}:需弃置 ${needCost} 张牌(两名角色手牌数之差,手牌或装备均可)`,
          );
          return;
        }
      }
      // F043 批2:牌名轴提交镜像(与点选门 isCostCardAllowed 同源单判;
      // 引擎 giveCard cardNames 权威兜底,此处省必败往返)
      if (spec.costCardNames) {
        const myHand = players.find((p) => p.id === myPlayerId)?.hand ?? [];
        const offAxis = skillCostCardIds.some((id) => {
          const card = myHand.find((h) => h.id === id);
          return !card || !isCostCardAllowed(spec, card.name);
        });
        if (offAxis) {
          addLogEntry(`⚠️ ${spec.name}:只能交${spec.costCardNames.join('/')}`);
          return;
        }
      }
      // F053 遗留 nit:花色轴提交镜像(与点选门 isCostCardSuitAllowed 同源单判;
      // 引擎 handler 花色权威兜底,此处省必败往返)
      if (spec.costSuit) {
        const myHand = players.find((p) => p.id === myPlayerId)?.hand ?? [];
        const offSuit = skillCostCardIds.some((id) => {
          const card = myHand.find((h) => h.id === id);
          return !card || !isCostCardSuitAllowed(spec, card.suit);
        });
        if (offSuit) {
          addLogEntry(`⚠️ ${spec.name}:只能交${spec.costSuit === 'diamond' ? '方片' : spec.costSuit}花色牌`);
          return;
        }
      }
    }

    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'useSkill', skillId: selectedSkill, targetIds, cardIds });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'useSkill', skillId: selectedSkill, targetIds, cardIds });
    }
    addLogEntry(
      `✨ 使用技能: ${selectedSkill}${cardIds.length ? `(弃 ${cardIds.length} 张)` : ''}` +
        (targetIds.length ? ` → ${targetIds.join(' → ')}` : ''),
    );
    setSelectedSkill('');
    clearSkillCostCards();
    clearTargetSelection();
  }, [selectedSkill, selectedPlayerIds, skillCostCardIds, appMode, socketClient, handleOfflineAction, addLogEntry, clearSkillCostCards, clearTargetSelection, players, myPlayerId]);

  // F001 #6 出牌通道派生态
  const myState = players.find((p) => p.id === myPlayerId);
  const isMyPlayPhase = phase === 'play' && currentPlayerId === myPlayerId;
  // F043 批2:黄天交牌人 affordance(资格镜像纯函数单源)——群势力交牌人(官方
  // 发动者)的技能下拉虚拟注入;owner-centric 面板(F042 定案4 client 零 diff 在
  // 本 feature 不可延续)由此破局。合法性权威在 engine checkActorAxisGate+
  // canTrigger filter+F042 身份门单点,伪造提交引擎拒绝零副作用(V2-A 同款杠位)。
  const huangtianEligible = huangtianGiverEligible({
    isIdentityMode: identityGate,
    isMyPlayPhase,
    myId: myPlayerId,
    players,
  });
  // isMyDiscardPhase 上移至订阅区(F012 批B:handleCardClick 引用 discardModeActive)
  const hasSpear = !!myState?.equip?.some((c) => c.name === '丈八蛇矛');
  // 蛇矛入口:轮到我出牌 + 装备丈八蛇矛 + 手牌至少 2 张(主卡+素材)
  const canEnterAsCardMode = isMyPlayPhase && hasSpear && (myState?.hand?.length ?? 0) >= 2;
  // 当杀模式出牌需集齐主卡+恰一张素材;普通出牌只需主卡
  const canPlaySelected = !!selectedCardId && (!asCardMode || materialCardIds.length === 1);
  // F032 批3:选中牌的可用转化轴(纯函数单源,transformAxes 缺省恒 undefined)——
  // GameToolbar「当X使用」按钮按此渲染;授权合法性引擎权威校验(prepareAsPlay 技能分支)
  // F036 批4b 修单 OQ②:静态轴无命中时并查双雄动态轴(skillTriggered judgeColor 授权
  // 态,shuangxiongTransformOption 纯函数单源)——人类玩家「当决斗」发动入口,静态
  // 投影链恒空(双雄 effect:[] 无 playAs)的缺口由此补齐。GameToolbar 通用壳+
  // transformMode 提交分支零改复用;引擎 authorizeTransform 单点权威兜底。
  const toolbarHero = heroes.find((h) => h.id === myHeroId);
  // F055:选中牌双区查找——手牌优先,查无查装备区(zone='equip' 判 zones 轴,
  // 与引擎 useCard 双查同构;选中装备牌也可进 transformMode 提交链)
  const selectedCardOfMine =
    myState?.hand.find((c) => c.id === selectedCardId) ??
    myState?.equip?.find((c) => c.id === selectedCardId);
  const selectedTransformAxis =
    isMyPlayPhase && selectedCardOfMine && toolbarHero
      ? (activeTransformOptionOf(
          selectedCardOfMine,
          toolbarHero.skills,
          isMyPlayPhase,
          myState?.hand.some((c) => c.id === selectedCardId) ? 'hand' : 'equip',
        )
        ?? shuangxiongTransformOption(selectedCardOfMine, shuangxiongAuth, myPlayerId, isMyPlayPhase))
      : undefined;
  // F032 批5:出牌阶段转化语境批注(零协议,playPhaseTransformHints 单源聚合,
  // transformAxes 批3 已下发)——门=我的出牌阶段且无活动 prompt(响应窗语境由
  // server transformOptions 通道独占,双源互斥;回合外恒空集)。命中牌 cardId→asName,
  // GameBoard→PlayerSeat→HandArea 挂「当X」批注,与「当X使用」按钮同一 axes 杠位。
  const playPhaseHints =
    isMyPlayPhase && !promptQueue[0] && toolbarHero && myState
      ? playPhaseTransformHints(myState.hand, toolbarHero.skills, true)
      : {};
  // F055:装备区批注聚合(zone='equip' 变体,与手牌聚合同门同杠位)——奇袭黑装
  // 「当过河拆桥」批注数据源;GameBoard→PlayerSeat→EquipArea transformHints 消费
  const equipTransformHints =
    isMyPlayPhase && !promptQueue[0] && toolbarHero && myState?.equip
      ? playPhaseTransformHints(myState.equip, toolbarHero.skills, true, 'equip')
      : {};
  // F032 批6:出牌阶段可出性置灰(引擎 derivePlayableCardIds 权威面,server 随
  // viewer 状态下行)——门与批5 批注同杠位(我的出牌阶段+无活动 prompt,双源互斥);
  // 置灰=advisory affordance 可点击(引擎授权兜底),与「当X」批注正交并存(闪不可
  // 直出但可当杀);旧 server 载荷字段缺席零置灰(向后兼容)。
  const unplayableCardIds =
    isMyPlayPhase && !promptQueue[0] && myState?.playableCardIds
      ? myState.hand
          .filter((c) => !myState.playableCardIds!.includes(c.id))
          .map((c) => c.id)
      : [];

  const handleReady = useCallback(() => {
    socketClient?.setReady(true);
    addLogEntry('✅ 已准备');
  }, [socketClient, addLogEntry]);

  const handleDiscard = useCallback(() => {
    // F012 批B:多选态=req 可达时唯一通道(===req 确认门禁,欠选防误提交);
    // 降级态(req 取不到)保留旧单选路径(AC-4 零硬依赖)
    if (discardModeActive) {
      if (!canConfirmDiscard(discardSelection, discardReq)) return;
      const cardIds = discardSelection;
      if (appMode === 'online' && socketClient) {
        socketClient.emit({ type: 'discard', cardIds });
      } else if (appMode === 'offline') {
        handleOfflineAction({ type: 'discard', cardIds });
      }
      addLogEntry(`🗑️ 弃牌 ${cardIds.length} 张`);
      setDiscardSelection([]);
      return;
    }
    if (!selectedCardId) return;
    if (appMode === 'online' && socketClient) {
      socketClient.emit({ type: 'discard', cardIds: [selectedCardId] });
    } else if (appMode === 'offline') {
      handleOfflineAction({ type: 'discard', cardIds: [selectedCardId] });
    }
    addLogEntry(`🗑️ 弃牌: ${selectedCardId}`);
  }, [socketClient, selectedCardId, appMode, handleOfflineAction, addLogEntry, discardModeActive, discardSelection, discardReq, setDiscardSelection]);

  // F012 批B:离相清窗——离开弃牌阶段时丢弃 discard 型 prompt(弃够 autoEnd 移交/
  // 回合结束均触发;批B 清窗与 online 30s 超时 promptClosed 并存,dequeue 幂等)
  useEffect(() => {
    if (phase !== 'discard' && promptQueue[0]?.type === 'discard') {
      dequeuePrompt();
    }
  }, [phase, promptQueue, dequeuePrompt]);

  const handleBackToMenu = useCallback(() => {
    if (socketClient) {
      socketClient.disconnect();
    }
    clearSession(); // F024:主动退菜单=放弃本会话,清刷新自愈存档(防下次进 App 误重入)
    setSocketClient(null);
    setConnected(false);
    setAppMode('menu');
    setOnlineDebugEnabled(false); // F017 批2:调试面板态随局复位(回菜单零渲染)
    setConnectedRoom('');
    resetGame();
    setGameLog([]);
    // 复位上一局的选将会话态:不清理的话,再进房会闪现旧武将选择(直到 server 下发 room:heroChoices 覆盖)
    setHeroChoices([]);
    setHeroConfirmed(false);
    setSelectedHero('liubei');
    setLineup([]); // 批4:编队会话态同复位
    setRoomMode('');
    // F009 批2 O1(管家批1 review):动画态随局复位,防旧指令跨局残显
    setCardAnim(emptyCardAnimState());
    setCardAnimOrigin(null);
    setCardAnimTargets([]);
    setJudgeAnim(emptyJudgeAnimState()); // F011:判定动画同复位(F009 O1 同款惯例)
    lastJudgeTurnRef.current = null; // ⑰:驻留清槽 ref 同复位(新局零残留)
    setDrawAnim(emptyDrawAnimState()); // F013:摸牌动画同复位(三动画层惯例齐)
    setDamageAnim(emptyDamageAnimState()); // F020:掉血受击层同复位(四动画层惯例齐)
  }, [socketClient, resetGame]);

  // ===== F006 P3/P4: 快速匹配 (1v1 / identity-5) =====
  const teardownMatchClient = useCallback((mc: MatchClient) => {
    mc.disconnect();
    if (matchClientRef.current === mc) matchClientRef.current = null;
  }, []);

  const handleQuickMatch = useCallback((mode: OfflineMode) => {
    if (!name || matchStatus === 'queued') return;
    setMatchMessage('');
    const mc = new MatchClient({
      onQueued: () => setMatchStatus('queued'),
      onMatched: (rid) => {
        teardownMatchClient(mc);
        setMatchStatus('idle');
        setRoomId(rid);
        handleConnectRef.current(rid);
      },
      onRejected: (reason) => {
        teardownMatchClient(mc);
        setMatchStatus('rejected');
        setMatchMessage(reason);
      },
      onCanceled: () => {
        // 取消由本地状态驱动,ack 到达时已回 idle,忽略
      },
      // F006 P4: 排队中断线兜底——服务端已出队,与其卡死"匹配中"不如明示重来
      onDisconnected: () => {
        teardownMatchClient(mc);
        setMatchStatus('idle');
        setMatchMessage('匹配连接中断，请重新开始快速匹配');
      },
    });
    matchClientRef.current = mc;
    mc.joinQueue(name, mode);
  }, [name, matchStatus, teardownMatchClient]);

  const handleCancelMatch = useCallback(() => {
    const mc = matchClientRef.current;
    if (!mc) return;
    mc.cancel();
    teardownMatchClient(mc);
    setMatchStatus('idle');
  }, [teardownMatchClient]);

  if (appMode === 'menu') {
    return (
      <>
        <MenuScreen
          name={name}
          roomId={roomId}
          offlineMode={offlineMode}
          selectedHero={selectedHero}
          heroes={heroes}
          heroesError={heroesError}
          onRetryHeroes={() => {
            void loadHeroes();
          }}
          roomSummaries={roomSummaries}
          matchStatus={matchStatus}
          matchMessage={matchMessage}
          serverUnreachable={serverUnreachable}
          error={error}
          onNameChange={setName}
          onRoomIdChange={setRoomId}
          onConnect={() => handleConnect()}
          onOfflineModeChange={setOfflineMode}
          onHeroChange={setSelectedHero}
          onStartOffline={handleStartOffline}
          onQuickMatch={handleQuickMatch}
          onCancelMatch={handleCancelMatch}
          onOpenReplays={() => setAppMode('replays')}
          onOpenRecords={() => setAppMode('records')}
          onOpenEditor={() => setAppMode('editor')}
          onSpectate={handleSpectate}
          onDismissError={() => setError(null)}
        />
        {/* 体验优化⑧:离线 KOF 编队窗(全量池有序选 3,首位=主将;取消=反悔回菜单) */}
        {showOfflineLineup && (
          <LineupSelectOverlay
            heroChoices={heroes.map((h) => h.id)}
            heroes={heroes}
            lineup={lineup}
            onToggle={handleToggleLineup}
            onConfirm={handleConfirmOfflineLineup}
            onCancel={handleCancelOfflineLineup}
          />
        )}
      </>
    );
  }

  if (appMode === 'replays') {
    return (
      <div className="sg-app">
        {/* F025:recordsFile 存在=战绩明细跳转预选该局;消费后清防回退重放 */}
        <ReplayScreen
          apiBase={API_BASE}
          initialFile={replayFile}
          onBack={() => {
            setReplayFile('');
            setAppMode('menu');
          }}
        />
      </div>
    );
  }

  // F025:战绩屏(数据源 /api/records;明细点击带 file 跳复盘预选)
  if (appMode === 'records') {
    return (
      <div className="sg-app">
        <RecordsScreen
          apiBase={API_BASE}
          initialName={name}
          onBack={() => setAppMode('menu')}
          onOpenReplay={(file) => {
            setReplayFile(file);
            setAppMode('replays');
          }}
        />
      </div>
    );
  }

  if (appMode === 'editor') {
    return (
      <div className="sg-editor">
        <div className="sg-editor-bar">
          <button className="sg-editor-bar__back" onClick={() => setAppMode('menu')}>
            ← 返回主菜单
          </button>
        </div>
        <HeroEditor />
      </div>
    );
  }

  // F032 批1(002428):目标轴 eligible 集推导——技能目标轴激活(选中带 spec 技能
  // 且轮到自己出牌阶段,镜像 handlePlayerSelect 同门)时按 spec 四轴+isDead 推导
  // 可点座位集;chooseTarget 询问窗走 chooseTargetPromptEligibleIds 纯函数单源
  // (F034:缺省存活非自己=雷击族,allowSelfTarget=true 节命族含自己)。
  // 空集=零高亮常态。合法性权威在引擎,高亮仅引导(点必中,零「点了才报错」)。
  const activeSkillSpec = getSkillTargetSpec(selectedSkill);
  // F043 批2:count=0 spec(黄天,目标由 server findSkillOwner 自推导)不入目标轴
  // ——eligible 高亮座位零意义误导(0 目标技能无需点座位)
  const skillTargetAxisActive = !!activeSkillSpec && activeSkillSpec.count > 0 && phase === 'play' && currentPlayerId === myPlayerId;
  // F054 B2:挂载门单源(isChooseTargetWindowMountable,chooseTarget+minTargets>0)
  // ——奋威子集窗(min1/maxn)天然过门;雌雄 min0/max0 窗保持不渲染(F014 回归面钉)
  const chooseTargetPromptActive = promptQueue[0]
    ? isChooseTargetWindowMountable(promptQueue[0])
    : false;
  const selfPlayer = players.find((p) => p.id === myPlayerId);
  const eligiblePlayerIds = skillTargetAxisActive && activeSkillSpec
    ? players
        .filter((p) => isPlayerEligibleForTargetSpec(activeSkillSpec, p, selfPlayer))
        .map((p) => p.id)
    : chooseTargetPromptActive
      ? chooseTargetPromptEligibleIds(promptQueue[0], players, myPlayerId)
      : [];

  return (
    <div className="sg-game">
      <div className="sg-game__main">
        {/* 批②终局交互:胜利终局面板(全遮罩主区=输入禁用体验面;权威拒绝在 engine/驱动层守卫)。
            侧栏日志不受遮罩(可回看本局);回菜单走 handleBackToMenu(断线+全态复位) */}
        {gameOver && (
          <VictoryOverlay winner={gameOver.winner} onBackToMenu={handleBackToMenu} />
        )}
        {appMode === 'online' && heroChoices.length > 0 && !heroConfirmed && (
          isLineupMode(roomMode) ? (
            // F007 批4:1v1 轮换房走有序编队选(协议正路 room:selectLineup)
            <LineupSelectOverlay
              heroChoices={heroChoices}
              heroes={heroes}
              lineup={lineup}
              onToggle={handleToggleLineup}
              onConfirm={handleConfirmLineup}
            />
          ) : (
            // 身份系/老 server(无 mode 字段)回落单选老路径——兼容面保留
            <HeroSelectOverlay
              heroChoices={heroChoices}
              heroes={heroes}
              selectedHero={selectedHero}
              onSelect={handleSelectHero}
            />
          )
        )}
        <GameToolbar
          modeLabel={appMode === 'online' ? `房间: ${roomId}` : '离线模式（本地服务）'}
          playerId={playerId}
          canReady={appMode === 'online' && (heroChoices.length === 0 || heroConfirmed)}
          canPlay={canPlaySelected}
          asCardMode={asCardMode}
          showSpear={canEnterAsCardMode}
          // F032 批3:技能转化「当X使用」按钮(选中牌 × transformAxes 推导,引擎权威兜底)
          transformLabel={selectedTransformAxis ? `当${selectedTransformAxis.asName}` : undefined}
          transformActive={!!transformMode && transformMode === selectedTransformAxis?.asName}
          onToggleTransform={() => setTransformMode(selectedTransformAxis?.asName ?? null)}
          canDiscard={discardModeActive ? discardSelection.length === discardReq : (!!selectedCardId && isMyDiscardPhase)}
          discardProgress={discardModeActive ? discardProgressLabel(discardSelection, discardReq) : undefined}
          skills={[
            ...(heroes.find((h) => h.id === myHeroId)?.skills.filter(isPanelSkillVisible) ?? []),
            // F043 批2:黄天交牌人虚拟入口(资格镜像推导,资格不符缺席)
            ...(huangtianEligible ? [HUANGTIAN_TOOLBAR_SKILL] : []),
          ]}
          selectedSkill={selectedSkill}
          costCount={skillCostCardIds.length}
          targetCount={selectedPlayerIds.length}
          respondPromptActive={promptQueue[0]?.type === 'respondCard'}
          onReady={handleReady}
          onPlayCard={handlePlayCard}
          onToggleAsCard={toggleAsCardMode}
          onDiscard={handleDiscard}
          onSkillChange={(skillId) => {
            setSelectedSkill(skillId);
            clearSkillCostCards();
            clearTargetSelection();
          }}
          onUseSkill={handleUseSkill}
          onPass={handlePass}
          onExit={handleBackToMenu}
        />
        <div className="sg-game__stage">
          {/* F029 批②:四询问窗(互斥单槽,promptQueue[0] 按 type 分派)收编
              fixed 居中浮层壳(.sg-stage-prompts)——旧内联渲染贴屏幕最上方,
              operator 002400 点名居中化(参考三国杀online) */}
          <div className="sg-stage-prompts">
            {promptQueue[0]?.type === 'viewTopRearrange' && (
              <GuanxingPanel
                prompt={promptQueue[0]}
                onSubmit={handleGuanxingSubmit}
                onSkip={handleGuanxingSkip}
              />
            )}
            {(promptQueue[0]?.type === 'chooseFromRevealed' || promptQueue[0]?.type === 'chooseFromZone') && (
              <ChooseCardPanel
                prompt={promptQueue[0]}
                onChoose={handleChooseCard}
              />
            )}
            {/* 体验优化⑦:响应询问窗(respondCard)——话术/需求牌名可见+放弃专钮,
                工具栏「跳过」同时禁用(语义分离,不再兼作取消) */}
            {promptQueue[0]?.type === 'respondCard' && (
              <RespondPanel
                prompt={promptQueue[0]}
                onGiveUp={handleGiveUpResponse}
                onUseSkill={handleRespondSkill}
              />
            )}
            {/* F036 批4b:技能确认窗(optionalConfirm,双雄摸牌阶段「你可以改为」)——
                RespondPanel 通用壳复用(skillOptions 发动按钮+放弃专钮):发动=useSkill
                skillId(Socket 通用分支透传,引擎复检),放弃=pass,超时=server 自动弃权 */}
            {promptQueue[0]?.type === 'optionalConfirm' && (
              <RespondPanel
                prompt={promptQueue[0]}
                onGiveUp={handleGiveUpResponse}
                onUseSkill={handleRespondSkill}
              />
            )}
            {/* 反间·花色选择窗(chooseSuit)——官方必须动作,四花色按钮即提交
                (respond+suit 双模式透传,SocketResponseProvider chooseSuit 分支编组,
                引擎权威兜底非法值);无放弃钮(与弃权窗的本质差异) */}
            {promptQueue[0]?.type === 'chooseSuit' && (
              <SuitSelectPanel
                prompt={promptQueue[0]}
                onChoose={handleChooseSuit}
              />
            )}
            {/* F014:askTarget 选目标窗(雷击)——minTargets>0 才挂载,雌雄 min0/max0 窗
                零回归(管家 001811 观察②);F054 B2:挂载门单源 isChooseTargetWindowMountable
                (奋威子集窗 min1/maxn 天然过门,点选面由 candidateTargetIds 收窄);
                座位点选轴复用 GameBoard needsTarget 链 */}
            {promptQueue[0] && isChooseTargetWindowMountable(promptQueue[0]) && (
              <SkillTargetPanel
                prompt={promptQueue[0]}
                selectedCount={selectedPlayerIds.length}
                onConfirm={handleSkillTargetConfirm}
                onGiveUp={handleSkillTargetGiveUp}
              />
            )}
          </div>
          {/* F009 批1:出牌动画层(fixed 定位,零布局壳依赖;pointer-events none 不扰交互) */}
          <CardAnimationLayer anim={cardAnim} players={players} origin={cardAnimOrigin} arrowTargets={cardAnimTargets} />
          {/* F011 批1:判定动画层(与出牌动画层同族独立;pointer-events none 不扰交互) */}
          <JudgeAnimationLayer anim={judgeAnim} players={players} />
          {/* F013 批B:摸牌动画层(三动画层同区挂载;牌背飞行不扰交互) */}
          <DrawAnimationLayer anim={drawAnim} />
          <GameBoard
            onCardClick={handleCardClick}
            onPlayerSelect={handlePlayerSelect}
            onEquipClick={handleEquipClick}
            showIdentityLabels={identityGate}
            damageHit={damageAnim.current}
            eligiblePlayerIds={eligiblePlayerIds}
            transformableHints={playPhaseHints}
            equipTransformHints={equipTransformHints}
            unplayableCardIds={unplayableCardIds}
          />
        </div>
      </div>
      <div className="sg-sidebar">
        {/* F017 批1:离线局调试面板;批2:在线局 probe 开后才复用同面板(URL 指向
            在线端点,debugPanelVisible 门禁——菜单/probe false 零渲染) */}
        <DebugPanel
          visible={debugPanelVisible(appMode, onlineDebugEnabled)}
          myPlayerId={myPlayerId ?? ''}
          endpointUrl={appMode === 'online' ? debugEndpointUrl('online', myPlayerId ?? '', connectedRoom) : undefined}
          onFeedback={addLogEntry}
          apiBase={API_BASE}
        />
        <GameLog entries={gameLog} />
      </div>
    </div>
  );
}

export default App;
