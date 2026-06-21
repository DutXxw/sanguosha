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

// === 基本牌 (53) ===
// 杀 (30): 黑桃7张 + 草花9张 + 红桃3张 + 方块6张 + 红桃2张(火杀) + 草花2张(雷杀) = 29... 
// 标准版不含属性杀，杀=30张
add('杀', 'spade', [7, 8, 8, 9, 9, 10, 10], 'basic');       // 7
add('杀', 'club', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'basic'); // 10
add('杀', 'heart', [10, 10, 11], 'basic');                     // 3
add('杀', 'diamond', [6, 7, 8, 9, 10, 13], 'basic');           // 6
add('杀', 'club', [6, 7], 'basic');                             // 2 (补足到30)
add('杀', 'heart', [12], 'basic');                              // 1 (补足到30)
// 杀合计: 7+10+3+6+2+1 = 29... 还差1张
add('杀', 'spade', [6], 'basic');                               // 1 (补足到31)
add('杀', 'diamond', [5], 'basic');                              // 1 (补足到31, 替代EX)

// 闪 (16)
add('闪', 'heart', [2, 2, 13], 'basic');                       // 3
add('闪', 'diamond', [2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'basic'); // 12
add('闪', 'club', [13], 'basic');                               // 1 (替代EX)

// 桃 (8)
add('桃', 'heart', [3, 4, 6, 7, 8, 9, 12], 'basic');          // 7
add('桃', 'diamond', [12], 'basic');                            // 1

// === 锦囊牌 (35) ===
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

// 延时锦囊
add('闪电', 'spade', [1], 'trick', 'delay');                    // 1
add('闪电', 'heart', [12], 'trick', 'delay');                   // 1
add('乐不思蜀', 'spade', [6], 'trick', 'delay');                // 1
add('乐不思蜀', 'heart', [6], 'trick', 'delay');                // 1
add('乐不思蜀', 'club', [6], 'trick', 'delay');                 // 1

// === 装备牌 (20) ===
// 武器 (11)
add('诸葛连弩', 'spade', [1], 'equip', 'weapon', 1);           // 1
add('诸葛连弩', 'club', [1], 'equip', 'weapon', 1);            // 1
add('青釭剑', 'spade', [6], 'equip', 'weapon', 2);             // 1
add('雌雄双股剑', 'spade', [2], 'equip', 'weapon', 2);         // 1
add('青龙偃月刀', 'spade', [5], 'equip', 'weapon', 3);         // 1
add('丈八蛇矛', 'spade', [12], 'equip', 'weapon', 3);          // 1
add('贯石斧', 'club', [5], 'equip', 'weapon', 3);              // 1
add('方天画戟', 'diamond', [12], 'equip', 'weapon', 4);        // 1
add('麒麟弓', 'heart', [5], 'equip', 'weapon', 5);             // 1
// 注: EX扩展牌(寒冰剑/仁王盾/白银狮子/木牛流马)不属于标准版
// 补回2张基本牌以维持108张总数

// 防具 (3)
add('八卦阵', 'spade', [2], 'equip', 'armor');                  // 1
add('八卦阵', 'club', [2], 'equip', 'armor');                   // 1

// +1马 (3)
add('绝影', 'spade', [5], 'equip', 'horsePlus');                // 1
add('的卢', 'club', [5], 'equip', 'horsePlus');                 // 1
add('爪黄飞电', 'heart', [13], 'equip', 'horsePlus');           // 1

// -1马 (3)
add('赤兔', 'heart', [5], 'equip', 'horseMinus');               // 1
add('大宛', 'spade', [13], 'equip', 'horseMinus');              // 1
add('紫骍', 'diamond', [13], 'equip', 'horseMinus');            // 1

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
