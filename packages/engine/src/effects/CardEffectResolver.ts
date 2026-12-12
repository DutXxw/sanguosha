import type { Card, Player, DamageInfo } from '../core/types.js';
import type { Game } from '../core/Game.js';
import { ResponseManager, AutoResponseProvider } from './ResponseManager.js';
import type { CardResponse } from './ResponseManager.js';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import type { GamePrompt, NullifyCtx } from '@sanguosha/shared';
import { getHeroById } from '../heroes/standardHeroes.js';
import { heroDisplayNameOf } from '../core/heroDisplayName.js';
import { hasYijueBonusPair, isSkillInvalidated } from '../skills/yijue.js';

export type ResponseType = 'dodge' | 'peach' | 'nullify' | 'none';

export interface UseCardContext {
  source: Player;
  card: Card;
  targets: Player[];
  responses: CardResponse[];
  /**
   * F054 奋威:逐目标子集无效化新轴——resolve 锦囊位 doFenweiWindow 写入(Game
   * 显式驱动窗返回),受影响 6 分支守卫消费(南蛮/万箭/桃园/五谷/借刀/铁索)。
   * 缺省 undefined=零奋威发动,存量分支零行为差(加性扩展,F049 nullifyCtx 同款纪律)。
   */
  fenweiSkippedIds?: string[];
}

/**
 * F054 B1(回审勘正,v1.1 定案):奋威「指定目标集」派生——按牌名派生锦囊指定的
 * 目标集合,奋威触发门与窗候选集的唯一权威来源。**不可读 ctx.targets**:四张 AOE
 * (南蛮/万箭/桃园/五谷)的 canUseCard 直接 return true(UseCardContext.targets 恒空,
 * F049 记档),分支循环遍历 getAlivePlayers()——读 targets 会让 AOE 奋威窗永不触发。
 * 派生规则(官方「当一张锦囊牌指定至少两个目标后」的「指定」语义,与
 * computeNullifyAffectedSet 的「真正受影响」语义**不是同一集合**——该处桃园=存活∩受伤,
 * 南蛮/万箭还排除藤甲;奋威看的是指定面,免疫面在分支结算端各自处理):
 * - 南蛮入侵/万箭齐发 → 存活−source(分支循环面);
 * - 桃园结义/五谷丰登 → 存活全员(含 source——自家桃园/五谷亦可自跳,官方无排除);
 * - 借刀杀人/铁索连环 → ctx.targets(显式点名双目标形态);
 * - 表外牌(单目标锦囊/延时锦囊/无懈/闪电)→ 空(奋威永不触发,AC-7 负钉地基)。
 * 触发门槛=派生集 ≥2(残局派生集仅 1 名不开窗,f054 B1② 钉)。
 */
export function deriveFenweiDesignatedTargets(
  cardName: string,
  sourceId: string,
  aliveIds: string[],
  ctxTargetIds: string[],
): string[] {
  switch (cardName) {
    case '南蛮入侵':
    case '万箭齐发':
      return aliveIds.filter((id) => id !== sourceId);
    case '桃园结义':
    case '五谷丰登':
      return [...aliveIds];
    case '借刀杀人':
    case '铁索连环':
      return [...ctxTargetIds];
    default:
      return [];
  }
}

export interface UseCardResult {
  resolved: boolean;
  damageDealt: DamageInfo[];
  cardsDrawn: number;
  cancelled: boolean;
}

/** F001 #5 重设计: 显式转化出牌选项——两牌当杀统一入口(丈八蛇矛) */
export interface UseAsOptions {
  asName?: string;
  extraMaterialIds?: string[];
  /**
   * operator 实测(2026-11-30)乐不思蜀命中修单:useCard 相位守卫(play 相位外拒绝)
   * 的显式豁免轴——仅限引擎内部窗链的官方例外使用,当前唯一合法面=据守
   * 「弃牌阶段弃装备牌改为使用之」(doJushouWindow,结束阶段后段官方语义)。
   * 公共通道(人类/在线/AI 主动出牌)默认拒绝零豁免;新增官方例外必须显式传轴
   * 并注释官方出处,防滥用回退成无守卫。
   */
  allowOutsidePlayPhase?: boolean;
  /**
   * F053:handler 归属显式转化授权轴(allowOutsidePlayPhase 同款纪律)。自定义
   * handler 内部转化(国色界版「♦→乐不思蜀」)的技能归属授权——authorizeTransform
   * 归属分支(持有+失效单源谓词)凭本字段合成虚拟牌,替代 playAs 声明(B2 显式
   * 设计定案:不声明 playAs,限一次/分支/摸牌不可被声明式直连绕过)。公共通道
   * (playCard{asCardName}/响应窗 transformOptions)不可达本字段=fail-closed,
   * 三参 authorizeTransform 形态恒 undefined(AC-10 防绕行钉);新增使用面必须
   * handler 内部调用并注明技能归属,防滥用回退成无守卫。
   */
  handlerTransformSkill?: string;
  /**
   * F055(000244-①):素材区轴——素材牌所在区('hand'|'equip')。引擎权威单点:
   * useCard 双查(hand→equip)按查找位置赋值,client 无需传、伪造无效(client 声明
   * 与真实位置不一致时按引擎查找结果判)。缺省 'hand' 零迁移(蛇矛/既有调用面)。
   * authorizeTransform zones 轴按本参判(「授权面不猜位置」纪律,双调用时点
   * canUseCard/resolve 之间素材会离手,按位置判会误拒第二次调用——F032 批3 教训)。
   */
  materialZone?: 'hand' | 'equip';
}

/** operator bug⑤:单目标进攻/控制类牌——官方口径"其他角色",目标不得含使用者自己。
 * 丙·UI镜像(2026-08-31):导出跨包单源——client 出牌目标轴镜像同一名单,把
 * "误选自己→出牌被引擎吞"的无效交互消灭在选择发生前(canUseCard 权威校验保留为
 * 纵深防御)。兵粮寸断收编入名单 = review 复核点名的风格分叉统一(六牌走名单 vs
 * 兵粮 case 内自校验 → 单源一处);借刀 case 内冗余自校验同批移除。
 * 闪电不在名单:官方语义"将闪电置于你的判定区",自挂=唯一合法用法(反轴,case 内
 * 单点收口;F006b 免选自动自挂为主路径,显式自目标协议过渡兼容)。 */
export const SELF_TARGET_FORBIDDEN: ReadonlySet<string> = new Set([
  '杀', '决斗', '过河拆桥', '顺手牵羊', '借刀杀人', '乐不思蜀', '兵粮寸断',
  '火攻', // F010 批2:官方"对一名有手牌的其他角色",同名单收编(client targeting 跨包单源自动生效)
]);

/**
 * F050:multiTarget 类锦囊受影响集计算(纯函数,无懈窗根上下文下发源)。
 *
 * 与 resolve 分支权威逐锚(spec 机制面盘点,全部亲读)——集合=「真正获得效果/
 * 承担后果者」:
 * - 南蛮入侵/万箭齐发 → 存活 − source − 藤甲佩戴者(resolveBarbarianInvasion
 *   L1047 / resolveArrowRain L1086 免疫 continue:不进杀/闪窗不吃伤);
 * - 桃园结义 → 存活 ∩ hp<maxHp(resolvePeachGarden L1116 门禁:满血者零收益);
 * - 五谷丰登 → 存活全员含 source(resolveBountifulHarvest 全员亮牌座序拣牌);
 * - 表外/单目标牌 → undefined(不下发,策略走 targetPlayerId 轴,表驱动 fail-closed)。
 *
 * 窗开时点 vs resolve 时点稳定性:无懈窗期间零伤害零死亡(窗只收应答),
 * alive/wounded/藤甲佩戴面不变——窗开时点计算与 resolve 分支实际效果面一致。
 */
export function computeNullifyAffectedSet(
  cardName: string,
  sourceId: string,
  alivePlayers: Player[],
): string[] | undefined {
  switch (cardName) {
    case '南蛮入侵':
    case '万箭齐发':
      return alivePlayers
        .filter((p) => p.id !== sourceId && p.equipment.armor?.name !== '藤甲')
        .map((p) => p.id);
    case '桃园结义':
      return alivePlayers.filter((p) => p.hp < p.maxHp).map((p) => p.id);
    case '五谷丰登':
      return alivePlayers.map((p) => p.id);
    default:
      return undefined;
  }
}

export class CardEffectResolver {
  private game: Game;
  private responseManager: ResponseManager;

  constructor(game: Game, responseManager?: ResponseManager) {
    this.game = game;
    this.responseManager = responseManager ?? new ResponseManager(new AutoResponseProvider());
  }

  getResponseManager(): ResponseManager {
    return this.responseManager;
  }

  setResponseManager(rm: ResponseManager): void {
    this.responseManager = rm;
  }

  async playPhaseLoop(player: Player): Promise<void> {
    const prompt: GamePrompt = {
      type: 'playCard',
      message: `${heroDisplayNameOf(player, this.game)} 的出牌阶段，请出牌或结束阶段`,
      timeout: 60,
    };

    while (!player.isDead) {
      const hasCards = player.hand.length > 0;
      if (!hasCards) {
        this.game.getEventBus().emit('playPhaseEnd', { player: player.id });
        break;
      }

      const response = await this.responseManager.getProvider().askForResponse(prompt, player, this.game);

      if (response.type === 'none' && !response.card) {
        this.game.getEventBus().emit('playPhaseEnd', { player: player.id });
        break;
      }

      if (!response.card) {
        this.game.getEventBus().emit('playPhaseEnd', { player: player.id });
        break;
      }

      const card = response.card;
      const cardIdx = player.hand.findIndex((c) => c.id === card.id);
      if (cardIdx === -1) {
        this.game.getEventBus().emit('playPhaseEnd', { player: player.id });
        break;
      }

      // F001 #6 / V2-B: 多目标协议——targetIds 数组优先(方天画戟),targetId 单值兜底
      const targetIds = response.targetIds?.length
        ? response.targetIds
        : response.targetId
          ? [response.targetId]
          : [];
      const targets = targetIds
        .map((id) => this.game.getPlayer(id))
        .filter((p): p is Player => p !== undefined);

      if (!this.canUseCard(player, card, targets)) {
        this.game.getEventBus().emit('playPhaseEnd', { player: player.id });
        break;
      }

      player.hand.splice(cardIdx, 1);

      const ctx: UseCardContext = {
        source: player,
        card,
        targets,
        responses: [],
      };

      await this.resolve(ctx);
    }

    this.game.endPlayPhase();
  }

  /**
   * F028:铁索连环重铸(0 目标分诊到此;spec docs/features/F028-tiesuo-recast.md)。
   * 官方序:「置入弃牌堆，然后摸一张牌」(BWIKI wikitext 一手,「然后」钉序,claim#4)
   * ——discardToPile 直入堆:零 discardBefore/After 族=「置入」非「弃置」(claim#3;
   * 与庞统技能版 discardCards 通道差异=留观③,spec v1 裁定③)→ cardRecast 事件
   * (事件序=置堆→事件→摸牌,日志序直觉:重铸行先于摸牌行)→ 摸 1。
   */
  private resolveIronChainRecast(card: Card, source: Player): UseCardResult {
    this.game.discardToPile(card);
    this.game.getEventBus().emit('cardRecast', {
      source: source.id,
      cardId: card.id,
      cardName: card.name,
    });
    this.game.drawCards(source.id, 1);
    return { resolved: true, damageDealt: [], cardsDrawn: 1, cancelled: false };
  }

  async resolve(rawCtx: UseCardContext, opts?: UseAsOptions): Promise<UseCardResult> {
    let ctx = rawCtx;
    if (opts?.asName) {
      // F001 #5 重设计: 显式转化出牌——素材合法性已在 canUseCard 验过, 此处扣第二张
      // 素材(主卡由调用方扣除)并按转化后的虚拟牌进入标准结算。
      const virtual = this.prepareAsPlay(rawCtx.source, rawCtx.card, opts);
      if (!virtual) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
      for (const id of opts.extraMaterialIds ?? []) {
        // F1 修复: 直接交给 discardCards 从手牌查找/移除/入堆一体完成——
        // 先手动 splice 再调 discardCards 会因三区查无此 id 静默 no-op(素材蒸发)
        this.game.discardCards(rawCtx.source.id, [id]);
      }
      ctx = { ...rawCtx, card: virtual };
    }
    const { card, source, targets } = ctx;

    // F028 重铸分诊(claim#2「重铸≠使用」落点位):铁索连环 0 目标=重铸,必须
    // 前置 cardUsed emit——不发 cardUsed=无无懈窗/不触发使用监听技/不计使用。
    // 官方 FAQ 反例(重铸视为使用)出现时迁移位=本行(spec 风险表#1)。
    if (card.name === '铁索连环' && targets.length === 0) {
      // F055 复审 R3:重铸入堆同弃实体素材(当前无 playAs 产铁索,transform 不可达,
      // 真名 card===rawCtx.card 零差——统一形态防未来同族技回退成虚拟落堆)
      return this.resolveIronChainRecast(rawCtx.card.materialCard ?? rawCtx.card, source);
    }

    this.game.getEventBus().emit('cardUsed', {
      source: source.id,
      cardId: card.id,
      cardName: card.name,
      cardType: card.type,
      // F028 前哨(002292 属性杀可观测性):subType 上事件面(GameRoom 原样透传 wire,
      // client 日志消费火杀/雷杀)。普通杀/锦囊 immediate/delay 等缺省字段=undefined。
      subType: card.subType,
      targetIds: targets.map((t) => t.id),
    });

    // F030-b(002420):延时锦囊唯一无懈窗在判定阶段(handleDelayedTricks 复用
    // checkNullify,官方口径1「出牌时不可/判定牌翻开前可/翻开后不可」)——使用置入
    // 路径不开窗,旧实现统一开窗=双窗偏差。immediate 锦囊窗不受扰。
    // 检测器:f030b-delay-nullify.test.ts(红1/红2+无中生有回归钉)。
    if (card.type === 'trick' && card.name !== '无懈可击' && card.subType !== 'delay') {
      // F049:根上下文显式构造(AI 阵营感知决策核权威来源)——targetPlayerId 取
      // targets[0](单目标语义)。
      // F050 B 轴:借刀杀人官方双目标 targets=[持械者,被杀者]——承受者优先
      // targets[1](修前错取[0]=持械者,受害者不入判定轴,F049 §v2 记档
      // 「target-set v2 同批考虑」收编;缺被杀者形态回落 targets[0] 同既有行为)。
      // F050 A 轴:multiTarget 四张下发受影响集(computeNullifyAffectedSet
      // 纯函数,窗开时点计算与 resolve 分支效果面一致——窗期间零伤害零死亡);
      // 其余牌 undefined 不下发,策略缺失回落 none 保守纪律。
      const nullified = await this.checkNullify(source, targets, {
        rootCtx: {
          trickName: card.name,
          sourcePlayerId: source.id,
          targetPlayerId:
            card.name === '借刀杀人'
              ? (targets[1]?.id ?? targets[0]?.id ?? source.id)
              : (targets[0]?.id ?? source.id),
          affectedPlayerIds: computeNullifyAffectedSet(
            card.name,
            source.id,
            this.game.getAlivePlayers(),
          ),
        },
      });
      if (nullified) {
        this.game.getEventBus().emit('cardResolved', {
          source: source.id,
          cardName: card.name,
          nullified: true,
        });
        // F001 #7/O1: 被无懈抵消的锦囊主卡同样入弃牌堆——打出即消耗,无懈只抵效果。
        // F055 复审 R3:入堆=实体素材牌(rawCtx.card),非改名虚拟牌。§7.6:handler
        // 预虚拟化路径(连环)rawCtx.card=虚拟牌 → 读 materialCard 回归实体。
        this.game.discardToPile(rawCtx.card.materialCard ?? rawCtx.card);
        return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: true };
      }
      // F054 奋威窗(OQ1 裁定:无懈窗先、奋威窗后——nullified=true 已在上方 return,
      // 至此=未被抵消,限定技不白耗;前置债=F050 v3 逐目标无懈落地时翻官方序)。
      // 窗内按牌名派生「指定目标集」(B1:不可读 ctx.targets,AOE 恒空),派生集 <2
      // 静默跳过(单目标锦囊/表外牌永不触发)。返回的子集写入 ctx 供六分支守卫消费。
      const fenweiSkippedIds = await this.game.doFenweiWindow(source, card, targets);
      if (fenweiSkippedIds.length > 0) {
        ctx.fenweiSkippedIds = fenweiSkippedIds;
      }
    }

    const result = await this.routeResolve(ctx);

    // F001 #7/O1: 消耗型主卡结算后入弃牌堆。keeper 不弃(换区/留场):
    // 装备→装备区;闪电/乐不思蜀/兵粮寸断→目标判定区。中央收口覆盖 useCard 与
    // playPhaseLoop 两个 splice 主卡的入口;新分支默认消耗入堆,keeper 需显式加白。
    // 注意必须 discardToPile 直入堆——此时主卡已离手,discardCards 三区查无会静默 no-op。
    const isKeeper =
      card.type === 'equip' ||
      card.name === '闪电' ||
      card.name === '乐不思蜀' ||
      card.name === '兵粮寸断';
    if (!isKeeper) {
      // F055 复审 R3:使用轴入堆=实体素材牌(rawCtx.card)——官方规则集3.0 专题二
      // 「虚拟牌与实体牌」:转化使用置入弃牌堆的是实体牌,实体牌不会变成虚拟牌名
      // (奸雄 FAQ 同源:获得的是那张闪,「别用闪去砍曹操」)。修前落虚拟牌=双重
      // 违反:C3b 奸雄拿可打的「杀」(当回合可见)+C1 青釭剑♠6 洗回成「过河拆桥♠6」
      // 身份漂移。虚拟牌 id 继承素材(C5 spread)——奸雄 claim 按 damage.cardId 登记、
      // discardToPile 按 id 移交,换实体牌后路由不受扰;无 transform 时 card===
      // rawCtx.card 零差;keeper 虚拟(国色→乐不思蜀判定区)不在本口零扰动。打出轴
      // (takeResponseCard discardCards/discardOne)既有合规形态不动,双轴统一。
      this.game.discardToPile(rawCtx.card.materialCard ?? rawCtx.card);
    }
    return result;
  }

  private async routeResolve(ctx: UseCardContext): Promise<UseCardResult> {
    const { card } = ctx;
    switch (card.name) {
      case '杀':
        return this.resolveSlash(ctx);
      case '闪':
        return this.resolveDodge(ctx);
      case '桃':
        return this.resolvePeach(ctx);
      case '酒':
        return this.resolveWine(ctx);
      case '无中生有':
        return this.resolveExNihilo(ctx);
      case '决斗':
        return this.resolveDuel(ctx);
      case '火攻':
        return this.resolveFireAttack(ctx);
      case '铁索连环':
        return this.resolveIronChain(ctx);
      case '南蛮入侵':
        return this.resolveBarbarianInvasion(ctx);
      case '万箭齐发':
        return this.resolveArrowRain(ctx);
      case '桃园结义':
        return this.resolvePeachGarden(ctx);
      case '过河拆桥':
        return this.resolveDismantle(ctx);
      case '顺手牵羊':
        return this.resolveSnatch(ctx);
      case '无懈可击':
        return this.resolveNullify(ctx);
      case '五谷丰登':
        return this.resolveBountifulHarvest(ctx);
      case '借刀杀人':
        return this.resolveBorrowSword(ctx);
      case '闪电':
        return this.resolveLightning(ctx);
      case '乐不思蜀':
      case '兵粮寸断':
        // 延时锦囊置入同构:进目标判定区(命中语义各自在判定阶段结算)
        return this.placeDelayedTrick(ctx);
      default:
        // F001 #5 重设计: 蛇矛隐式死分支移除(原分支要求非标准牌名, 标准堆下零可达)——
        // 两牌当杀统一走 Game.useCard 的 opts.asName 显式入口。
        if (card.type === 'equip') {
          return this.resolveEquip(ctx);
        }
        return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }
  }

  /**
   * F001 §七:checkNullify 晋升 public + skipPlayerId 参数化——判定阶段无懈窗
   * (Game.handleDelayedTricks)复用同一原语,不再自造第二套询问循环(P4 单一真相源)。
   * @param opts.skipPlayerId 缺省=source.id(主动锦囊窗既有语义:使用者不能无懈自己);
   *   显式 null=延时判定窗全员可表态,含受害者本人——官方口径5「任意持牌角色均可」,
   *   受害者自救权(§7.3坑③,旧 skip-source 会把最大利益相关者排除在窗外)。
   * @param opts.judgeTrickName 判定阶段窗话术语境(「X 判定阶段【Y】生效前」),
   *   反无懈递归层透传保持同一窗叙事。
   * @param opts.rootCtx F049:根上下文(根调用方按锦囊语义显式构造——trickName/
   *   sourcePlayerId/targetPlayerId);缺省兜底与既有 target=targets[0]??source
   *   同构(保守,不比退化语义更糟)。递归层原样透传。
   * @param opts.nullifyLayer F049:窗层标记(缺省 'root';反无懈递归层='counter',
   *   counterPlayerId=本层 source=上层无懈使用者,逐层变)。
   */
  async checkNullify(
    source: Player,
    targets: Player[],
    opts?: {
      skipPlayerId?: string | null;
      judgeTrickName?: string;
      // F050:affectedPlayerIds 加性扩展(multiTarget 受影响集,缺省不下发)
      rootCtx?: {
        trickName: string;
        sourcePlayerId: string;
        targetPlayerId: string;
        affectedPlayerIds?: string[];
      };
      nullifyLayer?: 'root' | 'counter';
    },
  ): Promise<boolean> {
    const skipId = opts && opts.skipPlayerId !== undefined ? opts.skipPlayerId : source.id;
    // F049:根上下文——显式传入=引擎按锦囊语义标注的权威来源;缺省兜底与既有
    // target=targets[0]??source 同构。
    const rootCtx: {
      trickName: string;
      sourcePlayerId: string;
      targetPlayerId: string;
      affectedPlayerIds?: string[];
    } =
      opts?.rootCtx ?? {
        trickName: opts?.judgeTrickName ?? '',
        sourcePlayerId: source.id,
        targetPlayerId: (targets.length > 0 ? targets[0] : source).id,
      };
    // F049:每层 nullifyCtx 组装——counter 层 counterPlayerId=本层 source(上层无懈
    // 使用者,逐层变);trickName/sourcePlayerId/targetPlayerId 恒取根上下文
    // (防递归镜像错位,reviewer OQ1 精度裁定:counter 层禁用本层 target)。
    // F050:affectedPlayerIds 两支透传(counter 层自动继承;策略 counter 分支不消费)。
    const nullifyCtx: NullifyCtx =
      opts?.nullifyLayer === 'counter'
        ? {
            layer: 'counter',
            trickName: rootCtx.trickName,
            sourcePlayerId: rootCtx.sourcePlayerId,
            targetPlayerId: rootCtx.targetPlayerId,
            affectedPlayerIds: rootCtx.affectedPlayerIds,
            counterPlayerId: source.id,
          }
        : {
            layer: 'root',
            trickName: rootCtx.trickName,
            sourcePlayerId: rootCtx.sourcePlayerId,
            targetPlayerId: rootCtx.targetPlayerId,
            affectedPlayerIds: rootCtx.affectedPlayerIds,
          };
    const alivePlayers = this.game.getAlivePlayers();

    for (const player of alivePlayers) {
      if (skipId !== null && player.id === skipId) continue;
      // F039 批5a-2 解围:资格双通道——真无懈在手 ∨ 转化轴可出无懈(filter 驱动
      // deriveTransformOptions 单源=「当无懈」技自动获得窗资格,R2 注释兑现)。
      // transformOptions 是技级推导不查素材库存,装备区空时询问=空转,一并门禁。
      const canByHand = player.hand.some((c) => c.name === '无懈可击');
      const canByTransform =
        !canByHand &&
        this.game.deriveTransformOptions(player.id, { types: ['nullify'] }).length > 0 &&
        Object.values(player.equipment).some(Boolean);
      if (!canByHand && !canByTransform) continue;

      const target = targets.length > 0 ? targets[0] : source;
      const response = await this.responseManager.askForNullify(player, this.game, target, source, {
        judgeTrickName: opts?.judgeTrickName,
        nullifyCtx,
      });

      if (response.type === 'nullify' && response.card) {
        // V2-F 残留收口:存在性 gate 升两轴——takeResponseCard 验在手+名匹配,真手牌冒名
        // (拿闪冒充无懈)不再通过;失败=没出无懈,继续询问下家。
        // F039 批5a-2:asName 透传(转化应答 {cardId, asName})——授权校验收口在
        // takeResponseCard(authorizeTransform zones 轴),伪造无效应答=没出无懈
        const removed = await this.game.takeResponseCard(player.id, response.card!.id, { types: ['nullify'] }, response.asName);
        if (removed === undefined) continue;

        this.game.getEventBus().emit('cardResolved', {
          source: player.id,
          cardName: '无懈可击',
          nullifyTarget: source.id,
        });

        // 反无懈递归:skip 回本层无懈使用者(牌不能无懈自己,靠缺省 skipId=第一参
        // source.id=player);F049 显式对象重构(原 judgeCtx 整个当 opts 传=隐式形状
        // 耦合,reviewer 重点核② nit)——judgeTrickName/rootCtx 透传 + nullifyLayer
        // ='counter' 标记反无懈层(counterPlayerId=player)。
        const counterNullified = await this.checkNullify(player, [source], {
          judgeTrickName: opts?.judgeTrickName,
          rootCtx,
          nullifyLayer: 'counter',
        });
        return !counterNullified;
      }
    }

    return false;
  }

  /**
   * F001 #5 重设计: 显式转化出牌的公共选项。
   * F032 批3: 双授权源并联(spec docs/features/F032-batch3-active-transform.md)——
   * ① 装备授权(现状零迁移): extras 非空 → 丈八蛇矛两牌当杀(白名单'杀'+恰一张
   *    素材+素材在手,官方「任意两张手牌」类型不限);
   * ② 技能授权(新增): extras 为空 → game.authorizeTransform 五轴单点复用
   *    (playAs 轴全集/逆名轴/颜色轴/zones/outOfTurn,与响应窗同源,不复制判式)——
   *    单素材模型,cardId 即素材。批2a fail-close 关闭声明通道后,龙胆「闪当杀」/
   *    武圣/奇袭的官方「使用」轴经此入口恢复。
   * 两分支皆不成立 → null → useCard 拒绝零副作用(V2-A, 与现状同语义)。
   */
  private prepareAsPlay(source: Player, rawCard: Card, opts: UseAsOptions): Card | null {
    const extras = opts.extraMaterialIds ?? [];
    if (extras.length > 0) {
      // ① 装备授权分支(C4 蛇矛双素材模型,authorizeTransform 单素材模型不覆盖)
      if (opts.asName !== '杀') return null;
      // F055 回审修单批(B3b,reviewer 000266 探针实证):官方「两张手牌」——主素材
      // 限手牌区(materialZone 引擎权威声明)。旧码只验 extras 在手,主素材 rawCard
      // 未验——F055 素材双查后装备区牌可当主素材:蛇矛自身当主素材=自毁入堆(success
      // 却零效果);八卦阵+手牌当杀=越权消耗装备(武器是蛇矛即可)。
      // 轴判而非「素材在手」位置判:canUseCard/resolve 双调用时点主素材已离手(useCard
      // 消耗分支先于 resolve),按位置判会误拒第二次调用(F032 批3 教训,UseAsOptions
      // materialZone 字段注释同纪律)。
      if ((opts.materialZone ?? 'hand') !== 'hand') return null;
      if (source.equipment.weapon?.name !== '丈八蛇矛') return null;
      if (extras.length !== 1 || extras[0] === rawCard.id) return null; // 恰一张且不与主素材重复
      if (!source.hand.some((c) => c.id === extras[0])) return null; // 素材必须真实在手
      // 官方语义: 任意两张手牌当杀(类型不限, 手中装备类卡亦可作素材), 不再按 basic/trick 过滤;
      return { ...rawCard, name: '杀', type: 'basic', subType: undefined };
    }
    // ② 技能授权分支(F032 批3): authorizeTransform 授权不成立返回 undefined → null
    // F053:handlerTransformSkill 归属轴透传(handler 内部转化授权;公共通道不设此
    // 字段走原静态循环,fail-closed 语义不变)
    if (!opts.asName) return null;
    // F055:materialZone 透传(useCard 双查权威赋值,缺省 'hand' 零迁移)——zones 轴
    // 按「调用方声明的素材所在区」判,与响应窗/濒死窗同源
    return this.game.authorizeTransform(source, rawCard, opts.asName, opts.materialZone ?? 'hand', opts.handlerTransformSkill) ?? null;
  }

  canUseCard(player: Player, card: Card, targets: Player[], opts?: UseAsOptions): boolean {
    let effective = card;
    if (opts?.asName) {
      const virtual = this.prepareAsPlay(player, card, opts);
      if (!virtual) return false;
      effective = virtual;
    }
    // operator bug⑤:单目标进攻/控制类牌,目标不得含使用者自己(官方"其他角色"口径)。
    // 单点收口而非逐 case 补丁——七牌同漏同一"其他角色"目标轴(杀自指距离0恒过射程、
    // 决斗/过拆/顺牵/借刀/闪电/乐不思蜀各分支均无自指校验)。转化出牌(asName)按
    // effective 名义牌覆盖(蛇矛两牌当杀同受约束)。AOE(南蛮/万箭/桃园/五谷)无显式
    // 目标参数,效果层自展开,不受此轴影响。
    if (SELF_TARGET_FORBIDDEN.has(effective.name) && targets.some((t) => t.id === player.id)) {
      return false;
    }
    switch (effective.name) {
      case '杀': {
        // F021 review 退回 P1-2:per-player 计数——每回合限一次杀按使用者各记各的
        const slashUsed = this.game.getExtraState(`slashUsedThisTurn_${player.id}`) as number || 0;
        const hasZhugeCrossbow = player.equipment.weapon?.name === '诸葛连弩';
        // F001 Phase 1: 咆哮（张飞）— locked unlimitedSlash 解除每回合一次杀限制
        const hasUnlimitedSlash = this.game.getSkillResolver().getActiveModifiers(this.game, player, 'unlimitedSlash').length > 0;
        if (slashUsed >= 1 && !hasZhugeCrossbow && !hasUnlimitedSlash) return false;
        // F001 Phase 2: 方天画戟— 装备方天画戟且杀是最后一张手牌时，杀可指定任意数量目标
        const hasFangtian = player.equipment.weapon?.name === '方天画戟';
        const isFangtianMultiTarget = hasFangtian && player.hand.length === 1;
        if (targets.length !== 1 && !isFangtianMultiTarget) return false;
        if (targets.length < 1) return false;
        // F001 Phase 1: 空城（诸葛亮）— locked cannotBeTarget，无手牌时不能成为杀的目标
        for (const t of targets) {
          if (this.hasCannotBeTargetModifier(t, '杀')) return false;
        }
        // 所有目标都必须在攻击范围内
        // F052 武圣②(界关羽):♦️【杀】无距离限制——modifier 新键,花色条件在消费点
        // 判(咆哮 getActiveModifiers 同机制);authorizeTransform 虚拟卡 suit 随素材
        // (C5 spread),真♦️杀同轴,♦️素材转化杀同轴(①×②组合面);仅使用面(②文本
        // 「使用」不含打出,响应窗零触碰)。判定单点 hasDiamondSlashUnlimitedRange,
        // AI 目标偏好同源消费(申报④ 批1 定案)。
        if (this.hasDiamondSlashUnlimitedRange(player, effective.suit)) return true;
        return targets.every((t) => this.isInRange(player, t));
      }
      case '闪':
        return false;
      case '桃':
        return player.hp < player.maxHp;
      case '酒': {
        // F010 M1 语义①增益(F010-junzheng-deck-expansion.md):出牌阶段对自己使用
        // (桃同款无目标轴,targets 忽略);每回合限一次=wineUsedThisTurn 门,回合边界
        // 清理同 slashUsedThisTurn 先例(Game.nextTurn)。管家 review O-b 定案:濒死
        // 自救走 Game.askForPeach 独立轴,不受本门约束。
        if (targets.length > 0) return false;
        return !((this.game.getExtraState('wineUsedThisTurn') as number) || 0);
      }
      case '无中生有':
        return true;
      case '决斗':
        if (targets.length !== 1) return false;
        // F001 Phase 1: 空城（诸葛亮）— 不能成为决斗的目标
        if (this.hasCannotBeTargetModifier(targets[0], '决斗')) return false;
        return true;
      case '火攻': {
        // F010 M2(批2):任一**有手牌**的其他角色(无距离轴,官方);自指轴由
        // SELF_TARGET_FORBIDDEN 头部单源收口;目标无手牌=不可被火攻(官方口径)。
        return targets.length === 1 && targets[0].hand.length > 0;
      }
      case '铁索连环': {
        // F010 M3(批3):1-2 名角色,**可含自己**(官方口径——铁索不在
        // SELF_TARGET_FORBIDDEN 名单,横置/重置含自挂均合法);
        // F028:0 目标=重铸轴(官方「重铸：出牌阶段，你可以将此牌置入弃牌堆并
        // 摸一张牌」,分诊在 resolve() 顶部前置 cardUsed emit);已横置目标=重置,
        // 同样合法(官方"已横置的武将牌会被重置"),故无状态前置校验。
        return targets.length <= 2;
      }
      case '南蛮入侵':
      case '万箭齐发':
      case '桃园结义':
      case '五谷丰登':
        return true;
      case '过河拆桥':
      case '顺手牵羊': {
        if (targets.length !== 1) return false;
        const target = targets[0];
        const dist = this.getDistance(player, target);
        const maxDist = effective.name === '顺手牵羊' ? 1 : Infinity;
        return dist <= maxDist && this.hasRemovableCards(target);
      }
      case '无懈可击':
        return false;
      case '借刀杀人': {
        // operator 6连:官方双目标协议——targets=[持械者, 被杀者],被杀者由使用者点名
        // (旧版"问持械者攻击谁"的窗在协议层不可达:SocketResponseProvider 永不传
        // targetId → 恒取消 → 武器白收;且官方口径目标选择权在使用者)。
        if (targets.length !== 2) return false;
        const [holder, victim] = targets;
        // 使用者自指轴由 SELF_TARGET_FORBIDDEN 头部校验单源收口(原 case 内冗余兜底移除)
        if (!holder.equipment.weapon) return false;
        if (victim.id === holder.id) return false;
        return this.isInRange(holder, victim); // 被杀者须在持械者攻击范围内(官方)
      }
      case '闪电': {
        // F006b 官方化:出牌阶段无需选目标,自动置入你的判定区(空目标=官方路径);
        // 显式自目标保持兼容(协议过渡期)。挂他人仍拒——P2 补丁收口的"雷伤核弹"
        // 偏差轴不回退。未中轮转在 Game.handleDelayedTricks(既有机制,F006b 补实证)。
        // F001 收口:官方"判定区不能有同名牌"(乐不思蜀/兵粮寸断同构)——已有闪电
        // 不可再置。空目标生效目标=自己(resolveLightning 回落 source),查自己判定区。
        if (targets.length !== 0 && !(targets.length === 1 && targets[0].id === player.id)) {
          return false;
        }
        return !player.judgeCards.some((c) => c.name === '闪电');
      }
      case '乐不思蜀':
        // 官方:判定区不能有同名牌——已有乐不思蜀时不可再置入
        return targets.length === 1 && !targets[0].judgeCards.some((c) => c.name === '乐不思蜀');
      case '兵粮寸断': {
        // 军争延时:距离1以内的一名其他角色(官方);判定区不能有同名牌。
        // 自指轴由 SELF_TARGET_FORBIDDEN 头部校验单源收口(本 case 不再重复)。
        // 命中语义(非♣跳摸牌)在 Game.handleDelayedTricks 判定阶段结算。
        if (targets.length !== 1) return false;
        const target = targets[0];
        return (
          !target.judgeCards.some((c) => c.name === '兵粮寸断') &&
          this.getDistance(player, target) <= 1
        );
      }
      default:
        if (effective.type === 'equip') {
          return true;
        }
        // F001 #5 重设计: 旧蛇矛隐式死分支移除(要求非标准牌名, 标准堆下零可达)——
        // 两牌当杀统一走 Game.useCard 的 opts.asName 显式入口
        return false;
    }
  }

  /**
   * F032 批6:出牌阶段可出性权威面(存在量词投影)——canUseCard 需显式 targets
   * (杀/决斗/火攻等目标依赖分支),「这张牌当前能不能出」= ∃ 合法目标赋值:
   * ①无目标轴([]);②单目标轴(其余存活角色逐一);③借刀双目标轴(持械者×被杀者对)。
   * 零新增规则:授权唯一权威仍是 canUseCard 本体,杀限/酒门/射程/空城/判定区同名
   * 等既有轴全部自动继承;判定区持久/extraState 零写(纯投影,幂等)。
   * 结果只依赖 (name,type)——同名同型备忘,手牌重复牌零重复判定。
   * 消费方:server 投影层(时机门=viewer 是当前行动者且出牌阶段,引擎面不设限)。
   */
  derivePlayableCardIds(player: Player): string[] {
    const memo = new Map<string, boolean>();
    const others = this.game.getAlivePlayers().filter((p) => p.id !== player.id);
    const isPlayable = (card: Card): boolean => {
      const key = `${card.name}|${card.type}`;
      const cached = memo.get(key);
      if (cached !== undefined) return cached;
      let verdict =
        this.canUseCard(player, card, []) || others.some((t) => this.canUseCard(player, card, [t]));
      if (!verdict) {
        // 双目标轴(借刀杀人族):持械者有武器,被杀者非持械者且由 canUseCard 判射程
        const armed = others.filter((t) => !!t.equipment.weapon);
        verdict = armed.some((holder) =>
          others.some((victim) => victim.id !== holder.id && this.canUseCard(player, card, [holder, victim])),
        );
      }
      memo.set(key, verdict);
      return verdict;
    };
    return player.hand.filter(isPlayable).map((c) => c.id);
  }

  /**
   * 甲·离间:强制视为使用原语的合法性查询——target 是否可被"视为使用"的决斗指定。
   * 空城族(cannotBeTarget 修改器)不可为决斗目标,官方离间 FAQ 同口径
   * (review P1 退回修正:离间主效果是【决斗】非【杀】,合法性轴查决斗)。
   */
  canBeForcedDuelTarget(target: Player): boolean {
    return !this.hasCannotBeTargetModifier(target, '决斗');
  }

  /**
   * 甲·离间:强制视为使用原语——令 source 视为对 target 使用一张【决斗】。
   * 虚拟决斗不入任何牌区/牌堆(它从未存在);决斗博弈链(目标先出杀、双方轮流、
   * 先不出者受对方 1 伤)复用 duelLoop 单点;决斗非杀,不计入杀次数。
   * 无懈窗口:标准版离间决斗可被无懈响应(界貂蝉明示"不能被无懈响应"是加限制,
   * 反证标准版可响应)——与真实锦囊主分发入口同一 checkNullify 函数,
   * 反无懈层(L243 counterNullified)天然继承,行为与真实锦囊完全一致。
   * 调用方:lijian handler(await——响应链必须落定才能返回,server actionResult
   * 承接的是链落后的真相)。
   */
  async resolveForcedDuel(source: Player, target: Player): Promise<UseCardResult> {
    if (!this.canBeForcedDuelTarget(target)) {
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }
    const virtualDuel: Card = {
      id: `forced-duel-${source.id}-${target.id}`,
      name: '决斗',
      suit: 'spade',
      number: 0,
      type: 'trick',
    };
    const nullified = await this.checkNullify(source, [target], {
      rootCtx: { trickName: virtualDuel.name, sourcePlayerId: source.id, targetPlayerId: target.id },
    });
    if (nullified) {
      this.game.getEventBus().emit('cardResolved', {
        source: source.id,
        cardName: virtualDuel.name,
        nullified: true,
      });
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: true };
    }
    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: virtualDuel.id,
      cardName: virtualDuel.name,
    });
    const damageDealt: DamageInfo[] = [];
    const loser = await this.duelLoop(source, target); // attacker=target 先出杀
    if (loser) {
      // 伤害来源=对方(最后出杀者),与真实决斗 resolveDuel 同口径
      const dmg: DamageInfo = {
        source: loser.id === source.id ? target.id : source.id,
        target: loser.id,
        amount: 1,
        element: 'normal',
      };
      await this.game.damage(dmg);
      damageDealt.push(dmg);
    }
    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  private async resolveSlash(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card, targets } = ctx;
    if (targets.length === 0) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    // F010 M1:酒增益消费单点——本回合下一张【杀】伤害+1。消费语义=用即消耗:
    // 被【闪】抵消同样消耗(官方"下一张杀"非"命中才耗");方天画戟多目标同享
    //(增益挂"此杀"非单目标);借刀杀人被迫出杀同路径继承(持械者的下一张杀)。
    const wineBonus = ((this.game.getExtraState('wineBonusPending') as number) || 0) > 0;
    if (wineBonus) this.game.setExtraState('wineBonusPending', 0);

    // F001 Phase 2: 方天画戟多目标循环——对每个目标独立结算
    const totalDamageDealt: DamageInfo[] = [];
    const slashTargetIds = targets.map((t) => t.id);
    for (const target of targets) {
      const singleResult = await this.resolveSlashSingleTarget(source, card, target, wineBonus, slashTargetIds);
      totalDamageDealt.push(...singleResult.damageDealt);
    }

    // F021 review 退回 P1-2:按出杀者记账(per-player 前缀)——离间等强制视为
    // 使用杀场景,使用记在实际出杀者名下,不污染他人(吕蒙)的克己判定
    this.game.setExtraState(`slashUsedThisTurn_${source.id}`, ((this.game.getExtraState(`slashUsedThisTurn_${source.id}`) as number) || 0) + 1);

    return { resolved: true, damageDealt: totalDamageDealt, cardsDrawn: 0, cancelled: false };
  }

  /**
   * F039 批5b-2 流离(大乔):「当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】
   * 转移给你攻击范围内的一名其他角色。」(operator 000475 一手贴文)
   * 显式驱动(据守同形态:技能声明零 trigger/零 interaction,本方法在杀单目标结算
   * 头部驱动=批5a 显式驱动窗纪律)。窗链=确认(askForSkillConfirm,AI 三 provider
   * 保守不发动=F034)→弃牌窗(v1 手牌域,强制,非法兜底首张=解围弃牌同款)→转移
   * 目标窗(chooseTarget;伪造/非法=转移跳过且弃牌代价保留=解围移动 fail-closed
   * 同款 V2-A)。
   * 候选集权威单点=存活+非目标本人+非杀使用者+目标(大乔)攻击范围内+非本杀已指定
   * 目标(v1 定案,防同杀双结算)+cannotBeTarget 修改器同判(空城族)。
   * 钩点位=结算头部单次调用,结构性保证每杀每目标至多一次转移。
   * 返回新目标(同函数续结算:防具/闪/无双全链对新目标生效),undefined=不转移。
   */
  private async tryLiuliRedirect(
    source: Player,
    target: Player,
    slashTargetIds: string[],
  ): Promise<Player | undefined> {
    const hero = getHeroById(target.heroId);
    const skill = hero?.skills.find((s) => s.id === 'liuli');
    if (!skill) return undefined;
    // F052 nit4c:失效轴入口门(G3 实锤,实战可达 P2——义绝黑分支「封技再补刀」主用例
    // 被流离解掉)——target 被义绝黑牌禁技期流离整技不可用(active 非锁定,官方「所有
    // 非锁定技失效」),零窗零副作用(确认/弃牌/转移全链不开,杀原路结算)。
    // 判定走单源谓词 isSkillInvalidated(键名+locked 豁免唯一收口)。
    if (isSkillInvalidated(this.game, target.id, skill)) return undefined;
    if (target.isDead || source.isDead) return undefined;
    if (target.hand.length === 0) return undefined; // v1 弃牌域=手牌,空手=无窗零副作用
    const candidates = this.game
      .getState()
      .players.map((p) => this.game.getPlayer(p.id)!)
      .filter(
        (p) =>
          p &&
          !p.isDead &&
          p.id !== target.id &&
          p.id !== source.id &&
          !slashTargetIds.includes(p.id) &&
          this.isInRange(target, p) &&
          !this.hasCannotBeTargetModifier(p, '杀'),
      );
    if (candidates.length === 0) return undefined; // 无合法转移面=零窗零副作用(解围入口门禁同构)

    const resp = await this.responseManager.askForSkillConfirm(target, this.game, {
      skillId: skill.id,
      skillName: skill.name,
    });
    if (!this.game.isRunning || resp.skillId !== skill.id) return undefined;

    // 强制弃牌窗(入口门禁已查手牌非空;非法/缺省兜底首张=消耗语义)
    const { discardCard } = await this.responseManager.askForLiuliDiscard(target, this.game);
    if (discardCard) {
      this.game.discardCards(target.id, [discardCard.id]);
    }

    // 转移目标窗+引擎权威复检(fail-closed:伪造/非法=转移跳过,弃牌代价保留)
    const redirectResp = await this.responseManager.askForLiuliRedirectTarget(target, this.game, {
      sourceName: heroDisplayNameOf(source, this.game),
    });
    const destId = (redirectResp.targetIds && redirectResp.targetIds[0]) || redirectResp.targetId;
    const dest = destId ? candidates.find((p) => p.id === destId) : undefined;
    if (!dest) return undefined;

    this.game.getEventBus().emit('skillTriggered', {
      skillId: skill.id,
      skillName: skill.name,
      player: target.id,
      redirectedSlashFrom: target.id,
      redirectedSlashTo: dest.id,
      discardedCardId: discardCard?.id,
    });
    return dest;
  }

  /**
   * F001 Phase 2: 方天画戟多目标时，对单个目标的杀结算。
   * 抽取为独立方法，供 resolveSlash 循环调用。
   * F010 M1:wineBonus=酒增益(本回合下一张杀伤害+1),由 resolveSlash 单点
   * 消费后透传——单目标内不改 extraState,多目标全享同一增益。
   * F039 批5b-2:流离转移窗在本方法头部(cardTargeted 前)——「当你成为【杀】的目标时」
   * 在最终目标确定前询问;cardTargeted 只发最终目标一次(雷击等 targeted 被动归属
   * 新目标),cancel 语义对最终目标生效;放弃/无窗=原目标原路。钩点位=头部单次调用,
   * 结构性保证每杀每目标至多一次转移(转移后同函数续结算,不再回钩)。slashTargetIds=
   * 本杀全部已指定目标(候选排除轴)。
   */
  private async resolveSlashSingleTarget(
    source: Player,
    card: Card,
    initialTarget: Player,
    wineBonus = false,
    slashTargetIds: string[] = [],
  ): Promise<UseCardResult> {
    let target = initialTarget;
    const redirected = await this.tryLiuliRedirect(source, target, slashTargetIds);
    if (redirected) {
      target = redirected;
    }

    const targetEvent = this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });
    if (targetEvent.cancelled) {
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: true };
    }

    // 青釭剑(既有语义,批3 review B1 修复上移声明):「使用【杀】指定目标后无视其
    // 防具」——下方藤甲免疫分支与八卦阵判定分支同受压制。本方法仅杀路径可达,
    // 火攻/AOE 等 trick 不经此处=天然不受青釭剑影响(官方口径:青釭剑只对杀生效)。
    const hasQinggang = source.equipment.weapon?.name === '青釭剑';

    // F010 M4(批3):藤甲佩戴者对普通【杀】无效(官方锁定技)——属性杀(subType
    // fire/thunder)不免疫仍走正常结算;蛇矛转化杀 prepareAsPlay 显式置空 subType
    // =普通杀,同受免疫(官方口径自洽)。青釭剑无视防具 → 普杀对藤甲有效(B1 修复:
    // 与八卦阵分支 L537 同构,官方 FAQ「藤甲三轴对青釭剑杀全不发动」)。杀照常打出
    // 消耗(下方 O1 管廊),效果无效且不进闪窗(零响应)。与八卦阵分支互斥不叠加:
    // 藤甲分支在前,免疫即短路。
    if (!hasQinggang && target.equipment.armor?.name === '藤甲' && !card.subType) {
      this.game.getEventBus().emit('cardEffect', {
        source: source.id,
        target: target.id,
        cardName: card.name,
        negated: true,
        armor: '藤甲',
      });
      return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    let dodged = false;

    // N-F058-2(reviewer 复审判定书 §二,R3a/R3b 实锤):八卦判红不再提前 emit——
    // 旧码在此发 cardEffect{dodged:true,armor:'八卦阵'},落到下方单点 emit 再发一次;
    // F058 把贯石斧/青龙开放到八卦路径(B8/B9)后,双发升级为叙事矛盾(B9:先
    // dodged:true 后 dodged:false)/三发(B8:原杀双发+追杀)。全仓 grep 证实零测试零
    // 生产代码依赖提前双发。判红事实记入 baguaDodged,由下方单点 emit 统一叙事:
    // dodged && baguaDodged 才附 armor(普通八卦恰 1 条含 armor;B9 改判后恰 1 条
    // {dodged:false};B8 原杀恰 1 条含 armor+追杀恰 1 条)。
    let baguaDodged = false;

    if (!hasQinggang && target.equipment.armor?.name === '八卦阵') {
      const judgeResult = await this.askForBaguaJudge(target);
      if (judgeResult) {
        dodged = true;
        baguaDodged = true;
      }
    }

    if (!dodged) {
      // F001 Phase 1: 烈弓（黄忠）— forceHit 修改器，条件满足时杀强制命中（跳过闪响应）
      const forceHit = this.hasForceHitModifier(source, target);
      if (!forceHit) {
        // F046 批2:闪窗先走势力代出(护驾),回退自身询问(AC-4)——张角②打出闪
        // 事实两条路径同归 noteDodgePlayed(代出=视为曹操打出,雷击事实归曹操)
        const dodgeCard = await this.askDodgeWithFactionPlay(target, () =>
          this.responseManager.askForDodge(target, this.game));
        // 张角②:官方「当你使用或打出闪时」——打出闪是雷击(cardResolved+闪)的
        // 触发事实,此前此路径只发 cardEffect,cardResolved 仅有杀的结算事件
        // (cardName:'杀'),雷击永不匹配 → 永不触发。每次真实打出闪即发一次
        // (贯石斧/青龙刀后续改判不回滚「已打出」事实)。
        if (dodgeCard) {
          await this.noteDodgePlayed(target.id);
        }
        dodged = dodgeCard !== undefined;

        // F001 Phase 1: 无双（吕布）— requireMultipleDodge，第一张闪后需第二张闪才完全抵消
        // N-F058-1(reviewer 复审判定书 §一「L977 无双第二张闪顺手同加一行」,L1 钉):
        // 首闪 noteDodgePlayed 的雷击 judge→damage 链经 trackPendingChain fire-and-forget
        // (同 N-F058-G V2-G 根因——本门位于斧块 drain 之前,直接读活态会拿到中途态,
        // L1 实证:第二闪窗照问、p1 链落后才死)。官方时序=插入结算完全落定后才继续
        // 原杀事件流,故与武器后处理同构:先 drain 再评估活态门——死亡/终局后不再问
        // 第二张闪(dodged 保持 true=原杀已闪叙事,死源不再对闪不足者补伤)。
        if (dodged && this.hasRequireMultipleDodgeModifier(source)) {
          // N-F058-R2:同武器后处理评估点,deep drain 等全部在途链落定(并发盲区同源)
          await this.game.drainAllChainsSettled();
          if (
            this.game.getStatus() === 'running' &&
            !source.isDead &&
            !target.isDead
          ) {
            const secondCard = await this.askDodgeWithFactionPlay(target, () =>
              this.responseManager.askForDodge(target, this.game));
            if (secondCard === undefined) {
              // 第二张未出(含伪造/错名)，杀仍命中
              dodged = false;
            } else {
              // 张角②:每打出一张闪=一次独立触发事实(官方每次打出均可发动)
              await this.noteDodgePlayed(target.id);
            }
          }
        }
      }
    }

    // F058 v1.2(spec §三/B9):贯石斧——「被目标角色使用的【闪】抵消时」可弃两张
    // 强制命中。从闪窗块内提升到与闪窗块平级(dodged 置真含两条路径:①闪窗②八卦阵
    // 判红——旧码嵌在 if(!dodged) 闪窗块内,八卦判红短路整块,贯石斧永不触发=B9 红)。
    // 落位约束:它改判 dodged=false 令原杀照常落地,必须先于原杀 cardEffect/cardResolved
    // 结果 emit(否则 B9 窗开了但叙事倒挂)。
    // N-F058-G 根因修(reviewer 回审自查项,预审探针 G1-G4 debug trace 实证):
    // 雷击 judge→damage 全链经 trackPendingChain fire-and-forget(V2-G,useCard 终点
    // 才 drain)——不 drain 则控制权提前回到此处,活态守卫读到中途态(预审 trace 实证
    // 贯石斧窗插在濒死求桃遍历中间弹出:hp 已 0 而 isDead 未置位)。官方时序=插入结算
    // (雷击判定→伤害→濒死→死亡/终局)完全落定后才回到原杀事件流,后处理评估必须
    // 等 drain。守卫(下方 isRunning/双活检查)在此之后读到真实终态。
    // N-F058-R2:武器后处理评估点改 deep drain——旧 drainPendingChains 的 splice 消费
    // 有并发盲区(链被 damage() 内层 drain 实例 splice 走后此处读到空队列提前返回,
    // R2a/R2b trace 实锤:铁索传导死亡晚于守卫评估)。drainAllChainsSettled 等到全部
    // 在途链落定(含被并发实例持有的),守卫读真实终态。
    await this.game.drainAllChainsSettled();

    // N-F058-G 活态守卫(reviewer 回审自查项 0001797046169075,预审探针 G1/G3 坐实):
    // 闪窗/八卦 await 链中 noteDodgePlayed 可触发雷击(张角 selfSource)——插入伤害
    // 致死 source/target 或反贼全灭终局 finished 后,武器后处理窗照弹=死人窗/终局后
    // 窗(F059 enterDyingState 同族病)。官方死亡/终局结算后原杀事件流不继续,后处理
    // 全链不开窗;G5 对照(雷击放弃人活局 running)验证守卫不误伤正常触发路径。
    if (
      dodged &&
      this.game.getStatus() === 'running' &&
      !source.isDead &&
      !target.isDead &&
      source.equipment.weapon?.name === '贯石斧'
    ) {
      const forcedHit = await this.tryGuanshiAxeForce(source, target);
      if (forcedHit) {
        dodged = false;
      }
    }

    if (!dodged && source.equipment.weapon?.name === '雌雄双股剑' && source.gender !== target.gender) {
      await this.tryCixiongEffect(source, target);
    }

    // N-F058-2:杀结算结果单点 emit——armor 仅在「八卦判红且未被贯石斧改判」时附带
    // (B7 每杀一 cardEffect 叙事在八卦路径成立;R3a/R3b 钉)。
    this.game.getEventBus().emit('cardEffect', {
      source: source.id,
      target: target.id,
      cardName: card.name,
      dodged,
      ...(dodged && baguaDodged ? { armor: '八卦阵' as const } : {}),
    });

    const damageDealt: DamageInfo[] = [];
    if (!dodged) {
      const element = card.subType === 'fire' ? 'fire' as const : card.subType === 'thunder' ? 'thunder' as const : 'normal' as const;
      // F052 义绝♥️杀+1(实勘c 加性展开):酒三元改 1+酒+义绝——义绝黑牌目标
      // (yijueSlashBonusPairs pair 键控,加成只归锁定发起者)吃发起者♥️杀时+1;
      // OQ2 定案与酒叠加(三者同中=3,突变刀专钉);花色条件在消费点判(转化杀
      // 素材花色随素材,C5 同源),响应窗打出面零触碰(官方「使用」语义)。
      const yijueBonus = card.suit === 'heart' && hasYijueBonusPair(this.game, source.id, target.id);
      const dmg: DamageInfo = {
        source: source.id,
        target: target.id,
        amount: 1 + (wineBonus ? 1 : 0) + (yijueBonus ? 1 : 0),
        element,
        cardId: card.id,
        cardName: card.name,
      };
      // F001 #5 E2E 首跑发现(V2-D 同族断点):damage() 是 async(濒死链跨微任务),
      // 不 await 则 useCard 在濒死结算中途提前 settle——server 端 .then 广播的是
      // hp<=0 中间态,救活/死亡终态永不下发(socket 真实流实证)。与 V2-D 闪电
      // 改正规 damage 链同一语义:调用方 await 观察到濒死链落定。
      await this.game.damage(dmg);
      damageDealt.push(dmg);

      if (source.equipment.weapon?.name === '麒麟弓') {
        await this.tryQilinBowDisarm(source, target);
      }
    }

    this.game.getEventBus().emit('cardResolved', {
      source: source.id,
      target: target.id,
      cardName: card.name,
      dodged,
    });

    // F058(青龙追杀=完整再使用,spec §三/§四#1/B7-B13):追杀=对目标「使用一张【杀】」
    // 的完整使用事件——目标可再出闪、闪掉后链式再追(内层 resolveSlashSingleTarget
    // 青龙块递归)、流离/无双/八卦/雷击/藤甲/铁索全链经 resolveVirtualSlash 自动生效。
    // 落位(v1.2 事件序修注):原杀 cardEffect(dodged:true)+cardResolved(dodged:true)
    // 落定**之后**才触发(B7 防倒挂——旧码在 emit 前递归,事件序成「追杀 cardEffect
    // → 原杀 cardEffect」);dodged 置真含八卦判红路径(B8:旧码嵌在闪窗块内,八卦路径
    // 短路整块,青龙窗永不触发)。返回值不再翻转 dodged:原杀记 dodged=true,伤害由
    // 追杀自身结算(官方叙事=原杀被闪抵消+独立一次追杀使用,B7:cardUsed×2 /
    // cardEffect 先 dodged=true 后命中)。
    // N-F058-G 同款活态守卫(预审探针 G2/G4 坐实:雷击打死 source/唯一反贼终局后
    // 追杀窗照弹):死人不开追杀窗、终局后不开追杀窗。
    if (
      dodged &&
      this.game.getStatus() === 'running' &&
      !source.isDead &&
      !target.isDead &&
      source.equipment.weapon?.name === '青龙偃月刀'
    ) {
      await this.tryQinglongSlash(source, target);
    }

    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  private resolveDodge(_ctx: UseCardContext): UseCardResult {
    return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private resolvePeach(ctx: UseCardContext): UseCardResult {
    const { source } = ctx;
    this.game.heal({ source: source.id, target: source.id, amount: 1 });
    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  /**
   * F010 M1 酒·语义①增益(批1):出牌阶段对自己使用——本回合下一张【杀】伤害+1。
   * 双 extraState 轴生命周期刻意分离(单键会塌缩语义):
   * - wineUsedThisTurn:限一次门,整回合保持(canUseCard 门面),回合边界清理;
   * - wineBonusPending:待消费增益,resolveSlash 消费即清(被闪抵消同耗),回合边界同清。
   * 分离原因:增益消费后同回合仍不得再出第二张酒(官方"每回合限一次"),两轴不同生命周期。
   * 主卡守恒:酒非 keeper,resolve() 既有管廊结算后入弃牌堆(用后即弃)。
   * 语义②濒死自救不在此处——走 Game.askForPeach 独立轴(O-b 定案),不设本状态。
   */
  private resolveWine(ctx: UseCardContext): UseCardResult {
    const { source } = ctx;
    this.game.setExtraState('wineUsedThisTurn', 1);
    this.game.setExtraState('wineBonusPending', 1);
    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private resolveExNihilo(ctx: UseCardContext): UseCardResult {
    const { source } = ctx;
    this.game.drawCards(source.id, 2);
    return { resolved: true, damageDealt: [], cardsDrawn: 2, cancelled: false };
  }

  private async resolveDuel(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, targets, card } = ctx;
    const target = targets[0];
    if (!target) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });

    const damageDealt: DamageInfo[] = [];
    const loser = await this.duelLoop(source, target);
    if (loser) {
      const dmg: DamageInfo = { source: loser.id === source.id ? target.id : source.id, target: loser.id, amount: 1, element: 'normal', cardId: card.id, cardName: card.name };
      await this.game.damage(dmg);
      damageDealt.push(dmg);
    }

    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  /**
   * F010 M2 火攻(批2):出牌阶段对一名有手牌的其他角色 → 目标展示一张手牌 →
   * 使用者可弃一张同花色手牌 → 目标受 1 点火焰伤害(element:'fire')。
   * 双窗编排(通道不含规则,合法性引擎权威):
   * - 窗1 展示(官方"目标角色展示一张手牌",必须展示):结构化选牌窗复用
   *   chooseFromRevealed 通道(payload=目标手牌视图,title 区分火攻语义);
   *   缺省/非法选择引擎兜底首张(官方必须展示,不得放弃,参照五谷兜底先例)。
   * - 窗2 弃牌(官方"可以"=可选):respondCard types:['all']+suits 轴——
   *   client 据 suits 置灰,takeResponseCard 两轴权威校验(在手+同花色),
   *   异花色/伪造 id=未弃牌,零伤害不误耗真牌(V2-F provider 不可信原则)。
   * 无距离轴;主卡非 keeper,resolve() 既有管廊结算后入弃牌堆;无懈窗口由
   * resolve() 的 trick 分支天然覆盖(抵消则双窗全不发生)。
   */
  private async resolveFireAttack(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card, targets } = ctx;
    const target = targets[0];
    if (!target || target.hand.length === 0) {
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });

    const { shownCard } = await this.responseManager.askForFireAttackShow(target, this.game);
    if (!shownCard) {
      return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    const discardResponse = await this.responseManager.askForFireAttackDiscard(
      source,
      this.game,
      shownCard,
    );
    // V2-F 单点权威校验:异花色/伪造 id = 未弃牌(不误耗真牌,官方"不弃→无事发生")
    const discarded = discardResponse.card
      ? await this.game.takeResponseCard(source.id, discardResponse.card.id, {
          types: ['all'],
          suits: [shownCard.suit],
        })
      : undefined;

    const damageDealt: DamageInfo[] = [];
    if (discarded) {
      const dmg: DamageInfo = {
        source: source.id,
        target: target.id,
        amount: 1,
        element: 'fire',
        cardId: card.id,
        cardName: card.name,
      };
      await this.game.damage(dmg);
      damageDealt.push(dmg);
    }

    this.game.getEventBus().emit('cardResolved', {
      source: source.id,
      target: target.id,
      cardName: card.name,
      suitMatched: discarded !== undefined,
    });

    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  /**
   * F010 M3(批3):铁索连环——对 1-2 名目标逐个横置/重置切换(Player.isChained toggle)。
   * 无懈窗由 resolve() 统一入口自动继承(trick 非 keeper 主卡守恒同管廊);传导语义
   * 不在本方法——伤害发生时 Game.damage() 单点 hook 才是传导触发位(闪电/火攻/属性杀
   * 全覆盖,见 resolveChainDamage)。
   */
  private resolveIronChain(ctx: UseCardContext): UseCardResult {
    const { source, card, targets } = ctx;
    if (targets.length === 0) {
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    // F054 奋威守卫(B3 形态:循环头、先于 cardTargeted emit;跳过=不横置,可见标记
    // 藤甲 negated 同款)。skipSet 空时零开销(存量零行为差)。
    const skipSet = new Set(ctx.fenweiSkippedIds ?? []);
    for (const target of targets) {
      if (skipSet.has(target.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: target.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
        continue;
      }
      this.game.getEventBus().emit('cardTargeted', {
        source: source.id,
        target: target.id,
        cardId: card.id,
        cardName: card.name,
      });
      target.isChained = !target.isChained;
      this.game.getEventBus().emit('cardEffect', {
        source: source.id,
        target: target.id,
        cardName: card.name,
        chained: target.isChained, // true=横置 false=重置(client 状态标记消费)
      });
    }

    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private async resolveBarbarianInvasion(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card } = ctx;
    const damageDealt: DamageInfo[] = [];

    // F054 奋威守卫(B3:先于 cardTargeted emit;跳过=无需出杀,免伤)
    const fenweiSkip = new Set(ctx.fenweiSkippedIds ?? []);
    for (const player of this.game.getAlivePlayers()) {
      if (player.id === source.id) continue;
      if (fenweiSkip.has(player.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
        continue;
      }

      this.game.getEventBus().emit('cardTargeted', {
        source: source.id,
        target: player.id,
        cardId: card.id,
        cardName: card.name,
      });

      // F010 M4(批3):藤甲佩戴者免疫南蛮入侵——不进响应窗、不吃伤(官方锁定技)
      if (player.equipment.armor?.name === '藤甲') {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          armor: '藤甲',
        });
        continue;
      }

      // F046 批1:持技主公先走势力代出窗链(打出轴),未发动回退自身窗(AC-4)
      const slashCard = await this.askSlashWithFactionPlay(player, () =>
        this.responseManager.askForSlashForBarbarian(player, this.game));
      if (slashCard === undefined) {
        const dmg: DamageInfo = { source: source.id, target: player.id, amount: 1, element: 'normal', cardId: card.id, cardName: card.name };
        await this.game.damage(dmg);
        damageDealt.push(dmg);
      }
    }

    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  private async resolveArrowRain(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card } = ctx;
    const damageDealt: DamageInfo[] = [];

    // F054 奋威守卫(B3:先于 cardTargeted emit;跳过=无需出闪,免伤)
    const fenweiSkip = new Set(ctx.fenweiSkippedIds ?? []);
    for (const player of this.game.getAlivePlayers()) {
      if (player.id === source.id) continue;
      if (fenweiSkip.has(player.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
        continue;
      }

      this.game.getEventBus().emit('cardTargeted', {
        source: source.id,
        target: player.id,
        cardId: card.id,
        cardName: card.name,
      });

      // F010 M4(批3):藤甲佩戴者免疫万箭齐发——同南蛮免疫轴
      if (player.equipment.armor?.name === '藤甲') {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          armor: '藤甲',
        });
        continue;
      }

      // F046 批2:万箭闪窗同走势力代出(护驾)+自身回退,三窗单一入口(F014 纪律)
      const dodgeCard = await this.askDodgeWithFactionPlay(player, () =>
        this.responseManager.askForDodgeForArrowRain(player, this.game));
      if (dodgeCard === undefined) {
        const dmg: DamageInfo = { source: source.id, target: player.id, amount: 1, element: 'normal', cardId: card.id, cardName: card.name };
        await this.game.damage(dmg);
        damageDealt.push(dmg);
      } else {
        // 张角②:万箭响应打出闪同雷击触发面(与杀路径同批补事件)
        await this.noteDodgePlayed(player.id);
      }
    }

    return { resolved: true, damageDealt, cardsDrawn: 0, cancelled: false };
  }

  private resolvePeachGarden(ctx: UseCardContext): UseCardResult {
    const { source, card } = ctx;
    // F054 奋威守卫(本分支无 cardTargeted emit,守卫即 heal 门;跳过=不回复)
    const fenweiSkip = new Set(ctx.fenweiSkippedIds ?? []);
    for (const player of this.game.getAlivePlayers()) {
      if (fenweiSkip.has(player.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
        continue;
      }
      if (player.hp < player.maxHp) {
        this.game.heal({ source: source.id, target: player.id, amount: 1 });
      }
    }
    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  /**
   * operator 6连:过拆/顺牵选牌流。官方口径=使用者点名目标角色可见牌(装备区/判定区);
   * 手牌不可见,官方=随机一张(HAND_RANDOM_PICK 哨兵,隐藏信息随机保留)。
   * 分层:人类出 chooseFromZone 选区窗,AI 由 AutoResponseProvider 按策略自动应答
   * (优先拆装备区战斗资产 > 随机手牌 > 判定区垫底——目标判定区的延时锦囊对使用者
   * 是"已生效的有利牌",拆了反而资敌);非法/超时回落全区间随机(旧行为兼容)。
   */
  private async pickRemovalTarget(
    source: Player,
    target: Player,
    verb: string
  ): Promise<{ cardId: string; zone: string; slot?: string } | undefined> {
    const removable = this.getRemovableCards(target);
    if (removable.length === 0) return undefined;

    const visible = removable
      .filter((r) => r.zone !== 'hand')
      .map((r): import('@sanguosha/shared').PromptCardView | null => {
        const card = r.zone === 'equipment'
          ? target.equipment[r.slot as keyof typeof target.equipment]
          : target.judgeCards.find((c) => c.id === r.cardId);
        return card
          ? { id: card.id, name: card.name, suit: card.suit, number: card.number, type: card.type, subType: card.subType, zone: r.zone }
          : null;
      })
      .filter((v): v is import('@sanguosha/shared').PromptCardView => !!v);
    const allowHand = removable.some((r) => r.zone === 'hand');

    const { chosenCardId } = await this.responseManager.askForZoneRemoval(source, this.game, {
      targetName: heroDisplayNameOf(target, this.game),
      verb,
      visible,
      allowHandPick: allowHand,
    });

    if (chosenCardId && chosenCardId !== HAND_RANDOM_PICK) {
      // P3a(review 7d49f7e): 显式点名只认可见区(装备/判定)。手牌是隐藏信息,官方只能
      // 走哨兵随机——removable 含 hand 引用,不收紧则恶意客户端可发手牌 cardId 点名指定。
      const hit = removable.find((r) => r.cardId === chosenCardId && r.zone !== 'hand');
      if (hit) return hit;
    }
    if (chosenCardId === HAND_RANDOM_PICK && allowHand) {
      const handRefs = removable.filter((r) => r.zone === 'hand');
      return handRefs[Math.floor(Math.random() * handRefs.length)]; // 隐藏信息,官方=随机
    }
    // 无应答/非法 → 旧行为兜底(全区间随机)
    return removable[Math.floor(Math.random() * removable.length)];
  }

  private async resolveDismantle(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, targets, card } = ctx;
    const target = targets[0];
    if (!target) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });

    const toRemove = await this.pickRemovalTarget(source, target, '过河拆桥');
    if (toRemove) {
      if (toRemove.zone === 'hand') {
        this.game.discardCards(target.id, [toRemove.cardId]);
      } else if (toRemove.zone === 'equipment') {
        const equip = target.equipment[toRemove.slot as keyof typeof target.equipment];
        if (equip) {
          this.game.discardCards(target.id, [equip.id]);
          target.equipment[toRemove.slot as keyof typeof target.equipment] = undefined as never;
        }
      } else if (toRemove.zone === 'judge') {
        const idx = target.judgeCards.findIndex((c) => c.id === toRemove.cardId);
        if (idx !== -1) {
          const [removed] = target.judgeCards.splice(idx, 1);
          // F001 #7/O1: 已离判定区的牌三区查无,discardCards 会静默 no-op——直入堆
          // §7.6(P7):出口回归实体素材牌(转化虚拟乐被拆=实体♦杀入堆)
          this.game.discardToPile(removed.materialCard ?? removed);
        }
      }
    }

    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private async resolveSnatch(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, targets, card } = ctx;
    const target = targets[0];
    if (!target) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    const dist = this.getDistance(source, target);
    if (dist > 1) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });

    const toRemove = await this.pickRemovalTarget(source, target, '顺手牵羊');
    if (toRemove) {
      if (toRemove.zone === 'hand') {
        const idx = target.hand.findIndex((c) => c.id === toRemove.cardId);
        if (idx !== -1) {
          const [stolen] = target.hand.splice(idx, 1);
          source.hand.push(stolen);
        }
      } else if (toRemove.zone === 'equipment') {
        const equip = target.equipment[toRemove.slot as keyof typeof target.equipment];
        if (equip) {
          target.equipment[toRemove.slot as keyof typeof target.equipment] = undefined as never;
          source.hand.push(equip);
          // F026 债3:顺牵牵走装备=目标「失去装备区里的牌」(进攻击者手区非弃牌堆,
          // 不经 discardCards 咽喉,独立 emit)
          this.game.getEventBus().emit('equipLost', {
            player: target.id,
            cardId: equip.id,
            cardName: equip.name,
            slot: toRemove.slot,
          });
        }
      } else if (toRemove.zone === 'judge') {
        // V2-E:官方口径顺手牵羊可拿判定区牌(乐不思蜀/闪电随牌易主)——canUse 经
        // hasRemovableCards 放行判定区,resolve 却只处理 hand/equipment → 选中即落空。
        // 拿走的牌进攻击者手区(非攻击者判定区),离判定区后该延时锦囊不再结算。
        // §7.6(P3):出口回归实体素材牌——拿走转化虚拟乐=得到实体♦杀(旧码得虚拟
        // 乐,可当真乐再使用=规则违反放大)。
        const idx = target.judgeCards.findIndex((c) => c.id === toRemove.cardId);
        if (idx !== -1) {
          const [stolen] = target.judgeCards.splice(idx, 1);
          source.hand.push(stolen.materialCard ?? stolen);
        }
      }
    }

    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private resolveNullify(_ctx: UseCardContext): UseCardResult {
    return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private async resolveBountifulHarvest(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card } = ctx;
    const alivePlayers = this.game.getAlivePlayers();
    const count = alivePlayers.length;

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: source.id,
      cardId: card.id,
      cardName: card.name,
    });

    const revealedCards: Card[] = this.game.drawCards(source.id, count);
    for (const c of revealedCards) {
      const idx = source.hand.findIndex((h) => h.id === c.id);
      if (idx !== -1) source.hand.splice(idx, 1);
    }

    const sourceIdx = alivePlayers.findIndex((p) => p.id === source.id);

    // F054 奋威守卫(B3 形态:索引循环跳过该索引,先于择牌询问;跳过=不参与择牌;
    // OQ4 裁定:张数不变(count=alivePlayers.length 不减)、余牌照旧入弃堆)
    const fenweiSkip = new Set(ctx.fenweiSkippedIds ?? []);
    for (let i = 0; i < count; i++) {
      const playerIdx = (sourceIdx + i) % alivePlayers.length;
      const player = alivePlayers[playerIdx];

      if (revealedCards.length === 0) break;

      if (fenweiSkip.has(player.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: player.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
        continue;
      }

      const choice = await this.responseManager.askForBountifulHarvestChoice(
        player,
        this.game,
        revealedCards
      );

      const chosenCard = choice.card;
      if (chosenCard) {
        const cardIdx = revealedCards.findIndex((c) => c.id === chosenCard.id);
        if (cardIdx !== -1) {
          const [picked] = revealedCards.splice(cardIdx, 1);
          player.hand.push(picked);
          this.game.getEventBus().emit('cardResolved', {
            source: source.id,
            player: player.id,
            cardId: picked.id,
            cardName: card.name,
            phase: 'bountifulHarvest',
          });
        }
      }
    }

    for (const remaining of revealedCards) {
      // F001 #7/O1: 亮出牌已被扣离手牌区,discardCards 三区查无会静默 no-op——直入堆
      this.game.discardToPile(remaining);
    }

    return { resolved: true, damageDealt: [], cardsDrawn: count, cancelled: false };
  }

  private async resolveBorrowSword(ctx: UseCardContext): Promise<UseCardResult> {
    const { source, card, targets } = ctx;
    // operator 6连:官方双目标——targets=[持械者, 被杀者(使用者点名)]。
    const target = targets[0];
    const victim = targets[1];
    if (!target || !victim) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    if (!target.equipment.weapon) {
      return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    // F054 奋威守卫(B3 形态:非循环双轴判,先于 cardTargeted emit)。OQ3 裁定档:
    // 子集含持械者=不出杀、不收武器;含被杀者=暂定整牌不问杀、不收武器(置信低,
    // 翻转成本=一个分支+一枚钉;随 BWIKI `奋威/甘宁` 复采落收官目验清单)。
    const fenweiSkip = new Set(ctx.fenweiSkippedIds ?? []);
    if (fenweiSkip.has(target.id) || fenweiSkip.has(victim.id)) {
      if (fenweiSkip.has(target.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: target.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
      }
      if (fenweiSkip.has(victim.id)) {
        this.game.getEventBus().emit('cardEffect', {
          source: source.id,
          target: victim.id,
          cardName: card.name,
          negated: true,
          fenwei: true,
        });
      }
      return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    this.game.getEventBus().emit('cardTargeted', {
      source: source.id,
      target: target.id,
      cardId: card.id,
      cardName: card.name,
    });

    // F046 批1:持技主公先走势力代出窗链(使用轴:代出杀视为刘备使用,打借刀指定
    // 目标),未发动回退自身窗(AC-4)
    // R6(reviewer 判定书 §三 P3,裁定:做):借刀自出杀=使用轴事件(resolveVirtualSlash
    // 内层单点记 slashUsed),打出轴传 false 不双记(D2/D3 全使用轴口径统一;R6 钉)。
    const slashCard = await this.askSlashWithFactionPlay(
      target,
      () => this.responseManager.askForSlashForBorrowSword(target, this.game),
      { recordSlashPlay: false },
    );
    if (slashCard === undefined) {
      const weapon = target.equipment.weapon;
      target.equipment.weapon = undefined as never;
      source.hand.push(weapon);
      // F026 债3:借刀收缴武器=持械者「失去装备区里的牌」(直写卸槽独立 emit)
      this.game.getEventBus().emit('equipLost', {
        player: target.id,
        cardId: weapon.id,
        cardName: weapon.name,
        slot: 'weapon',
      });
      this.game.getEventBus().emit('cardResolved', {
        source: source.id,
        target: target.id,
        cardName: card.name,
        weaponTaken: true,
      });
      return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
    }

    const actualTarget = this.game.getPlayer(victim.id);
    if (actualTarget) {
      // F058 D3 并批(spec §三 cardUsed 口径定案):使用轴的杀一律发 cardUsed、打出轴
      // (决斗/南蛮响应)不发——借刀持械者自出杀=使用轴,旧码直接 resolveSlash 绕过
      // useCard 前置 emit=零 cardUsed,与追杀经 resolveVirtualSlash 自带 emit 形成
      // 回放不对称(r6 探针 B12 一手实证;cardUsed 唯一消费方=client ReplayScreen
      // 回放渲染,零游戏逻辑面)。同 resolveVirtualSlash 型制前置 emit 后走既有结算;
      // 牌已真牌离手落堆(askSlashWithFactionPlay→takeResponseCard 单源),严禁再
      // discardToPile。追杀新流程借此同路径自动覆盖借刀场景(B11:追杀窗问杀使用者、
      // 目标可再闪、无回合/阶段门)。
      const slashResult = await this.resolveVirtualSlash(target, slashCard, [actualTarget]);
      this.game.getEventBus().emit('cardResolved', {
        source: source.id,
        target: target.id,
        cardName: card.name,
        slashUsed: true,
        slashTarget: victim.id,
      });
      return slashResult;
    }

    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private resolveLightning(ctx: UseCardContext): UseCardResult {
    const { source, targets } = ctx;
    // F006b:空目标=官方免选路径,回落 source(使用者自己);显式自目标直取。
    // (canUseCard 已保证 targets 要么空要么恰为自指,不存在挂他人到达此处)
    const target = targets[0] ?? source;
    if (!target) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    target.judgeCards.push(ctx.card);
    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private placeDelayedTrick(ctx: UseCardContext): UseCardResult {
    const { targets } = ctx;
    const target = targets[0];
    if (!target) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    target.judgeCards.push(ctx.card);
    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  private async tryGuanshiAxeForce(source: Player, target: Player): Promise<boolean> {
    if (source.hand.length < 2) return false;

    const prompt: import('@sanguosha/shared').GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(source, this.game)} 的贯石斧触发，是否弃2张牌强制命中？`,
      cardFilter: { types: ['all'] as any },
      minCards: 2,
      maxCards: 2,
      timeout: 15,
    };

    const response = await this.responseManager.getProvider().askForResponse(prompt, source, this.game);

    // N-F058-1 R1c(reviewer 复审判定书 §一·5):await 窗期间状态可能漂移(插入链
    // /异步结算致死亡/终局)——应答回来先复检活态再消费,漂移后不弃牌不强命
    // (false=不强制命中,原杀保持 dodged 叙事)。
    if (this.game.getStatus() !== 'running' || source.isDead || target.isDead) {
      return false;
    }

    if (response.type === 'none' || !source.hand.length) return false;

    if (source.hand.length >= 2) {
      const toDiscard = source.hand.slice(0, 2);
      this.game.discardCards(source.id, toDiscard.map((c) => c.id));
      return true;
    }

    return false;
  }

  /**
   * 体验优化③(BACKLOG 2026-08-31): 麒麟弓官方口径双源核实(2026-09-03,官方原文
   * +三国杀官方国站国战页同文):「当你使用【杀】对目标角色造成伤害时,你可以弃置
   * 其装备区里的一张坐骑牌。」Wiki FAQ 钉死:双马并存时弃哪张由使用者选择。
   * 旧实现两处偏差:无条件自动发动(官方"可以"=可选)、固定弃 +1 马(官方使用者任选)。
   * 实现走 operator 6连 chooseFromZone 选区窗一步合一——候选=目标坐骑,选一张=
   * 发动并弃置;pass/超时/不在候选集=不发动(官方"可以"的否定面,无旧随机兜底——
   * 与过拆"必拆"语义不同,麒麟弓是否决权在手的可选发动)。AI 复用 AutoResponseProvider
   * 装备区优先策略自动发动(拆马纯有利)。
   */
  private async tryQilinBowDisarm(source: Player, target: Player): Promise<void> {
    const horses = [target.equipment.horsePlus, target.equipment.horseMinus].filter(
      (c): c is NonNullable<typeof c> => !!c,
    );
    if (horses.length === 0) return;

    const visible: import('@sanguosha/shared').PromptCardView[] = horses.map((c) => ({
      id: c.id,
      name: c.name,
      suit: c.suit,
      number: c.number,
      type: c.type,
      zone: 'equipment',
    }));

    const { chosenCardId } = await this.responseManager.askForZoneRemoval(source, this.game, {
      targetName: heroDisplayNameOf(target, this.game),
      verb: '麒麟弓',
      visible,
      allowHandPick: false,
    });

    if (!chosenCardId) return;
    const toRemove = horses.find((c) => c.id === chosenCardId);
    if (!toRemove) return;

    this.game.discardCards(target.id, [toRemove.id]);

    if (toRemove === target.equipment.horsePlus) {
      target.equipment.horsePlus = undefined as never;
    } else {
      target.equipment.horseMinus = undefined as never;
    }

    this.game.getEventBus().emit('cardResolved', {
      source: source.id,
      target: target.id,
      cardName: '麒麟弓',
      disarmed: toRemove.id,
    });
  }

  private async tryQinglongSlash(source: Player, target: Player): Promise<boolean> {
    // F057(青龙偃月刀窗转化轴,F055 §7.5 OQ 独立小批兑现):三阻断收口——
    // ①预门扩面:真名杀或可转化出杀;
    // ②窗迁 ResponseManager.askForQinglongSlash:transformOptions 经
    //   withTransformOptions 单点注入(与杀/闪/桃窗同族形态,client 零改动);
    // ③第 4 参透传 response.asName(R2 同款,f055-response-asname-relay 同族;
    //   H2 两刀在场:具名窗 gate(types 非空非 'all')+虚拟牌对窗复检,真名应答
    //   asName=undefined 走原路零迁移)。
    // N-F057-1 修单(reviewer 判定书 000066):预门谓词与设计意图等价化——
    // spec 写「有真杀或可转化为杀素材」,旧实现 deriveTransformOptions(...).length>0
    // 是轴级(只遍历英雄 playAs 轴对窗 filter 匹配,从不扫素材)→「有技无材」死窗
    // (Y2:关羽只剩♠无懈可击,窗照样开=真人干等 timeout/AI 空转)。修后=素材级:
    // 手牌+装备区存在任一 authorizeTransform(player,card,'杀',zone) 授权成立的牌
    // (授权单点同源,zones/色/花色/名轴/失效轴一次到位;纯函数,手牌≤20×技能数,
    // 代价可忽略)。轴级函数保留在下发面(withTransformOptions prompt 注记,应答
    // 合法性仍由 takeResponseCard 授权单点复检,窗不开=死窗不发生)。
    // F218 信源(spec F057 §二 claim ledger):官方规则集3.0 装备牌页青龙条目
    // 「你可以对其使用【杀】(无距离限制)」+太史慈例=追杀是完整一次「使用一张
    // 【杀】」事件,转化杀(武圣/龙胆)与真名杀同判,零「限真名」条款。
    // F058(spec §三,本批收口「追杀=完整再使用」):消耗成功后走 resolveVirtualSlash
    // 全链——目标可再闪(B1)、闪掉后链式再追(B2/太史慈例)、酒只绑原杀(B3)、元素
    // 属性随追杀牌本身(B4 藤甲重判)、雷击打出闪事实(B6)、无双每杀各需两闪(B12)、
    // 火杀铁索传导(B13)、流离对追杀生效(B10/马岱大乔例)、cardUsed 独立叙事(B7)。
    // 「无距离限制」只豁免距离不豁免目标合法性(C3/B5):resolveVirtualSlash 不经
    // canUseCard → 空城门(cannotBeTarget 修改器)在此显式补——目标打出最后一张闪
    // 入空城后窗不开、素材不误耗;链式每轮重入本预门,自然覆盖中链入空城形态。
    if (this.hasCannotBeTargetModifier(target, '杀')) {
      return false;
    }
    const slashFilter = { types: ['slash'] };
    const hasTrueSlash = source.hand.some((c) => c.name === '杀');
    const hasTransformableMaterial =
      source.hand.some((c) => this.game.authorizeTransform(source, c, '杀', 'hand') !== undefined) ||
      (['weapon', 'armor', 'horsePlus', 'horseMinus'] as const).some((slot) => {
        const eq = source.equipment[slot];
        return eq !== undefined && this.game.authorizeTransform(source, eq, '杀', 'equip') !== undefined;
      });
    if (!hasTrueSlash && !hasTransformableMaterial) {
      return false;
    }

    const response = await this.responseManager.askForQinglongSlash(source, this.game);
    if (response.type === 'none' || !response.card) return false;

    // N-F058-1 R1c(reviewer 复审判定书 §一·5,r9 探针实锤):追杀窗 await 期间目标
    // 可能失去手牌入空城/死亡/局终局——应答回来先复检活态与空城再消耗素材,漂移后
    // 不耗杀不追杀(空城谓词与上方预门 L1817 同源,链式每轮重入自然覆盖中链漂移)。
    if (
      this.game.getStatus() !== 'running' ||
      source.isDead ||
      target.isDead ||
      this.hasCannotBeTargetModifier(target, '杀')
    ) {
      return false;
    }

    // V2-F 残留收口:存在性 gate 升两轴——takeResponseCard 验在手+名匹配,真手牌冒名
    // (拿闪冒充追加杀)不再通过;失败=没追加杀。F057 asName 透传后冒名仍被拒:
    // 真名牌 material 滤不过 + 伪造 asName 走 authorizeTransform 授权单点拒(无技载体)
    // F058 记账迁移(spec §三):第 5 参 { recordSlashPlay:false }——追杀素材消耗
    // 不记 F021 打出轴(slashPlayedThisTurn),使用轴由内层 resolveSlash 单点记账,
    // 不双记(D2/M4)。
    const removed = await this.game.takeResponseCard(
      source.id,
      response.card.id,
      slashFilter,
      response.asName,
      { recordSlashPlay: false },
    );
    if (!removed) return false;

    // F046 纪律沿用:牌已真牌离手落堆(takeResponseCard 单源),严禁再 discardToPile
    // (双入堆=弃牌堆同 id 状态分裂)。resolveVirtualSlash 前置 emit cardUsed(使用轴
    // 可观测面)后 resolveSlash 全链结算(次数门/射程门天然豁免=不经 canUseCard,
    // 官方「并非于出牌阶段空闲时间点…不需考虑次数限制」+「无距离限制」对位)。
    await this.resolveVirtualSlash(source, removed, [target]);
    return true;
  }

  private async tryCixiongEffect(source: Player, target: Player): Promise<void> {
    const prompt: import('@sanguosha/shared').GamePrompt = {
      type: 'chooseTarget',
      message: `${heroDisplayNameOf(source, this.game)} 的雌雄双股剑触发，令 ${heroDisplayNameOf(target, this.game)} 选择：弃一张牌或让你摸一张牌`,
      minTargets: 0,
      maxTargets: 0,
      timeout: 15,
    };

    const response = await this.responseManager.getProvider().askForResponse(prompt, target, this.game);
    if (response.type === 'none') {
      this.game.drawCards(source.id, 1);
    } else {
      if (target.hand.length > 0) {
        const card = target.hand[0];
        this.game.discardCards(target.id, [card.id]);
      } else {
        this.game.drawCards(source.id, 1);
      }
    }
  }

  /**
   * F014:打出闪事实单点收口——①cardResolved 事件(triggerSkills 分发面,非标记技
   * 照旧自动链)②askTarget 标记技显式询问(Game.triggerAskTargetSkills,雷击官方
   * 「你可以令一名其他角色」双决策点)。三补发点(杀首闪/无双次闪/万箭)全经此,
   * 未来闪路径单一入口(侦察实证 12ae3a1「两处」漏计无双次闪,收口后不再漏)。
   * 同一事件对象贯通:emit 返回 GameEvent,询问链直接消费(triggerSkills 与本
   * 询问链互斥——askTarget 标记技已在分发点门禁摘除,无双结算)。
   */
  private async noteDodgePlayed(dodgerId: string): Promise<void> {
    const event = this.game.getEventBus().emit('cardResolved', {
      source: dodgerId,
      target: dodgerId,
      cardName: '闪',
    });
    await this.game.triggerAskTargetSkills(event);
  }

  private resolveEquip(ctx: UseCardContext): UseCardResult {
    const { source, card } = ctx;

    const slot = this.getEquipSlot(card);
    if (!slot) return { resolved: false, damageDealt: [], cardsDrawn: 0, cancelled: false };

    const currentEquip = source.equipment[slot as keyof typeof source.equipment];
    if (currentEquip) {
      this.game.discardCards(source.id, [currentEquip.id]);
    }

    const equipRecord = source.equipment as Record<string, Card | undefined>;
    equipRecord[slot] = card;

    this.game.getEventBus().emit('equipAfter' as any, {
      player: source.id,
      cardId: card.id,
      cardName: card.name,
      slot,
    });

    return { resolved: true, damageDealt: [], cardsDrawn: 0, cancelled: false };
  }

  /**
   * F001 Phase 1: 空城（诸葛亮）— cannotBeTarget 修改器检查。
   * 查询目标是否有 cannotBeTarget 修改器（限定 cardName 时需匹配），且 condition 满足（如无手牌）。
   */
  private hasCannotBeTargetModifier(target: Player, cardName: string): boolean {
    const resolver = this.game.getSkillResolver();
    const mods = resolver.getActiveModifiers(this.game, target, 'cannotBeTarget');
    for (const mod of mods) {
      if (mod.cardName && mod.cardName !== cardName) continue;
      if (mod.condition && !resolver.evaluateModifyCondition(this.game, target, mod.condition)) continue;
      return true;
    }
    return false;
  }

  /**
   * F001 Phase 1: 烈弓（黄忠）— forceHit 修改器检查。
   * 源玩家有 forceHit 修改器（限定 cardName 杀），且 condition（手牌数>=目标手牌数）满足时返回 true。
   */
  private hasForceHitModifier(source: Player, target: Player): boolean {
    const resolver = this.game.getSkillResolver();
    const mods = resolver.getActiveModifiers(this.game, source, 'forceHit');
    for (const mod of mods) {
      if (mod.cardName && mod.cardName !== '杀') continue;
      if (mod.condition && !resolver.evaluateModifyCondition(this.game, source, mod.condition, target.id)) continue;
      return true;
    }
    return false;
  }

  /**
   * F001 Phase 1: 无双（吕布）— requireMultipleDodge 修改器检查。
   * 源玩家有 requireMultipleDodge 修改器（限定 cardName 杀）时返回 true。
   */
  private hasRequireMultipleDodgeModifier(source: Player): boolean {
    const resolver = this.game.getSkillResolver();
    const mods = resolver.getActiveModifiers(this.game, source, 'requireMultipleDodge');
    for (const mod of mods) {
      if (mod.cardName && mod.cardName !== '杀') continue;
      return true;
    }
    return false;
  }

  /**
   * F052 武圣②(界关羽):♦️杀距离豁免判定单点——canUseCard 杀分支消费+AI 目标偏好
   * 同源(AIDecisionEngine.findBestTargets 杀 case),防双轴镜像漂移(relation.ts 同
   * 哲学)。花色条件在消费点判(modifier 只声明轴不带花色语义);suit 非 diamond 恒
   * false;修饰器读持有者 hero 的 skill.modify(界版专属,标准关羽零漂移)。
   */
  hasDiamondSlashUnlimitedRange(player: Player, suit: Card['suit'] | undefined): boolean {
    if (suit !== 'diamond') return false;
    const resolver = this.game.getSkillResolver();
    return (
      resolver.getActiveModifiers(this.game, player, 'diamondSlashUnlimitedRange').length > 0
    );
  }

  isInRange(source: Player, target: Player): boolean {
    const dist = this.getDistance(source, target);
    const range = this.getAttackRange(source);
    return dist <= range;
  }

  getDistance(source: Player, target: Player): number {
    if (source.id === target.id) return 0;

    const players = this.game.getAlivePlayers();
    const sourceIdx = players.findIndex((p) => p.id === source.id);
    const targetIdx = players.findIndex((p) => p.id === target.id);
    if (sourceIdx === -1 || targetIdx === -1) return Infinity;

    const n = players.length;
    const clockwise = (targetIdx - sourceIdx + n) % n;
    const counterclockwise = (sourceIdx - targetIdx + n) % n;
    let dist = Math.min(clockwise, counterclockwise);

    if (source.equipment.horseMinus) dist = Math.max(0, dist - 1);
    if (target.equipment.horsePlus) dist += 1;

    return dist;
  }

  getAttackRange(player: Player): number {
    if (player.equipment.weapon) {
      return player.equipment.weapon.range || 1;
    }
    return 1;
  }

  /**
   * F046 批1 响应面接入(决斗/南蛮/借刀三 ask 点共用):被问杀者先走势力代出窗链
   * (Game.tryFactionPlayForResponse:发动窗+扇出,杀轴 title '激将'),代出成功=视为
   * 其打出(返回代出真牌,已真牌离手落堆);未发动/全员未出=回退自身询问窗(AC-4
   * 回退轴)。返回 undefined=无杀(既有 V2-F 后果轴不变)。
   */
  private async askSlashWithFactionPlay(
    asked: Player,
    ownAsk: () => Promise<CardResponse>,
    opts?: { recordSlashPlay?: boolean },
  ): Promise<Card | undefined> {
    const contributed = await this.game.tryFactionPlayForResponse(asked.id, 'slash');
    if (contributed) return contributed;
    const response = await ownAsk();
    // V2-F: 单点权威校验——伪造/错名杀 = 无杀(旧守卫语义原样)
    // F055 复审 R2:补第 4 参透传 response.asName——杀窗(F032 批2 下发 transformOptions
    // 的具名窗)转化应答端到端成立(武圣红牌当杀打出面);真名应答 asName=undefined 走
    // 原路零迁移。H2 两刀(具名窗 gate+虚拟牌复检)在场,透传安全。
    // R6(reviewer 判定书 §三 P3):opts.recordSlashPlay 透传 takeResponseCard——
    // 借刀自出杀=使用轴事件(resolveVirtualSlash 内层单点记 slashUsed)传 false,
    // 不再跨轴双记 slashPlayed(南蛮/决斗响应窗=官方打出事实,缺省 true 不动)。
    return response.card
      ? await this.game.takeResponseCard(
          asked.id,
          response.card.id,
          { types: ['slash'] },
          response.asName,
          opts ? { recordSlashPlay: opts.recordSlashPlay } : undefined,
        )
      : undefined;
  }

  /**
   * F046 批2 响应面接入(闪轴,批1 杀轴同构):被问闪者先走势力代出窗链
   * (Game.tryFactionPlayForResponse 闪轴:发动窗+扇出,title '护驾'),代出成功=视为
   * 其打出闪(官方「视为你使用/打出」——张角②雷击事实归被问者,调用点
   * noteDodgePlayed 收口);未发动/全员未出=回退自身询问窗(AC-4 回退轴)。
   * 返回 undefined=无闪(既有 V2-F 后果轴不变)。三挂点=杀首闪/无双次闪/万箭
   * (F014 教训:闪路径单一入口,侦察漏计无双次闪不再重演)。
   */
  private async askDodgeWithFactionPlay(
    asked: Player,
    ownAsk: () => Promise<CardResponse>,
  ): Promise<Card | undefined> {
    const contributed = await this.game.tryFactionPlayForResponse(asked.id, 'dodge');
    if (contributed) return contributed;
    const response = await ownAsk();
    // V2-F: 单点权威校验——伪造/错名闪 = 未出闪(旧守卫语义原样)
    // F055 复审 R2:补第 4 参透传 response.asName——闪窗(F032 批2 下发 transformOptions
    // 的具名窗)转化应答端到端成立(龙胆杀当闪);真名应答 asName=undefined 走原路零迁移。
    return response.card
      ? await this.game.takeResponseCard(
          asked.id,
          response.card.id,
          { types: ['dodge'] },
          response.asName,
        )
      : undefined;
  }

  /**
   * F046 批1:势力代出虚拟消费(主动面:声明拦截/手动入口共用收口)——代出牌视为
   * 持有者使用。牌已真牌离手落堆(takeResponseCard 单源),此处 emit cardUsed(视为
   * 使用可观测面)后走 resolveSlash 既有结算(闪响应/防具/无双/流离全链生效,使用
   * 计数记持有者名下)。严禁再 discardToPile——双入堆=弃牌堆同 id 状态分裂
   * (gainDamageCard 教训在案)。
   */
  async resolveVirtualSlash(source: Player, card: Card, targets: Player[]): Promise<UseCardResult> {
    this.game.getEventBus().emit('cardUsed', {
      source: source.id,
      cardId: card.id,
      cardName: card.name,
      cardType: card.type,
      subType: card.subType,
      targetIds: targets.map((t) => t.id),
    });
    return await this.resolveSlash({ source, card, targets, responses: [] });
  }

  private async duelLoop(source: Player, target: Player): Promise<Player | null> {
    // 官方(规则集·决斗):「目标角色先打出【杀】，然后你与其轮流打出【杀】」——
    // 固定序 target→source 逐轮交替(T,S,T,S)。旧码换位写在轮尾 → 问序 T,S,S,T
    // (每轮边界连问同一人;reviewer 000039 探针实证:双方杀数相同时来源掉血,
    // 官方应为目标掉血,f055r2-review-probes P6/P6b 钉)。
    for (let i = 0; i < 100; i++) {
      const targetCard = await this.askSlashWithFactionPlay(target, () =>
        this.responseManager.askForSlashInDuel(target, this.game));
      if (targetCard === undefined) {
        return target;
      }

      const sourceCard = await this.askSlashWithFactionPlay(source, () =>
        this.responseManager.askForSlashInDuel(source, this.game));
      if (sourceCard === undefined) {
        return source;
      }
    }

    return null;
  }

  private getEquipSlot(card: Card): string | null {
    switch (card.subType) {
      case 'weapon': return 'weapon';
      case 'armor': return 'armor';
      case 'horsePlus': return 'horsePlus';
      case 'horseMinus': return 'horseMinus';
      default: return null;
    }
  }

  private hasRemovableCards(target: Player): boolean {
    return target.hand.length > 0 ||
      Object.values(target.equipment).some((e) => e !== undefined) ||
      target.judgeCards.length > 0;
  }

  private getRemovableCards(target: Player): Array<{ cardId: string; zone: string; slot?: string }> {
    const result: Array<{ cardId: string; zone: string; slot?: string }> = [];

    for (const card of target.hand) {
      result.push({ cardId: card.id, zone: 'hand' });
    }

    for (const [slot, equip] of Object.entries(target.equipment)) {
      if (equip) result.push({ cardId: equip.id, zone: 'equipment', slot });
    }

    for (const card of target.judgeCards) {
      result.push({ cardId: card.id, zone: 'judge' });
    }

    return result;
  }

  private async askForBaguaJudge(target: Player): Promise<boolean> {
    // V2-G:判定走统一入口(真抽牌堆顶+judgeBefore/替换询问窗/judgeAfter/天妒/入弃牌堆)。
    // 旧实现 drawCards 入手再 splice 包袱/judgeBefore+judgeAfter 旧 payload 键三处三样/
    // 替换窗缺失(鬼才鬼道对八卦阵判定不可反制)/天妒零可达,一并消灭。
    const judge = await this.game.performJudge({
      ownerId: target.id,
      source: '八卦阵',
      settleSuccess: (c) => c.suit === 'heart' || c.suit === 'diamond',
    });
    if (!judge.judgeCard) return false; // 牌堆耗尽 → 判定取消,八卦阵不生效(空抽守卫同层保留)
    if (judge.success) return true;

    // 黑色判定:八卦阵失效,目标仍可从手牌出真闪(V2-F 单点权威 gate 不变)
    const prompt: import('@sanguosha/shared').GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(target, this.game)} 的八卦阵判定为黑色，是否使用闪？`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    const response = await this.responseManager.getProvider().askForResponse(prompt, target, this.game);
    if (response.type === 'dodge' && response.card) {
      // F001 #7-O1 sweep: 一体弃牌 + F2 守卫——返回值 gate 效应(伪造 id = 没出闪,
      // 引擎单点权威,不依赖 provider 诚实)
      const removed = this.game.discardCards(target.id, [response.card.id]);
      return removed.length > 0;
    }
    return false;
  }
}
