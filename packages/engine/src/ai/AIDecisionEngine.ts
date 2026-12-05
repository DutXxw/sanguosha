import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { CardEffectResolver } from '../effects/CardEffectResolver.js';
import { getHeroById } from '../heroes/standardHeroes.js';
import { findSkillOwner, checkActorAxisGate, ONCE_PER_TURN_KEY } from '../skills/SkillResolver.js';
import { isYijueHandLocked } from '../skills/yijue.js';
import { isEnemyOf, isSpyClearingPhase } from './relation.js';

export interface AIAction {
  type: 'playCard' | 'endPhase' | 'discard' | 'useSkill';
  cardId?: string;
  targetIds?: string[];
  discardCardIds?: string[];
  skillId?: string;
  /** useSkill cost 弃牌(乙·缔盟起:AI action 必须携带 handler 要求的 cost 牌,
   *  否则被引擎 handler 权威拒绝——离间曾因缺此字段成"死分支") */
  cardIds?: string[];
}

/**
 * F004 AI 武器价值表:同槽位替换决策的启发式排序(简单可测非最优)。
 * 排序依据 = 引擎已实现效果面的实战价值:
 * - 诸葛连弩 9:无限杀——先装弩解锁后续多杀连发,时序即战力(替换收益最高)
 * - 青釭剑 8:无视防具,克制八卦阵
 * - 贯石斧 7:被闪后可弃两牌强中
 * - 青龙偃月刀 6 / 方天画戟 6:闪后追杀 / 多目标(方天需空手触发,窗口窄同档)
 * - 丈八蛇矛 5 / 雌雄双股剑 5:烧手牌换杀 / 条件性交换
 * - 麒麟弓 4:命中才拆马,条件触发最弱
 * 完整性护栏测试钉死:牌堆唯一武器牌名 ⊆ 本表,新武器漏定义即红。
 */
export const AI_WEAPON_VALUES: Record<string, number> = {
  '诸葛连弩': 9,
  '青釭剑': 8,
  '贯石斧': 7,
  '青龙偃月刀': 6,
  '方天画戟': 6,
  '丈八蛇矛': 5,
  '雌雄双股剑': 5,
  '麒麟弓': 4,
};

/**
 * F004 AI 防具价值表(装备批非阻塞观察②消化):防具从常量升级为显式表,与武器
 * 价值表同款单源+护栏。牌堆防具普查:唯一名 = 八卦阵(仁王盾属 EX 未入堆)——
 * 「第二张防具同价不换」的可达面只有同名重复(同名换装 = -1 手牌零属性变化,
 * 价值门同价拒绝是正确语义非缺陷),异名防具差异化建模暂无决策面,不为不存在的
 * 对比先造值。护栏保证未来 EX/军争防具(仁王盾/藤甲/白银狮子)入堆时必须显式
 * 定义价值(漏定义即红),表外保守兜底与武器同款。
 */
export const AI_ARMOR_VALUES: Record<string, number> = {
  '八卦阵': 6,
  // F010 批3:藤甲防护面强于八卦阵(普杀免疫+南蛮万箭免疫,仅属性杀/火伤+1 弱点)
  // ——军争环境火伤源增多(火攻/火杀)后 +1 轴有代价,取 7 略高于八卦阵。
  '藤甲': 7,
};

/** 装备价值:武器/防具查表(表外新装备保守给最低档,护栏测试会先拦),马为常量分支 */
export function equipValue(card: Pick<Card, 'type' | 'subType' | 'name'>): number {
  if (card.type !== 'equip') return 0;
  if (card.subType === 'weapon') return AI_WEAPON_VALUES[card.name] ?? 4;
  if (card.subType === 'armor') return AI_ARMOR_VALUES[card.name] ?? 4;
  return 5; // 坐骑:攻防马同槽内无可比替代品,中性值
}


export class AIDecisionEngine {
  private game: Game;
  private cardEffectResolver: CardEffectResolver;

  constructor(game: Game) {
    this.game = game;
    this.cardEffectResolver = game.getCardEffectResolver();
  }

  decideSkillUsage(player: Player): AIAction {
    const hero = getHeroById(player.heroId) ?? this.game.getHeroRegistry()?.getHero(player.heroId);
    if (!hero) return { type: 'endPhase' };

    const zhihengUsed = this.game.getExtraState(`zhihengUsed_${player.id}`) as boolean;
    const qingnangUsed = this.game.getExtraState(`qingnangUsed_${player.id}`) as boolean;

    for (const skill of hero.skills) {
      if (skill.type !== 'active' && skill.type !== 'limited') continue;
      // F027:驱虎——无 cost 技(拼点牌在效果面 Game.pindian 串行窗权威选出),
      // 下方 cost 门会跳过——显式分支:有手牌(拼点前提)+存在体力>自己且有手牌
      // 的存活角色才发动(AC-5「无手牌不发动」+目标门遵守;目标 v1 取座位序第一)
      if (skill.id === 'quihu') {
        if (player.hand.length === 0) continue;
        const quihuTargets = this.game
          .getAlivePlayers()
          .filter((p) => p.id !== player.id && p.hp > player.hp && p.hand.length > 0);
        if (quihuTargets.length === 0) continue;
        return { type: 'useSkill', skillId: 'quihu', targetIds: [quihuTargets[0].id] };
      }
      // F052 义绝(OQ6 AI v1 简单保守):敌方有手牌才发动,弃最低值手牌,不指队友
      // ——双分支对敌向均不亏(红=获牌/黑=压制),无合适目标不发动(主动技零存在感
      // 反面,reviewer 000347 裁定 vs F051 OQ2 触发技不发动先例分叉);限一次态已
      // 占用则跳过(ONCE_PER_TURN_KEY 同源读取,防 useSkill 拒面 20 轮无效提案)。
      if (skill.id === 'yijue') {
        const onceSet = (this.game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
        if (onceSet.has(`${player.id}:${skill.id}`)) continue;
        const aliveOthers = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
        const enemy = aliveOthers.find((p) => p.hand.length > 0 && isEnemyOf(player, p, aliveOthers));
        if (!enemy) continue;
        const payment = this.cheapestHandCards(player, 1);
        if (payment.length !== 1) continue;
        return { type: 'useSkill', skillId: skill.id, targetIds: [enemy.id], cardIds: payment };
      }
      // F053 国色界版(AI v1 简单保守,义绝同款纪律):♦手牌资格+onceSet 防重复
      // 提案;敌向转化优先(敌判定区无乐=转化可用,权重复用乐不思蜀控场语义),
      // 全敌有乐转盟友净化(双弃分支,救场优先——官方同名守卫使对乐目标转化必拒,
      // 净化是唯一有用动作);无♦/无合适目标不提案(主动技零存在感反面,yijue 同判)。
      if (skill.id === 'jieguose') {
        const onceSet = (this.game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
        if (onceSet.has(`${player.id}:${skill.id}`)) continue;
        // F053 修单 nit-1(review 000102 P9b/c 实锤:原取手牌序首张♦,反序手牌跟随
        // 翻转):♦中取 discardValue 最低(cheapestHandCards 付款同款语义)——满血按
        // cardValue、低血(hp≤2)按 discardValue。「低血保闪」是 ♦ 内相对择优(有更
        // 便宜的 ♦ 时不拿闪),非绝对门:仅剩一张 ♦闪 照拿(yijue cheapestHandCards
        // 同形,000112 nit-1 措辞勘正)。lowHp 轴判别钉=AIe-b(nit4d 卫生小批)。
        const lowHp = player.hp <= 2;
        const diamond = player.hand
          .filter((c) => c.suit === 'diamond')
          .sort((a, b) => this.discardValue(a, lowHp) - this.discardValue(b, lowHp))[0];
        if (!diamond) continue;
        const aliveOthers = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
        const hasLe = (p: Player) => p.judgeCards.some((c) => c.name === '乐不思蜀');
        const enemy = aliveOthers.find((p) => isEnemyOf(player, p, aliveOthers) && !hasLe(p));
        if (enemy) return { type: 'useSkill', skillId: skill.id, targetIds: [enemy.id], cardIds: [diamond.id] };
        const ally = aliveOthers.find((p) => !isEnemyOf(player, p, aliveOthers) && hasLe(p));
        if (ally) return { type: 'useSkill', skillId: skill.id, targetIds: [ally.id], cardIds: [diamond.id] };
        continue;
      }
      if (!skill.cost || skill.cost.length === 0) continue;

      if (skill.id === 'zhiheng' && zhihengUsed) continue;
      if (skill.id === 'qingnang' && qingnangUsed) continue;

      if (skill.id === 'qingnang') {
        const injuredAlly = this.findInjuredAlly(player);
        if (!injuredAlly) continue;
      }

      // F004: 制衡"手牌≤2 不发动"旧守卫已删——junk 门禁接管裁判
      // (1 换 1 低值换高期望也是 +EV,闪电换任意牌即正收益)

      const canUse = this.canUseSkill(player, skill);
      if (canUse) {
        // 甲·离间/乙·缔盟:handler 要求 cost 牌——AI 必须随 action 携带,否则引擎
        // 权威拒绝成死分支。付不起(离间无手牌/缔盟 hand<X)则跳过该技能。
        if (skill.id === 'zhiheng') {
          // F004 制衡活性:action 必须携带废牌 cardIds——缺载荷时引擎回落自动 slice
          // (max 缺省塌缩为 min=1),恒弃 1 张任意序手牌,"弃置任意数量"战术面塌缩。
          const junk = this.findZhihengJunk(player);
          if (junk.length === 0) continue;
          return { type: 'useSkill', skillId: skill.id, cardIds: junk };
        }
        if (skill.id === 'lijian') {
          const targets = this.findSkillTargets(player, skill);
          const payment = this.cheapestHandCards(player, 1);
          if (targets.length === 2 && payment.length === 1) {
            return { type: 'useSkill', skillId: skill.id, targetIds: targets, cardIds: payment };
          }
          continue;
        }
        if (skill.id === 'dimeng') {
          const plan = this.planDimeng(player);
          if (plan) {
            return { type: 'useSkill', skillId: skill.id, ...plan };
          }
          continue;
        }
        const targets = this.findSkillTargets(player, skill);
        return { type: 'useSkill', skillId: skill.id, targetIds: targets };
      }
    }

    return { type: 'endPhase' };
  }

  private findInjuredAlly(player: Player): Player | undefined {
    return this.game.getAlivePlayers().find((p) => {
      if (p.id === player.id) return player.hp < player.maxHp;
      return this.areAllies(player, p) && p.hp < p.maxHp;
    });
  }

  private areAllies(p1: Player, p2: Player): boolean {
    if (p1.identity === 'lord' || p1.identity === 'loyalist') {
      return p2.identity === 'lord' || p2.identity === 'loyalist';
    }
    if (p1.identity === 'rebel') {
      return p2.identity === 'rebel';
    }
    return false;
  }

  private canUseSkill(player: Player, skill: import('@sanguosha/shared').SkillDefinition): boolean {
    if (!skill.cost || skill.cost.length === 0) return false;
    for (const cost of skill.cost) {
      if (cost.type === 'giveCards') {
        if (player.hand.length < (cost.min as number ?? 1)) return false;
        const allies = this.findAllies(player);
        if (allies.length === 0) return false;
      }
      if (cost.type === 'discardCards' || cost.type === 'discard') {
        const min = cost.min as number ?? (cost.count as number ?? 1);
        if (player.hand.length < min) return false;
      }
      if (cost.type === 'playCard') {
        const filter = cost.filter as Record<string, unknown> | undefined;
        const hasCard = player.hand.some((c) => {
          if (filter?.color === 'red') return c.suit === 'heart' || c.suit === 'diamond';
          if (filter?.color === 'black') return c.suit === 'spade' || c.suit === 'club';
          return true;
        });
        if (!hasCard) return false;
      }
      if (cost.type === 'chooseTarget') {
        const count = (cost.count as number) || 1;
        const filter = cost.filter as Record<string, unknown> | undefined;
        let candidates = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
        if (filter?.gender) {
          candidates = candidates.filter((p) => p.gender === filter.gender);
        }
        if (candidates.length < count) return false;
      }
    }
    return true;
  }

  private findAllies(player: Player): Player[] {
    return this.game.getAlivePlayers().filter((p) => {
      if (p.id === player.id) return false;
      return this.areAllies(player, p);
    });
  }

  private findSkillTargets(player: Player, skill: import('@sanguosha/shared').SkillDefinition): string[] {
    if (skill.id === 'rende') {
      const allies = this.findAllies(player);
      return allies.length > 0 ? [allies[0].id] : [];
    }

    if (skill.id === 'qingnang') {
      const injured = this.game.getAlivePlayers().find((p) => {
        if (p.isDead) return false;
        if (p.id === player.id) return player.hp < player.maxHp;
        return this.areAllies(player, p) && p.hp < p.maxHp;
      });
      return injured ? [injured.id] : [];
    }

    if (skill.id === 'lijian') {
      const males = this.game.getAlivePlayers().filter((p) =>
        p.id !== player.id && !p.isDead && p.gender === 'male'
      );
      if (males.length < 2) return [];
      return [males[0].id, males[1].id];
    }

    if (skill.id === 'fanjian') {
      // 官方「若你有手牌」前提:无牌可给不发动(引擎轴2 权威同判,AI 层提前
      // 免一次注定被拒的窗流程)
      if (player.hand.length === 0) return [];
      const others = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
      const target = this.findWeakestEnemy(player, others) ?? others[0];
      return target ? [target.id] : [];
    }

    if (skill.id === 'dimeng') {
      // 乙·缔盟:目标+付款联合规划在 planDimeng(decideSkillUsage 专用分支),
      // 此处不再返回裸目标对(缺付款牌会被引擎 handler 拒绝)
      return [];
    }

    return [];
  }

  /**
   * 乙·缔盟 AI 联合规划:选目标对 + 凑付款牌,一体产出合法 action 载荷。
   * 启发式(保持简单可测,非最优):
   * - 恰一名队友的对:score = 敌方手牌数 − 队友手牌数(队友净得越多越好)
   * - 双敌/双友对:score = −手牌差(倾向不动,避免资敌/资友的随机再分配)
   * - score ≤ 0 不发动;付款用手牌按 discardValue 最低优先,hand 不足 X 则放弃
   *   (不动装备区——AI 弃装备通常亏损,保守策略留档 v2 迭代)
   */
  private planDimeng(player: Player): { targetIds: string[]; cardIds: string[] } | null {
    const others = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
    if (others.length < 2) return null;

    let best: { a: Player; b: Player; score: number } | null = null;
    for (let i = 0; i < others.length; i++) {
      for (let j = i + 1; j < others.length; j++) {
        const a = others[i]!;
        const b = others[j]!;
        const aAlly = this.areAllies(player, a);
        const bAlly = this.areAllies(player, b);
        let score: number;
        if (aAlly && !bAlly) score = b.hand.length - a.hand.length;
        else if (bAlly && !aAlly) score = a.hand.length - b.hand.length;
        else score = -Math.abs(a.hand.length - b.hand.length);
        if (!best || score > best.score) best = { a, b, score };
      }
    }
    if (!best || best.score <= 0) return null;

    const x = Math.abs(best.a.hand.length - best.b.hand.length);
    const payment = this.cheapestHandCards(player, x);
    if (payment.length < x) return null; // 付不起(不足支付不能发动)
    return { targetIds: [best.a.id, best.b.id], cardIds: payment };
  }

  /** 付款/弃置选牌:discardValue 最低优先(低血量语义同弃牌阶段,保杀/闪/桃) */
  private cheapestHandCards(player: Player, n: number): string[] {
    if (player.hand.length < n) return [];
    const lowHp = player.hp <= 2;
    return [...player.hand]
      .sort((a, b) => this.discardValue(a, lowHp) - this.discardValue(b, lowHp))
      .slice(0, n)
      .map((c) => c.id);
  }

  /**
   * F004 制衡废牌判定:cardValue ≤ 4 = 换牌 +EV 的低值牌(闪电1/桃园3/决斗4/借刀4/五谷4)。
   * 杀(10)/闪(8)/桃(9)/无懈(6)天然保留;全高价值手牌制衡是 -EV(弃 v 摸牌堆期望 v̄≈5.5)。
   * 装备区 cost 虽放行,AI 不弃装备(缔盟付款同款保守取舍:弃装备通常亏损,留档 v2 迭代)。
   */
  private findZhihengJunk(player: Player): string[] {
    return player.hand.filter((c) => this.cardValue(c) <= 4).map((c) => c.id);
  }

  /**
   * F043 批3:黄天交牌人策略(spec OQ-C「AI 交牌人策略另批」兑现,public 供测试
   * =decideIronChainTargets 先例)。decideSkillUsage 是 owner-centric(只遍历自己
   * hero 的 skills),黄天=张角主公技在交牌人侧零候选——本方法是交牌人侧独立轴。
   *
   * 资格轴单源=engine checkActorAxisGate 原样复用(mode_gate/phase_gate/no_owner/
   * self_submit 全在内,零镜像漂移)+faction 预过滤(官方「群势力」轴在 canTrigger
   * 的 matchFilter 层不在 gate,AI 不预过滤=每轮 do-loop 20 次空转)+once 态预检
   * (ONCE_PER_TURN_KEY,zhihengUsed 同构——once 拒绝不烧额度,不预检同 do-loop)。
   *
   * 策略轴(简单可测非最优,F004 家风):
   * ①身份意愿:反贼不资敌(张角主公=反贼的胜利障碍,交闪=资敌);忠臣给;内奸给
   *   (filterEnemies「先帮主公清场」既有策略同构)
   * ②选牌:闪电优先(cardValue=1 近乎死牌,shouldPlayLightning 赌雷门严苛且挂上
   *   后每回合自吃雷判,交出=卸雷+资主);闪需冗余(hand≥2 闪)且 hp>2
   *   (discardValue lowHp 保防御同构,残血不拆自保)
   */
  decideHuangtianGive(player: Player): AIAction | null {
    const resolver = this.game.getSkillResolver();
    const def = resolver.getSkill('huangtian');
    if (!def) return null;
    const owner = findSkillOwner(this.game, 'huangtian');
    if (checkActorAxisGate(this.game, def, player.id, owner)) return null;
    if (player.faction !== 'qun') return null;
    const onceSet =
      (this.game.getExtraState(ONCE_PER_TURN_KEY) as Set<string> | undefined) ?? new Set<string>();
    if (onceSet.has(`${player.id}:huangtian`)) return null;
    // 策略轴①:身份意愿(反贼不资敌)
    if (player.identity === 'rebel') return null;
    // 策略轴②:选牌——闪电优先卸雷
    const shandian = player.hand.find((c) => c.name === '闪电');
    if (shandian) {
      return { type: 'useSkill', skillId: 'huangtian', cardIds: [shandian.id] };
    }
    // 冗余闪才给(≥2 且 hp>2):单闪是自保底仓,残血不拆防御
    if (player.hp > 2) {
      const spareShan = player.hand.find((c) => c.name === '闪');
      if (spareShan && player.hand.filter((c) => c.name === '闪').length >= 2) {
        return { type: 'useSkill', skillId: 'huangtian', cardIds: [spareShan.id] };
      }
    }
    return null;
  }

  /**
   * F046 批3(OQ-C 主动提案):无杀招牌场景——AI 刘备出牌提案激将。黄天
   * decideHuangtianGive 同款独立方法(decideSkillUsage 的 `type!=='active'&&!=='limited'`
   * 门挡 zhu 技,不走该门);插点=出牌循环后(有杀先杀,G3 钉)、decideSkillUsage 前。
   * 条件(简单可测非最优):持 jijiang(zhu+manual+factionPlay)+手无杀+同阵营活体
   * 候选在场(扇出有界前置 OQ-D 同款)+虚拟杀目标合法(findBestTargets 评分复用+
   * canUseCard 终验:射程/限一次/自指)。护驾勘误④无 manual 天然排除(响应面
   * confirm 窗已覆盖其发动轴)。提案 action 经通道 factionPlay 分诊进
   * activateFactionPlayManual(批1 已落),扇出候选全拒=false 零状态变化(AC-4)。
   */
  private decideFactionPlayActivate(player: Player): AIAction | null {
    const hero = getHeroById(player.heroId) ?? this.game.getHeroRegistry()?.getHero(player.heroId);
    if (!hero) return null;
    const def = hero.skills.find((s) => s.interaction?.type === 'factionPlay' && s.manual === true);
    if (!def) return null;
    if (player.hand.some((c) => c.name === '杀')) return null; // 手有杀=出牌循环的事(G3)
    const effect = def.effect?.[0] as Record<string, unknown> | undefined;
    const faction = effect?.faction as string | undefined;
    if (!faction) return null;
    const hasCandidate = this.game.getAlivePlayers().some((p) => {
      if (p.id === player.id) return false;
      if (p.faction === faction) return true;
      const h = getHeroById(p.heroId) ?? this.game.getHeroRegistry()?.getHero(p.heroId);
      return h?.faction === faction;
    });
    if (!hasCandidate) return null;
    // 虚拟杀探针:目标评分复用 findBestTargets(射程内敌人 killValue 降序),
    // canUseCard 终验与引擎手动门同源(批1 activateFactionPlayManual 同款探针形状)
    const probe: Card = { id: `ai_faction_play_probe_${def.id}`, name: '杀', type: 'basic', suit: 'spade', number: 0 };
    const targets = this.findBestTargets(player, probe);
    if (targets.length === 0) return null;
    if (!this.cardEffectResolver.canUseCard(player, probe, targets)) return null;
    return { type: 'useSkill', skillId: def.id, targetIds: targets.map((t) => t.id) };
  }

  decidePlayPhase(player: Player): AIAction {
    const hand = player.hand;

    // 先检查是否有紧急技能（如青囊救自己/队友）
    if (player.hp <= 2 && player.hp < player.maxHp) {
      const skillAction = this.decideSkillUsage(player);
      if (skillAction.type === 'useSkill' && skillAction.skillId === 'qingnang') {
        return skillAction;
      }
    }

    // F004 制衡时序前移:出牌循环前先换牌——摸的新牌进入本轮循环立即可用
    // (旧序制衡垫底在 sorted 循环之后,换来的牌下回合才可用;时序即战力同装备批)。
    // 紧急青囊(保命)仍最高优先;引擎执行制衡后 zhihengUsed 置位,循环回来不重复。
    const zhihengEarly = this.decideSkillUsage(player);
    if (zhihengEarly.type === 'useSkill' && zhihengEarly.skillId === 'zhiheng') {
      return zhihengEarly;
    }

    // F043 批3:黄天交牌(卸雷/冗余闪资主)在出牌循环前——闪电交张角严格优于
    // 自己赌雷(shouldPlayLightning 门严苛且挂上后每回合自吃雷判;交出=卸雷+资主,
    // 非反贼时团队正收益);once 键占用/资格不符时本方法恒 null,出牌循环零扰动
    const huangtianGive = this.decideHuangtianGive(player);
    if (huangtianGive) {
      return huangtianGive;
    }

    // F052 义绝封手轴(AI 决策层收口):手牌源使用全拒(引擎 useCard 钩点①权威)
    // ——决策层同步跳过手牌出牌循环,防 useCard 拒面 20 轮无效迭代(F007 上限
    // 兜底前的体验面);技能提案不受扰(弃置/交牌类 cost 官方合法,引擎 cost 校验权威)。
    const handLocked = isYijueHandLocked(this.game, player.id);
    if (!handLocked) {
      const sorted = this.sortByPriority(hand, player);
      for (const card of sorted) {
        const action = this.tryPlayCard(player, card);
        if (action) return action;
      }
    }

    // F046 批3(OQ-C 主动提案):无杀招牌场景——出牌循环跑完(有杀已出/射程内
    // 无目标不出)后提案激将(黄天先例独立方法,decideFactionPlayActivate 注记)
    const jijiangAction = this.decideFactionPlayActivate(player);
    if (jijiangAction) {
      return jijiangAction;
    }

    const skillAction = this.decideSkillUsage(player);
    if (skillAction.type === 'useSkill') {
      return skillAction;
    }

    if (hand.length === 0) {
      return { type: 'endPhase' };
    }

    return { type: 'endPhase' };
  }

  decideDiscardPhase(player: Player): AIAction {
    const hand = player.hand;
    const discardCount = hand.length - player.hp;
    if (discardCount <= 0) {
      return { type: 'endPhase' };
    }

    // Low HP: keep dodge/peach for defense, discard offense first
    // High HP: keep offense cards, discard defense first
    const lowHp = player.hp <= 2;
    const sorted = [...hand].sort((a, b) => {
      const va = this.discardValue(a, lowHp);
      const vb = this.discardValue(b, lowHp);
      return va - vb;
    });
    const discardIds = sorted.slice(0, discardCount).map((c) => c.id);

    return { type: 'discard', discardCardIds: discardIds };
  }

  runTurn(playerId: string): AIAction {
    const player = this.game.getPlayer(playerId);
    if (!player || player.isDead) return { type: 'endPhase' };

    const playAction = this.decidePlayPhase(player);
    if (playAction.type === 'playCard' || playAction.type === 'useSkill') {
      return playAction;
    }

    return this.decideDiscardPhase(player);
  }

  private sortByPriority(hand: Card[], player: Player): Card[] {
    const priority: Record<string, number> = {
      '杀': 5,
      '闪': 4,
      '桃': 3,
      '酒': 6, // F010 批1:增益在杀前(6>5)——先酒后杀,杀吃到+1;tryPlayCard 另有"有杀+射程内有敌"门
      '无中生有': 8,
      '过河拆桥': 7,
      '顺手牵羊': 7,
      '决斗': 6,
      '借刀杀人': 6,
      '南蛮入侵': 8,
      '万箭齐发': 8,
      '桃园结义': 4,
      '五谷丰登': 5,
      '无懈可击': 2,
      '闪电': 1,
      '乐不思蜀': 6,
      '兵粮寸断': 6,
      '铁索连环': 3, // F010 批3:布局牌不抢窗口——为火攻/闪电创造传导面,无即时收益
    };

    return [...hand].sort((a, b) => {
      const pa = this.getEquipPriority(a, player);
      const pb = this.getEquipPriority(b, player);
      if (pa !== pb) return pb - pa;
      return (priority[b.name] ?? 0) - (priority[a.name] ?? 0);
    });
  }

  private getEquipPriority(card: Card, player: Player): number {
    if (card.type !== 'equip') return 0;
    const slot = this.getEquipSlot(card);
    if (!slot) return 9;
    const current = player.equipment[slot as keyof typeof player.equipment];
    if (!current) return 10;
    // F004: 同槽替换——新装备价值严格更高才值得出手(相等不换,防同价抖动循环);
    // 优先级 8 与顶级锦囊同档:替换有利的装备排在杀(5)之前(先弩后杀解锁连发),
    // 但不抢无中生有/南蛮/万箭等高价值锦囊的出牌窗口(secondary key 牌名表装备垫底)
    return equipValue(card) > equipValue(current) ? 8 : 0;
  }

  private getEquipSlot(card: Card): string | undefined {
    switch (card.subType) {
      case 'weapon': return 'weapon';
      case 'armor': return 'armor';
      case 'horse+': return 'horsePlus';
      case 'horse-': return 'horseMinus';
      default: return undefined;
    }
  }

  private tryPlayCard(player: Player, card: Card): AIAction | null {
    // F004 装备价值门(reviewer 处方,装备批非阻塞观察①消化):排序垫底 0 ≠ 不出——
    // 无可出牌时降级替换仍会白拆在装(麒麟弓拆连弩=净损失)。同槽在装价值 ≥ 新牌
    // 直接拒绝;空槽/严格升级照常放行(空槽优先/先弩后杀两既有测试钉死不回归)。
    if (card.type === 'equip') {
      const slot = this.getEquipSlot(card);
      const current = slot
        ? player.equipment[slot as keyof typeof player.equipment]
        : undefined;
      if (current && equipValue(card) <= equipValue(current)) return null;
    }
    // F004 闪电策略 v1(F006b 显式门禁的策略化):满足 shouldPlayLightning 三条件
    // 才赌雷,否则维持拒绝。空目标=官方免选自挂路径(canUseCard 已保证)。
    if (card.name === '闪电') {
      if (!this.shouldPlayLightning(player)) return null;
      return { type: 'playCard', cardId: card.id, targetIds: [] };
    }
    // F010 批1 AI 酒策略 v1:手里有杀且射程内有敌才增益——无后续杀/够不着目标
    // =白耗限一次机会+一张牌(-EV)。priority 表酒(6)在杀(5)前,增益后下一循环
    // 杀吃到 +1;增益目标轴=空(自用),canUseCard 的限一次门兜底。
    if (card.name === '酒') {
      if (!player.hand.some((c) => c.name === '杀')) return null;
      const enemiesInRange = this.game
        .getAlivePlayers()
        .filter((p) => p.id !== player.id)
        .some((e) => this.cardEffectResolver.isInRange(player, e));
      if (!enemiesInRange) return null;
    }
    const targets = this.findBestTargets(player, card);
    // F028 v1 裁定②:重铸轴放开 0 目标后,AI 空目标(敌全横置)会意外重铸——
    // 显式守卫延续 F010 批3 保守策略(AI 不重铸;闪电空目标门禁同构先例)。
    if (card.name === '铁索连环' && targets.length === 0) return null;
    if (!this.cardEffectResolver.canUseCard(player, card, targets)) {
      return null;
    }

    return {
      type: 'playCard',
      cardId: card.id,
      targetIds: targets.map((t) => t.id),
    };
  }

  /**
   * F004 闪电策略 v1:身份面+血量面门禁(简单可测非最优,概率细化留 v2)。
   * - 敌方存活 > 我方全体(自己+盟友):雷轮转最终炸给谁≈均匀,敌多则炸敌期望占优
   * - hp ≥ 3:判定 ♠2-9 直接吃 3 点雷伤,2 血挂雷=自炸濒死风险不可接受
   * - 判定区无闪电:官方"判定区不能有同名牌"语义的 AI 侧自防御
   *   (引擎 canUseCard 闪电分支暂无同名校验——F001 缺口记 BACKLOG 观察,不扩本批)
   * 优先级面:闪电 priority 1 垫底——先出完有用的牌,最后才赌(挂上后每回合自吃
   * 7.4% 雷判,不宜抢窗口)。
   */
  private shouldPlayLightning(player: Player): boolean {
    if (player.hp < 3) return false;
    if (player.judgeCards.some((c) => c.name === '闪电')) return false;
    const others = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
    const enemies = this.filterEnemies(player, others).length;
    const allies = others.length - enemies;
    return enemies > allies + 1;
  }

  /**
   * F010 批3:铁索 AI 目标决策(public 供测试)。v1 保守策略——只横置未横置的敌人、
   * 最多 2 个、最弱优先(killValue 同杀评分:(maxHp-hp)*2-hand)。横置是布局牌:
   * 为团队属性伤害(火攻/闪电)创造传导面;未横置过滤避免 AI 浪费铁索重置自己的敌人
   *(反而帮对方解除传导暴露)。
   */
  decideIronChainTargets(player: Player): Player[] {
    const enemies = this.filterEnemies(
      player,
      this.game.getAlivePlayers().filter((p) => p.id !== player.id),
    );
    return enemies
      .filter((e) => !e.isChained)
      .sort(
        (a, b) =>
          (b.maxHp - b.hp) * 2 - b.hand.length - ((a.maxHp - a.hp) * 2 - a.hand.length),
      )
      .slice(0, 2);
  }

  private findBestTargets(player: Player, card: Card): Player[] {
    const alive = this.game.getAlivePlayers().filter((p) => p.id !== player.id);

    switch (card.name) {
      case '杀': {
        // 评分逻辑：综合 HP（低=易击杀）和手牌数（少=难出闪）
        // killValue = (maxHp - hp) * 2 - hand.length
        const enemies = this.filterEnemies(player, alive);
        // F052 武圣②(申报④ 批1 定案=偏好认豁免):♦️杀距离豁免同构消费(引擎
        // hasDiamondSlashUnlimitedRange 单点同判)——豁免成立时偏好过滤不按射程
        // 收窄(超距♦️杀不再被偏好静默排除;canUseCard 权威面放行,AI 决策面同构;
        // 超距击杀频率形态变化 v1 接受,spec 风险面记档)
        const rangeExempt = this.cardEffectResolver.hasDiamondSlashUnlimitedRange(
          player,
          card.suit,
        );
        const inRange = rangeExempt
          ? enemies
          : enemies.filter((e) => this.cardEffectResolver.isInRange(player, e));
        const candidates = inRange.length > 0 ? inRange : enemies;
        candidates.sort((a, b) => {
          const scoreA = (a.maxHp - a.hp) * 2 - a.hand.length;
          const scoreB = (b.maxHp - b.hp) * 2 - b.hand.length;
          return scoreB - scoreA; // 降序，分高的先
        });

        const target = candidates[0];
        return target ? [target] : [];
      }
      case '过河拆桥':
      case '顺手牵羊': {
        // f4bacaf:顺手牵羊官方距离1轴(canUseCard 有校验)——AI 先按距离过滤再选
        // 最富,避免选距离外目标被拒浪费出牌(与兵粮寸断先过滤同构);过河拆桥
        // 无距离轴,不过滤。
        const pool =
          card.name === '顺手牵羊'
            ? alive.filter((e) => this.cardEffectResolver.getDistance(player, e) <= 1)
            : alive;
        const target = this.findRichestEnemy(player, pool);
        return target ? [target] : [];
      }
      case '决斗': {
        const target = this.findWeakestEnemy(player, alive);
        return target ? [target] : [];
      }
      case '借刀杀人': {
        // operator 6连:官方双目标协议——[持械者, 被杀者]。持械者=有武器的敌人(最弱优先);
        // 被杀者=持械者射程内,优先 AI 自己的敌人(借刀令其互杀),排除自己与持械者。
        const armedEnemies = this.filterEnemies(player, alive).filter((e) => e.equipment.weapon);
        for (const holder of armedEnemies) {
          const inRange = this.game
            .getAlivePlayers()
            .filter((cand) => cand.id !== holder.id && cand.id !== player.id && this.cardEffectResolver.isInRange(holder, cand));
          if (inRange.length === 0) continue;
          const enemyVictim = inRange.find((cand) => this.filterEnemies(player, [cand]).length > 0);
          return [holder, enemyVictim ?? inRange[0]];
        }
        return [];
      }
      case '乐不思蜀': {
        const target = this.findMostDangerousEnemy(player, alive);
        return target ? [target] : [];
      }
      case '兵粮寸断': {
        // 军争延时:官方距离1轴——先按距离过滤再选最危险敌人
        // (canUseCard 的距离轴兜底,先过滤避免 AI 对距离外目标浪费出牌尝试)
        const inRange = alive.filter((e) => this.cardEffectResolver.getDistance(player, e) <= 1);
        const target = this.findMostDangerousEnemy(player, inRange);
        return target ? [target] : [];
      }
      case '铁索连环':
        // F010 批3 v1 保守:只横敌人(最多 2 个,最弱优先)——横自己/队友无收益,
        // 重置轴(对已横置队友解除)v1 AI 不建模(官方合法,AI 策略面留 v2)。
        return this.decideIronChainTargets(player);
      case '闪电': {
        return [];
      }
      default:
        return [];
    }
  }

  private findWeakestEnemy(player: Player, others: Player[]): Player | undefined {
    // f4bacaf:距离偏好已删——本函数仅两个调用点(决斗/反间),官方语义均为
    // "对一名其他角色"无距离轴,canUseCard 亦无距离校验;旧 isInRange 偏好系
    // 从杀的射程过滤(杀 case 内联那份保留,杀有距离轴)复制而来的策略污染,
    // 导致射程外全局最弱目标被射程内次弱目标抢走。
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => a.hp - b.hp)[0];
  }

  private findRichestEnemy(player: Player, others: Player[]): Player | undefined {
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => b.hand.length - a.hand.length)[0];
  }

  private findMostDangerousEnemy(player: Player, others: Player[]): Player | undefined {
    const enemies = this.filterEnemies(player, others);
    return enemies.sort((a, b) => {
      const threatA = a.hand.length * 2 + a.hp;
      const threatB = b.hand.length * 2 + b.hp;
      return threatB - threatA;
    })[0];
  }

  private filterEnemies(player: Player, others: Player[]): Player[] {
    // F048:敌我判定单源委托 ai/relation.isEnemyOf(观星 v3 同源,防双轴镜像漂移);
    // 语义逐分支同构(清场期/终局期/主公已死),既有 AI 行为测试守卫零漂移。
    // F048 修单(P2,管家终审):spy 清场期恢复旧实现「反贼在前」数组序
    // ([...rebelsAlive, ...loyalistsAlive] 镜像)——集合语义单源在 isEnemyOf,
    // 顺序语义也是行为面:借刀 armedEnemies 迭代/铁索 slice(0,2)/findWeakest 等
    // sort 稳定 tie-break 消费点顺序敏感,座次序漂移=AC-3「零行为漂移」违例。
    const enemies = others.filter((o) => isEnemyOf(player, o, others));
    if (player.identity === 'spy' && isSpyClearingPhase(others)) {
      return [
        ...enemies.filter((e) => e.identity === 'rebel'),
        ...enemies.filter((e) => e.identity === 'loyalist'),
      ];
    }
    return enemies;
  }

  private cardValue(card: Card): number {
    const values: Record<string, number> = {
      '杀': 10,
      '闪': 8,
      '桃': 9,
      '酒': 6, // F010 批1:攻击增益牌,非制衡废牌(>4 门槛天然保留)
      '无中生有': 7,
      '过河拆桥': 5,
      '顺手牵羊': 6,
      '决斗': 4,
      '借刀杀人': 4,
      '南蛮入侵': 5,
      '万箭齐发': 5,
      '桃园结义': 3,
      '五谷丰登': 4,
      '无懈可击': 6,
      '闪电': 1,
      '乐不思蜀': 5,
      '铁索连环': 3, // F010 批3:低价值可制衡(无属性伤害联动时收益延迟)
    };
    if (card.type === 'equip') return 7;
    return values[card.name] ?? 2;
  }

  private discardValue(card: Card, lowHp: boolean): number {
    // Lower value = discarded first
    if (lowHp) {
      // Low HP: keep defense (dodge/peach), discard offense
      const defense: Record<string, number> = { '闪': 20, '桃': 25, '无懈可击': 15 };
      if (defense[card.name]) return defense[card.name];
      return this.cardValue(card);
    }
    // High HP: use normal card value
    return this.cardValue(card);
  }
}
