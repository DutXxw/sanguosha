import type { SkillDefinition, SkillModifier } from '@sanguosha/shared';
import type { Game } from '../core/Game.js';
import type { Player, Card } from '../core/types.js';
import type { GameEvent, TimingEvent } from '../events/EventBus.js';
import type { CardSuit } from '@sanguosha/shared';
import { getHeroById } from '../heroes/standardHeroes.js';
import { isSkillInvalidated, isYijueHandLocked } from './yijue.js';

/** 甲·离间起 handler 可为 async(强制视为使用的闪响应链必须 await,V2-K await 闭环
 *  同族)——resolve() 相应升级 Promise,事件分发侧经 trackPendingChain 跟踪 */
export type SkillHandler = (game: Game, player: Player, event: GameEvent, skill: SkillDefinition) => SkillResult | Promise<SkillResult>;

export interface SkillResult {
  executed: boolean;
  data?: Record<string, unknown>;
}

/** 通用"出牌阶段限一次"态——键为 `${playerId}:${skillId}`,nextTurn 整体重置。
 *  离间/缔盟等限一次技能共用,不再各自造轮子。
 *  (乙·缔盟起自 lijian.ts 晋升共享——第二个消费者到位,单一真相源兑现) */
export const ONCE_PER_TURN_KEY = 'oncePerTurnSkills';

export function markOncePerTurn(game: Game, playerId: string, skillId: string): void {
  const set = new Set<string>(
    ((game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? []) as Iterable<string>,
  );
  set.add(`${playerId}:${skillId}`);
  game.setExtraState(ONCE_PER_TURN_KEY, set);
}

/**
 * F026 批2:通用「每局限一次」态(限定技轴,债8)——键同 oncePerTurn 家族
 * `${playerId}:${skillId}`,唯一差异=整局不复位(nextTurn 不清)。
 * 涅槃为首个消费者;Game.askForPeach 濒死窗选项下发同键过滤(合并窗单源)。
 */
export const ONCE_PER_GAME_KEY = 'oncePerGameSkills';

export function markOncePerGame(game: Game, playerId: string, skillId: string): void {
  const set = new Set<string>(
    ((game.getExtraState(ONCE_PER_GAME_KEY) as Set<string>) ?? []) as Iterable<string>,
  );
  set.add(`${playerId}:${skillId}`);
  game.setExtraState(ONCE_PER_GAME_KEY, set);
}

export function isOncePerGameUsed(game: Game, playerId: string, skillId: string): boolean {
  const set = (game.getExtraState(ONCE_PER_GAME_KEY) as Set<string>) ?? new Set<string>();
  return set.has(`${playerId}:${skillId}`);
}

/** 轴0 持有权守卫:发动者武将必须真的拥有此技能。server useSkill 路由不校验
 *  持有者(V2-A provider 不可信)——权威校验收口在引擎 handler,离间/缔盟共用。 */
export function heroHasSkill(game: Game, player: Player, skillId: string): boolean {
  const hero = getHeroById(player.heroId) ?? game.getHeroRegistry()?.getHero(player.heroId);
  return !!hero?.skills.some((s) => s.id === skillId);
}

/**
 * F033(砚砚批2a 复审 OQ① 立案):玩家当前拥有的技能——服务端权威归属判定,
 * 消费方=server useSkill 双通道路由(OfflineGameMode/GameRoom)对客户端提交的
 * action.skillId 做持有权校验(V2-A「provider 不可信」从逐 handler 自查
 * (离间轴0)演进为路由统一收口;handler 内自查保留为纵深防御,幂等无害)。
 * 真相源=静态武将技能集(hero.skills,双源:标准武将+registry 自定义)
 * ∪ 动态 addSkill extraState 轴(addedSkills_{playerId});两者皆非 → 拒绝。
 * 已知边界:removedSkills 移除轴本判定未消费(与 triggerSkills 自动链遍历面
 * 行为一致——自动链同样不过滤 removed);未来需要「移除静态技能后连手动
 * 一并禁用」语义时,须与 triggerSkills 遍历面同批收口,避免双链分叉。
 */
export function playerOwnsSkill(game: Game, player: Player, skillId: string): boolean {
  if (heroHasSkill(game, player, skillId)) return true;
  const added = (game.getExtraState(`addedSkills_${player.id}`) as string[]) || [];
  return added.includes(skillId);
}

/**
 * F043:actor 轴技主查找——首个持有该技的存活玩家(hero.skills ∪ addedSkills
 * 双源,playerOwnsSkill 同源语义)。黄天=张角。多持技者(自定义武将同名技)取
 * 座序第一,黄天场景(zhu 主公技,身份局至多主公持有)不歧义。
 */
export function findSkillOwner(game: Game, skillId: string): Player | undefined {
  return game.getAlivePlayers().find((p) => playerOwnsSkill(game, p, skillId));
}

/**
 * F043:actor 轴手动通道资格统一门(engine 单点收口,GameRoom/OfflineGameMode
 * 双 human 通道共用防漂移;OfflineAIPlayer 零消费=AI 不代发他人技,spec 定案6)。
 * 返回 null=放行,字符串=拒绝码(通道据此如实上报 success:false)。
 * ①no_actor_axis:未声明 actor 轴(fail-closed——V2-A 归属门立起后的首个合法
 *   旁路,只对显式声明技开放;AC-5 钉守护)
 * ②no_owner:技主不存在/已死
 * ③no_actor/self_submit:提交者缺席/已死/即技主(发动权在其他角色,filter.notSelf
 *   兜底前的前置拦截)
 * ④mode_gate:zhu 技批2(1v1/kof 语义,F042 OQ-A gate)前仅身份局可达——F042 谓词
 *   mode 条件在 1v1 不拦,此处显式收口防黄天在 1v1/kof 复活抢跑批2(AC-6)
 * ⑤phase_gate:真实相位断言(spec 定案8,终审注记#1)——手动通道 event
 *   phase:'play' 硬编码的权威缺口,黄天新路径顺手修;存量手动技共享缺口
 *   BACKLOG 另批,本门不扩及无 actor 轴技(零迁移)
 */
export function checkActorAxisGate(
  game: Game,
  def: SkillDefinition,
  actorId: string,
  owner?: Player,
): string | null {
  if (def.actor !== 'others') return 'no_actor_axis';
  if (!owner || owner.isDead) return 'no_owner';
  const actor = game.getPlayer(actorId);
  if (!actor || actor.isDead) return 'no_actor';
  if (actor.id === owner.id) return 'self_submit';
  if (def.type === 'zhu') {
    const mode = game.getMode();
    if (mode !== 'identity-5' && mode !== 'identity-8') return 'mode_gate';
  }
  if (game.getPhaseMachine().getCurrentPhase() !== 'play') return 'phase_gate';
  return null;
}

interface RegisteredSkill {
  definition: SkillDefinition;
  handler?: SkillHandler;
}

export class SkillResolver {
  private skills = new Map<string, RegisteredSkill>();
  private customHandlers = new Map<string, SkillHandler>();

  register(definition: SkillDefinition, handler?: SkillHandler): void {
    this.skills.set(definition.id, { definition, handler });
  }

  registerHandler(skillId: string, handler: SkillHandler): void {
    this.customHandlers.set(skillId, handler);
  }

  /** F053 修单-3(review 000102 P3 实锤归属轴原无作用域):handler 注册查询——
   *  归属授权轴(Game.authorizeTransform 形参 handlerTransformSkill)的作用域
   *  护栏:只认已注册自定义 handler 的技(id 名副其实)。有 def 无 handler 的技
   *  (声明式 playAs 技/显式驱动技)不属于本轴授权面,经 handlerTransformSkill
   *  一律 fail-closed,防归属轴退化为任意持有技×任意名万能后门(F032 结构护栏
   *  同质化)。[nit4d 措辞统一:形参按位序第 5(materialZone 默认参排第 4),
   *  统一写形参名免歧义] */
  hasCustomHandler(skillId: string): boolean {
    return this.customHandlers.has(skillId);
  }

  getSkill(skillId: string): SkillDefinition | undefined {
    return this.skills.get(skillId)?.definition;
  }

  /**
   * F042 批1:主公技身份门(F039 OQ5 v2 另批兑现,spec 定案1/2)。
   * 谓词 = mode ∈ {identity-5, identity-8} && 持有者 identity !== 'lord' → zhu 技禁用。
   * 消费游戏身份(identity)而非武将 isLord 标记——曹操以反贼身份在场,护驾无效(官方语义);
   * 与主公 +1 maxHp 的「身份特权仅身份场」先例(Game.start, F008)同构。
   * 挂点方案 X'(spec 定案2):可选第 4 参 game——缺省零扰动(存量测试直调
   * canTrigger(skillId, event) 无 game 参,谓词不生效,红线);holderId 缺席而 game
   * 在位时按安全默认拦截(同 selfSource「holderId 缺席=非触发链查询按不匹配处理」同构)。
   * 批2(1v1/kof 语义)gate 后仅扩本谓词 mode 条件,返工面一行。
   */
  canTrigger(skillId: string, event: GameEvent, holderId?: string, game?: Game): boolean {
    const skill = this.skills.get(skillId);
    if (!skill) return false;

    const def = skill.definition;

    // F052 义绝失效轴(界关羽):holder 本回合被禁非锁定技 → false(locked 豁免)
    // ——canTrigger 单点 gate,自动链(Game.triggerSkills)/手动(OfflineGameMode/
    // GameRoom useSkill 前置)/AI(OfflineAIPlayer 同构)三路同源消费(F042/F044
    // 权威先例)。实勘(a) fail-open:game/holderId 缺参时 gate 跳过(legacy 直调
    // `canTrigger(skillId, event)` 红线,缺参不误杀全技链)。显式驱动窗不经 canTrigger,
    // nit4c 起失效判定统一走单源谓词 isSkillInvalidated(yijue.ts,键名+locked 豁免
    // 唯一收口;nit4d nitc-a 本 gate 亦迁谓词,手写 def.type!=='locked'+裸键名收口
    // 到唯一知情地,K-can 刀实证 黑a/黑c 守护迁移):playAs 授权/下发(
    // authorizeTransform/deriveTransformOptions 双循环+双雄动态分支)/涅槃资格
    // (nirvanaAvailable)/流离(tryLiuliRedirect)/颂威(doSongweiWindow)/行殇
    // (doXingshangWindow);涯角/据守/观星/双雄自身 confirm 无门但天然不可达
    // (封手轴/「本回合」时限=nextTurn 三键清理,spec 驱动器×失效门矩阵记档)。
    if (game && holderId !== undefined && isSkillInvalidated(game, holderId, def)) return false;

    if (!def.trigger) return false;

    if (game && def.type === 'zhu') {
      const mode = game.getMode();
      if (mode === 'identity-5' || mode === 'identity-8') {
        const holder = holderId !== undefined ? game.getPlayer(holderId) : undefined;
        if (!holder || holder.identity !== 'lord') return false;
      }
    }

    if (def.trigger.includes(':')) {
      const [timing, phase] = def.trigger.split(':');
      if (event.type !== (timing as TimingEvent)) return false;
      if (phase && event.data.phase !== phase) return false;
    } else {
      if (event.type !== (def.trigger as TimingEvent)) return false;
    }

    // V2-H:damageAfter 族自伤语义。官方 damageAfter 技能措辞均为"当你受到伤害后",
    // 只有被打者本人的技能可触发——旧实现无 target 过滤,任意伤害让在场全族误发
    //(郭嘉遗计摸牌/夏侯惇刚烈判定全在别人的伤害上启动,刚烈还会经自伤再触发形成死循环)。
    // filter.anyTarget === true 是将来观察者型技能的显式逃生舱。
    if (event.type === 'damageAfter' && holderId !== undefined) {
      const filter = def.filter as Record<string, unknown> | undefined;
      if (filter?.anyTarget !== true && event.data.target !== holderId) return false;
    }

    // V2-G:judgeAfter 仅判定者本人技能可触发(天妒"当你的判定牌生效后")——
    // 与 damageAfter 族同一 holder 过滤模式;judgeBefore 不过滤(鬼才/鬼道"一名角色的判定牌")。
    if (event.type === 'judgeAfter' && holderId !== undefined && event.data.owner !== holderId) {
      return false;
    }

    // F026 债3:equipLost 仅失去者本人技能可触发(枭姬「当你失去装备区里的一张牌
    // 时」)——damageAfter/judgeAfter 同族 holder 过滤模式。
    if (event.type === 'equipLost' && holderId !== undefined && event.data.player !== holderId) {
      return false;
    }

    if (def.filter) {
      return this.matchFilter(def.filter, event, holderId);
    }

    return true;
  }

  async resolve(skillId: string, game: Game, player: Player, event: GameEvent): Promise<SkillResult> {
    const registered = this.skills.get(skillId);
    if (!registered) return { executed: false };

    const def = registered.definition;
    // F021:通用「出牌阶段限一次」轴(声明式 active 技)——resolve 入口检查通用
    // oncePerTurnSkills 态,占用在成功路径收口。声明式/自定义 handler 两条路统一
    // 受门(离间/缔盟 handler 内自查同键,重复检查幂等无害)。
    // F043 定案4:限一次轴键绑 actor——官方「每交牌人每出牌阶段一次」非「技主全局
    // 每回合一次」;def.actor 声明技的键源=event.data.source(提交者),其余技键源=
    // player(技主)零迁移(制衡/仁德/离间/缔盟存量键格式不变)。oncePerTurnSkills
    // nextTurn 重置粒度对黄天恒等价(仅交牌人自己出牌阶段可达,键存活期=其本回合)。
    const onceSourceId =
      def.limitOncePerTurn === true && def.actor === 'others'
        ? (event.data.source as string | undefined)
        : undefined;
    const onceKey = onceSourceId ? `${onceSourceId}:${skillId}` : `${player.id}:${skillId}`;
    const onceSet = (game.getExtraState(ONCE_PER_TURN_KEY) as Set<string>) ?? new Set<string>();
    const limitOnce = def.limitOncePerTurn === true;
    // F026 批2:限定技轴(债8)——整局不复位,与 limitOncePerTurn 同门不同态
    const limitGame = def.limitOncePerGame === true;

    if (limitOnce && onceSet.has(onceKey)) return { executed: false };
    if (limitGame && isOncePerGameUsed(game, player.id, skillId)) return { executed: false };

    const dispatch = async (): Promise<SkillResult> => {
      const customHandler = this.customHandlers.get(skillId);
      if (customHandler) return await customHandler(game, player, event, def);
      if (registered.handler) return await registered.handler(game, player, event, def);
      return await this.resolveFromDefinition(def, game, player, event);
    };

    const result = await dispatch();
    if (limitOnce && result.executed) {
      markOncePerTurn(game, onceSourceId ?? player.id, skillId);
    }
    if (limitGame && result.executed) {
      markOncePerGame(game, player.id, skillId);
    }
    return result;
  }

  /**
   * F001 Phase 1: 查询玩家所有命中的规则修改器。
   * 扫描玩家武将技能（标准武将 + HeroRegistry 自定义武将），返回 modify.type 匹配的修改器。
   * 由 CardEffectResolver 在 canUseCard / resolveSlash 等规则检查点调用。
   */
  getActiveModifiers(
    game: Game,
    player: Player,
    type: SkillModifier['type'],
  ): SkillModifier[] {
    if (player.isDead) return [];
    const hero = getHeroById(player.heroId) ?? game.getHeroRegistry()?.getHero(player.heroId);
    if (!hero) return [];

    const result: SkillModifier[] = [];
    for (const skill of hero.skills) {
      if (!skill.modify) continue;
      if (skill.modify.type !== type) continue;
      result.push(skill.modify);
    }
    return result;
  }

  /**
   * F001 Phase 1: 求值 modify 条件（公开包装）。
   * 供 CardEffectResolver 在规则检查点调用，传入目标 targetId（写入 event.data.targetIds）。
   */
  evaluateModifyCondition(
    game: Game,
    player: Player,
    condition: string,
    targetId?: string,
  ): boolean {
    const event: GameEvent = {
      type: 'cardTargeted',
      data: targetId ? { targetIds: [targetId] } : {},
    } as GameEvent;
    return this.evaluateCondition(condition, game, player, event);
  }

  // F059:async 化(单一调用点 resolve.dispatch 已 await)——effect 面可挂区选窗,
  // 与 applyEffect async 化同因同批。
  private async resolveFromDefinition(
    def: SkillDefinition,
    game: Game,
    player: Player,
    event: GameEvent,
  ): Promise<SkillResult> {
    if (!def.effect || def.effect.length === 0) {
      return { executed: false };
    }

    // F032 批2a(operator 000092 目验退回):声明式 playAs 通道 fail-close——效果集
    // 仅含 playAs 且目标名非「桃」时,手动/自动通道一律零烧牌拒绝。根因:声明通道
    // 为 auto/简化场景而设(candidates[0] 贪心+无目标校验),对需目标转化技(龙胆/武圣/
    // 奇袭)烧任意首张手牌改名即「使用」=伪使用(operator 实测「任意牌当杀+不选目标」)。
    // 仅「桃」代救是自足语义(濒死目标内含,见 playAs case)可自动结算;交互式出牌阶段
    // 转化属批3 spec。响应窗转化走 takeResponseCard/authorizeTransform 批2 通道不受此门。
    const playAsOnlyAll =
      def.effect.length > 0 && def.effect.every((e) => (e as Record<string, unknown>).type === 'playAs');
    if (playAsOnlyAll && (def.effect[0] as Record<string, unknown>).cardName !== '桃') {
      return { executed: false };
    }

    // 华佗②:玩家显式目标权威预校验——带 chooseTarget effect 的技能(青囊),client
    // 提交的 targetIds 须逐个过活+filter 轴,非法零副作用拒绝(cost 未执行=弃牌不发生,
    // 官方「弃一张手牌+选目标」是整体动作)。自动触发链 event.data 无 targetIds 不受影响
    // (全仓 chooseTarget effect 唯一用户=青囊 active 手动通道,零误伤面)。
    const targetEffect = def.effect.find(
      (e) => (e as Record<string, unknown>).type === 'chooseTarget',
    ) as Record<string, unknown> | undefined;
    const submitted = event.data.targetIds as string[] | undefined;
    if (targetEffect && submitted && submitted.length > 0) {
      if (!this.validateSubmittedTargets(targetEffect, game, player, submitted)) {
        return { executed: false };
      }
    }

    if (def.cost && def.cost.length > 0) {
      for (const cost of def.cost) {
        if (!this.applyCost(cost, def, game, player, event)) {
          return { executed: false };
        }
      }
    }

    // F043:effect 可拒绝(giveCard 交牌人轴校验失败=false)——整体零副作用,
    // 拒绝路径全部在变更段之前(黄天单 effect 无部分执行面;cost 面已在其自身
    // 前置失败收口)。
    for (const effect of def.effect) {
      if ((await this.applyEffect(effect, game, player, event, def)) === false) {
        return { executed: false };
      }
    }

    return { executed: true };
  }

  private applyCost(
    cost: Record<string, unknown>,
    def: SkillDefinition,
    game: Game,
    player: Player,
    event: GameEvent,
  ): boolean {
    const type = cost.type as string;

    switch (type) {
      case 'giveCards': {
        // F018 仁德修复(operator 2026-09-06 实测「没法指定把牌给谁」):旧实现
        // ①目标硬取 allies[0] 无视显式 targetIds ②牌恒 splice(0,1) 无视显式
        // cardIds(官方「任意数量」不成立) ③候选=身份盟友(1v1/KOF 盟友恒空=
        // 技能整个不可用,身份局也只能送队友)。三处一并收口。
        const min = (cost.min as number) || 1;
        if (player.hand.length < min) return false;

        // 官方口径候选=一名「其他角色」(与 DSL 描述「交给其他角色」一致)
        const candidates = game.getAlivePlayers().filter((p) => p.id !== player.id);
        if (candidates.length === 0) return false;

        // 玩家显式选牌通道(operator bug④ 制衡同构):去重、全在手牌、
        // min ≤ n ≤ max(max 缺省=手牌数即官方「任意数量」;显式 max 仍可收紧)。
        // 非法整体拒绝零副作用(provider 不可信,V2-A)。不提供(AI/内部路径)
        // 回落 slice 前 min 张——既有行为零迁移。
        const handIds = new Set(player.hand.map((c) => c.id));
        const chosenIds = Array.isArray(event.data.cardIds) && (event.data.cardIds as string[]).length > 0
          ? [...new Set(event.data.cardIds as string[])]
          : undefined;
        let giveIds: string[];
        if (chosenIds) {
          const max = (cost.max as number) ?? player.hand.length;
          if (chosenIds.length < min || chosenIds.length > max) return false;
          if (!chosenIds.every((id) => handIds.has(id))) return false;
          giveIds = chosenIds;
        } else {
          giveIds = player.hand.slice(0, Math.min(min, player.hand.length)).map((c) => c.id);
        }

        // 玩家显式目标通道:恰 1、活体、非自己(自指门)。显式=权威使用;
        // 缺省自动收集=座序第一其他角色(chooseTarget 同款「显式不覆盖」分工,
        // AI 显式提交 allies 目标直接受益,内部路径零迁移)。
        const submitted = event.data.targetIds as string[] | undefined;
        let targetId: string;
        if (Array.isArray(submitted) && submitted.length > 0) {
          if (submitted.length !== 1) return false;
          if (!candidates.some((p) => p.id === submitted[0])) return false;
          targetId = submitted[0];
        } else {
          targetId = candidates[0].id;
        }

        const giveSet = new Set(giveIds);
        const cardsToGive = player.hand.filter((c) => giveSet.has(c.id));
        player.hand = player.hand.filter((c) => !giveSet.has(c.id));
        const target = game.getPlayer(targetId)!;
        target.hand.push(...cardsToGive);

        const givenCount = cardsToGive.length;
        const currentGiven = (game.getExtraState(`givenCards_${player.id}`) as number) || 0;
        game.setExtraState(`givenCards_${player.id}`, currentGiven + givenCount);
        event.data.givenCardsThisRound = currentGiven + givenCount;

        game.getEventBus().emit('skillTriggered', {
          skillId: def.id,
          skillName: def.name,
          player: player.id,
          target: target.id,
          cardsGiven: givenCount,
        });
        return true;
      }
      case 'discardCards':
      case 'discard': {
        // operator 6连:cost 可声明 zones(缺省 ['hand'] 零迁移)——制衡官方口径
        // "弃置任意张牌"含装备区,zones:['hand','equipment'] 放行。
        const zones = Array.isArray(cost.zones) && (cost.zones as string[]).length
          ? (cost.zones as string[])
          : ['hand'];
        const zoneIds = new Set<string>();
        if (zones.includes('hand')) player.hand.forEach((c) => zoneIds.add(c.id));
        if (zones.includes('equipment')) {
          Object.values(player.equipment).forEach((c) => c && zoneIds.add(c.id));
        }
        if (zones.includes('judge')) player.judgeCards.forEach((c) => zoneIds.add(c.id));

        const min = (cost.min as number) || 1;
        if (zoneIds.size < min) return false;

        // operator bug④:玩家显式选牌通道——server useSkill 透传 event.data.cardIds
        // (制衡"弃置任意数量的牌")。提供时权威校验:去重、全部在 zones 集合内、min≤n≤max
        // (max 缺省=zones 全集即"任意数量";显式 max 如离间 min:1 max:1 仍生效)。
        // 整体拒绝不部分执行(provider 不可信,V2-A 原则)。
        // 不提供(AI/内部路径)回落旧自动 slice——max 缺省塌缩为 min,既有行为零迁移。
        const chosenIds = Array.isArray(event.data.cardIds)
          ? (event.data.cardIds as string[])
          : undefined;
        let cardIds: string[];
        if (chosenIds) {
          const max = (cost.max as number) ?? zoneIds.size;
          const unique = [...new Set(chosenIds)];
          if (unique.length < min || unique.length > max) return false;
          if (!unique.every((id) => zoneIds.has(id))) return false;
          cardIds = unique;
        } else {
          const max = (cost.max as number) || min;
          const discardCount = Math.min(max, player.hand.length);
          // F001 #7-O1 sweep: peek 不预扣——先 splice 会让 discardCards 三区查无(静默 no-op 蒸发)
          // V2-D 修单(复审非阻塞项):手动 emit('discardBefore') 已删——discardCards 内部
          // 是 discardBefore 的单点权威,手动+内部 = 双重事件(#7-R4 commit message 曾误称已消)。
          cardIds = player.hand.slice(0, discardCount).map((c) => c.id);
        }

        const discarded = game.discardCards(player.id, cardIds);
        event.data.discardedCount = discarded.length;

        game.getEventBus().emit('skillTriggered', {
          skillId: def.id,
          skillName: def.name,
          player: player.id,
          cardsDiscarded: discarded.length,
        });
        return true;
      }
      case 'playCard': {
        const filter = cost.filter as Record<string, unknown> | undefined;
        // 张角①:zones 轴——官方鬼道/急救「黑色/红色牌」含装备区;缺省=手牌
        // (鬼才官方限手牌,zones 不写即旧行为,零波及)
        const zones = (cost.zones as string[] | undefined) ?? ['hand'];
        const matchColor = (c: Card): boolean => {
          if (filter?.color === 'red') return c.suit === 'heart' || c.suit === 'diamond';
          if (filter?.color === 'black') return c.suit === 'spade' || c.suit === 'club';
          return true;
        };
        let pool: Card[] = [];
        if (zones.includes('hand')) pool = pool.concat(player.hand);
        if (zones.includes('equip')) {
          pool = pool.concat(Object.values(player.equipment).filter((c): c is Card => !!c));
        }
        if (!pool.some(matchColor)) return false;
        return true;
      }
      case 'chooseTarget': {
        const count = (cost.count as number) || 1;
        const candidates = game.getAlivePlayers().filter((p) => p.id !== player.id);
        if (candidates.length < count) return false;
        // 张角②:此前只验候选不收集目标(L111 甲·离间注记自认)——声明式链的
        // effect 读 event.data.targetIds[0] 取不到 → 双双 fallback player.id
        // (雷击=张角自己判自己打自己)。自动收集写入;手动通道玩家显式目标
        // 已在 event.data.targetIds 时不覆盖(反间同款路径受益,离间/缔盟走
        // customHandler 不经此分支)。
        const existing = event.data.targetIds as string[] | undefined;
        if (!existing || existing.length === 0) {
          event.data.targetIds = candidates.slice(0, count).map((p) => p.id);
        }
        return true;
      }
      default:
        return true;
    }
  }

  /**
   * 华佗②:玩家显式目标逐轴权威校验(chooseTarget effect 技能)。
   * 轴:数量=count / 活体 / 去重 / 自指门(allowSelf 豁免)/ injured / gender。
   * 预校验在 cost 之前——非法目标零副作用(cost 弃牌不发生,整体动作语义)。
   */
  private validateSubmittedTargets(
    effect: Record<string, unknown>,
    game: Game,
    player: Player,
    submitted: string[],
  ): boolean {
    const count = (effect.count as number) || 1;
    if (submitted.length !== count) return false;
    const filter = effect.filter as Record<string, unknown> | undefined;
    const allowSelf = effect.allowSelf === true;
    const alive = new Set(game.getAlivePlayers().map((p) => p.id));
    const seen = new Set<string>();
    for (const id of submitted) {
      if (!alive.has(id)) return false;
      if (seen.has(id)) return false;
      seen.add(id);
      const target = game.getPlayer(id)!;
      // 轴校验含自己(allowSelf 自救同样须满足 injured——满血自救非法)
      if (filter?.injured && target.hp >= target.maxHp) return false;
      if (filter?.gender && target.gender !== filter.gender) return false;
      if (id === player.id && !allowSelf) return false;
    }
    return true;
  }

  // F059:async 化——gainCardFromSource 区选窗(askForZoneRemoval)是异步询问,
  // effect 解析面自此可挂窗;三调用点(resolve/trackPendingChain 判定 then/conditional
  // 递归)同步补 await,语义零变化(原同步体本身无 await 点)。
  private async applyEffect(effect: Record<string, unknown>, game: Game, player: Player, event: GameEvent, def?: SkillDefinition): Promise<boolean | void> {
    const type = effect.type as string;

    switch (type) {
      case 'heal': {
        const value = (effect.value as number) || 1;
        // F018:targetFrom:'self' 轴(damage 的 damageSource 轴同构)——仁德回血恒指
        // 技能持有者(官方「你回复1点体力」)。旧缺省 targetIds[0] fallback 在 rende
        // 显式目标通道落地后会把回血错指给受牌者(红测试抓现形)。
        const targetId = (effect.targetId as string)
          || (effect.targetFrom === 'self' ? player.id : undefined)
          || (event.data.targetIds as string[] | undefined)?.[0]
          || player.id;
        game.heal({ source: player.id, target: targetId, amount: value });
        break;
      }
      case 'damage': {
        const value = (effect.value as number) || 1;
        const element = (effect.element as string) || 'normal';
        let targetId = (effect.targetId as string) || (event.data.targetIds as string[])?.[0] || player.id;
        // V2-H:targetFrom:'damageSource'——反噬类效果伤害指向伤害来源(刚烈官方口径)。
        // 无来源伤害(闪电等)无处可指,静默跳过;旧解析恒落 player.id=技能持有者自伤,
        // 且自伤再触发 damageAfter 形成刚烈自伤死循环。
        if (effect.targetFrom === 'damageSource') {
          const damageSource = event.data.source as string | undefined;
          if (!damageSource) break;
          targetId = damageSource;
        }
        // V2-G:技能伤害 promise tracked——judge 闭包(刚烈反噬)经此分支发出的伤害
        // 由 drain 二轮捕获,await damage() 的调用方能观察到反噬落定
        game.trackPendingChain(
          game.damage({
            source: player.id,
            target: targetId,
            amount: value,
            element: element as 'normal' | 'fire' | 'thunder',
          }),
        );
        break;
      }
      case 'drawCards': {
        const count = effect.count === 'equalDiscarded'
          ? ((event.data.discardedCount as number) || 0)
          : ((effect.count as number) || 1);
        game.drawCards(player.id, count);
        break;
      }
      case 'judge': {
        const targetId = (effect.targetId as string) || (event.data.targetIds as string[])?.[0] || player.id;
        const then = effect.then as Record<string, unknown> | undefined;
        // V2-G:判定走 Game.performJudge 统一入口(真抽牌堆顶+替换询问窗+judgeAfter)。
        // 旧实现(player.hand[0] 占位不离手+randomCardSuit 随机花色+success=Math.random<0.3
        // 占位)整体删除。then.excludeSuit/suit 判定条件原样搬进 settleSuccess——
        // V2-H 的 excludeSuit 反置语义(刚烈官方口径=非红桃)与 then.suit 正向匹配(雷击)不变。
        // 判定链为异步(替换询问窗),EventBus 监听是同步上下文——fire-and-forget 启动、
        // trackPendingChain 跟踪,由 damage()/useCard() 终点 drain(调用方确定性)。
        game.trackPendingChain(
          (async () => {
            const judge = await game.performJudge({
              ownerId: targetId,
              source: def?.name ?? def?.id ?? '判定',
              settleSuccess: then
                ? (c) =>
                    then.excludeSuit
                      ? c.suit !== (then.excludeSuit as string)
                      : !then.suit || c.suit === (then.suit as string)
                : undefined,
            });
            if (!judge.judgeCard) return; // 牌堆耗尽 → 判定取消,then 效果不生效
            if (judge.success && then?.effect) {
              await this.applyEffect(then.effect as Record<string, unknown>, game, player, event, def);
            }
          })(),
        );
        break;
      }
      case 'chooseTarget': {
        const count = (effect.count as number) || 1;
        const filter = effect.filter as Record<string, unknown> | undefined;
        const allowSelf = effect.allowSelf === true;
        const submitted = event.data.targetIds as string[] | undefined;

        // 华佗②:玩家显式目标(resolveFromDefinition 预校验已把关)直接使用——
        // 原实现无视提交值按座序自动选并覆盖,玩家选谁都落在候选首位
        if (submitted && submitted.length === count) {
          break; // targetIds 已在 event.data,下游 effect 直接消费
        }

        const candidates = game.getAlivePlayers().filter((p) => {
          // allowSelf 自救轴:受伤的自己入候选(官方青囊「一名已受伤角色」含自己;
          // 默认仍排除自己——雷击「一名其他角色」语义不受影响)
          if (p.id === player.id) return allowSelf && p.hp < p.maxHp;
          if (filter?.injured && p.hp >= p.maxHp) return false;
          return true;
        });

        const targetIds: string[] = [];
        for (let i = 0; i < count && i < candidates.length; i++) {
          targetIds.push(candidates[i].id);
        }

        event.data.targetIds = targetIds;
        break;
      }
      case 'playAs': {
        const cardName = effect.cardName as string;
        // F001 #4/V2-C 对齐:颜色过滤的真源是 skill cost 的 filter(挂在 def.cost 上,
        // effect 自身无 costFilter 字段——原实现恒取不到,扣的是任意第一张手牌:
        // cost 验红、effect 扣黑的错位)
        const playCost = def?.cost?.find(
          (c) => (c as Record<string, unknown>).type === 'playCard',
        ) as Record<string, unknown> | undefined;
        const costFilter = (effect.costFilter ?? playCost?.filter) as Record<string, unknown> | undefined;
        // 张角①同批:playAs 候选区与 cost zones 同源(急救红装当桃——官方「红色牌」含装备区)
        const playZones = (playCost?.zones as string[] | undefined) ?? ['hand'];
        let pool: Card[] = [];
        if (playZones.includes('hand')) pool = pool.concat(player.hand);
        if (playZones.includes('equip')) {
          pool = pool.concat(Object.values(player.equipment).filter((c): c is Card => !!c));
        }
        let candidates = pool;
        // F032 批2a(operator 000092):素材名轴——逆名轴(axes−cardName)非空时素材名必须
        // 命中(龙胆当杀素材限闪);单轴技逆集空=颜色轴同族。与 authorizeTransform/derive
        // 下行 materialNames 三处同源。
        const axesAll = (effect.asNames as string[] | undefined) ?? (cardName ? [cardName] : []);
        const inverseAxes = axesAll.filter((a) => a !== cardName);
        if (inverseAxes.length > 0) {
          candidates = candidates.filter((c) => inverseAxes.includes(c.name));
        }
        if (costFilter?.color === 'red') {
          candidates = candidates.filter((c) => c.suit === 'heart' || c.suit === 'diamond');
        } else if (costFilter?.color === 'black') {
          candidates = candidates.filter((c) => c.suit === 'spade' || c.suit === 'club');
        }

        let sourceCard = candidates[0];
        // F052 实勘(b)封手 gate 补口:声明式 playAs 通道的 playCard cost 不经
        // canUseCard——手牌素材「使用」语义在此补锁(装备素材轴不受扰,zones 轴
        // 同源判定)。命中返回 false → resolveFromDefinition 零副作用拒
        // (F032 playAsOnlyAll fail-close 同族;cost 校验只验池非空,不在消费面)。
        // 修单 P2(批2 回审):候选池 hand 在前 equip 在后,原「candidates[0] 命中
        // 手牌即整技拒」会把装备区合法素材一并误拒(封手急救 手牌♦️闪+♥️红装→
        // 红装救不了)——锁态先剔除手牌素材再取首张;剔除后为空=仅剩手牌素材,
        // 维持整技拒(fail-close 同原 gate 面,不解锁为静默 no-op)。
        if (sourceCard && isYijueHandLocked(game, player.id)) {
          candidates = candidates.filter((c) => !player.hand.includes(c));
          sourceCard = candidates[0];
          if (!sourceCard) return false;
        }
        // 桃型代救只在确有濒死目标时才消耗素材(原实现无目标仍扣=白损)。
        // F032 批2a:仅「桃+濒死」自足语义可自动结算——非桃目标名(杀/闪/过河拆桥…)
        // 无目标校验即烧素材=伪使用,一律零烧牌 no-op(fail-close,前置门已拦 playAs-only 技;
        // 此条件为混合效果技的纵深防御)。
        const dyingPlayer = sourceCard ? game.getAlivePlayers().find((p) => p.hp <= 0) : undefined;
        if (cardName === '桃' && sourceCard && dyingPlayer) {
          const virtualCard: Card = {
            ...sourceCard,
            name: cardName,
            type: 'basic',
          };

          // 真扣=离手+入堆:discardCards 自手牌一体完成查找/移除/入账
          // (原 splice 后无弃牌入账=素材蒸发,O1 家族病)
          game.discardCards(player.id, [sourceCard.id]);

          if (dyingPlayer && cardName === '桃') {
            game.heal({ source: player.id, target: dyingPlayer.id, amount: 1 });
          }

          game.getEventBus().emit('cardUsed', {
            source: player.id,
            cardId: virtualCard.id,
            cardName: virtualCard.name,
            cardType: virtualCard.type,
            target: dyingPlayer?.id,
          });
        }
        break;
      }
      case 'gainDamageCard': {
        // operator 第四单根因修复:原实现读 event.data.cardId 构造**伪造卡**直接 push——
        // 但 DamageInfo 从不带 cardId(永远 undefined)→ 技能从未生效;即便有 id,
        // 伪造 suit/number/type 也会与弃牌堆真牌形成同 id 状态分裂。
        // 现实现:真牌单源。①牌已落账(伤害链完成后入堆的路径)→ 从弃牌堆取出;
        // ②牌仍在结算流中(useCard 在 routeResolve 之后才 discardToPile)→
        // 挂起 claim,主卡落账单一收口 Game.discardToPile 移交。
        const cardId = event.data.cardId as string | undefined;
        if (!cardId) break; // 无牌伤害(闪电/技能伤害):静默跳过
        const [claimed] = game.removeFromDiscard([cardId]);
        if (claimed) {
          player.hand.push(claimed);
        } else {
          game.claimDamageCard(cardId, player.id);
        }
        break;
      }
      case 'gainCardFromSource': {
        // 反馈(司马懿):获得伤害来源的一张牌——与奸雄"获得伤害牌"语义完全不同,
        // 不得共用 gainDamageCard(原定义错引,两技能同时失效)。
        // F059 区选批(operator 000094):官方「获得其一张牌」=手牌(随机,隐藏信息
        // HAND_RANDOM_PICK 哨兵)/装备区(点名自选)——区选窗单点在 Game.askZoneCardGain
        // (askForZoneRemoval 同款协议=顺手牵羊 V2-E 区选族复用,三 provider 零新增;
        // P3a 防点名手牌/无应答 fallback 随机 v1 保底,全在 Game 单点内)。
        // 来源死亡/两区皆空=不生效。
        const sourceId = event.data.source as string | undefined;
        const source = sourceId ? game.getPlayer(sourceId) : undefined;
        if (!source || source.isDead) break;
        await game.askZoneCardGain(player, source);
        break;
      }
      case 'gainJudgeCard': {
        // V2-G:天妒——"当你的判定牌生效后,你可以获得之"。判定牌对象由 performJudge
        // 的 judgeAfter 事件携带(卡引用);同步置 gained 标记,performJudge 据此免入弃牌堆。
        // 旧实现:DSL 无 effect + judgeAfter 无监听,双重死零可达(V2-J)。
        const judgeCard = event.data.judgeCard as Card | undefined;
        if (judgeCard) {
          player.hand.push(judgeCard);
          event.data.gained = true;
        }
        break;
      }
      case 'giveCard': {
        // F043 整体重写(spec 定案3;F042 终审注记#1「交牌人轴缺失」兑现):官方
        // 语义「其他群势力角色...将一张【闪】或【闪电】交给你」(六源零分歧,官方
        // 规则集3.0 seal)——源=交牌人(event.data.source)手牌,收=技主(resolve 的
        // player)。旧实现 candidates=player.hand(张角自取)+splice+push 同玩家=
        // 恒等操作,交牌人轴从缺(F042 批1 AC-3 钉保留为不变量守护:牌不飞给
        // 非技主方向;重写后无 source 直调=整体拒绝)。校验形=F018 giveCards 同构
        // (显式 cardIds 全量校验,非法整体拒绝零副作用,V2-A provider 不可信);
        // 拒绝路径全部在变更段之前。
        const filter = effect.filter as Record<string, unknown> | undefined;
        const cardNames = filter?.cardNames as string[] | undefined;
        const giverId = event.data.source as string | undefined;
        if (!giverId || giverId === player.id || player.isDead) return false;
        const giver = game.getPlayer(giverId);
        if (!giver || giver.isDead) return false;
        const chosenIds = event.data.cardIds as string[] | undefined;
        if (!Array.isArray(chosenIds) || chosenIds.length !== 1) return false; // 官方「一张」
        const cardToGive = giver.hand.find((c) => c.id === chosenIds[0]);
        if (!cardToGive) return false; // 不在交牌人手牌
        if (cardNames && !cardNames.includes(cardToGive.name)) return false; // 牌名轴
        giver.hand = giver.hand.filter((c) => c.id !== cardToGive.id);
        player.hand.push(cardToGive);
        game.getEventBus().emit('skillTriggered', {
          skillId: 'huangtian',
          skillName: '黄天',
          player: player.id, // receiver=技主(收牌人)
          giver: giver.id, // F043 交牌人双轴
          target: player.id,
          cardGiven: cardToGive.id,
        });
        return true;
      }
      case 'conditional': {
        const condition = effect.condition as string;
        if (this.evaluateCondition(condition, game, player, event)) {
          // F018 oncePerTurn 轴(仁德「每回合以此法给出两张牌后回复1点体力」官方
          // 「首次达到」语义):命中即占用通用出牌阶段限一次态,随 ONCE_PER_TURN_KEY
          // 在 nextTurn 整体重置——不声明零影响(离间/缔盟 customHandler 同源键)。
          if (effect.oncePerTurn === true && def) {
            const used = game.getExtraState(ONCE_PER_TURN_KEY) as Set<string> | undefined;
            if (used?.has(`${player.id}:${def.id}`)) break;
            markOncePerTurn(game, player.id, def.id);
          }
          const innerEffect = effect.effect as Record<string, unknown>;
          if (innerEffect) await this.applyEffect(innerEffect, game, player, event, def);
        }
        break;
      }
      case 'discardCards': {
        const count = (effect.count as number) || 1;
        const filter = effect.filter as Record<string, unknown> | undefined;
        const targets = (event.data.targetIds as string[] | undefined) || [player.id];
        for (const tid of targets) {
          const target = game.getPlayer(tid);
          if (!target) continue;
          let candidates = target.hand;
          if (filter?.color === 'red') {
            candidates = candidates.filter((c) => c.suit === 'heart' || c.suit === 'diamond');
          } else if (filter?.color === 'black') {
            candidates = candidates.filter((c) => c.suit === 'spade' || c.suit === 'club');
          } else if (filter?.suit) {
            candidates = candidates.filter((c) => c.suit === filter.suit);
          }
          const toDiscard = candidates.slice(0, count).map((c) => c.id);
          game.discardCards(tid, toDiscard);
        }
        break;
      }
      case 'gainCard': {
        const fromDiscard = effect.from === 'discardPile';
        const cardName = effect.cardName as string | undefined;
        const count = (effect.count as number) || 1;
        const targetId = (effect.targetId as string) || player.id;
        const target = game.getPlayer(targetId);
        if (!target) break;
        if (fromDiscard) {
          const discardPile = game.getDiscardPile();
          const matchingIds: string[] = [];
          for (const card of discardPile) {
            if (matchingIds.length >= count) break;
            if (!cardName || card.name === cardName) {
              matchingIds.push(card.id);
            }
          }
          const gained = game.removeFromDiscard(matchingIds);
          target.hand.push(...gained);
        } else {
          game.drawCards(targetId, count);
        }
        break;
      }
      case 'recast': {
        const count = (effect.count as number) || player.hand.length;
        const toRecast = player.hand.splice(0, Math.min(count, player.hand.length));
        for (const c of toRecast) {
          // F001 #7-O1 sweep: 已离手牌三区查无——直入堆(休眠路径,零挂载,蛇矛先例修+入账)
          game.discardToPile(c);
        }
        game.drawCards(player.id, toRecast.length);
        game.getEventBus().emit('skillTriggered', {
          skillId: def?.id || 'recast',
          skillName: def?.name || '重铸',
          player: player.id,
          cardsRecast: toRecast.length,
        });
        break;
      }
      case 'mark': {
        const markType = (effect.markType as string) || 'generic';
        const targetId = (effect.targetId as string) || (event.data.targetIds as string[])?.[0] || player.id;
        const key = `mark_${markType}_${targetId}`;
        const current = (game.getExtraState(key) as number) || 0;
        game.setExtraState(key, current + 1);
        game.getEventBus().emit('skillTriggered', {
          skillId: def?.id || 'mark',
          skillName: def?.name || '标记',
          player: player.id,
          target: targetId,
          markType,
          markCount: current + 1,
        });
        break;
      }
      case 'turnOver': {
        const targetId = (effect.targetId as string) || (event.data.targetIds as string[])?.[0] || player.id;
        const target = game.getPlayer(targetId);
        if (target) {
          target.isTurnedOver = !target.isTurnedOver;
          game.getEventBus().emit('skillTriggered', {
            skillId: def?.id || 'turnOver',
            skillName: def?.name || '翻面',
            player: player.id,
            target: targetId,
            turnedOver: target.isTurnedOver,
          });
        }
        break;
      }
      case 'transformCard': {
        const cardName = effect.cardName as string | undefined;
        const suit = effect.suit as CardSuit | undefined;
        const number = effect.number as number | undefined;
        const filter = effect.filter as Record<string, unknown> | undefined;
        const targets = (event.data.targetIds as string[] | undefined) || [player.id];
        for (const tid of targets) {
          const target = game.getPlayer(tid);
          if (!target) continue;
          let candidates = target.hand;
          if (filter?.suit) {
            candidates = candidates.filter((c) => c.suit === filter.suit);
          }
          const card = candidates[0];
          if (card) {
            if (cardName) card.name = cardName;
            if (suit) card.suit = suit;
            if (number !== undefined) card.number = number;
          }
        }
        game.getEventBus().emit('skillTriggered', {
          skillId: def?.id || 'transformCard',
          skillName: def?.name || '转化',
          player: player.id,
        });
        break;
      }
      case 'addSkill': {
        const skillId = effect.skillId as string;
        const targetId = (effect.targetId as string) || player.id;
        const key = `addedSkills_${targetId}`;
        const added = (game.getExtraState(key) as string[]) || [];
        if (!added.includes(skillId)) {
          added.push(skillId);
          game.setExtraState(key, added);
        }
        game.getEventBus().emit('skillTriggered', {
          skillId: def?.id || 'addSkill',
          skillName: def?.name || '获得技能',
          player: player.id,
          target: targetId,
          gainedSkill: skillId,
        });
        break;
      }
      case 'removeSkill': {
        const skillId = effect.skillId as string;
        const targetId = (effect.targetId as string) || player.id;
        const addedKey = `addedSkills_${targetId}`;
        const removedKey = `removedSkills_${targetId}`;
        const added = (game.getExtraState(addedKey) as string[]) || [];
        const filtered = added.filter((s) => s !== skillId);
        game.setExtraState(addedKey, filtered);
        const removed = (game.getExtraState(removedKey) as string[]) || [];
        if (!removed.includes(skillId)) {
          removed.push(skillId);
          game.setExtraState(removedKey, removed);
        }
        game.getEventBus().emit('skillTriggered', {
          skillId: def?.id || 'removeSkill',
          skillName: def?.name || '失去技能',
          player: player.id,
          target: targetId,
          removedSkill: skillId,
        });
        break;
      }
      default:
        break;
    }
  }

  private matchFilter(filter: Record<string, unknown>, event: GameEvent, holderId?: string): boolean {
    if (filter.cardName && event.data.cardName !== filter.cardName) return false;
    if (filter.cardType && event.data.cardType !== filter.cardType) return false;
    if (filter.sourceFaction && event.data.sourceFaction !== filter.sourceFaction) return false;
    if (filter.notSelf && event.data.source === event.data.target) return false;
    if (filter.needPlay && !event.data.cardName) return false;
    // 张角②:官方「当你使用或打出闪」——selfSource 轴=事件 source 须为持有者本人
    // (雷击:任何人打出闪都发事件,仅持有者本人的可触发;holderId 缺席=非触发链
    // 查询,按不匹配处理=安全默认)。
    if (filter.selfSource && (holderId === undefined || event.data.source !== holderId)) return false;
    return true;
  }

  private evaluateCondition(condition: string, game: Game, player: Player, event: GameEvent): boolean {
    if (condition === 'givenCardsThisRound >= 2') {
      const given = (game.getExtraState(`givenCards_${player.id}`) as number) || 0;
      return given >= 2;
    }
    if (condition === 'injured') {
      return player.hp < player.maxHp;
    }
    if (condition === 'hp <= 0') {
      return player.hp <= 0;
    }
    if (condition === 'hasWeapon') {
      return player.equipment.weapon !== undefined;
    }
    if (condition === 'hasArmor') {
      return player.equipment.armor !== undefined;
    }
    // F001 Phase 1: 锁定技 modify 条件
    if (condition === 'selfHandSize <= 0') {
      return player.hand.length <= 0;
    }
    // selfHandSize >= targetHandSize（烈弓：自己手牌数 >= 目标手牌数）
    // 必须在通用 selfHandSize <op> N 分支之前检查（否则会被数字 regex 吞掉）
    if (condition === 'selfHandSize >= targetHandSize') {
      const targetId = (event.data.targetIds as string[])?.[0];
      if (!targetId) return false;
      const target = game.getPlayer(targetId);
      if (!target) return false;
      return player.hand.length >= target.hand.length;
    }
    if (condition.startsWith('selfHandSize')) {
      // selfHandSize >= N / <= N / == N
      const numMatch = condition.match(/(>=|<=|==|>|<)\s*(\d+)/);
      if (!numMatch) return false;
      const n = parseInt(numMatch[2], 10);
      if (numMatch[1] === '>=') return player.hand.length >= n;
      if (numMatch[1] === '<=') return player.hand.length <= n;
      if (numMatch[1] === '==') return player.hand.length === n;
      if (numMatch[1] === '>') return player.hand.length > n;
      if (numMatch[1] === '<') return player.hand.length < n;
      return false;
    }
    // F003: Extended conditions
    if (condition.startsWith('targetHp')) {
      const targetId = (event.data.targetIds as string[])?.[0];
      if (!targetId) return false;
      const target = game.getPlayer(targetId);
      if (!target) return false;
      if (condition.includes('<=')) return target.hp <= parseInt(condition.split('<=')[1].trim());
      if (condition.includes('>=')) return target.hp >= parseInt(condition.split('>=')[1].trim());
      if (condition.includes('==')) return target.hp === parseInt(condition.split('==')[1].trim());
    }
    if (condition.startsWith('targetHandSize')) {
      const targetId = (event.data.targetIds as string[])?.[0];
      if (!targetId) return false;
      const target = game.getPlayer(targetId);
      if (!target) return false;
      if (condition.includes('>=')) return target.hand.length >= parseInt(condition.split('>=')[1].trim());
      if (condition.includes('<=')) return target.hand.length <= parseInt(condition.split('<=')[1].trim());
    }
    if (condition.startsWith('distance')) {
      const targetId = (event.data.targetIds as string[])?.[0];
      if (!targetId) return false;
      const target = game.getPlayer(targetId);
      if (!target) return false;
      if (condition.includes('>=')) return true; // simplified
      if (condition.includes('<=')) return true;
    }
    if (condition === 'factionCompare:lord') {
      const targetId = (event.data.targetIds as string[])?.[0];
      if (!targetId) return false;
      const target = game.getPlayer(targetId);
      return target?.identity === 'lord';
    }
    if (condition === 'genderCompare:male') {
      return player.gender === 'male';
    }
    if (condition === 'genderCompare:female') {
      return player.gender === 'female';
    }
    if (condition === 'equipped:weapon') {
      return player.equipment.weapon !== undefined;
    }
    if (condition === 'equipped:armor') {
      return player.equipment.armor !== undefined;
    }
    // F003: cardPlayedThisRound — 统计本回合（最近一次 roundStart 之后）出过的牌
    // 格式: cardPlayedThisRound:杀 >= 2  /  cardPlayedThisRound:闪 == 0  /  cardPlayedThisRound:桃 > 0
    if (condition.startsWith('cardPlayedThisRound')) {
      const rest = condition.slice('cardPlayedThisRound'.length).trim();
      // rest 形如 ":杀 >= 2" 或 ">= 2"
      const colonIdx = rest.indexOf(':');
      let cardName = '';
      let expr = rest;
      if (colonIdx >= 0) {
        // 冒号后到运算符之间是卡牌名，运算符之后是比较表达式
        // e.g. ":杀 >= 2" → afterColon="杀 >= 2" → cardName="杀", expr=">= 2"
        const afterColon = rest.slice(colonIdx + 1).trim();
        const opIdx = afterColon.search(/(>=|<=|==|>|<)/);
        if (opIdx >= 0) {
          cardName = afterColon.slice(0, opIdx).trim();
          expr = afterColon.slice(opIdx).trim();
        } else {
          // 无运算符，整个 afterColon 是卡牌名
          cardName = afterColon;
          expr = '';
        }
      } else {
        expr = rest;
      }

      // 用 EventBus history 查本回合出牌（单一真相源，不重复维护状态）
      const history = game.getEventBus().getHistory();
      // 找最近一次 roundStart 的索引（回合边界）
      let roundStartIdx = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].type === 'roundStart') {
          roundStartIdx = i;
          break;
        }
      }
      // 统计 roundStart 之后（不含）所有 cardUsed 事件中匹配 cardName 的计数
      const start = roundStartIdx >= 0 ? roundStartIdx + 1 : 0;
      let count = 0;
      for (let i = start; i < history.length; i++) {
        const ev = history[i];
        if (ev.type !== 'cardUsed') continue;
        if (ev.data.source !== player.id) continue;
        if (cardName && ev.data.cardName !== cardName) continue;
        count++;
      }

      // 解析比较运算符
      const numMatch = expr.match(/(>=|<=|==|>|<)\s*(\d+)/);
      if (!numMatch) return count > 0; // 无运算符 → 至少出过一张
      const op = numMatch[1];
      const n = parseInt(numMatch[2], 10);
      if (op === '>=') return count >= n;
      if (op === '<=') return count <= n;
      if (op === '==') return count === n;
      if (op === '>') return count > n;
      if (op === '<') return count < n;
      return false;
    }
    return false;
  }
}
