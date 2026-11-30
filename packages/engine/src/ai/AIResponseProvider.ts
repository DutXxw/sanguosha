import type { ResponseProvider, CardResponse } from '../effects/ResponseManager.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import { shouldNullify } from './NullifyStrategy.js';

export class AIResponseProvider implements ResponseProvider {
  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
    switch (prompt.type) {
      case 'respondCard':
        return this.chooseResponse(prompt, player, game);
      case 'optionalConfirm': {
        // F046 批3(OQ-C 发动窗开闸):factionPlay 发动窗显式开闸——批1「保守天然」
        // 真正机制=switch 只有 respondCard 进 chooseResponse,confirm 窗掉 default
        // none(空门注记修正:cardFilter 空门是 respondCard 内的第二道,confirm 窗
        // 根本不进);jijiang/hujia 发动(skillId 透传=askForSkillConfirm 契约),
        // 其余技 default 语义原样(据守/双雄等保守面不回流,G2 钉守护)
        const sid = prompt.skillOptions?.[0]?.skillId;
        if (sid === 'jijiang' || sid === 'hujia') {
          return { playerId: player.id, type: 'none', skillId: sid };
        }
        return { playerId: player.id, type: 'none' };
      }
      default:
        return { playerId: player.id, type: 'none' };
    }
  }

  private async chooseResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
      // F027:拼点窗(title 结构化标识)——选最大点数手牌(官方关键卡「点数大的牌」,
      // 三 provider 一致性,AC-5)
      if (prompt.title === '拼点') {
        const best = player.hand.reduce<Card | null>((acc, c) => (!acc || c.number > acc.number ? c : acc), null);
        if (best) return { playerId: player.id, type: 'respondCard', card: best };
      }
      // F046 批3(OQ-C 代出窗开闸,批1/批2 拒绝基线翻新):代出窗只发 faction 匹配
      // 候选(runFactionPlayFanout ordered 过滤),AI 收窗=帮 holder(己方主公),
      // 「有首张匹配牌即出」无跨阵营资敌(F034 保守纪律随 OQ-C 解除;「简单可测
      // 非最优」家风 F004/F043——首张确定性可测;身份局反贼帮主公立场偏差 v1
      // 接受留观 v2 身份轴)。无匹配牌=none(扇出问下家,官方「依次选择」)
      if (prompt.title === '激将' || prompt.title === '护驾') {
        // F047 反贼不资敌:identity 模式中 factionPlay holder 恒=主公(F042 zhu 门
        // 保证),反贼候选代出=资敌(帮敌方主公杀同伙/保敌方主公命);忠臣/内奸帮
        // (F043 黄天 :320 先例+filterEnemies spy 帮主公语义);非 identity 模式
        // 零扰动(v1 行为)。拒绝=窗内 none,fanout 问下家(F046 批1 扇出语义)。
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
      // F046 批3 注:factionPlay 发动窗分流在 askForResponse switch 的
      // optionalConfirm case(confirm 窗不进 chooseResponse,此处不可达)
      // F049:无懈窗决策分流(阵营感知开闸,F001 审计 L152「AI v1 维持 pass」兑现)——
      // 置于 cardFilter types 循环前拦截(typeToCardName('nullify') 永不匹配真牌名
      // 「无懈可击」=立项根基的恒 none 缺陷点)。与 OfflineAIProvider/AutoResponseProvider
      // 逐字同构(F046/F047 三通道一致性家风)。
      if (prompt.cardFilter?.types?.includes('nullify')) {
        return this.decideNullify(prompt, player, game);
      }
    const { cardFilter } = prompt;

    if (!cardFilter?.types?.length) {
      return { playerId: player.id, type: 'none' };
    }

    const hand = player.hand;

    for (const requestedType of cardFilter.types) {
      const cardName = this.typeToCardName(requestedType);
      const card = hand.find((c) => c.name === cardName);
      if (card) {
        // F026 批2:酒自救映射 type 'peach'(引擎 askForPeach 契约=type peach+酒牌,
        // AutoResponseProvider 同款;裸 'wine' 应答会被引擎权威拒)
        const responseType = card.name === '酒' ? 'peach' : requestedType;
        return { playerId: player.id, type: responseType as any, card };
      }
    }

    // F026 批2:濒死阶梯末位——无桃无酒才发动窗内技能(涅槃;与 AutoResponseProvider
    // 自救权重同策,损失最小化)
    if (prompt.skillOptions?.length) {
      return { playerId: player.id, type: 'none', skillId: prompt.skillOptions[0].skillId };
    }

    // F032 批2:保守转化(OQ2 已裁,与 AutoResponseProvider 同策三 provider 一致)——
    // 无真牌才用素材,素材须满足选项颜色轴;真牌优先不耗转化(AC-7)。
    if (prompt.transformOptions?.length) {
      const responseType = cardFilter.types.includes('dodge')
        ? ('dodge' as const)
        : cardFilter.types.includes('slash')
          ? ('slash' as const)
          : ('peach' as const);
      for (const opt of prompt.transformOptions) {
        // F032 批2a(operator 000092):素材名轴与授权单点同源——materialNames 非空时
        // 素材名必须命中(龙胆闪窗不烧桃);缺省=颜色轴同族不变
        const material = hand.find(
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

  /**
   * F049:无懈窗决策(三通道逐字同构)——nullifyCtx 引擎下行才裁决,缺失保守
   * none 回落(防未标记窗误触发);决策核 NullifyStrategy.shouldNullify 纯函数
   * 单源(分类表+敌我轴,relation.isEnemyOf);牌选择=首张真无懈(确定性可测,
   * 「首张」家风);转化素材不烧(v1 保守,窗资格含转化轴但应答只用真牌,AC-5)。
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

  private typeToCardName(type: string): string {
    switch (type) {
      case 'dodge': return '闪';
      case 'peach': return '桃';
      case 'slash': return '杀';
      case 'wine': return '酒'; // F026 批2:自救窗 wine 轴补齐(与 AutoResponseProvider 对齐)
      default: return type;
    }
  }
}
