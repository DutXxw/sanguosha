/**
 * 体验优化⑥(BACKLOG,operator 2026-09-04 指示「右侧游戏日志可读性太差」):
 * 日志分类纯函数单源——按条目 emoji 前缀/关键词映射视觉 tone,GameLog 渲染层
 * 消费为 class(sg-log__entry--{tone})。v1 零数据结构改动(addLogEntry 为 string)。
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

const ACTION_EMOJIS = ['🃏', '✨', '🌟', '🎯', '🗑️', '📋', '🎲'];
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
