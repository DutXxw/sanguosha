import type { PromptCardView } from '@sanguosha/shared';

/**
 * F004 观星 AI v2 + F048 v3:智能留顶策略(纯函数,引擎权威校验之外的 provider 侧决策)。
 *
 * 官方观星语义:观看牌堆顶 X 张,将任意张以任意顺序置于牌堆顶,其余以任意顺序
 * 置于牌堆底。顶组队首=最顶=观星完成后本回合判定牌(V2-L 官方序前置保障),
 * 判定吃不掉的顶组牌依次喂本回合摸牌。
 *
 * 消费序模型(F048):顶组队列依次被消耗——
 *   [own 判定逐张 | self 摸牌 2 张 | (回合内额外摸牌扰动) | next 判定逐张 | next 摸牌 2 张 | 未知第三方]
 *
 * 策略层(F048 v3 分区):
 * L1 own 判定保命——每张延时锦囊(结算序)从被查看牌中找"安全牌"垫顶
 *    (乐不思蜀找红桃,闪电非♠2-9,兵粮寸断找♣[F048 补轴,v2 未知名恒 0 缺口]);
 * L2 self 摸牌槽——价值降序(draws 张);
 * L3 next 判定喂牌(溢出存在才生效)——enemy 喂"命中牌"(乐不→非红桃/闪电→♠2-9/兵粮→非♣,
 *    满足约束中 cardValue 最低=浪费最小;无满足→回落最低值哨兵消耗其判定槽);
 *    ally 喂保命牌(judgeSafety 同构);全池约束搜索含延时锦囊(官方判定牌可为任意牌);
 * L4 next 摸牌槽——enemy 价值升序(最差先喂=拒绝面)/ ally 价值降序(v2 泛化);
 * L5 残余——enemy 全部沉底(不喂未知第三方,normal 降序+延时查看序,确定性)/
 *    ally 留顶降序(v2 行为泛化)。
 * v2 行为(无 next 轴或无溢出):判定保命→剩余价值降序全入顶→延时沉底,逐位不变。
 *
 * 已知边界(注释留痕,不阻塞):①回合内额外摸牌(无中生有/制衡/遗计等)扰动消费边界,
 * 喂牌定位是启发式非保证,质量底线=恒不劣于 v2;②下家被喂中兵粮后其摸牌 2→0 的
 * 二阶建模不做(OQ-3,差 2 张扰动);③skipDraw 精确建模仅 own 侧
 * (own 兵粮且被查看牌全无 ♣ 才降)。
 */

/** F048 v3:下家轴输入(缺省 undefined = v2 行为逐位不变) */
export interface GuanxingNextContext {
  /** 下家判定区(结算序,头部先判) */
  judgeCards: { name: string }[];
  /** 下家相对阵营(F048:1v1/kof 恒 enemy;identity 按 isEnemyOf 单源) */
  relation: 'enemy' | 'ally';
}

/** 观星策略输入:viewed=被查看牌堆顶(最顶在前,与 prompt.cards 同序);judgeCards=观星者判定区(结算序,头部先判) */
export interface GuanxingStrategyInput {
  viewed: PromptCardView[];
  judgeCards: { name: string }[];
  /** F048 v3:下家轴 */
  next?: GuanxingNextContext;
}

/** 观星重排输出:topIds 队首=最顶(先被判定吃);bottomIds 队首=底组先被摸 */
export interface GuanxingRearrange {
  topIds: string[];
  bottomIds: string[];
}

export function decideGuanxingRearrange(input: GuanxingStrategyInput): GuanxingRearrange {
  const { viewed, judgeCards, next } = input;
  const pool = [...viewed];
  const topIds: string[] = [];

  // L1 own 判定保命(按判定区结算序):每张延时锦囊从池中找安全度最高的牌垫顶。
  //    判定牌可为任意牌——必要时牺牲本方延时锦囊(如闪电♥解乐不思蜀)是正期望交换。
  //    F048 修单(P1,管家终审):未命中判定槽同样占位——判定结算必吃顶牌(Game 判定→
  //    摸牌序),不占位会让后续槽位整体前移(self 摸牌被判定吃、next 喂牌错位)。
  //    牺牲牌口径=池最高值(严格>保查看序稳定)=v2 盲降序判定吃首张同语义,未命中
  //    场景对 v2 逐位持平(恒不劣于 v2 底线);最低值口径需重算 next 喂牌暴露面且
  //    net 效果 input-dependent(见 spec §八修单段留痕)。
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
    } else {
      const sacr = pickHighestValue(pool);
      if (sacr) topIds.push(sacr.id);
    }
  }

  const ownJudges = judgeCards.length;
  const delayedAll = pool.filter((c) => c.subType === 'delay');
  const delayedIds = new Set(delayedAll.map((c) => c.id));
  const bottomIds: string[] = [];

  // F048 own skipDraw 精确建模(OQ-3):own 含兵粮且被查看牌全无 ♣ → 兵粮必中 → 摸牌 2→0。
  // 用 viewed 全集判定。已知边界(观察项,管家终审留痕):「viewedHasClub=true ⇒ 兵粮被解」
  // 在多延时技下不严谨——own 判定区闪电在兵粮前、无红桃、恰一张 ♣ 时,♣ 会被闪电槽 L1
  // 取走(非♠=安全),兵粮实际必中(摸牌 0)但本模型 draws=2 高估自摸 2 张,顶组多排 2 张
  // 给 next 轴。概率低(需同回合双延时+特定花色组合),下批跨判定技建模,不阻断。
  const hasOwnBingliang = judgeCards.some((c) => c.name === '兵粮寸断');
  const viewedHasClub = viewed.some((c) => c.suit === 'club');
  const draws = hasOwnBingliang && !viewedHasClub ? 0 : 2;

  // v2 尾段(无 next 轴或无溢出):剩余 normal 全部价值降序入顶,延时沉底——逐位零回归
  if (!next || viewed.length <= ownJudges + draws) {
    const normal = pool.filter((c) => c.subType !== 'delay');
    normal.sort((a, b) => cardValue(b) - cardValue(a)); // sort 稳定,同值保持查看序
    topIds.push(...normal.map((c) => c.id));
    bottomIds.push(...delayedAll.map((c) => c.id));
    return { topIds, bottomIds };
  }

  // ---- F048 v3:next 轴溢出区布局 ----
  const remainingNormal = pool.filter((c) => c.subType !== 'delay');
  remainingNormal.sort((a, b) => cardValue(b) - cardValue(a)); // desc 稳定

  // L2 self 摸牌槽(同时从 pool 移除——L3 全池约束搜索不得重复选中已入槽牌)
  const selfTake = remainingNormal.splice(0, draws);
  topIds.push(...selfTake.map((c) => c.id));
  for (const c of selfTake) removeFromArray(pool, c.id);

  // 溢出总槽位 = 顶组数 - own 判定消耗 - self 摸牌消耗
  let slotsLeft = viewed.length - ownJudges - draws;

  // L3 next 判定喂牌(全池约束搜索,含延时锦囊;喂中即从各工作数组移除)
  for (const nc of next.judgeCards) {
    if (slotsLeft <= 0) break;
    const fed = pickJudgeFeed(nc.name, next.relation, pool);
    if (fed) {
      topIds.push(fed.id);
      slotsLeft--;
      removeFromArray(remainingNormal, fed.id);
      if (delayedIds.has(fed.id)) {
        const di = delayedAll.findIndex((c) => c.id === fed.id);
        if (di !== -1) delayedAll.splice(di, 1);
      }
    }
  }

  // L4 next 摸牌槽(enemy 升序最差先/ally 降序)
  const nextDrawSlots = Math.min(2, slotsLeft);
  const ascSorted = [...remainingNormal].sort((a, b) => cardValue(a) - cardValue(b));
  const drawTake =
    next.relation === 'enemy'
      ? ascSorted.slice(0, nextDrawSlots)
      : remainingNormal.slice(0, nextDrawSlots);
  topIds.push(...drawTake.map((c) => c.id));
  slotsLeft -= drawTake.length;
  const takeIds = new Set(drawTake.map((c) => c.id));
  for (let i = remainingNormal.length - 1; i >= 0; i--) {
    if (takeIds.has(remainingNormal[i].id)) remainingNormal.splice(i, 1);
  }

  // L5 残余:enemy 全部沉底(normal 降序确定性 + 延时查看序,不喂未知第三方);
  //    ally 留顶降序(v2 泛化)+ 延时沉底(v2)
  if (next.relation === 'enemy') {
    bottomIds.push(...remainingNormal.map((c) => c.id));
    bottomIds.push(...delayedAll.map((c) => c.id));
  } else {
    topIds.push(...remainingNormal.map((c) => c.id));
    bottomIds.push(...delayedAll.map((c) => c.id));
  }

  return { topIds, bottomIds };
}

/** L3 喂牌选择:enemy=命中约束中 cardValue 最低(无满足→最低值哨兵);ally=安全度最高(无满足→最低值哨兵)。选中即从 pool splice 移除 */
function pickJudgeFeed(
  judgeName: string,
  relation: 'enemy' | 'ally',
  pool: PromptCardView[]
): PromptCardView | null {
  if (pool.length === 0) return null;
  if (relation === 'ally') {
    let bestIdx = -1;
    let bestSafety = 0;
    for (let i = 0; i < pool.length; i++) {
      const safety = judgeSafety(judgeName, pool[i]);
      if (safety > bestSafety) {
        bestSafety = safety;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) return pool.splice(bestIdx, 1)[0];
    return pickLowestValue(pool);
  }
  const hits = (c: PromptCardView): boolean => {
    if (judgeName === '乐不思蜀') return c.suit !== 'heart';
    if (judgeName === '闪电') return c.suit === 'spade' && c.number >= 2 && c.number <= 9;
    if (judgeName === '兵粮寸断') return c.suit !== 'club';
    return false; // 未知判定牌无进攻约束,走哨兵回落
  };
  let hitIdx = -1;
  let hitValue = Infinity;
  for (let i = 0; i < pool.length; i++) {
    if (!hits(pool[i])) continue;
    const v = cardValue(pool[i]);
    if (v < hitValue) {
      hitValue = v;
      hitIdx = i;
    }
  }
  if (hitIdx !== -1) return pool.splice(hitIdx, 1)[0];
  return pickLowestValue(pool);
}

/** 最低值哨兵(严格 < 保查看序稳定),选中即从 pool splice 移除;空池返回 null */
function pickLowestValue(pool: PromptCardView[]): PromptCardView | null {
  if (pool.length === 0) return null;
  let idx = 0;
  for (let i = 1; i < pool.length; i++) {
    if (cardValue(pool[i]) < cardValue(pool[idx])) idx = i;
  }
  return pool.splice(idx, 1)[0];
}

/** F048 修单(P1):最高值哨兵(严格 > 保查看序稳定),选中即从 pool splice 移除;空池返回 null。
 * L1 未命中判定槽占位用——口径=池最高值,与 v2 盲降序「判定吃首张」同语义(未命中场景对 v2 持平) */
function pickHighestValue(pool: PromptCardView[]): PromptCardView | null {
  if (pool.length === 0) return null;
  let idx = 0;
  for (let i = 1; i < pool.length; i++) {
    if (cardValue(pool[i]) > cardValue(pool[idx])) idx = i;
  }
  return pool.splice(idx, 1)[0];
}

function removeFromArray(arr: PromptCardView[], id: string): void {
  const i = arr.findIndex((c) => c.id === id);
  if (i !== -1) arr.splice(i, 1);
}

/** 判定安全度:0=必不垫顶(该牌会让判定命中),越高越安全。兵粮寸断=♣(F048 补轴);未知延时锦囊不保命(返回 0) */
function judgeSafety(judgeName: string, card: PromptCardView): number {
  if (judgeName === '乐不思蜀') {
    return card.suit === 'heart' ? 1 : 0;
  }
  if (judgeName === '闪电') {
    if (card.suit === 'heart') return 3;
    if (card.suit !== 'spade') return 2;
    return card.number < 2 || card.number > 9 ? 1 : 0; // ♠2-9 命中区
  }
  if (judgeName === '兵粮寸断') {
    return card.suit === 'club' ? 1 : 0;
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
