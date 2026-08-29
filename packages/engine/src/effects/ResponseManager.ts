import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

export type ResponseType = 'dodge' | 'peach' | 'slash' | 'nullify' | 'none';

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
}

export interface BorrowSwordTargetResponse {
  targetId?: string;
  cancelled: boolean;
}

export interface ResponseProvider {
  askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse>;
}

export class AutoResponseProvider implements ResponseProvider {
  async askForResponse(prompt: GamePrompt, player: Player, _game: Game): Promise<CardResponse> {
    switch (prompt.type) {
      case 'respondCard': {
        if (prompt.cardFilter?.types?.includes('nullify')) {
          return { playerId: player.id, type: 'none' };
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
        }
        return { playerId: player.id, type: 'none' };
      }
      case 'chooseTarget': {
        return { playerId: player.id, type: 'none' };
      }
      case 'viewTopRearrange': {
        // F001 #9 v1 简化语义:AI 不发动观星(官方"你可以"允许),牌堆零副作用原样。
        // 判定牌智能留顶/留底启发式留待 v2;显式 case 钉死契约防 default 分支语义漂移。
        return { playerId: player.id, type: 'none' };
      }
      case 'playCard': {
        const hand = player.hand;
        if (hand.length === 0) {
          return { playerId: player.id, type: 'none' };
        }

        const slashIdx = hand.findIndex((c) => c.name === '杀');
        if (slashIdx !== -1) {
          const slash = hand[slashIdx];
          const aliveOpponents = _game.getAlivePlayers().filter((p) => p.id !== player.id);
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

  async askForDodge(target: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${target.name} 被杀，是否使用闪？`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, target, game);
  }

  async askForSlashInDuel(attacker: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${attacker.name} 需要出杀应对决斗`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, attacker, game);
  }

  async askForSlashForBarbarian(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出杀应对南蛮入侵`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForDodgeForArrowRain(player: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出闪应对万箭齐发`,
      cardFilter: { types: ['dodge'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // F001 #4-R2:player=应答者,dying=濒死者——话术必须指向濒死者本人,
  // 否则救人者会收到"你自己濒死了"(链升级后 player 不再是被救者)。
  async askForPeachInDying(player: Player, dying: Player, game: Game): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${dying.name} 濒死，是否使用桃？`,
      cardFilter: { types: ['peach'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForNullify(
    player: Player,
    game: Game,
    targetPlayer: Player,
    sourcePlayer: Player
  ): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${sourcePlayer.name} 对 ${targetPlayer.name} 使用了锦囊牌，${player.name} 是否使用无懈可击？`,
      cardFilter: { types: ['nullify'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForBorrowSwordTarget(player: Player, game: Game): Promise<BorrowSwordTargetResponse> {
    const prompt: GamePrompt = {
      type: 'chooseTarget',
      message: `${player.name} 被使用了借刀杀人，需攻击某一名其他玩家或交出武器`,
      minTargets: 1,
      maxTargets: 1,
      timeout: 30,
    };
    const response = await this.provider.askForResponse(prompt, player, game);
    return {
      targetId: response.card?.name === '杀' ? undefined : response.targetId,
      cancelled: response.type === 'none',
    };
  }

  async askForSlashForBorrowSword(player: Player, game: Game): Promise<CardResponse> {
    if (!player.equipment.weapon) {
      return { playerId: player.id, type: 'none' };
    }
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 需要出杀回应${player.equipment.weapon.name}（借刀杀人）`,
      cardFilter: { types: ['slash'] },
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  // V2-G:判定牌替换询问(鬼才/鬼道,统一入口替换窗)。形状复用 respondCard;
  // cardFilter types=['all']=可出任意手牌,颜色约束由引擎按技能 cost.filter 两轴校验
  //(轴1 在手 + 轴2 颜色)。三家内置 provider 对 'all' 均落 'none' → AI 默认不替换
  //(被动语义与现行一致,砚砚 Q1 裁定)。
  async askForJudgeReplace(player: Player, game: Game, judgeCard: Card, skillName: string): Promise<CardResponse> {
    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name} 是否发动【${skillName}】,打出一张手牌替换判定牌(${judgeCard.name})?`,
      cardFilter: { types: ['all'] as unknown as string[] },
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
      message: `${player.name} 发动【${skillName}】,观看牌堆顶 ${cards.length} 张牌:\n${listing}\n点击牌面分配放回顶部/底部,其余自动归另一组`,
      count: cards.length,
      cards: cards.map((c) => ({ id: c.id, name: c.name, suit: c.suit, number: c.number, type: c.type, subType: c.subType })),
      timeout: 30,
    };
    return this.provider.askForResponse(prompt, player, game);
  }

  async askForBountifulHarvestChoice(
    player: Player,
    game: Game,
    revealedCards: Card[]
  ): Promise<{ card?: Card }> {
    if (revealedCards.length === 0) {
      return { card: undefined };
    }

    const prompt: GamePrompt = {
      type: 'respondCard',
      message: `${player.name}, 请从以下${revealedCards.length}张牌中选择一张：\n${revealedCards.map((c, idx) => `${idx + 1}. ${c.suit[0].toUpperCase()}${c.number} ${c.name}`).join('\n')}`,
      cardFilter: { types: ['all'] as any },
      timeout: 30,
    };

    const response = await this.provider.askForResponse(prompt, player, game);
    
    if (response.card) {
      return { card: response.card };
    }

    const randomCard = revealedCards[Math.floor(Math.random() * revealedCards.length)];
    return { card: randomCard };
  }
}
