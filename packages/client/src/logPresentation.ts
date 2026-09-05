/**
 * 体验优化⑥(BACKLOG,operator 2026-09-04 指示「右侧游戏日志可读性太差」):
 * 日志分类纯函数单源——按条目 emoji 前缀/关键词映射视觉 tone,GameLog 渲染层
 * 消费为 class(sg-log__entry--{tone})。零数据结构改动(addLogEntry 仍为 string),
 * 纯展示增强;完整结构化(时间戳/分组折叠)留方向稿确认后的批 2。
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
