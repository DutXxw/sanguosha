import type { ResponseProvider, CardResponse } from '../effects/ResponseManager.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import { AIDecisionEngine } from './AIDecisionEngine.js';
import { shouldNullify } from './NullifyStrategy.js';

export class OfflineAIProvider implements ResponseProvider {
  private engine: AIDecisionEngine;

  constructor(game: Game) {
    this.engine = new AIDecisionEngine(game);
  }

  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
      // F027:拼点窗(title 结构化标识)——选最大点数手牌(官方关键卡「点数大的牌」,
      // 三 provider 一致性,AC-5)
      if (prompt.title === '拼点') {
        const best = player.hand.reduce<Card | null>((acc, c) => (!acc || c.number > acc.number ? c : acc), null);
        if (best) return { playerId: player.id, type: 'respondCard', card: best };
      }
      // F046 批3(OQ-C 代出窗开闸,批1/批2 拒绝基线翻新,与 AIResponseProvider
      // 同构):代出窗只发 faction 匹配候选,AI 收窗=帮 holder(己方主公),
      // 「有首张匹配牌即出」无跨阵营资敌;无匹配牌=none(扇出问下家)。
      if (prompt.title === '激将' || prompt.title === '护驾') {
        // F047 反贼不资敌(AIResponseProvider 同构):identity 模式中 factionPlay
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
      // F046 批3(OQ-C 发动窗开闸):factionPlay 发动窗(confirm,无 cardFilter)
      // 显式开闸——分流置于 cardFilter 空门前(批1 保守天然=空门提前返 none);
      // jijiang/hujia 发动,其余技保守零扰动(G2 钉守护)
      if (prompt.type === 'optionalConfirm' && prompt.skillOptions?.length) {
        const sid = prompt.skillOptions[0].skillId;
        if (sid === 'jijiang' || sid === 'hujia') {
          return { playerId: player.id, type: 'none', skillId: sid };
        }
      }
    const { cardFilter } = prompt;
    // F049:无懈窗决策分流(阵营感知开闸)——与 AIResponseProvider/AutoResponseProvider
    // 逐字同构(三通道一致性);置于 cardFilter 空门前拦截(typeToCardName('nullify')
    // 永不匹配真牌名=立项根基缺陷点)。
    if (cardFilter?.types?.includes('nullify')) {
      return this.decideNullify(prompt, player, game);
    }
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

    // F010 批2:火攻弃牌窗(types:['all']+suits 同花色轴)——同花色手牌即弃
    //(与 AutoResponseProvider 同策略;types 循环对 'all' 无名可配,天然不冲突)。
    if (cardFilter.suits?.length) {
      const suitCard = hand.find((c) => c.suit === cardFilter.suits![0]);
      if (suitCard) {
        return { playerId: player.id, type: 'none', card: suitCard };
      }
    }

    // F026 批2:濒死阶梯末位——无桃无酒才发动窗内技能(涅槃,生存优先留痕)
    if (prompt.skillOptions?.length) {
      return { playerId: player.id, type: 'none', skillId: prompt.skillOptions[0].skillId };
    }

    // F032 批2:保守转化(OQ2 已裁,与 Auto/AIResponse 同策三 provider 一致)——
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
   * F049:无懈窗决策(三通道逐字同构,AIResponseProvider.decideNullify 同款)——
   * nullifyCtx 缺失保守 none;决策核 shouldNullify 单源;首张真无懈;转化素材不烧。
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

  decidePlayPhase(player: Player) {
    return this.engine.decidePlayPhase(player);
  }

  decideDiscardPhase(player: Player) {
    return this.engine.decideDiscardPhase(player);
  }

  private typeToCardName(type: string): string {
    switch (type) {
      case 'dodge':
        return '闪';
      case 'peach':
        return '桃';
      case 'slash':
        return '杀';
      case 'wine': // F026 批2:自救窗 wine 轴补齐(与 AutoResponseProvider 对齐)
        return '酒';
      default:
        return type;
    }
  }

  static createForPlayer(playerId: string, game: Game): OfflineAIProvider {
    return new OfflineAIProvider(game);
  }
}