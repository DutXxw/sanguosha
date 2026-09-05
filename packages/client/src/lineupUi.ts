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
 * 批 3(operator 2026-09-05 指示日志主语武将名化):主语=换将者,用
 * prevHeroId 解析(事件自带字段,离线 poll 的 state 先行刷新不产生时序漂移;
 * 经 players 映射在同批场景会错误呈现新将名)。
 */
export function formatHeroReplacedLog(data: {
  playerId: string;
  prevHeroId: string;
  newHeroId: string;
  remaining: number;
}): string {
  const nameOf = (id: string) => getHeroById(id)?.name ?? id;
  return `🔄 ${nameOf(data.prevHeroId)} 阵亡换将:${nameOf(data.newHeroId)} 上场(前任 ${nameOf(data.prevHeroId)},余 ${data.remaining} 名替补)`;
}

/**
 * 体验优化⑧:离线开局载荷(server /api/offline/start 已透传 body.lineup →
 * OfflineGameMode.humanLineup,F008 批 2 落地)。KOF 携带满 3 编队时 heroId=
 * lineup[0](首发将,与 OnlineGameMode/GameRoom selectLineup 同源语义——出场序
 * 首位亮面);未满 3 或非 KOF 恒走单选(不携带 lineup,server synthLineup 降级
 * 承接,老 client 零改动可玩)。
 */
export function buildOfflineStartBody(args: {
  playerId: string;
  name: string;
  mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';
  selectedHero: string;
  lineup?: string[];
}): {
  playerId: string;
  name: string;
  heroId: string;
  mode: 'identity-5' | 'identity-8' | '1v1' | 'kof';
  lineup?: string[];
} {
  if (args.mode === 'kof' && args.lineup && args.lineup.length === LINEUP_PICK_SIZE) {
    return {
      playerId: args.playerId,
      name: args.name,
      heroId: args.lineup[0],
      mode: args.mode,
      lineup: args.lineup,
    };
  }
  return { playerId: args.playerId, name: args.name, heroId: args.selectedHero, mode: args.mode };
}

/**
 * ③孙权 KOF 技能错位修复(2026-09-05):技能按钮武将源单解析。
 * GameToolbar 技能列表此前读 selectedHero(选将界面单选残值,默认 liubei)——
 * KOF 编队路径 heroId=lineup[0] 不回写 selectedHero:离线残留默认值→主将
 * 孙权显示仁德(operator 实测);在线残值被清空→技能按钮整个为空。单源化到
 * game state 的我的当前武将(heroId 由引擎 lineup[0] 权威覆盖后随 game:state
 * 下发,离线 poll/在线 socket 双通道同构)——顺带修复 KOF 阵亡换将后技能
 * 按钮不跟随的问题。未进局(玩家列表无我)回落 selectedHero 保选将期预览。
 */
export function resolveToolbarHeroId(args: {
  players: { id: string; heroId: string }[];
  myPlayerId: string | null;
  selectedHero: string;
}): string {
  return args.players.find((p) => p.id === args.myPlayerId)?.heroId ?? args.selectedHero;
}
