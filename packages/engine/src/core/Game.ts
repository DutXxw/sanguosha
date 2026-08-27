import type { Identity, Phase } from '@sanguosha/shared';
import { EventBus } from '../events/EventBus.js';
import { PhaseMachine } from '../core/PhaseMachine.js';
import { CardPile } from '../core/CardPile.js';
import { CardEffectResolver } from '../effects/CardEffectResolver.js';
import type { UseAsOptions } from '../effects/CardEffectResolver.js';
import { ResponseManager, AutoResponseProvider } from '../effects/ResponseManager.js';
import type { ResponseProvider } from '../effects/ResponseManager.js';
import { SkillResolver } from '../skills/SkillResolver.js';
import { STANDARD_HEROES, getHeroById } from '../heroes/standardHeroes.js';
import type { Card, Player, GameState, DamageInfo, HealInfo, JudgeResult, PlayerConfig } from '../core/types.js';
import { createStandardDeck } from '../cards/standardDeck.js';
import type { HeroRegistry } from '../heroes/HeroRegistry.js';

const IDENTITY_5: Identity[] = ['lord', 'loyalist', 'rebel', 'rebel', 'spy'];
const IDENTITY_8: Identity[] = ['lord', 'loyalist', 'loyalist', 'rebel', 'rebel', 'rebel', 'rebel', 'spy'];
const IDENTITY_1V1: Identity[] = ['lord', 'rebel'];

/**
 * V2-F:cardFilter.types 语义 token → 应答牌名。响应询问的 filter 用语义 token
 * ('dodge'/'slash'/'peach'/'nullify')而非 CardType,校验时映射回牌名比对。
 */
const RESPONSE_TOKEN_TO_NAME: Record<string, string> = {
  dodge: '闪',
  slash: '杀',
  peach: '桃',
  nullify: '无懈可击',
};

/**
 * V2-F:应答牌与询问过滤匹配判定。types 为空 = 不设限(防御性);
 * 'all' token 放行任意牌;其余 token 按名映射或 CardType 直等;suits 约束存在时一并校验。
 */
function cardMatchesResponseFilter(card: Card, filter: { types?: string[]; suits?: string[] } | undefined): boolean {
  const types = filter?.types ?? [];
  // V2-F 残留收口:types 为空不再 early return——suits-only 约束仍须校验(与 'all' 分支对齐)
  if (types.length === 0) return !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  if (types.includes('all')) return !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  const typeOk = types.some((t) => card.name === RESPONSE_TOKEN_TO_NAME[t] || card.type === t);
  const suitOk = !filter?.suits?.length || filter.suits.includes(card.suit ?? '');
  return typeOk && suitOk;
}

export type GameStatus = 'waiting' | 'running' | 'paused' | 'finished';

interface GameConfig {
  players: PlayerConfig[];
  mode: 'identity-5' | 'identity-8' | '1v1';
  shuffleIdentities?: boolean;
  heroRegistry?: import('../heroes/HeroRegistry.js').HeroRegistry;
}

export class Game {
  private eventBus: EventBus;
  private phaseMachine: PhaseMachine;
  private cardPile: CardPile;
  private cardEffectResolver: CardEffectResolver;
  private responseManager: ResponseManager;
  private skillResolver: SkillResolver;
  private players: Player[];
  private currentTurnIndex = 0;
  private roundNumber = 1;
  private status: GameStatus = 'waiting';
  private winner: Identity | null = null;
  private extraState: Record<string, unknown> = {};
  private heroRegistry?: HeroRegistry;
  private mode: 'identity-5' | 'identity-8' | '1v1';

  constructor(config: GameConfig, heroRegistry?: HeroRegistry) {
    this.heroRegistry = heroRegistry;
    this.mode = config.mode;
    this.eventBus = new EventBus();
    this.phaseMachine = new PhaseMachine(this.eventBus);
    this.cardPile = new CardPile(createStandardDeck());
    this.responseManager = new ResponseManager(new AutoResponseProvider());
    this.cardEffectResolver = new CardEffectResolver(this, this.responseManager);
    this.skillResolver = new SkillResolver();

    for (const hero of STANDARD_HEROES) {
      for (const skill of hero.skills) {
        this.skillResolver.register(skill);
      }
    }

    if (heroRegistry) {
      for (const hero of heroRegistry.getAll()) {
        for (const skill of hero.skills) {
          this.skillResolver.register(skill);
        }
      }
    }

    this.eventBus.on('damageAfter', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('cardResolved', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('healAfter', (event) => {
      this.triggerSkills(event);
    });
    this.eventBus.on('judgeBefore', (event) => {
      this.triggerSkills(event);
    });

    // V2-D:延时锦囊结算的驱动从 phaseStart:'judge' 事件监听改为回合装配显式调用
    // (beginPlayerTurn → handleDelayedTricks)。原监听在真实对局流中永不触发——
    // beginPlayerTurn 直接 jumpTo('play') 跳过 judge 相位,延时锦囊实际只在
    // 测试手动 emit 时才结算(可达性缺口,随本修一并闭合)。

    // 身份分配默认按座位序（不洗牌）：seat0=lord、主公先行——server 侧 identity5/8 两份
    // E2E 视角矩阵的确定性断言以此为前提（integration.identity{5,8}.e2e.test.ts）。
    // 将来若启用 shuffleIdentities，先回去把矩阵断言改成序无关不变量，否则护栏按设计地红。
    const identities = config.shuffleIdentities
      ? shuffleArray([...(config.mode === '1v1' ? IDENTITY_1V1 : config.mode === 'identity-8' ? IDENTITY_8 : IDENTITY_5)])
      : [...(config.mode === '1v1' ? IDENTITY_1V1 : config.mode === 'identity-8' ? IDENTITY_8 : IDENTITY_5)];

    const lordIndex = identities.indexOf('lord');
    this.currentTurnIndex = lordIndex;

    this.players = config.players.map((p, index) => {
      const hero = getHeroById(p.heroId) ?? this.heroRegistry?.getHero(p.heroId);
      const maxHp = hero?.maxHp ?? 4;
      return {
        ...p,
        identity: identities[index],
        gender: hero?.gender ?? 'male',
        hp: maxHp,
        maxHp,
        hand: [],
        equipment: {},
        judgeCards: [],
        isDead: false,
        isChained: false,
        isTurnedOver: false,
      };
    });
  }

  setResponseProvider(provider: ResponseProvider): void {
    this.responseManager.setProvider(provider);
  }

  // V2-D:async 化——返回 Promise 供 server 侧在回合装配(含判定结算/闪电濒死链)
  // 完成后再广播状态;同步前缀保持原时序,无延时锦囊时对调用方可观察行为不变。
  async start(): Promise<void> {
    if (this.status !== 'waiting') return;

    this.status = 'running';
    this.eventBus.emit('gameStart', {
      mode: this.mode,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        identity: p.identity === 'lord' ? 'lord' : 'unknown',
      })),
    });

    const lord = this.getCurrentPlayer();
    if (this.mode !== '1v1') {
      lord.hp = lord.maxHp + 1;
      lord.maxHp += 1;
    }

    this.drawCards(lord.id, 4);

    for (const player of this.players) {
      if (player.identity !== 'lord') {
        this.drawCards(player.id, 4);
      }
    }

    this.eventBus.emit('roundStart', { round: 1, player: this.getCurrentPlayer().id });
    this.phaseMachine.start();
    await this.beginPlayerTurn();
  }

  endPlayPhase(): void {
    if (this.status !== 'running') return;
    if (this.phaseMachine.getCurrentPhase() !== 'play') return;

    this.phaseMachine.nextPhase();
  }

  // V2-D:async 化——nextTurn 的回合装配(判定结算/闪电濒死链)完成后再 resolve,
  // server 侧广播与 AI 推进随完成触发;弃牌逻辑本身保持同步前缀。
  async endDiscardPhase(): Promise<void> {
    if (this.status !== 'running') return;
    if (this.phaseMachine.getCurrentPhase() !== 'discard') return;

    const currentPlayer = this.getCurrentPlayer();
    const excess = currentPlayer.hand.length - currentPlayer.hp;
    if (excess > 0) {
      const toDiscard = currentPlayer.hand.slice(0, excess);
      this.discardCards(currentPlayer.id, toDiscard.map((c) => c.id));
    }

    this.phaseMachine.nextPhase();
    const next = this.nextTurn();
    if (next) await next;
  }

  getDiscardRequirement(playerId: string): number {
    const player = this.getPlayer(playerId);
    if (!player) return 0;
    return Math.max(0, player.hand.length - player.hp);
  }

  // V2-D:回合移交可能触发下一回合的判定结算(异步),故返回值透传回合装配
  // 的 Promise;无延时锦囊时下一回合装配全同步,调用方可观察行为不变。
  nextTurn(): void | Promise<void> {
    if (this.status !== 'running') return;

    const prevPlayer = this.getCurrentPlayer();
    this.eventBus.emit('roundEnd', { player: prevPlayer.id, round: this.roundNumber });

    this.setExtraState('slashUsedThisTurn', 0);

    const nextIndex = this.findNextAlivePlayer(this.currentTurnIndex);
    if (nextIndex === this.currentTurnIndex) {
      const survivor = this.getCurrentPlayer();
      this.endGame(survivor.identity);
      return;
    }

    this.currentTurnIndex = nextIndex;
    if (this.currentTurnIndex === this.players.findIndex((p) => p.identity === 'lord')) {
      this.roundNumber++;
    }

    const currentPlayer = this.getCurrentPlayer();
    this.eventBus.emit('roundStart', { round: this.roundNumber, player: currentPlayer.id });
    this.phaseMachine.reset();
    this.phaseMachine.start();
    return this.beginPlayerTurn();
  }

  /**
   * V2-D:回合装配 = 摸牌 → 判定(延时锦囊结算) → 出牌。
   * 无延时锦囊时全同步(零微任务延迟,既有调用方时序不变);
   * 有延时锦囊时返回 Promise,由调用方(start/nextTurn)透传给上层 await。
   * 摸牌先于判定:乐不思蜀只跳过出牌(官方口径),弃牌阶段的手牌上限计数
   * 必须含本回合摸牌,GameRoom 的弃牌 prompt 又随 jumpTo('discard') 同步发出,
   * 故摸牌不能晚于判定结算。
   */
  private beginPlayerTurn(): void | Promise<void> {
    const currentPlayer = this.getCurrentPlayer();
    this.drawCards(currentPlayer.id, 2);
    if (currentPlayer.judgeCards.length === 0) {
      this.phaseMachine.jumpTo('play');
      return;
    }
    return this.finishTurnSetup(currentPlayer);
  }

  private async finishTurnSetup(currentPlayer: Player): Promise<void> {
    await this.handleDelayedTricks();
    if (this.status !== 'running') return; // 闪电致死可能已终局
    if (currentPlayer.isDead) {
      // 判定阶段死亡(闪电):回合移交下家
      const next = this.nextTurn();
      if (next) await next;
      return;
    }
    if (this.phaseMachine.getCurrentPhase() === 'discard') return; // 乐不思蜀命中已跳弃牌
    this.phaseMachine.jumpTo('play');
  }

  drawCards(playerId: string, count: number): Card[] {
    const player = this.getPlayer(playerId);
    if (!player || player.isDead) return [];

    this.eventBus.emit('drawBefore', { player: playerId, count });
    const cards = this.cardPile.draw(count);
    player.hand.push(...cards);
    this.eventBus.emit('drawAfter', { player: playerId, cards });

    return cards;
  }

  discardCards(playerId: string, cardIds: string[]): Card[] {
    const player = this.getPlayer(playerId);
    if (!player) return [];

    this.eventBus.emit('discardBefore', { player: playerId, cards: cardIds });
    const discarded: Card[] = [];
    for (const cardId of cardIds) {
      const handIdx = player.hand.findIndex((c) => c.id === cardId);
      if (handIdx !== -1) {
        const [card] = player.hand.splice(handIdx, 1);
        discarded.push(card);
        continue;
      }
      for (const [slot, equip] of Object.entries(player.equipment)) {
        if (equip && equip.id === cardId) {
          discarded.push(equip);
          (player.equipment as Record<string, Card | undefined>)[slot] = undefined;
          break;
        }
      }
      const judgeIdx = player.judgeCards.findIndex((c) => c.id === cardId);
      if (judgeIdx !== -1) {
        const [card] = player.judgeCards.splice(judgeIdx, 1);
        discarded.push(card);
      }
    }
    this.cardPile.discard(discarded);
    this.eventBus.emit('discardAfter', { player: playerId, cards: discarded });
    return discarded;
  }

  /**
   * F001 #7/O1: 已离手卡牌直入弃牌堆(不走三区查找)。
   * 打出的主卡在 useCard/playPhaseLoop 已 splice 离手,三区查无此 id,
   * discardCards 会静默 no-op——主卡落账必须走此直入堆路径。
   */
  discardToPile(card: Card): void {
    this.cardPile.discardOne(card);
  }

  /**
   * V2-F:CardResponse 消费单点权威收口。应答牌必须 (a) 真在应答者手牌
   * (b) 名匹配询问 cardFilter——两轴都过才离手入弃牌堆并返回被消耗的牌;
   * 任一不过返回 undefined(零副作用,真牌不误耗),消费方按"未出牌"分支处理。
   * 伪造 id / 错名牌应答在此一刀切失效——provider 层不可信,引擎层单点权威(V2-A 原则)。
   */
  takeResponseCard(playerId: string, cardId: string, filter: { types?: string[]; suits?: string[] } | undefined): Card | undefined {
    if (!cardId) return undefined;
    const player = this.getPlayer(playerId);
    if (!player) return undefined;
    const inHand = player.hand.find((c) => c.id === cardId);
    if (!inHand) return undefined; // 轴1:伪造 id / 不在手
    if (!cardMatchesResponseFilter(inHand, filter)) return undefined; // 轴2:错名牌
    const removed = this.discardCards(playerId, [cardId]);
    return removed.length > 0 ? removed[0] : undefined;
  }

  async damage(info: DamageInfo): Promise<boolean> {
    const target = this.getPlayer(info.target);
    if (!target || target.isDead) return false;

    const event = this.eventBus.emit('damageBefore', {
      source: info.source,
      target: info.target,
      amount: info.amount,
      element: info.element,
    });
    if (event.cancelled) return false;

    target.hp -= info.amount;
    this.eventBus.emit('damageTaken', { ...info });

    if (target.hp <= 0) {
      await this.enterDyingState(target.id, info.source);
    }

    this.eventBus.emit('damageAfter', { ...info });
    return true;
  }

  heal(info: HealInfo): boolean {
    const target = this.getPlayer(info.target);
    if (!target || target.isDead || target.hp >= target.maxHp) return false;

    const event = this.eventBus.emit('healBefore', { ...info });
    if (event.cancelled) return false;

    const actualAmount = Math.min(info.amount, target.maxHp - target.hp);
    target.hp += actualAmount;
    this.eventBus.emit('healAfter', { ...info, amount: actualAmount });
    return true;
  }

  killPlayer(playerId: string, killerId?: string): void {
    const player = this.getPlayer(playerId);
    if (!player) return;

    this.eventBus.emit('dieBefore', { player: playerId, killer: killerId });
    player.isDead = true;
    this.eventBus.emit('dieAfter', { player: playerId, killer: killerId });

    this.discardCards(playerId, player.hand.map((c) => c.id));

    for (const key of Object.keys(player.equipment)) {
      const equip = player.equipment[key as keyof typeof player.equipment];
      if (equip) {
        this.cardPile.discardOne(equip);
      }
    }
    player.equipment = {};

    this.cardPile.discard(player.judgeCards);
    player.judgeCards = [];

    // F001 #3 击杀奖励(官方死亡结算末步=奖惩,清场之后、胜负判定之前):
    // - 任何角色杀死反贼 → 凶手立即摸三张牌(无来源/自杀不结算)
    // - 主公杀死忠臣 → 主公弃置所有手牌和已装备的牌(官方奖惩口径不含判定区——
    //   判定区是悬置结算区,乐不思蜀/闪电不随惩罚清除;死亡清场才含判定区,复审 R1 定案)
    const killer = killerId && killerId !== playerId ? this.getPlayer(killerId) : undefined;
    if (killer && !killer.isDead) {
      if (player.identity === 'rebel') {
        this.drawCards(killer.id, 3);
      } else if (killer.identity === 'lord' && player.identity === 'loyalist') {
        this.discardCards(killer.id, [
          ...killer.hand.map((c) => c.id),
          ...Object.values(killer.equipment)
            .filter((c): c is Card => !!c)
            .map((c) => c.id),
        ]);
      }
    }

    this.checkVictory();
  }

  getState(): GameState {
    return {
      players: this.players.map((p) => ({ ...p })),
      currentTurnIndex: this.currentTurnIndex,
      currentPhase: this.phaseMachine.getCurrentPhase() || 'end',
      cardPile: this.cardPile.getDrawPile() as Card[],
      discardPile: this.cardPile.getDiscardPile() as Card[],
      roundNumber: this.roundNumber,
      extraState: this.extraState,
    };
  }

  getCurrentPlayer(): Player {
    return this.players[this.currentTurnIndex];
  }

  getPlayer(playerId: string): Player | undefined {
    return this.players.find((p) => p.id === playerId);
  }

  getAlivePlayers(): Player[] {
    return this.players.filter((p) => !p.isDead);
  }

  getPlayersByIdentity(identity: Identity): Player[] {
    return this.players.filter((p) => p.identity === identity && !p.isDead);
  }

  getStatus(): GameStatus {
    return this.status;
  }

  getWinner(): Identity | null {
    return this.winner;
  }

  getEventBus(): EventBus {
    return this.eventBus;
  }

  getSkillResolver(): SkillResolver {
    return this.skillResolver;
  }

  getHeroRegistry(): HeroRegistry | undefined {
    return this.heroRegistry;
  }

  getDiscardPile(): readonly Card[] {
    return this.cardPile.getDiscardPile();
  }

  removeFromDiscard(cardIds: string[]): Card[] {
    return this.cardPile.removeFromDiscard(cardIds);
  }

  getCardEffectResolver(): CardEffectResolver {
    return this.cardEffectResolver;
  }

  getPhaseMachine(): PhaseMachine {
    return this.phaseMachine;
  }

  getExtraState(key: string): unknown {
    return this.extraState[key];
  }

  setExtraState(key: string, value: unknown): void {
    this.extraState[key] = value;
  }

  async useCard(
    playerId: string,
    cardId: string,
    targetIds: string[] = [],
    opts?: UseAsOptions,
  ): Promise<{ success: boolean; result?: unknown }> {
    const player = this.getPlayer(playerId);
    if (!player || player.isDead) return { success: false };

    const card = player.hand.find((c) => c.id === cardId);
    if (!card) return { success: false };

    const targets = targetIds.map((id) => this.getPlayer(id)).filter((p): p is Player => p !== undefined);

    if (!this.cardEffectResolver.canUseCard(player, card, targets, opts)) {
      return { success: false };
    }

    const cardIdx = player.hand.findIndex((c) => c.id === cardId);
    player.hand.splice(cardIdx, 1);

    const ctx = {
      source: player,
      card,
      targets,
      responses: [],
    };

    const result = await this.cardEffectResolver.resolve(ctx, opts) as any;
    return { success: true, result };
  }

  judge(playerId: string, card: Card): JudgeResult {
    const player = this.getPlayer(playerId);
    if (!player) throw new Error(`Player ${playerId} not found`);

    const triggerEvent = this.getEventBus().emit('judgeBefore', {
      player: playerId,
      cardId: card.id,
      cardName: card.name,
    });

    const result = this.randomCardSuit();

    this.getEventBus().emit('judgeAfter', {
      player: playerId,
      cardId: card.id,
      cardName: card.name,
      suit: result,
      success: Math.random() < 0.3,
    });

    return { card, success: true, suit: result };
  }

  private randomCardSuit(): 'spade' | 'heart' | 'club' | 'diamond' {
    const suits = ['spade', 'heart', 'club', 'diamond'] as const;
    return suits[Math.floor(Math.random() * suits.length)];
  }

  private async enterDyingState(playerId: string, killerId?: string): Promise<void> {
    const dying = this.getPlayer(playerId);
    if (!dying) return;

    // F001 #4 濒死链升级(经典规则口径):从当前回合角色开始按行动顺序,
    // 每名存活角色依次获得一次使用桃的机会;一轮后仍未脱离濒死则重新询问。
    // 每个应答者都过 askForPeach 同一 V2-A 收口——询问面扩大≠校验放松。
    while (dying.hp <= 0) {
      const askOrder: Player[] = [];
      let cursor = this.currentTurnIndex;
      for (let i = 0; i < this.players.length; i++) {
        const candidate = this.players[cursor];
        if (!candidate.isDead) askOrder.push(candidate);
        cursor = (cursor + 1) % this.players.length;
      }

      let saved = false;
      for (const responder of askOrder) {
        saved = await this.askForPeach(responder.id, playerId);
        if (saved) break;
      }

      if (!saved) {
        this.killPlayer(playerId, killerId);
        return;
      }
    }
  }

  private async askForPeach(responderId: string, dyingId: string): Promise<boolean> {
    const responder = this.getPlayer(responderId);
    const dying = this.getPlayer(dyingId);
    if (!responder || responder.isDead || !dying) return false;

    const response = await this.responseManager.askForPeachInDying(responder, dying, this);
    // F001 V2-A 收口(#4 升级后仍单点权威):救命的桃必须真实在"应答者"手中。
    // 原实现对不在手的卡(idx===-1)跳过扣牌但仍 heal+return true,
    // 配合 server provider 跨区找卡可构成濒死无限白嫖链。
    if (
      response.type === 'peach' &&
      response.card &&
      response.card.name === '桃' &&
      responder.hand.some((c) => c.id === response.card!.id)
    ) {
      const idx = responder.hand.findIndex((c) => c.id === response.card!.id);
      responder.hand.splice(idx, 1);
      this.cardPile.discardOne(response.card);
      this.heal({ source: responderId, target: dyingId, amount: 1 });
      return true;
    }

    return false;
  }

  private checkVictory(): void {
    const lordAlive = this.players.some((p) => p.identity === 'lord' && !p.isDead);
    const rebelsAlive = this.players.some((p) => p.identity === 'rebel' && !p.isDead);

    if (this.mode === '1v1') {
      if (!lordAlive) {
        this.endGame('rebel');
        return;
      }
      if (!rebelsAlive) {
        this.endGame('lord');
        return;
      }
      return;
    }

    const spyAlive = this.players.some((p) => p.identity === 'spy' && !p.isDead);
    const loyalistsAlive = this.players.some((p) => p.identity === 'loyalist' && !p.isDead);

    if (!lordAlive) {
      if (spyAlive && !rebelsAlive && !loyalistsAlive) {
        this.endGame('spy');
      } else {
        this.endGame('rebel');
      }
      return;
    }

    if (!rebelsAlive && !spyAlive) {
      this.endGame('lord');
    }
  }

  private endGame(winner: Identity): void {
    this.status = 'finished';
    this.winner = winner;
    this.eventBus.emit('gameOver', { winner });
  }

  private findNextAlivePlayer(currentIndex: number): number {
    let nextIndex = (currentIndex + 1) % this.players.length;
    while (this.players[nextIndex].isDead && nextIndex !== currentIndex) {
      nextIndex = (nextIndex + 1) % this.players.length;
    }
    return nextIndex;
  }

  private triggerSkills(event: import('../events/EventBus.js').GameEvent): void {
    for (const player of this.players) {
      if (player.isDead) continue;
      const hero = getHeroById(player.heroId) ?? this.heroRegistry?.getHero(player.heroId);
      if (!hero) continue;
      for (const skill of hero.skills) {
        // V2-H:传入持有者 id——canTrigger 据此对 damageAfter 族做"被打者本人"过滤
        if (this.skillResolver.canTrigger(skill.id, event, player.id)) {
          this.skillResolver.resolve(skill.id, this, player, event);
        }
      }
    }
  }

  /**
   * 判定阶段:延时锦囊结算。V2-D 起为公开 async 方法——由回合装配
   * (beginPlayerTurn → finishTurnSetup)显式驱动并 await,测试亦直调以确定性等待。
   */
  async handleDelayedTricks(): Promise<void> {
    const player = this.getCurrentPlayer();

    for (let i = player.judgeCards.length - 1; i >= 0; i--) {
      // 闪电致死时 killPlayer 已清空判定区,余下结算无意义,直接终止
      if (player.isDead) break;

      const card = player.judgeCards[i];

      const judgeCard = this.cardPile.draw(1)[0];
      if (!judgeCard) continue;

      this.getEventBus().emit('judgeBefore', {
        player: player.id,
        cardId: card.id,
        cardName: card.name,
        judgeCardId: judgeCard.id,
        judgeSuit: judgeCard.suit,
        judgeNumber: judgeCard.number,
      });

      this.cardPile.discard([judgeCard]);

      if (card.name === '闪电') {
        const isLightningHit = judgeCard.suit === 'spade' && judgeCard.number >= 2 && judgeCard.number <= 9;
        if (isLightningHit) {
          // V2-D:走正规 damage 链 → hp≤0 进入濒死链,按座位序求桃可救(官方口径)。
          // 原实现直接扣 hp + 直调 killPlayer,闪电致死无任何被救机会。
          // V2-H:来源缺省(官方闪电无来源)——自源占位删除,无来源伤害一等建模,
          // killPlayer 无 killerId 口径不变,击杀奖励同样不结算。
          await this.damage({ target: player.id, amount: 3, element: 'thunder' });
          // 命中即入堆;若死亡,killPlayer 清判定区时已入堆——补账前查位防双重入堆
          const idx = player.judgeCards.indexOf(card);
          if (idx !== -1) {
            player.judgeCards.splice(idx, 1);
            // F001 #7-O1 sweep: 已离判定区的牌三区查无,discardCards 会静默 no-op——直入堆
            this.cardPile.discard([card]);
          }
        } else {
          player.judgeCards.splice(i, 1);
          const nextPlayerIdx = this.findNextAlivePlayer(this.players.indexOf(player));
          const nextPlayer = this.players[nextPlayerIdx];
          nextPlayer.judgeCards.push(card);
        }
      } else if (card.name === '乐不思蜀') {
        const isNotHeart = judgeCard.suit !== 'heart';
        if (isNotHeart) {
          this.phaseMachine.jumpTo('discard');
        }
        player.judgeCards.splice(i, 1);
        // F001 #7-O1 sweep: 同闪电,直入堆
        this.cardPile.discard([card]);
      }
    }
  }
}

function shuffleArray<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}