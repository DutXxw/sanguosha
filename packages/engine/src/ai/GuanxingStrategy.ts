import type { PromptCardView } from '@sanguosha/shared';

/**
 * F004 观星 AI v2:智能留顶策略(纯函数,引擎权威校验之外的 provider 侧决策)。
 *
 * 官方观星语义:观看牌堆顶 X 张,将任意张以任意顺序置于牌堆顶,其余以任意顺序
 * 置于牌堆底。顶组队首=最顶=观星完成后本回合判定牌(V2-L 官方序前置保障),
 * 判定吃不掉的顶组牌依次喂本回合摸牌。
 *
 * 策略(v2 范围):
 * 1. 判定保命优先——判定区每张延时锦囊(结算序)从被查看牌中找一张"安全牌"垫顶,
 *    乐不思蜀找红桃(判定红桃失效),闪电找非♠2-9(安全度:红桃>其他花色>♠2-9外点数)。
 * 2. 顶组剩余按价值降序(判定吃不掉的会喂自己摸牌):桃>无懈>装备>即时锦囊>杀/闪。
 * 3. 延时锦囊(乐不思蜀/闪电/兵粮寸断)沉底——自己摸到是负担(v2 不做"贴下家"的进攻性留顶)。
 *
 * 已知边界(注释留痕,不阻塞):顶组溢出牌会被下家吃到,v2 不做阵营判断
 * (identity 模式下"给下家留好牌"可能资敌);进攻性重排留 v3。
 */

/** 观星策略输入:viewed=被查看牌堆顶(最顶在前,与 prompt.cards 同序);judgeCards=观星者判定区(结算序,头部先判) */
export interface GuanxingStrategyInput {
  viewed: PromptCardView[];
  judgeCards: { name: string }[];
}

/** 观星重排输出:topIds 队首=最顶(先被判定吃);bottomIds 队首=底组先被摸 */
export interface GuanxingRearrange {
  topIds: string[];
  bottomIds: string[];
}

export function decideGuanxingRearrange(input: GuanxingStrategyInput): GuanxingRearrange {
  const { viewed, judgeCards } = input;
  const pool = [...viewed];
  const topIds: string[] = [];

  // 1. 判定保命(按判定区结算序):每张延时锦囊从池中找安全度最高的牌垫顶。
  //    判定牌可为任意牌——必要时牺牲本方延时锦囊(如闪电♥解乐不思蜀)是正期望交换。
  for (const judgeCard of judgeCards) {
    let bestIdx = -1;
    let bestSafety = 0;
    for (let i = 0; i < pool.length; i++) {
      const safety = judgeSafety(judgeCard.name, pool[i]);
      if (safety > bestSafety) {
        bestSafety = safety;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      topIds.push(pool[bestIdx].id);
      pool.splice(bestIdx, 1);
    }
  }

  // 2. 顶组剩余槽位:非延时牌按价值降序(判定吃不掉的顶牌依次喂本回合摸牌)
  const delayed = pool.filter((c) => c.subType === 'delay');
  const normal = pool.filter((c) => c.subType !== 'delay');
  normal.sort((a, b) => cardValue(b) - cardValue(a)); // sort 稳定,同值保持查看序
  topIds.push(...normal.map((c) => c.id));

  // 3. 底组:延时锦囊沉底(保持查看序,确定性输出)
  const bottomIds = delayed.map((c) => c.id);

  return { topIds, bottomIds };
}

/** 判定安全度:0=必不垫顶(该牌会让判定命中),越高越安全。未知延时锦囊不保命(返回 0) */
function judgeSafety(judgeName: string, card: PromptCardView): number {
  if (judgeName === '乐不思蜀') {
    return card.suit === 'heart' ? 1 : 0;
  }
  if (judgeName === '闪电') {
    if (card.suit === 'heart') return 3;
    if (card.suit !== 'spade') return 2;
    return card.number < 2 || card.number > 9 ? 1 : 0; // ♠2-9 命中区
  }
  return 0;
}

/** 顶组价值(喂自己摸牌):桃>无懈>装备>即时锦囊>杀/闪;延时锦囊不参与(沉底) */
function cardValue(card: PromptCardView): number {
  if (card.name === '桃') return 5;
  if (card.name === '无懈可击') return 4;
  if (card.type === 'equip') return 3;
  if (card.type === 'trick') return 2.5;
  return 2; // basic(杀/闪)
}
