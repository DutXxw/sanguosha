/**
 * 体验优化⑨:玩家排布环形化(operator 2026-09-05 02:23 诉求)。
 * 「参考原版三国杀,玩家坐一圈;1v1/KOF 双人局上下对面坐」。
 *
 * 布局语义(与 seatLayout.test.ts 契约一致):
 * - self 恒锚定底部中央(原版操作位);对手按官方逆时针行动顺序铺环形槽位,下家在右手侧起;
 * - 引擎 players 数组即座位/行动顺序,旋转对齐 self 后依序占槽=行动顺序保留;
 * - 2P:self 底 + 对手 topcenter = 上下对面(operator 点名的 1v1/KOF 场景);
 * - 回落面:myPlayerId 缺失/不在局内、1 人局、>8 人局 → 空数组,GameBoard 维持旧平铺网格
 *   (显式回落优于猜布局;身份系最大 8 人,槽位表按 2-8 人闭式定义)。
 *
 * 展示面分工:本模块只产出槽位名;槽位名同时是 game.css `.sg-board__ring`
 * grid-template-areas 的命名区域(接线契约 RING_SLOT_AREAS 钉死防 CSS 漂移)。
 */

export type RingSlot =
  | 'topcenter'
  | 'topright'
  | 'topleft'
  | 'midright'
  | 'midleft'
  | 'bottomright'
  | 'bottomleft'
  | 'self';

export interface SeatSlotAssignment {
  playerId: string;
  slot: RingSlot;
}

/** 环形支持的全集槽位名(CSS 命名区域接线契约) */
export const RING_SLOT_AREAS: RingSlot[] = [
  'topcenter',
  'topright',
  'topleft',
  'midright',
  'midleft',
  'bottomright',
  'bottomleft',
  'self',
];

/**
 * 对手槽位表:按玩家人数给出逆时针(官方行动顺序)槽位序列,不含 self。
 * 几何形态:2P 上下对面 / 3P 三足鼎立 / 4P 十字 / 5P 五角 / 6P 六边 /
 * 7P 右倾近环 / 8P 满环(底侧两翼启用)。
 */
const RING_SLOTS: Record<number, RingSlot[]> = {
  2: ['topcenter'],
  3: ['topright', 'topleft'],
  4: ['midright', 'topcenter', 'midleft'],
  5: ['midright', 'topright', 'topleft', 'midleft'],
  6: ['midright', 'topright', 'topcenter', 'topleft', 'midleft'],
  7: ['midright', 'topright', 'topcenter', 'topleft', 'midleft', 'bottomleft'],
  8: ['bottomright', 'midright', 'topright', 'topcenter', 'topleft', 'midleft', 'bottomleft'],
};

const RING_MIN_PLAYERS = 2;
const RING_MAX_PLAYERS = 8;

/**
 * 解析环形座位分配。
 * @param players 引擎座位序(即行动顺序)玩家列表
 * @param myPlayerId 本人玩家 id(null/undefined=观战或未定位)
 * @returns 座位分配(首项恒 self);返回空数组=不适用环形,调用方回落旧平铺网格
 */
export const resolveSeatSlots = (
  players: ReadonlyArray<{ id: string }>,
  myPlayerId: string | null | undefined,
): SeatSlotAssignment[] => {
  if (!myPlayerId) return [];
  const selfIndex = players.findIndex((p) => p.id === myPlayerId);
  if (selfIndex < 0) return [];
  if (players.length < RING_MIN_PLAYERS || players.length > RING_MAX_PLAYERS) return [];
  const opponentSlots = RING_SLOTS[players.length];
  // 旋转对齐:self 转到首位,后续依原数组序(=行动顺序)占逆时针槽位
  const rotated = [...players.slice(selfIndex), ...players.slice(0, selfIndex)];
  return rotated.map((player, i) => ({
    playerId: player.id,
    slot: i === 0 ? 'self' : opponentSlots[i - 1],
  }));
};
