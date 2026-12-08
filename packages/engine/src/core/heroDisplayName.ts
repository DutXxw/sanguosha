import type { Game } from './Game.js';
import type { Player } from './types.js';
import { getHeroById } from '../heroes/standardHeroes.js';

/**
 * 000249 优化点:prompt 弹窗英雄名显示。
 *
 * 红因:prompt 模板插值 player.name(座位名,真人局为「玩家/AI1」形态),
 * 中央弹窗显示「AI1 对AI2使用了锦囊牌」缺乏英雄语境(operator 000249 原诉)。
 *
 * 契约:prompt 里的**玩家**名插值统一经本函数解析;**牌名/技能名**插值
 * (weapon.name / judgeCard.name / def.name 等)不是玩家,勿迁。
 * 解析沿用仓内既有 idiom(getHeroById → game.getHeroRegistry,见
 * SkillResolver.ts:54 等 25+ 同型站点),无匹配英雄回退座位名容错不抛错。
 *
 * F007 轮换制天然兼容:player.heroId 即当前出场武将(换将时 Game 权威推进),
 * 本函数无需感知 lineup。
 */
export function heroDisplayNameOf(player: Player, game?: Game): string {
  // getHeroRegistry 双重可选调用:heroRegistry 是 Game 可选字段(Game.ts:71),
  // 测试 stub / 精简运行时可能无此方法——不抛错,回退链兜底座位名。
  const hero = getHeroById(player.heroId) ?? game?.getHeroRegistry?.()?.getHero(player.heroId);
  return hero?.name ?? player.name;
}
