import type { CardSuit, CardType } from '@sanguosha/shared';
import type { Card } from '../core/types.js';

interface CardTemplate {
  name: string;
  suit: CardSuit;
  number: number;
  type: CardType;
  subType?: string;
  range?: number;
}

const STANDARD_DECK: CardTemplate[] = [];

function add(name: string, suit: CardSuit, numbers: number[], type: CardType, subType?: string, range?: number): void {
  for (const n of numbers) {
    STANDARD_DECK.push({ name, suit, number: n, type, subType, range });
  }
}

// === 基本牌 (74,军争批1酒 +5 +批4属性杀 +14) ===
// 杀 (45): 普通31(黑桃8 + 草花12 + 红桃4 + 方块7) + 火杀5 + 雷杀9
add('杀', 'spade', [6, 7, 8, 8, 9, 9, 10, 10], 'basic');       // 8
add('杀', 'club', [2, 3, 4, 5, 6, 6, 7, 7, 8, 9, 10, 11], 'basic'); // 12
add('杀', 'heart', [10, 10, 11, 12], 'basic');                   // 4
add('杀', 'diamond', [5, 6, 7, 8, 9, 10, 13], 'basic');          // 7
// 火【杀】(军争篇 F010 批4):♥4 ♥7 ♥10 ♦4 ♦5 共 5 张(均红;2026-09-05 BWIKI API wikitext
// 原文定案 |花色=♥️4，7，10♦️4，5——批3 复核同通道;cv22299704/cv667905 原文交叉一致)
add('杀', 'heart', [4, 7, 10], 'basic', 'fire');                 // 3
add('杀', 'diamond', [4, 5], 'basic', 'fire');                   // 2
// 雷【杀】(军争篇 F010 批4):♠4-8 ♣5-8 共 9 张(均黑;同上原文定案
// |花色=♠️4，5，6，7，8♣️5，6，7，8)。军争独立副牌允许与标准版点数重复
add('杀', 'spade', [4, 5, 6, 7, 8], 'basic', 'thunder');         // 5
add('杀', 'club', [5, 6, 7, 8], 'basic', 'thunder');             // 4

// 闪 (16): 红桃3 + 方块12 + 草花1
add('闪', 'heart', [2, 2, 13], 'basic');                         // 3
add('闪', 'diamond', [2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'basic'); // 12
add('闪', 'club', [13], 'basic');                                 // 1

// 桃 (8)
add('桃', 'heart', [3, 4, 6, 7, 8, 9, 12], 'basic');          // 7
add('桃', 'diamond', [12], 'basic');                            // 1

// 酒 (5,军争篇 F010 批1):♠3 ♠9 ♣3 ♣9 ♦9 共 5 张(1红4黑;2026-09-05 四源原文复核——BWIKI API/cv667905/cv22299704/gltjk 规则集;立项摘要层口径 ♥3 有误已修正)
add('酒', 'spade', [3, 9], 'basic');                            // 2
add('酒', 'club', [3, 9], 'basic');                             // 2
add('酒', 'diamond', [9], 'basic');                             // 1

// === 锦囊牌 (39,军争批2火攻 +3 → 42) ===
// 即时锦囊
add('无中生有', 'heart', [7, 8, 9, 11], 'trick', 'immediate');  // 4
add('过河拆桥', 'spade', [3, 4, 12], 'trick', 'immediate');     // 3
add('过河拆桥', 'club', [12, 13], 'trick', 'immediate');        // 2
add('过河拆桥', 'heart', [12], 'trick', 'immediate');           // 1
add('顺手牵羊', 'spade', [3, 4, 11], 'trick', 'immediate');     // 3
add('顺手牵羊', 'diamond', [3, 4], 'trick', 'immediate');       // 2
add('决斗', 'spade', [1], 'trick', 'immediate');                // 1
add('决斗', 'club', [1], 'trick', 'immediate');                 // 1
add('决斗', 'diamond', [1], 'trick', 'immediate');              // 1
add('借刀杀人', 'club', [12], 'trick', 'immediate');            // 1
add('借刀杀人', 'diamond', [12], 'trick', 'immediate');         // 1
add('南蛮入侵', 'spade', [7, 13], 'trick', 'immediate');        // 2
add('南蛮入侵', 'club', [7], 'trick', 'immediate');             // 1
add('万箭齐发', 'heart', [1], 'trick', 'immediate');            // 1
add('桃园结义', 'heart', [1], 'trick', 'immediate');            // 1
add('无懈可击', 'spade', [11], 'trick', 'immediate');           // 1
add('无懈可击', 'club', [12, 13], 'trick', 'immediate');        // 2
add('无懈可击', 'diamond', [12], 'trick', 'immediate');         // 1
add('五谷丰登', 'heart', [3], 'trick', 'immediate');            // 1
add('五谷丰登', 'club', [3], 'trick', 'immediate');             // 1
// 火攻(军争篇 F010 批2):♥2 ♥3 ♦Q 共 3 张(均红;2026-09-05 四源原文复核,spec M2;立项摘要层口径 ♥2♥12♦12 有误已修正)
add('火攻', 'heart', [2, 3], 'trick', 'immediate');             // 2
add('火攻', 'diamond', [12], 'trick', 'immediate');             // 1
// 铁索连环(军争篇 F010 批3):♠J♠Q ♣10♣J♣Q♣K 共 6 张(均黑;四源原文定案 2026-09-05,spec M3)
add('铁索连环', 'spade', [11, 12], 'trick', 'immediate');       // 2
add('铁索连环', 'club', [10, 11, 12, 13], 'trick', 'immediate'); // 4

// 延时锦囊
add('闪电', 'spade', [1], 'trick', 'delay');                    // 1
add('闪电', 'heart', [12], 'trick', 'delay');                   // 1
add('乐不思蜀', 'spade', [6], 'trick', 'delay');                // 1
add('乐不思蜀', 'heart', [6], 'trick', 'delay');                // 1
add('乐不思蜀', 'club', [6], 'trick', 'delay');                 // 1
// 兵粮寸断(军争篇):♠10 + ♣4 + ♣5 共 3 张(2012珍藏版点数速查表口径;♣6 属乐不思蜀)
add('兵粮寸断', 'spade', [10], 'trick', 'delay');               // 1
add('兵粮寸断', 'club', [4, 5], 'trick', 'delay');              // 2

// === 装备牌 (19,军争批3藤甲+2 → 19) ===
// 武器 (9): 不含EX扩展(寒冰剑/仁王盾)
add('诸葛连弩', 'spade', [1], 'equip', 'weapon', 1);           // 1
add('诸葛连弩', 'club', [1], 'equip', 'weapon', 1);            // 1
add('青釭剑', 'spade', [6], 'equip', 'weapon', 2);             // 1
add('雌雄双股剑', 'spade', [2], 'equip', 'weapon', 2);         // 1
add('青龙偃月刀', 'spade', [5], 'equip', 'weapon', 3);         // 1
add('丈八蛇矛', 'spade', [12], 'equip', 'weapon', 3);          // 1
add('贯石斧', 'club', [5], 'equip', 'weapon', 3);              // 1
add('方天画戟', 'diamond', [12], 'equip', 'weapon', 4);        // 1
add('麒麟弓', 'heart', [5], 'equip', 'weapon', 5);             // 1

// 防具 (4,军争批3藤甲+2)
add('八卦阵', 'spade', [2], 'equip', 'armor');                  // 1
add('八卦阵', 'club', [2], 'equip', 'armor');                   // 1
// 藤甲(军争篇 F010 批3):♠2♣2 共 2 张(均黑;四源原文定案 2026-09-05——立项误作"♣2♦2 一黑一红"已修正,spec M4)
add('藤甲', 'spade', [2], 'equip', 'armor');                    // 1
add('藤甲', 'club', [2], 'equip', 'armor');                     // 1

// +1马 (3)
add('绝影', 'spade', [5], 'equip', 'horsePlus');                // 1
add('的卢', 'club', [5], 'equip', 'horsePlus');                 // 1
add('爪黄飞电', 'heart', [13], 'equip', 'horsePlus');           // 1

// -1马 (3)
add('赤兔', 'heart', [5], 'equip', 'horseMinus');               // 1
add('大宛', 'spade', [13], 'equip', 'horseMinus');              // 1
add('紫骍', 'diamond', [13], 'equip', 'horseMinus');            // 1

/**
 * F032 批3:牌名→牌库模板查询(首个命中=无属性版本——'杀' 首条无 subType=普通杀,
 * '过河拆桥' 首条 trick/immediate)。转化虚拟牌的 name/type/subType 按目标牌模板
 * (C5:元素不随素材转移——素材火杀的 fire subType 不得带到虚拟闪/虚拟过拆上),
 * suit/number/id 继承素材。authorizeTransform 单点消费。
 */
export function getCardTemplateByName(name: string): CardTemplate | undefined {
  return STANDARD_DECK.find((t) => t.name === name);
}

export function createStandardDeck(): Card[] {
  return STANDARD_DECK.map((template, index) => ({
    id: `card_${index.toString().padStart(3, '0')}`,
    name: template.name,
    suit: template.suit,
    number: template.number,
    type: template.type,
    subType: template.subType,
    range: template.range,
  }));
}

export function getDeckStats(): { total: number; basic: number; trick: number; equip: number } {
  const deck = createStandardDeck();
  return {
    total: deck.length,
    basic: deck.filter((c) => c.type === 'basic').length,
    trick: deck.filter((c) => c.type === 'trick').length,
    equip: deck.filter((c) => c.type === 'equip').length,
  };
}
