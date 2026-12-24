import { STANDARD_HEROES, getHeroById } from '@sanguosha/engine';

/**
 * F007 批2:1v1 三武将轮换制编队协议助手(单一真相源)。
 * spec §二:从 roster 有序选 3 名(官方二-3 固定顺序制,lineup 对对战方保密);
 * 官方二-4:出场武将与出场顺序均对对战方保密(投影面在 GameRoom/OfflineGameMode 下行通道)。
 */

export const ROTATION_LINEUP_SIZE = 3;

/** 编队选择池 = 标准武将 + 自定义武将(F003 同款并集) */
export function getLineupPool(customHeroIds: string[] = []): string[] {
  return [...STANDARD_HEROES.map((h) => h.id), ...customHeroIds];
}

/**
 * 有序编队校验:恰 3 名、互异、全在池内。合法返回编队副本,非法返回 null
 * (协议层不可信,服务端单点权威——与引擎 V2-A 原则同构)。
 */
export function validateLineup(lineup: unknown, pool: string[]): string[] | null {
  if (!Array.isArray(lineup) || lineup.length !== ROTATION_LINEUP_SIZE) return null;
  if (!lineup.every((id) => typeof id === 'string')) return null;
  if (new Set(lineup).size !== ROTATION_LINEUP_SIZE) return null;
  const poolSet = new Set(pool);
  if (!lineup.every((id) => poolSet.has(id))) return null;
  return [...lineup] as string[];
}

/**
 * 老客户端优雅降级:1v1 房内旧 selectHero 单选路径 → 服务端补齐 2 名随机异将合成
 * 编队(顺序=所选将首发)。批 4 client 选将窗上线后走 room:selectLineup 有序正路,
 * 本合成路径保留为向后兼容面(不可删除——旧 client 无编队 UI)。
 */
export function synthLineup(chosenHeroId: string, pool: string[]): string[] {
  const others = pool.filter((id) => id !== chosenHeroId);
  const shuffled = [...others].sort(() => Math.random() - 0.5);
  return [chosenHeroId, ...shuffled.slice(0, ROTATION_LINEUP_SIZE - 1)];
}

/** 首发将 faction(编队换将不换玩家 faction——1v1 无身份语义,review 批1观察②不动) */
export function lineupFaction(firstHeroId: string): 'shu' | 'wei' | 'wu' | 'qun' {
  return (getHeroById(firstHeroId)?.faction ?? 'qun') as 'shu' | 'wei' | 'wu' | 'qun';
}

/**
 * F007 批3:AI 编队价值表(spec §二批内定——"简单策略(价值表 top-3 或随机,批内定)",
 * 批 2 的"剩余池前 3 占位"升级为价值 top-3)。v1 启发式评分,非平衡测试结论:
 * 伤害转化/额外资源(杀数、换牌、额外摸)高分 > 生存反制(刚烈/反馈)中分 >
 * 依赖他人/依赖特定局势(离间需双男性目标、缔盟需队友、乐不思蜀赌判定)低分。
 * 完整性护栏:标准将漏定义即红(f007-1v1-lineup.test.ts,AI_WEAPON_VALUES 同范式)。
 */
export const AI_LINEUP_VALUES: Record<string, number> = {
  liubei: 4, // 仁德:1v1 送牌给对手,负资产
  caocao: 6, // 奸雄:受伤拿伤害牌,1v1 收益稳定
  sunquan: 7, // 制衡:手牌质量过滤,单挑强
  zhangjiao: 4, // 鬼道/雷击:3 血脆,雷击赌判定
  huatuo: 5, // 急救/青囊:续航但 3 血输出乏力
  guanyu: 6, // 武圣:杀转化,输出稳定
  zhangfei: 7, // 咆哮:无限杀,单挑压制
  zhaoyun: 6, // 龙胆:杀闪双向转化,攻守均衡
  jiezhaoyun: 6, // F051:龙胆同构(F032 双向零改动)+涯角回合外翻牌给角色(AI optionalConfirm 保守不发动 F034 同族);血量同标准 4,档位取同值
  zhugeliang: 6, // 观星控判定+空城,3 血但控制力强
  huangzhong: 5, // 烈弓:距离内强化,中规中矩
  simayi: 5, // 反馈/鬼才:反制型,3 血
  jiesimayi: 5, // F064:界反馈每点区选(反制增强)+界鬼才装备轴改判;jiefankui auto 激活沿标准反馈惯例,反制型 3 血档位取同值(jiezhaoyun 同值先例)
  xiahoudun: 7, // 刚烈:被动反伤,单挑强压制
  guojia: 5, // 遗计:受击补牌,3 血
  zhouyu: 6, // 英姿额外摸+反间,3 血高攻
  lusu: 3, // 好施/缔盟:团队技,1v1 无队友负资产
  ganning: 6, // 奇袭:黑牌当过拆,拆防输出
  lvbu: 8, // 无双:杀/决斗双倍应答,单挑天花板
  diaochan: 2, // 离间:需双男性目标,1v1 完全不可发动
  // F021 三将(1v1/KOF 编队价值)
  huanggai: 5, // 苦肉:自主掉血,1v1 纯自损无队友收益,中档
  sunshangxiang: 5, // 结姻:需受伤男性对手(满血即不可发动),3 血
  lvmeng: 7, // 克己:不用杀即不弃牌,手牌囤积防守流,单挑强
  // F026 批2(1v1/KOF 编队价值)
  pangtong: 6, // 涅槃:限定技免死一次+连环重铸补牌,3 血生存修正强,单挑中上
  // F027(1v1/KOF 编队价值)
  xunyu: 5, // 驱虎:拼点控场但赢面依赖手牌点数(3 血拼点风险),节命 v1 自动目标辅助,中上偏中
  // F036 批4b(1v1/KOF 编队价值)
  yanliangwenchou: 7, // 双雄:异色手牌持续当决斗(爆发压制+4 血不脆),判定赌色但收益持续,单挑强
  // F039 批5a(1v1/KOF 编队价值)
  caoren: 4, // 据守:AI 保守不发动(F034)v1=纯 4 血白板档;真人手翻面摸四是弃节奏换资源,中下
  // F039 批5b(1v1/KOF 编队价值)
  daqiao: 5, // 国色:乐不思蜀控对方出牌阶段(控场型,3 血脆);流离批5b-2 AI 保守不发动(F034),中档
  // F039 批5c(1v1/KOF 编队价值)
  caopi: 5, // 放逐:受击翻对手+摸牌=防守反制(AI 复合窗保守不发动 F034,真人手强度中上);行殇 KOF 收牌;3 血
  // F052 批1(1v1/KOF 编队价值)
  jieguanyu: 6, // 武圣:①红牌当杀同标准(6)+②♦️杀无距离(超距击杀形态 v1 接受,平衡实测前不升档——jiezhaoyun 同值先例)
  // F053(1v1/KOF 编队价值)
  jiedaqiao: 5, // 国色界版:限一次(转化乐控场/盟友净化双分支);流离同标准(AI 保守不发动 F034 同族);3 血脆,档位取同标准大乔
  // F054(1v1/KOF 编队价值)
  jieganning: 6, // 奇袭同标准甘宁(6);奋威=限定技群体锦囊反制(AI 保守不发动 F034 同族,仅真人强度);4 血,档位取同标准甘宁
  // F062/N-F062-2(1v1/KOF 编队价值)
  jiecaocao: 6, // 奸雄界版 AI 保守不发动(F034 同族,二选一窗无 AI 策略=仅真人强度);护驾同构 F046 复用与标准曹操同面;4 血,档位取同标准曹操
};

/** 自定义武将(F003)保守兜底档:用户定义强度不可静态枚举,不入护栏,按中性偏下参与排序 */
export const DEFAULT_AI_HERO_VALUE = 4;

/**
 * AI 编队挑选:从剩余池(排除双方不可用将)按价值降序取 3,价值同分按池序稳定
 * 排序(确定性可测)。出场序=价值降序(最强先上场——v1 简化,无保牌/后手策略)。
 * 池不足 3 按余量取(防御式,正常 18 将池不可达)。
 */
export function pickAILineup(pool: string[], exclude: string[]): string[] {
  const excluded = new Set(exclude);
  return pool
    .filter((id) => !excluded.has(id))
    .map((id, order) => ({ id, value: AI_LINEUP_VALUES[id] ?? DEFAULT_AI_HERO_VALUE, order }))
    .sort((a, b) => b.value - a.value || a.order - b.order)
    .slice(0, ROTATION_LINEUP_SIZE)
    .map((e) => e.id);
}
