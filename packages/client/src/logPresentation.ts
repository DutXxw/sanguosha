import { getHeroById } from '@sanguosha/engine';
import { PHASE_LABELS } from './types';
import { formatIdentityLabel } from './gameOverUi';

/**
 * 体验优化⑥(BACKLOG,operator 2026-09-04 指示「右侧游戏日志可读性太差」):
 * 日志分类纯函数单源——按条目 emoji 前缀/关键词映射视觉 tone,GameLog 渲染层
 * 消费为 class(sg-log__entry--{tone})。v1 零数据结构改动(addLogEntry 为 string)。
 *
 * 批 3(operator 2026-09-05 指示「日志主语不要用玩家id,直接用武将名」):
 * 对局事件文案生成收编本模块(离线 poll/在线 socket 两通道共用单源,消除
 * 既有双份模板漂移面)——事件 payload 的 source/player/target/playerId 经
 * resolvePlayerLabel 映射武将名(registry 单源,PlayerSeat/formatHeroReplacedLog
 * 同源),未知玩家/无名武将回退原始 id 不抛。room: 系事件(加入/断线/准备)不化——
 * 选将阶段 players 尚无 heroId 映射,且 operator 点名的是对局事件面。
 *
 * 批 2(operator 2026-09-05 裁定:时间戳+分组折叠,不做长文省略):
 * - LogEntry{text,ts} 结构化——addLogEntry 唯一生产点打 ts,调用方 13 处零改动;
 * - groupLogEntriesByRound 按「🔄 第 N 回合开始」锚点分组(锚点升格组头,序章组
 *   承接开局段);折叠缺省=历史组收起/当前(最后)组展开,override Map 记用户
 *   显式 toggle(优先于缺省)——降噪不丢信息;
 * - formatLogTime 每条 HH:MM:SS,复盘可对账操作序列。
 *
 * 分类依据(App.tsx addLogEntry 产出面普查):
 * - damage  ⚔️ 伤害 / heal 💚 治疗 / death 💀 阵亡 / victory 🏆 胜利
 * - round   🔄 第 N 回合开始(回合分隔条,低频)
 * - replace 🔄 阵亡换将(formatHeroReplacedLog,与回合 emoji 撞车→正则区分)
 * - phase   📖 进入阶段(高频,视觉降权不删除——信息保真)
 * - warn    ⚠️ ❌ ⌛ 🚫 告警族
 * - action  🃏 ✨ 🌟 🎯 🗑️ 📋 🎲 玩家动作族
 * - neutral 其余(系统消息:连接/加入/退出等)
 */
export type LogTone =
  | 'damage'
  | 'heal'
  | 'death'
  | 'victory'
  | 'round'
  | 'replace'
  | 'phase'
  | 'warn'
  | 'action'
  | 'neutral';

const ACTION_EMOJIS = ['🃏', '✨', '🌟', '🎯', '🗑️', '📋', '🎲', '♻️']; // ♻️=F028 重铸
const WARN_EMOJIS = ['⚠️', '❌', '⌛', '🚫'];

export function classifyLogTone(entry: string): LogTone {
  // 🔄 撞车消歧:回合开始(分隔条)优先于换将
  if (/^🔄 第 .+ 回合开始/.test(entry)) return 'round';
  if (entry.startsWith('📖')) return 'phase';
  if (entry.startsWith('⚔️')) return 'damage';
  if (entry.startsWith('💚')) return 'heal';
  if (entry.startsWith('💀')) return 'death';
  if (entry.startsWith('🏆')) return 'victory';
  if (WARN_EMOJIS.some((e) => entry.startsWith(e))) return 'warn';
  if (entry.startsWith('🔄')) return 'replace';
  if (ACTION_EMOJIS.some((e) => entry.startsWith(e))) return 'action';
  return 'neutral';
}

// ── 批 2:时间戳 + 回合分组折叠(operator 2026-09-05 裁定方向) ──

/** 结构化日志条目:ts 由 addLogEntry 唯一生产点打(Date.now()),调用方零感知 */
export interface LogEntry {
  text: string;
  ts: number;
}

/** HH:MM:SS 补零(复盘对账操作序列;单表达式插值,规避 renderToString 伪影) */
export function formatLogTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export interface LogRoundGroup {
  /** 稳定 key:回合组=锚点原文(第 N 回合不重复);序章组='pre' */
  id: string;
  /** 组头文本:回合组=锚点原文;序章组=开局 */
  label: string;
  /** 组起始时间(组头展示) */
  ts: number;
  /** 组内条目(锚点本身升格组头,不重复入组) */
  entries: LogEntry[];
}

/**
 * 按「🔄 第 N 回合开始」锚点分组(classifyLogTone==='round' 单源判据,
 * 换将 🔄 撞车行不开新组)。锚点前条目归序章组(id='pre');无锚点全序章,
 * 开局阶段整组即"当前组"缺省展开。
 */
export function groupLogEntriesByRound(entries: LogEntry[]): LogRoundGroup[] {
  const groups: LogRoundGroup[] = [];
  let current: LogRoundGroup | null = null;
  for (const e of entries) {
    if (classifyLogTone(e.text) === 'round') {
      current = { id: e.text, label: e.text, ts: e.ts, entries: [] };
      groups.push(current);
      continue;
    }
    if (!current) {
      current = { id: 'pre', label: '📜 开局', ts: e.ts, entries: [] };
      groups.push(current);
    }
    current.entries.push(e);
  }
  return groups;
}

/**
 * 折叠可见性:override(用户显式 toggle 过,双向记忆)优先于缺省;
 * 缺省=最后一组(当前回合/开局段)展开、历史组收起——降噪不丢信息
 * (组头恒渲染,历史随时点开)。
 */
export function groupExpanded(
  groupId: string,
  isLast: boolean,
  overrides: ReadonlyMap<string, boolean>,
): boolean {
  const o = overrides.get(groupId);
  return o === undefined ? isLast : o;
}

// ── 批 3:对局事件文案单源(主语武将名化,operator 2026-09-05 指示) ──

/** 事件主语解析的最小结构面(PlayerState 的 id/heroId 投影,结构类型防依赖环) */
type PlayerLabelSource = ReadonlyArray<{ id: string; heroId: string }>;

/**
 * 玩家 id → 武将名(经 engine registry 单源,与 PlayerSeat/换将日志同源)。
 * 无 id → 空串(沿用既有 `${d.player || ''}` 语义);未知玩家或无名武将 →
 * 回退原始 id 不抛(与 formatHeroReplacedLog 降级同款)。
 * 注:离线 poll 通道 state(新)先于 events(旧)处理,KOF 阵亡换将同批场景
 * 主语可能呈现新将名(1s 粒度近似);在线 socket 通道无此漂移——v1 接受。
 */
export function resolvePlayerLabel(players: PlayerLabelSource, playerId?: string): string {
  if (!playerId) return '';
  const heroId = players.find((p) => p.id === playerId)?.heroId;
  return (heroId && getHeroById(heroId)?.name) || playerId;
}

/** 📖 进入阶段(阶段名中文化 PHASE_LABELS 单源,未知值回退原值) */
export function formatPhaseLog(
  players: PlayerLabelSource,
  d: { phase?: string; player?: string },
): string {
  const label = d.phase ? (PHASE_LABELS[d.phase] ?? d.phase) : '';
  return `📖 ${resolvePlayerLabel(players, d.player)} 进入 ${label} 阶段`;
}

/** 🃏 使用牌(targetIds→顺带武将名化目标;无目标不显示箭头段。
 *  注:F009 通道事实修正——双通道 wire 均含 targetIds(engine emit 自始在,
 *  透传零裁剪),早期「离线无此字段」系夹具窄对象假设,非 wire 实证) */
export function formatCardUsedLog(
  players: PlayerLabelSource,
  d: { source?: string; cardName?: string; subType?: string; targetIds?: string[] },
): string {
  const targets = d.targetIds?.length
    ? ` → ${d.targetIds.map((id) => resolvePlayerLabel(players, id)).join(', ')}`
    : '';
  // F028 前哨(002292 属性杀可观测性):subType fire/thunder → 火杀/雷杀;
  // 其余(trick immediate/delay、缺省)零迁移
  const name =
    d.cardName === '杀' && d.subType === 'fire' ? '火杀'
    : d.cardName === '杀' && d.subType === 'thunder' ? '雷杀'
    : d.cardName ?? '';
  return `🃏 ${resolvePlayerLabel(players, d.source)} 使用 ${name}${targets}`;
}

/** ♻️ 重铸(F028:官方「重铸≠使用」独立事件面,在线/离线双通道 formatter 单源) */
export function formatCardRecastLog(
  players: PlayerLabelSource,
  d: { source?: string; cardName?: string },
): string {
  return `♻️ ${resolvePlayerLabel(players, d.source)} 重铸【${d.cardName ?? ''}】`;
}

/** ⚔️ 伤害(source 缺省=无来源伤害,主语空串沿用既有语义)
 *  F028 前哨:element fire/thunder → 火焰/雷电伤害军语;缺省回退「点伤害」不变。 */
export function formatDamageLog(
  players: PlayerLabelSource,
  d: { source?: string; target?: string; amount?: number; element?: string },
): string {
  const elementWord =
    d.element === 'fire' ? '火焰' : d.element === 'thunder' ? '雷电' : '';
  return `⚔️ ${resolvePlayerLabel(players, d.source)} → ${resolvePlayerLabel(players, d.target)} 造成 ${d.amount ?? 0} 点${elementWord}伤害`;
}

// ── 判定可见性批(operator 2026-09-05 07:04 上报「没有判定阶段?判定牌没生效」) ──
// 定性:引擎判定机械正常(装配化结算,判定系 274 用例当日亲跑全绿),真缺口=可观测
// 性——V2-D 装配化后 judge 相位从不进入(phaseStart('judge') 不发射)+judgeAfter
// 从不上 wire(双通道白名单无注册)+客户端零格式化,判定全程对操作者零呈现。
// 修法=promptClosed 同族(服务端显式通知),🔍 行落 neutral tone(低频信息事件,
// classifyLogTone 缺省即 neutral,零改动)。

/** 判定牌面花色符号(Card.tsx SUIT_SYMBOLS 组件家族第 4 处,单源化留观察)
 *  F011 批1 导出复用:判定动画层同源消费,不建第二份符号表(spec O-1 定案)。*/
export const JUDGE_SUIT_ICONS: Record<string, string> = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

/** 判定结果 wire 载荷(engine performJudge judgeAfter 事件 data 形状) */
export interface JudgeLogPayload {
  owner?: string;
  source?: string;
  success?: boolean;
  judgeCard?: { name?: string; suit?: string; number?: number } | null;
}

/** 🔍 判定结果(source=延时锦囊名/技能名;判定牌=最终生效牌面[鬼才/鬼道替换后];
 *  judgeCard 缺失=牌堆耗尽判定取消,防御显示不抛) */
export function formatJudgeLog(players: PlayerLabelSource, d: JudgeLogPayload): string {
  const c = d.judgeCard;
  const face = c
    ? `${c.name ?? ''} ${JUDGE_SUIT_ICONS[c.suit ?? ''] ?? c.suit ?? ''}${c.number ?? ''}`.trim()
    : '(判定取消)';
  return `🔍 ${resolvePlayerLabel(players, d.owner)} 判定[${d.source ?? ''}]: ${face} → ${d.success ? '命中' : '未命中'}`;
}

/**
 * F036 批4b 修单 OQ②:技能发动日志(双雄判定色下行可见性)——skillTriggered
 * 双通道(在线 socket/offline poll)formatter 单源。judgeColor 缺省(非双雄族
 * 技能)回退通用发动文案,后续新技能上 wire 零改动可见。
 */
export function formatSkillTriggeredLog(
  players: PlayerLabelSource,
  d: {
    skillId?: string;
    skillName?: string;
    player?: string;
    judgeColor?: string;
    target?: string;
    cardName?: string;
    cardSuit?: string;
    chosenSuit?: string;
    matched?: boolean;
    trickName?: string;
    skippedIds?: string[];
  },
): string {
  const who = resolvePlayerLabel(players, d.player);
  const skill = d.skillName ? `【${d.skillName}】` : `[${d.skillId ?? '技能'}]`;
  // F054 修单-1(回审 000166):B3「可见日志」到玩家眼前——奋威渲染牌名+被跳过目标
  // (skillTriggered 载荷 trickName/skippedIds,引擎 Game.doFenweiWindow emit,server
  // game:skillTriggered relay 透传,reviewer PR-S3 实证)。逐分支 cardEffect fenwei
  // 标记=引擎内部结算面(不上 wire,PR-S3 同证),本行是玩家可感「跳过了谁」的唯一
  // 呈现面。载荷缺省(skippedIds 空)防御回退通用文案不抛。
  if (d.skillId === 'fenwei') {
    const skipped = (d.skippedIds ?? []).map((id) => resolvePlayerLabel(players, id));
    if (skipped.length === 0) return `⚔️ ${who} 发动${skill}`;
    const trick = d.trickName ? `【${d.trickName}】` : '锦囊';
    return `🛡️ ${who} 发动${skill}，令${trick}对${skipped.join('、')}无效`;
  }
  if (d.judgeColor) {
    const colorLabel = d.judgeColor === 'red' ? '红' : '黑';
    return `⚔️ ${who} 发动${skill}(判定${colorLabel})——本回合异色手牌可当【决斗】使用`;
  }
  // 反间:展示面全载荷——全桌可见获得何牌+猜何花色+是否受伤(官方"展示之")
  if (d.skillId === 'fanjian') {
    const suitNames: Record<string, string> = {
      spade: '黑桃',
      heart: '红桃',
      club: '梅花',
      diamond: '方块',
    };
    const victim = resolvePlayerLabel(players, d.target);
    const suitCn = suitNames[d.chosenSuit ?? ''] ?? d.chosenSuit ?? '?';
    const cardSuitCn = suitNames[d.cardSuit ?? ''] ?? d.cardSuit ?? '?';
    const card = d.cardName ? `${d.cardName}(${cardSuitCn})` : '一张手牌';
    if (d.matched) {
      return `🎴 ${who} 发动${skill}：${victim} 猜${suitCn}——获得 ${card}，花色相同，未受伤害`;
    }
    return `🎴 ${who} 发动${skill}：${victim} 猜${suitCn}——获得 ${card}，花色不同，受到1点伤害`;
  }
  return `⚔️ ${who} 发动${skill}`;
}

/** 💚 回复体力 */
export function formatHealLog(
  players: PlayerLabelSource,
  d: { target?: string; amount?: number },
): string {
  return `💚 ${resolvePlayerLabel(players, d.target)} 回复 ${d.amount ?? 0} 点体力`;
}

/** 🃏 摸牌(与使用牌 emoji 同族,tone 分类按文案全文不依赖本层) */
export function formatDrawLog(
  players: PlayerLabelSource,
  d: { player?: string; count?: number },
): string {
  return `🃏 ${resolvePlayerLabel(players, d.player)} 摸了 ${d.count ?? 1} 张牌`;
}

/**
 * 💀 阵亡(F015:附带身份词「💀 X 阵亡（反贼）」形态)。
 * identity 由调用方门禁后传入(KOF/1v1 换将阵亡不呈现身份词,AC-5 门禁在调用层)——
 * formatter 只管渲染:identity 缺省/未知时静默回退纯阵亡文案(引擎 kof 也附载,
 * 非身份局调用方须传 undefined)。
 */
export function formatDeathLog(
  players: PlayerLabelSource,
  d: { player?: string; identity?: string },
): string {
  const label = formatIdentityLabel(d.identity);
  return `💀 ${resolvePlayerLabel(players, d.player)} 阵亡${label ? `（${label}）` : ''}`;
}
