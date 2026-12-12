import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';
import type { GamePrompt, NullifyCtx } from '@sanguosha/shared';
import { shouldNullify } from '../ai/NullifyStrategy.js';
import { heroDisplayNameOf } from '../core/heroDisplayName.js';

// F027:'respondCard'=拼点选牌窗应答(title='拼点' 结构化窗标识,Game.pindian 权威校验
// 同值;通用选牌窗不误触——各窗按 title/cardFilter 分流映射)
export type ResponseType = 'dodge' | 'peach' | 'slash' | 'nullify' | 'none' | 'respondCard';

export interface CardResponse {
  playerId: string;
  type: ResponseType;
  card?: Card;
  targetId?: string;
  /** F001 #6 / V2-B: 多目标出牌(方天画戟)。targetIds 数组优先,targetId 单值兜底 */
  targetIds?: string[];
  cancelled?: boolean;
  /**
   * F001 #9 观星(viewTopRearrange)响应划分:topIds=放回顶部(队首=最顶,先被判定吃),
   * bottomIds=放回底部(队首=底组先被摸)。合法性(恰为被查看集划分、无重复、无外来 ID)
   * 由引擎权威校验(V2-A provider 不可信原则),非法/缺省 → 零副作用回落原序。
   */
  topIds?: string[];
  bottomIds?: string[];
  /**
   * operator 6连:chooseFromRevealed(五谷选牌)/chooseFromZone(过拆/顺牵选区)响应——
   * 被选中牌 ID(chooseFromZone 可为 HAND_RANDOM_PICK 哨兵=随机手牌)。
   * 合法性(在候选集内)由引擎权威校验,非法/缺省回落确定性兜底。
   */
  chosenCardId?: string;
  /**
   * F026 批2:窗内技能应答(涅槃濒死窗)——prompt.skillOptions 携带的技能经 useSkill
   * action 应答,skillId 透传;合法性(本人窗/持有/限定技未消耗)引擎权威校验,
   * 伪造/越权 skillId 一律按无效应答处理(V2-A provider 不可信原则)。
   */
  skillId?: string;
  /**
   * F032 批2:响应窗显式转化应答——card 为素材牌,asName=转化目标牌名(如闪窗中
   * 杀当闪)。与 shared GameAction.asName 同名同族;合法性(技能授权+cost 逐轴+
   * 素材在手)引擎 takeResponseCard/askForPeach 单点权威校验,伪造/越权 asName
   * 无效应答按放弃处理(V2-A)。
   */
  asName?: string;
  /**
   * 反间:chooseSuit 窗应答——目标角色选择的花色。官方「选择一种花色」为必须
   * 动作(无弃权语义),内置 AI provider 均匀随机四选一;超时/缺省由引擎确定性
   * 兜底(spade)。合法性(值域)引擎单点权威,非法按缺省兜底。
   */
  suit?: string;
}

export interface ResponseProvider {
  askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse>;
}

export class AutoResponseProvider implements ResponseProvider {
  /**
   * F049:无懈窗决策(三通道逐字同构,两引擎 provider decideNullify 同款)——
   * nullifyCtx 缺失保守 none;决策核 shouldNullify 单源;首张真无懈;转化素材不烧。
   * 本类位于 effects/,对 ai/ 的 import 为仓内首条跨层引用(relation/NullifyStrategy
   * 零运行时反依赖,无环——reviewer 终审知悉①判可接受;批 1 commit body 留痕落点
   * 三选一裁定:接受跨层)。
   */
  private decideNullify(prompt: GamePrompt, player: Player, game: Game): CardResponse {
    const ctx = prompt.nullifyCtx;
    if (!ctx) return { playerId: player.id, type: 'none' };
    const should = shouldNullify(
      player,
      ctx,
      game.getAlivePlayers().filter((p) => p.id !== player.id),
    );
    if (!should) return { playerId: player.id, type: 'none' };
    const wx = player.hand.find((c) => c.name === '无懈可击');
    if (!wx) return { playerId: player.id, type: 'none' }; // 转化素材不烧(AC-5)
    return { playerId: player.id, type: 'nullify', card: wx };
  }

  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
    switch (prompt.type) {
      case 'respondCard': {
      // F027:拼点窗(title 结构化标识)——选最大点数手牌(官方关键卡「点数大的牌」,
      // 三 provider 一致性,AC-5)
      if (prompt.title === '拼点') {
        const best = player.hand.reduce<Card | null>((acc, c) => (!acc || c.number > acc.number ? c : acc), null);
        if (best) return { playerId: player.id, type: 'respondCard', card: best };
      }
      // F046 批3(OQ-C 代出窗开闸,批1/批2 拒绝基线翻新,与两引擎 provider 同构):
      // 代出窗只发 faction 匹配候选(runFactionPlayFanout 过滤),AI 收窗=帮 holder
      // (己方主公),「有首张匹配牌即出」无跨阵营资敌;无匹配牌=none(扇出问下家)。
      // 此前拒绝理由(generic 分支资敌面)随 OQ-C 解除——窗本身已是 faction 过滤后的
      // 己方窗,generic 分支语义与本分流一致。
      if (prompt.title === '激将' || prompt.title === '护驾') {
        // F047 反贼不资敌(两引擎 provider 同构):identity 模式中 factionPlay
        // holder 恒=主公(F042 zhu 门保证),反贼候选代出=资敌;忠臣/内奸帮(F043
        // 先例);非 identity 模式零扰动(v1 行为)。拒绝=窗内 none,扇出问下家。
        if (
          (game.getMode() === 'identity-5' || game.getMode() === 'identity-8') &&
          player.identity === 'rebel'
        ) {
          return { playerId: player.id, type: 'none' };
        }
        const wanted = prompt.title === '激将' ? '杀' : '闪';
        const card = player.hand.find((c) => c.name === wanted);
        if (card) {
          return { playerId: player.id, type: prompt.title === '激将' ? 'slash' : 'dodge', card };
        }
        return { playerId: player.id, type: 'none' };
      }
        // F010 批2:火攻弃牌窗(types:['all']+suits 同花色轴)——AI 使用者有同花色
        // 手牌即弃(1点火焰伤害换1牌,进攻面对敌方纯赚;现存窗中唯火攻带 suits 轴,
        // 贯石斧/鬼才的 ['all'] 窗不带,天然不误触)。
        if (prompt.cardFilter?.suits?.length) {
          const suitCard = player.hand.find((c) => c.suit === prompt.cardFilter!.suits![0]);
          if (suitCard) {
            return { playerId: player.id, type: 'none', card: suitCard };
          }
        }
        if (prompt.cardFilter?.types?.includes('nullify')) {
          // F049:决策分流(阵营感知开闸,F001 审计 L152「AutoResponseProvider 对
          // nullify 恒答 none——AI v1 维持 pass」兑现)——与两引擎 provider 逐字同构
          // (decideNullify 同款;在线断线兜底 + 离线通道统一)。v1 恒 none 基线翻新,
          // nullifyCtx 缺失保守 none 回落语义不变。
          return this.decideNullify(prompt, player, game);
        }
        if (prompt.cardFilter?.types?.includes('dodge')) {
          const dodgeIdx = player.hand.findIndex((c) => c.name === '闪');
          if (dodgeIdx !== -1) {
            return { playerId: player.id, type: 'dodge', card: player.hand[dodgeIdx] };
          }
        }
        if (prompt.cardFilter?.types?.includes('slash')) {
          const slashIdx = player.hand.findIndex((c) => c.name === '杀');
          if (slashIdx !== -1) {
            return { playerId: player.id, type: 'slash', card: player.hand[slashIdx] };
          }
        }
        if (prompt.cardFilter?.types?.includes('peach')) {
          const peachIdx = player.hand.findIndex((c) => c.name === '桃');
          if (peachIdx !== -1) {
            return { playerId: player.id, type: 'peach', card: player.hand[peachIdx] };
          }
          // F010 批1:濒死自救权重——无桃才用酒(酒留作杀+1增益更有期望价值;
          // 桃/酒对被救者等效回1)。wine 轴仅在濒死者本人窗存在(askForPeachInDying
          // 差异化下发),本分支天然不会在他人窗触发;自救不受限一次门(引擎权威)。
          if (prompt.cardFilter.types.includes('wine')) {
            const wineIdx = player.hand.findIndex((c) => c.name === '酒');
            if (wineIdx !== -1) {
              return { playerId: player.id, type: 'peach', card: player.hand[wineIdx] };
            }
          }
        }
        // F026 批2:濒死阶梯末位——无桃无酒才发动窗内技能(涅槃,生存优先留痕;
        // skillOptions 仅濒死者本人窗携带,他人窗天然不触)
        if (prompt.skillOptions?.length) {
          return { playerId: player.id, type: 'none', skillId: prompt.skillOptions[0].skillId };
        }
        // F032 批2:保守转化(OQ2 已裁)——无真牌才用素材(transformOptions 引擎
        // 权威推导,拼点/'all' 窗天然不在);素材须满足选项颜色轴,真牌优先不耗转化。
        // 阶梯位:真桃/酒之后、涅槃之前(转化耗一张红牌比重置涅槃便宜)。
        if (prompt.transformOptions?.length) {
          const responseType = prompt.cardFilter?.types?.includes('dodge')
            ? ('dodge' as const)
            : prompt.cardFilter?.types?.includes('slash')
              ? ('slash' as const)
              : ('peach' as const);
          for (const opt of prompt.transformOptions) {
            // F032 批2a(operator 000092):素材名轴与授权单点同源——materialNames 非空时
            // 素材名必须命中(龙胆闪窗不烧桃);缺省=颜色轴同族不变
            const material = player.hand.find(
              (c) =>
                (opt.materialNames === undefined || opt.materialNames.includes(c.name)) &&
                (opt.color === 'red'
                  ? c.suit === 'heart' || c.suit === 'diamond'
                  : opt.color === 'black'
                    ? c.suit === 'spade' || c.suit === 'club'
                    : true),
            );
            if (material) {
              return { playerId: player.id, type: responseType, card: material, asName: opt.asName };
            }
          }
        }
        return { playerId: player.id, type: 'none' };
      }
      case 'chooseTarget': {
        return { playerId: player.id, type: 'none' };
      }
      case 'optionalConfirm': {
        // F046 批3(OQ-C 发动窗开闸,在线 AI 主公补位通道):GameRoom 无 socket
        // 补位走 Auto(此前 switch 掉 default none=在线 AI 主公永不发动)。
        // jijiang/hujia 显式开闸(skillId 透传=askForSkillConfirm 契约),其余技
        // case 内兜底 none=批1 保守语义原样(据守/双雄等不回流,G2 钉守护)。
        const sid = prompt.skillOptions?.[0]?.skillId;
        if (sid === 'jijiang' || sid === 'hujia') {
          return { playerId: player.id, type: 'none', skillId: sid };
        }
        return { playerId: player.id, type: 'none' };
      }
      case 'viewTopRearrange': {
        // F001 #9 v1 简化语义:AI 不发动观星(官方"你可以"允许),牌堆零副作用原样。
        // 判定牌智能留顶/留底启发式留待 v2;显式 case 钉死契约防 default 分支语义漂移。
        return { playerId: player.id, type: 'none' };
      }
      case 'chooseFromRevealed': {
        // 反间·周瑜给牌窗(title 结构化标识,火攻窗同款分流先例):策略=不白给好牌——
        // 非桃非闪优先(桃救人/闪保命,给对方=资敌),同族内取首张(确定性可测);
        // 全是好牌时退化首张(v1 简化,花色博弈优化留观 v2)。
        if (prompt.title?.includes('反间')) {
          const hand = prompt.cards ?? [];
          if (hand.length === 0) return { playerId: player.id, type: 'none' };
          const junk = hand.find((c) => c.name !== '桃' && c.name !== '闪');
          return { playerId: player.id, type: 'none', chosenCardId: (junk ?? hand[0]).id };
        }
        // operator 6连:五谷选牌——确定性价值优先(桃>无懈>装备>首张)。官方必须选一张,
        // AI 不得弃权;候选牌面由 prompt.cards 携带(引擎权威校验 ∈ 亮出集)。
        const revealed = prompt.cards ?? [];
        if (revealed.length === 0) return { playerId: player.id, type: 'none' };
        const pick = revealed.find((c) => c.name === '桃')
          ?? revealed.find((c) => c.name === '无懈可击')
          ?? revealed.find((c) => c.type === 'equip')
          ?? revealed[0];
        return { playerId: player.id, type: 'none', chosenCardId: pick.id };
      }
      case 'chooseFromZone': {
        // operator 6连:过拆/顺牵选区(窗发给使用者)。AI 价值序:装备区(拆目标战斗资产,
        // 武器/防具优先)> 随机手牌 > 判定区垫底——目标判定区的延时锦囊(乐不思蜀/闪电)
        // 对使用者是"已生效的有利牌",拆了反而资敌,故最低优先。
        const visible = prompt.cards ?? [];
        const equip = visible.find((c) => c.zone === 'equipment');
        if (equip) return { playerId: player.id, type: 'none', chosenCardId: equip.id };
        if (prompt.allowHandPick) {
          return { playerId: player.id, type: 'none', chosenCardId: HAND_RANDOM_PICK };
        }
        const last = visible[0];
        return last
          ? { playerId: player.id, type: 'none', chosenCardId: last.id }
          : { playerId: player.id, type: 'none' };
      }
      case 'chooseSuit': {
        // 反间·对方猜花色窗:官方「选择一种花色」=必须动作(无弃权语义),不可回
        // 'none' 弃权(AI 弃权会落引擎兜底失去博弈面)。四花色均匀随机(周瑜手牌
        // 花色分布对方不可见=盲猜,随机即官方无信息最优);分布感知 v2 留观。
        const suits: Array<Card['suit']> = ['spade', 'heart', 'club', 'diamond'];
        return { playerId: player.id, type: 'none', suit: suits[Math.floor(Math.random() * 4)] };
      }
      case 'playCard': {
        const hand = player.hand;
        if (hand.length === 0) {
          return { playerId: player.id, type: 'none' };
        }

        const slashIdx = hand.findIndex((c) => c.name === '杀');
        if (slashIdx !== -1) {
          const slash = hand[slashIdx];
          const aliveOpponents = game.getAlivePlayers().filter((p) => p.id !== player.id);
          if (aliveOpponents.length > 0) {
            return { playerId: player.id, type: 'slash', card: slash, targetId: aliveOpponents[0].id };
          }
        }

        const equipIdx = hand.findIndex((c) => c.type === 'equip');
        if (equipIdx !== -1) {
          return { playerId: player.id, type: 'none', card: hand[equipIdx] };
        }

        return { playerId: player.id, type: 'none' };
      }
      default:
        return { playerId: player.id, type: 'none' };
    }
  }
}

export class ResponseManager {
  private provider: ResponseProvider;

  constructor(provider?: ResponseProvider) {
    this.provider = provider ?? new AutoResponseProvider();
  }

  setProvider(provider: ResponseProvider): void {
    this.provider = provider;
  }

  getProvider(): ResponseProvider {
    return this.provider;
  }

  /**
   * F032 批2:转化素材选项单点注入(有集才挂字段,无集零污染——旧协议 prompt
   * 形状零变化)。推导引擎权威(Game.deriveTransformOptions,filter 驱动分诊),
   * 本方法只编组透传(通道不含规则分层)。in-scope=杀/闪/桃具名请求窗。
   */
  private withTransformOptions(prompt: GamePrompt, player: Player, game: Game): GamePrompt {
    const options = game.deriveTransformOptions(player.id, prompt.cardFilter);
    return options.length > 0 ? { ...prompt, transformOptions: options } : prompt;
  }

  async askForDodge(target: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(target, game)} 被杀，是否使用闪？`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, target, game), target, game);
  }

  async askForSlashInDuel(attacker: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(attacker, game)} 需要出杀应对决斗`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, attacker, game), attacker, game);
  }

  async askForSlashForBarbarian(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(player, game)} 需要出杀应对南蛮入侵`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  // F057(青龙偃月刀窗转化轴,F055 §7.5 OQ 独立小批):F032 批2 in-scope 家族补员
  // (杀/闪/桃之外的第四具名杀轴窗)。withTransformOptions 单点注入=窗下发面与
  // authorizeTransform 授权面同源(阻断②收口);prompt 构造自 CardEffectResolver
  // 内联迁入,消息文案逐字保留零迁移。
  async askForQinglongSlash(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(player, game)} 的青龙偃月刀触发，是否追加一张杀？`,
      cardFilter: { types: ['slash'] },
      timeout: 15,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  async askForDodgeForArrowRain(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(player, game)} 需要出闪应对万箭齐发`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  // F001 #4-R2:player=应答者,dying=濒死者——话术必须指向濒死者本人,
  // 否则救人者会收到"你自己濒死了"(链升级后 player 不再是被救者)。
  // F010 M1 语义②:窗轴差异化——仅濒死者本人的窗追加 wine 轴(官方"对自己
  // 使用",他人不能用酒救人),client 据此不灰酒牌;桃/酒取舍由应答者自定,
  // 合法性(本人轴+真在手)引擎 askForPeach 权威校验。
  async askForPeachInDying(
    player: Player,
    dying: Player,
    game: Game,
    opts?: { skillOptions?: GamePrompt['skillOptions'] },
  ): Promise<CardResponse> {
    const selfRescue = player.id === dying.id;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: selfRescue
        ? `${heroDisplayNameOf(dying, game)} 濒死，是否使用桃（可用【酒】代替）？`
        : `${heroDisplayNameOf(dying, game)} 濒死，是否使用桃？`,
      cardFilter: { types: selfRescue ? ['peach', 'wine'] : ['peach'] },
      // F026 批2(OQ① 合并窗):仅濒死者本人窗携带涅槃选项(Game.askForPeach
      // 权威过滤后下发,资格单源 nirvanaAvailable);client 渲染发动按钮。
      ...(opts?.skillOptions ? { skillOptions: opts.skillOptions } : {}),
      timeout: 30,
    };
    // F032 批2(OQ4 并批):急救转化素材选项与涅槃 skillOptions 同窗并列(OQ3
    // v1 并列渲染接受);推导含 outOfTurn 轴(自家回合内不下发)。
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  async askForNullify(
    player: Player,
    game: Game,
    targetPlayer: Player,
    sourcePlayer: Player,
    opts?: { judgeTrickName?: string; nullifyCtx?: NullifyCtx }
  ): Promise<CardResponse> {
    // F001 §七:判定阶段延时锦囊窗话术语境化——「X 判定阶段【Y】生效前」替代
    // 主动锦囊的「对 X 使用了锦囊」模板(官方口径1:判定牌翻开前为唯一合法窗)。
    // F049:窗 message 文案零改动(F001 主语漂移 nit 维持留观不混批);
    // nullifyCtx 有则挂(AI 阵营感知决策核消费,加性扩展零污染)。
    const message = opts?.judgeTrickName
      ? `${heroDisplayNameOf(targetPlayer, game)} 判定阶段【${opts.judgeTrickName}】生效前，${heroDisplayNameOf(player, game)} 是否使用无懈可击？`
      : `${heroDisplayNameOf(sourcePlayer, game)} 对 ${heroDisplayNameOf(targetPlayer, game)} 使用了锦囊牌，${heroDisplayNameOf(player, game)} 是否使用无懈可击？`;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message,
      cardFilter: { types: ['nullify'] },
      ...(opts?.nullifyCtx ? { nullifyCtx: opts.nullifyCtx } : {}),
      timeout: 30,
    };
    // F039 批5a-2 解围:入 withTransformOptions 单点——「当无懈」技(解围)自动获得
    // 窗素材选项(filter 驱动分诊,R2 注释兑现;无转化技窗=空集零污染,形状零变化)
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  /**
   * operator 6连:过拆/顺牵选区窗(chooseFromZone)。官方口径=使用者点名目标角色的
   * 可见牌(装备区/判定区);手牌不可见,官方=随机一张(HAND_RANDOM_PICK 哨兵)。
   * 旧实现引擎随机暗选——用户"无法选中装备区的牌"的根因。
   * 选中合法性(在候选可见牌集内/哨兵合法)由调用方引擎权威校验,此处只编组透传。
   */
  async askForZoneRemoval(
    source: Player,
    game: Game,
    opts: { targetName: string; verb: string; visible: import('@sanguosha/shared').PromptCardView[]; allowHandPick: boolean }
  ): Promise<{ chosenCardId?: string }> {
    const listing = opts.visible
      .map((c) => `${c.name}(${c.zone === 'equipment' ? '装备区' : '判定区'})`)
      .join('、');
    // N-F059-1 顺手 nit(reviewer r7):空 visible 时旧拼法多出悬空「:;」——listing
    // 段随空集收起。N-F059-1 后反馈路径两区皆空已不开窗,此处兜非反馈调用面。
    const listingText = listing ? `:${listing}` : '';
    const prompt: GamePrompt = {
      type: 'chooseFromZone',
      message: `【${opts.verb}】请选择 ${opts.targetName} 的牌${listingText}${opts.allowHandPick ? ';或选择"随机手牌"(不可见,官方随机抽一张)' : ''}`,
      cards: opts.visible,
      allowHandPick: opts.allowHandPick,
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, source, game);
    return { chosenCardId: response.chosenCardId };
  }

  async askForSlashForBorrowSword(player: Player, game: Game): Promise<CardResponse> {
    if (!player.equipment.weapon) {
      return { playerId: player.id, type: 'none' };
    }
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(player, game)} 需要出杀回应${player.equipment.weapon.name}（借刀杀人）`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(this.withTransformOptions(prompt, player, game), player, game);
  }

  // V2-G:判定牌替换询问(鬼才/鬼道,统一入口替换窗)。形状复用 respondCard;
  // cardFilter types=['all']=可出任意手牌,颜色约束由引擎按技能 cost.filter 两轴校验
  //(轴1 在手 + 轴2 颜色)。三家内置 provider 对 'all' 均落 'none' → AI 默认不替换
  //(被动语义与现行一致,砚砚 Q1 裁定)。
  async askForJudgeReplace(player: Player, game: Game, judgeCard: Card, skillName: string): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${heroDisplayNameOf(player, game)} 是否发动【${skillName}】,打出一张手牌替换判定牌(${judgeCard.name})?`,
      cardFilter: { types: ['all'] as unknown as string[] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F014:askTarget 标记技选目标窗(雷击「你可以令一名其他角色进行判定」)。
  // askForJudgeReplace 同族——通道不含规则,只编组透传;协议零扩形:chooseTarget
  // prompt type/minTargets/maxTargets/CardResponse.targetIds 全部现成(雌雄
  // tryCixiongEffect chooseTarget prompt 上 wire 先例同型)。放弃=pass →
  // cancelled;目标合法性(数量/活体/≠自己)由调用方引擎权威校验(V2-A)。
  async askForSkillTarget(player: Player, game: Game, opts: { skillName: string; count: number }): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `${heroDisplayNameOf(player, game)} 是否发动【${opts.skillName}】？点击一名其他角色进行判定（放弃则不发动）`,
      minTargets: opts.count,
      maxTargets: opts.count,
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F054 奋威子集窗(askForSkillTarget/涯角 askForYajiaoTarget 同族,chooseTarget 通道):
  // min=1/max=派生集 n——B2 回审勘正(v1「minTargets=0 空选=放弃」在 client 三处挂载门
  // minTargets>0 下窗不渲染,人类只剩超时弃权;min1/maxn 天然过挂载门,放弃走既有
  // pass/超时通道,确认门 client 面区间化)。candidateTargetIds 下发(B2:GamePrompt
  // 加性字段,client 点选面收窄到派生集——无它=任何活体可点,点错=静默放弃限定技窗);
  // allowSelfTarget 显式 true(涯角 P1 教训:桃园/五谷派生集含使用者自己,缺省排除自己
  // 会把合法候选从 UI 面砍掉;合法性权威仍在引擎,AC-8 越界 fail-closed 兜底)。
  // 放弃=pass→targetIds 缺省→调用方零消耗零副作用;AI 三内置 provider 对 chooseTarget
  // 走 case none=F034/F036 保守纪律(AC-9)。
  async askForFenweiTargets(
    player: Player,
    game: Game,
    opts: { trickName: string; candidateTargetIds: string[] },
  ): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `${heroDisplayNameOf(player, game)} 是否发动【奋威】？点击任意名目标，令【${opts.trickName}】对其中任意名角色无效（放弃则不发动）`,
      minTargets: 1,
      maxTargets: opts.candidateTargetIds.length,
      allowSelfTarget: true,
      candidateTargetIds: [...opts.candidateTargetIds],
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F036 批4b:技能确认窗(双雄摸牌阶段「你可以改为」,二选一表态窗)。
  // askForSkillTarget(chooseTarget 同族)/观星(viewTopRearrange)同构——通道不含
  // 规则只编组透传。独立窗型 'optionalConfirm' 而非复用 respondCard+skillOptions
  // (涅槃形态):三内置 AI provider 对该窗型走 default/无 cardFilter 早退=一律不
  // 发动(F034「你可以」保守纪律,AC-5 一致性钉;respondCard 窗 skillOptions 会触发
  // 濒死阶梯发动语义,不可复用)。skillOptions 随窗下发=client RespondPanel 发动
  // 按钮渲染通道(涅槃同款),发动应答=useSkill action skillId(Socket 通用分支
  // 现成,窗外技能伪造已过滤),放弃=pass,超时=server 自动弃权;skillId 恰为该技
  // 由引擎调用方权威复检(V2-A 纵深)。
  async askForSkillConfirm(
    player: Player,
    game: Game,
    opts: { skillId: string; skillName: string; hint?: string; granteeName?: string },
  ): Promise<CardResponse> {
    // F039 攒批(终审注记#1):granteeName=技主(授予方)——决策者≠技主的窗(颂威:
    // 问判定者「是否令曹丕发动」),文案授予方显形;缺省保持「是否发动」原形态
    // (问者=技主,guose/liuli/据守/双雄/涅槃/节命全族不受扰)。
    const message = opts.granteeName
      ? `${heroDisplayNameOf(player, game)} 是否令 ${opts.granteeName} 发动【${opts.skillName}】？${opts.hint ?? ''}`
      : `${heroDisplayNameOf(player, game)} 是否发动【${opts.skillName}】？${opts.hint ?? '（放弃则正常摸牌）'}`;
    const prompt: GamePrompt = {
      type: 'optionalConfirm',
      message,
      skillOptions: [{ skillId: opts.skillId, skillName: opts.skillName }],
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F051 涯角给牌目标窗:chooseTarget 通道(askForSkillTarget 同族)——目标含自己
  // (BWIKI 缺省语义「一名角色」OQ1 定案,message 显式「可含自己」);选中合法性
  // (恰1/活体)调用方引擎权威校验,此处只编组透传。
  // P1 修单(2026-12-02 reviewer 复审):allowSelfTarget 必须显式下发——client
  // `allowSelf = prompt.allowSelfTarget === true` 缺省排除自己,窗面漏字段=
  // 引擎 OQ1 定案对人类 UI 落空(节命 F034/解围显式 true 先例同款;雷击/流离
  // 排除自己形态勿照抄)。
  async askForYajiaoTarget(player: Player, game: Game, flippedName: string): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `【涯角】将翻出的【${flippedName}】交给一名角色（可含自己）`,
      minTargets: 1,
      maxTargets: 1,
      allowSelfTarget: true,
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F051 涯角义务弃牌窗:chooseFromRevealed 通道(据守/解围弃牌窗同款)——官方
  // 「你弃置一张牌」义务弃;选中合法性(∈手牌)调用方权威校验;缺省/非法兜底首张
  // (强制结算纪律);手牌空豁免在调用方短路(窗不下发)。
  async askForYajiaoDiscard(player: Player, game: Game, flippedName: string, playedName: string): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【涯角】请弃置一张手牌',
      message: `【涯角】翻出的【${flippedName}】与触发牌【${playedName}】类别不同，请弃置一张手牌`,
      cards: player.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F039 批5a-1 据守·强制弃牌窗:发动后必弃一张手牌(「若为装备牌改用之」分诊在
  // 引擎调用方 Game.doJushouWindow)。chooseFromRevealed 通道复用(火攻展示/反间给牌
  // 同款)——候选=曹仁手牌视图,title 语义供 client ChooseCardPanel 渲染;选中合法性
  // (∈手牌)由调用方引擎权威校验,此处只编组透传(通道不含规则);缺省/非法兜底首张
  // (技能已发动,弃置为强制结算,官方必须给——反间给牌同款纪律)。
  async askForJushouDiscard(player: Player, game: Game): Promise<{ discardCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【据守】请弃置一张手牌',
      message: `【据守】${heroDisplayNameOf(player, game)} 摸四张牌后请弃置一张手牌（若为装备牌则改为使用之）`,
      cards: player.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    const chosen = response.chosenCardId
      ? player.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { discardCard: chosen ?? player.hand[0] };
  }

  // F039 批5a-3 解围(b)·强制弃牌窗:翻回正面发动后必弃一张手牌(「弃置一张牌」v1
  // 手牌域定案)。chooseFromRevealed 通道复用(据守弃牌窗同款);选中合法性(∈手牌)
  // 由调用方引擎权威校验;缺省/非法兜底首张(技能已发动,弃置为强制结算)。
  async askForJieweiDiscard(player: Player, game: Game): Promise<{ discardCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【解围】请弃置一张手牌',
      message: `【解围】${heroDisplayNameOf(player, game)} 翻回正面：请弃置一张手牌，然后移动场上一张牌`,
      cards: player.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    const chosen = response.chosenCardId
      ? player.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { discardCard: chosen ?? player.hand[0] };
  }

  // F039 批5b-2 流离·强制弃牌窗:发动后必弃一张手牌(「弃置一张牌」v1 手牌域定案,
  // 与解围弃牌同款同源)。chooseFromRevealed 通道复用;缺省/非法兜底首张(技能已发动,
  // 弃置为强制结算);转移目标窗的伪造/非法才是 fail-closed 面(消耗语义与转移语义分叉)。
  async askForLiuliDiscard(player: Player, game: Game): Promise<{ discardCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【流离】请弃置一张手牌',
      message: `【流离】${heroDisplayNameOf(player, game)}：请弃置一张手牌，将此【杀】转移给你攻击范围内的一名其他角色`,
      cards: player.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    const chosen = response.chosenCardId
      ? player.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { discardCard: chosen ?? player.hand[0] };
  }

  // F039 批5b-2 流离·转移目标窗:候选集(攻击范围内+非杀使用者+非本杀已指定+cannotBeTarget
  // 同判)由引擎推导并在调用方权威复检;此处只做编组透传(askForJieweiMoveTarget 同款分层)。
  // 伪造/非法返回原样=调用方转移跳过(V2-A fail-closed,弃牌代价保留)。
  async askForLiuliRedirectTarget(player: Player, game: Game, opts: { sourceName: string }): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `【流离】将 ${opts.sourceName} 的【杀】转移给你攻击范围内哪名角色？（须非杀使用者、攻击范围内）`,
      minTargets: 1,
      maxTargets: 1,
      allowSelfTarget: false,
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F039 批5a-3 解围(b)·源牌窗:候选=全场判定区+装备区平铺(引擎 deriveFieldCards
  // 下行),消息带 owner/zone 列表(观星 listing 先例——牌面无归属字段,列表文本补位
  // v1 UX 定案)。选中合法性(∈候选集)由调用方引擎权威校验;伪造/缺省返回空对象=
  // 调用方移动跳过(V2-A fail-closed,不兜底——移动语义必须显式选择,静默兜底任意
  // 场上牌属破坏性行为,与弃牌兜底首张的消耗语义分叉)。
  async askForJieweiFieldCard(
    player: Player,
    game: Game,
    candidates: Array<{ card: Card; ownerId: string; ownerName: string; zone: 'judge' | 'equip' }>,
  ): Promise<{ card?: Card; ownerId?: string; zone?: 'judge' | 'equip' }> {
    const zoneLabel: Record<string, string> = { judge: '判定区', equip: '装备区' };
    const listing = candidates
      .map(
        (c, i) =>
          `${i + 1}. ${c.ownerName}（${zoneLabel[c.zone] ?? c.zone}）${c.card.name}`,
      )
      .join('\n');
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【解围】移动场上一张牌',
      message: `【解围】请选择要移动的场上一张牌：\n${listing}`,
      cards: candidates.map((c) => ({
        id: c.card.id,
        name: c.card.name,
        suit: c.card.suit,
        number: c.card.number,
        type: c.card.type,
        subType: c.card.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    const found = response.chosenCardId
      ? candidates.find((c) => c.card.id === response.chosenCardId)
      : undefined;
    return found
      ? { card: found.card, ownerId: found.ownerId, zone: found.zone }
      : {};
  }

  // F039 批5a-3 解围(b)·目的地窗:chooseTarget 通道(离间/雷击同族),合法性(存活+
  // 非原持有者+延时锦囊同名判定区门/装备对应槽空)由调用方引擎权威复检,此处只
  // 编组透传(通道不含规则);allowSelfTarget=true(曹仁移动自己的装备给他人=合法,
  // 自指约束在引擎侧按「非原持有者」判定而非「非自己」)。
  async askForJieweiMoveTarget(
    player: Player,
    game: Game,
    opts: { cardName: string; ownerName: string },
  ): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `【解围】将 ${opts.ownerName} 的【${opts.cardName}】移动给哪名角色？（判定牌须目标判定区无同名，装备须对应槽位为空，且非原持有者）`,
      minTargets: 1,
      maxTargets: 1,
      allowSelfTarget: true,
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F001 #9 观星:单点显式询问窗(viewTopRearrange)。prompt 携带 count 与被查看牌面
  //(cards,最顶在前)供 UI 渲染;响应划分(topIds/bottomIds)的合法性由引擎权威校验,
  // 此处只做编组透传(askForJudgeReplace 同款"通道不含规则"分层)。
  async askForGuanxing(player: Player, game: Game, cards: Card[], skillName: string): Promise<CardResponse> {
    const listing = cards
      .map((c, idx) => `${idx + 1}. ${c.suit[0].toUpperCase()}${c.number} ${c.name}`)
      .join('\n');
    const prompt: GamePrompt = {
      type: 'viewTopRearrange',
      message: `${heroDisplayNameOf(player, game)} 发动【${skillName}】,观看牌堆顶 ${cards.length} 张牌:\n${listing}\n点击牌面分配放回顶部/底部,其余自动归另一组`,
      count: cards.length,
      cards: cards.map((c) => ({ id: c.id, name: c.name, suit: c.suit, number: c.number, type: c.type, subType: c.subType })),
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  /**
   * F010 M2 火攻·窗1:目标展示一张手牌(官方"目标角色展示一张手牌",必须展示)。
   * 结构化选牌窗复用 chooseFromRevealed 通道——候选=目标手牌视图,title 字段区分
   * 火攻语义(client ChooseCardPanel 据此渲染标题,五谷缺省不变)。选中合法性
   * (∈目标手牌)由调用方引擎权威校验,此处只编组透传(通道不含规则);
   * 缺省/非法选择由调用方兜底首张(官方必须展示,不得放弃)。
   */
  async askForFireAttackShow(target: Player, game: Game): Promise<{ shownCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '🔥 火攻：请展示一张手牌',
      message: `【火攻】${heroDisplayNameOf(target, game)} 被指定：请选择一张手牌展示（对方可弃同花色手牌令你受到1点火焰伤害）`,
      cards: target.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, target, game);
    const shown = response.chosenCardId
      ? target.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { shownCard: shown ?? target.hand[0] };
  }

  // F052 义绝·展示窗:目标自选一张手牌展示(官方「令一名其他角色展示一张手牌」,
  // 窗权=目标,OQ1 定案——火攻 askForFireAttackShow 同构窗型,零新窗)。必须展示
  // (官方无弃权语义),缺省/非法兜底首张(据守/流离强制结算纪律);选中合法性
  // (∈目标手牌)由调用方引擎权威校验,此处只编组透传(通道不含规则)。
  async askForYijueShow(target: Player, game: Game): Promise<{ shownCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【义绝】请展示一张手牌',
      message: `【义绝】${heroDisplayNameOf(target, game)} 被指定：请选择一张手牌展示（红色：对方获得此牌且可选择令你回复1点体力；黑色：本回合你非锁定技失效且不能使用或打出手牌）`,
      cards: target.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, target, game);
    const shown = response.chosenCardId
      ? target.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { shownCard: shown ?? target.hand[0] };
  }

  /**
   * F010 M2 火攻·窗2:使用者可弃置一张与展示牌同花色的手牌(官方"可以"=可选)。
   * respondCard types:['all'] + suits 轴——SocketResponseProvider 通用路径天然受理
   * (手牌查找,types 无已知 token → responseType none),client 据 suits 置灰
   * (isCardAllowed 'all' 通配+suits 独立生效,既有能力);合法性由调用方
   * takeResponseCard 两轴权威校验(在手+同花色),provider 层不可信。
   */
  async askForFireAttackDiscard(source: Player, game: Game, shownCard: Card): Promise<CardResponse> {
    const suitNames: Record<string, string> = {
      spade: '黑桃',
      heart: '红桃',
      club: '梅花',
      diamond: '方块',
    };
    const suitCn = suitNames[shownCard.suit] ?? shownCard.suit;
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `【火攻】对方展示了 ${shownCard.name}（${suitCn}），是否弃置一张${suitCn}手牌，令其受到1点火焰伤害？`,
      cardFilter: { types: ['all'], suits: [shownCard.suit] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, source, game);
  }

  // 反间·窗1:周瑜从自己手牌选一张(官方"该角色获得你的一张手牌",牌由周瑜选定,
  // FAQ 暗选口径)。结构化选牌窗复用 chooseFromRevealed 通道——候选=周瑜手牌视图,
  // title 字段携带反间语义(client ChooseCardPanel 据此渲染标题,AI provider 据此
  // 分流给牌策略)。窗只下发周瑜本人(暗选物理隔离,对方不可见);选中合法性
  // (∈周瑜手牌)由调用方引擎权威校验,此处只编组透传;缺省/非法兜底首张
  // (技能已发动不可撤,官方必须给牌)。
  async askForFanjianGive(source: Player, game: Game): Promise<{ givenCard?: Card }> {
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      title: '【反间】请选择一张手牌',
      message: `【反间】请选择一张手牌交给目标角色（对方将先选花色再获得此牌；花色不同你对其造成1点伤害）`,
      cards: source.hand.map((c) => ({
        id: c.id,
        name: c.name,
        suit: c.suit,
        number: c.number,
        type: c.type,
        subType: c.subType,
      })),
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, source, game);
    const given = response.chosenCardId
      ? source.hand.find((c) => c.id === response.chosenCardId)
      : undefined;
    return { givenCard: given ?? source.hand[0] };
  }

  // 反间·窗2:目标角色选择一种花色(官方必须动作,无"可以"=无弃权语义)。
  // 独立窗型 'chooseSuit'——四选一表态窗,无可复用通道(optionalConfirm=布尔确认,
  // chooseFromRevealed=选牌);三内置 AI provider 中 Auto 显式 case 均匀随机,
  // Socket/Offline 落 server provider 人类应答链。超时/缺省/非法值由调用方
  // 引擎确定性兜底 spade(对局不卡死),此处只编组透传。
  async askForFanjianSuit(target: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'chooseSuit',
      message: `【反间】${heroDisplayNameOf(target, game)} 请选择一种花色：你将获得对方一张手牌并展示，若花色不同你受到1点伤害`,
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, target, game);
  }

  async askForBountifulHarvestChoice(
    player: Player,
    game: Game,
    revealedCards: Card[]
  ): Promise<{ card?: Card }> {
    if (revealedCards.length === 0) {
      return { card: undefined };
    }

    // operator 6连:五谷选牌走结构化选牌窗(chooseFromRevealed,候选=亮出牌面 payload)。
    // 旧 respondCard 语义="从手牌打出一张"——候选牌不在手牌,人类无法应答(恒超时),
    // 且随机兜底不可测试。选中合法性(∈亮出集)由引擎权威校验,非法/超时确定性兜底首张
    //(官方必须选一张,不得随机化)。
    const prompt: GamePrompt = {
      type: 'chooseFromRevealed',
      message: `五谷丰登:请选择一张获得的牌`,
      cards: revealedCards.map((c) => ({ id: c.id, name: c.name, suit: c.suit, number: c.number, type: c.type, subType: c.subType })),
      timeout: 30,
    };

    const response = await this.provider.askForResponse(prompt, player, game);

    const chosen = response.chosenCardId
      ? revealedCards.find((c) => c.id === response.chosenCardId)
      : undefined;
    if (chosen) {
      return { card: chosen };
    }

    return { card: revealedCards[0] };
  }
}
