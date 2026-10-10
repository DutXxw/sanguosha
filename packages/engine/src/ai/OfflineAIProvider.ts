import type { ResponseProvider, CardResponse } from '../effects/ResponseManager.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import { AIDecisionEngine } from './AIDecisionEngine.js';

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
      // F046 批1:激将代出窗(title 结构化分流)一律拒绝——蜀 AI 无条件代出=资敌面
      // (F034 保守纪律,三 provider 一致性;批1 AI 轴=拒绝起步,OQ-C 策略批3)
      if (prompt.title === '激将') {
        return { playerId: player.id, type: 'none' };
      }
      // F046 批2:护驾代出窗扩表(批1 同构)——魏 AI 手有闪无条件代出=资敌面
      // (R5 钉:generic dodge 分支在分流前会无条件应答)
      if (prompt.title === '护驾') {
        return { playerId: player.id, type: 'none' };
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