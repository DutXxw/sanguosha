import { getHeroById } from '@sanguosha/engine';

/**
 * F007 批4:1v1 编队选将 UI 可测内核(纯逻辑)。
 * 客户端测试文化:交互逻辑收纯函数,组件纯展示(renderToString 断言,零 jsdom 依赖)。
 * 官方口径:二-3 固定顺序制(一经决定不可改);二-4 编队对对战方保密(本模块只处理
 * 自己的选将会话态,对手 lineup 在 server state 投影已剥离)。
 */

export const LINEUP_PICK_SIZE = 3;

/** kof 轮换房走有序编队选(F008 批2;'1v1' 归位单武将);身份系与未知值(老 server 无 mode 字段)回落单选老路径(兼容面) */
export function isLineupMode(mode?: string): boolean {
  return mode === 'kof';
}

/**
 * 出场位点击:未选追加(保出场序=点击序,官方二-3);点击已选=移除重选;
 * 满 3 再选拒绝(须先移除——显式优于隐式挤掉队尾,防误触无声改序)。
 */
export function toggleLineupPick(lineup: string[], heroId: string, max = LINEUP_PICK_SIZE): string[] {
  if (lineup.includes(heroId)) return lineup.filter((id) => id !== heroId);
  if (lineup.length >= max) return lineup;
  return [...lineup, heroId];
}

/**
 * 换将日志行(game:heroReplaced 呈现):武将名经 engine registry 单源解析
 * (PlayerSeat 同源,防两处漂移),未知名回退 id 不抛;新将数据刷新由 game:state
 * 全量同步承接(heroId/maxHp/hp 随状态下发),本函数只负责事件可见性。
 */
export function formatHeroReplacedLog(data: {
  playerId: string;
  prevHeroId: string;
  newHeroId: string;
  remaining: number;
}): string {
  const nameOf = (id: string) => getHeroById(id)?.name ?? id;
  return `🔄 ${data.playerId} 阵亡换将:${nameOf(data.newHeroId)} 上场(前任 ${nameOf(data.prevHeroId)},余 ${data.remaining} 名替补)`;
}
