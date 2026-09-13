// F030:离线/在线双通道 PlayerState 投影单源化——App 两处内联白名单 map 曾漂移
// (skillSpec.gender 轴双漏:类型轴 gameStore 已声明,两处 map 都没透传,离间选男性
// 也误报「目标须为男性」,002419 operator 实测)。收敛单一出口+契约测试钉死
// (playerStateView.test.ts):新增 wire 轴必须在此补,双通道自动继承,防再漂移。
import type { Card } from './socketClient';
import type { PlayerState } from './gameStore';

/** wire 层 player 原始形状(离线 REST getHumanState / 在线 GameState 双源超集) */
export interface WirePlayer {
  id?: string;
  playerId?: string;
  name?: string;
  heroId?: string;
  faction?: string;
  hp?: number;
  maxHp?: number;
  hand?: Card[];
  equip?: Card[];
  judgeCards?: Card[];
  isChained?: boolean;
  /** F036 批4a:翻面状态(背面朝上)——PlayerSeat 背面标记消费;engine Player 全量 spread 已下发 */
  isTurnedOver?: boolean;
  isDead?: boolean;
  identity?: string;
  /** 官方性别轴(离间/刚烈族 skillSpec.gender 前置镜像消费;engine Player 全量 spread 已下发) */
  gender?: string;
  /** F032 批6:viewer 私有可出性集合(引擎权威面,server 时机门;仅当前行动者出牌阶段挂) */
  playableCardIds?: string[];
}

/** 单个 wire player → client PlayerState(白名单唯一真相源) */
export function toPlayerState(p: WirePlayer, currentPlayerId: string | undefined): PlayerState {
  const id = p.id || p.playerId || '';
  return {
    id,
    name: p.name as string,
    heroId: p.heroId as string,
    faction: p.faction as string,
    hp: p.hp as number,
    maxHp: p.maxHp as number,
    hand: (p.hand ?? []) as Card[],
    handCount: p.hand?.length ?? 0,
    equip: (p.equip ?? []) as Card[],
    judgeCards: (p.judgeCards ?? []) as Card[],
    isCurrentPlayer: id === currentPlayerId,
    isChained: p.isChained ?? false,
    isTurnedOver: p.isTurnedOver ?? false,
    isDead: p.isDead ?? false,
    identity: p.identity,
    gender: p.gender,
    playableCardIds: p.playableCardIds,
  };
}

/** players 数组批量投影(离线 poll / 在线 game:state 两通道共用) */
export function toPlayerStates(
  list: readonly WirePlayer[],
  currentPlayerId: string | undefined,
): PlayerState[] {
  return list.map((p) => toPlayerState(p, currentPlayerId));
}
