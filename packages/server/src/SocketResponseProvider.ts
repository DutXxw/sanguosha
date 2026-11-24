import type { ResponseProvider, CardResponse } from '@sanguosha/engine';
import type { Player, Card, Game } from '@sanguosha/engine';
import type { GamePrompt, GameAction } from '@sanguosha/shared';

interface PendingResponse {
  resolve: (response: CardResponse) => void;
  prompt: GamePrompt;
  game: Game;
  playerId: string;
  timeout: NodeJS.Timeout | null;
}

export class SocketResponseProvider implements ResponseProvider {
  private pending = new Map<string, PendingResponse>();
  private emitPrompt: (playerId: string, prompt: GamePrompt) => void;
  /** 询问窗被动关闭回调(超时/取消)——operator 实测 bug 根因修复:超时自动弃权原是
   * 客户端不可见事件,陈旧询问窗滞留 → "闪询问时莫名摸 2"误读 + 迟到点击落穿成幽灵动作 */
  private onPromptClosed?: (playerId: string, reason: 'timeout' | 'cancelled') => void;

  constructor(
    emitPrompt: (playerId: string, prompt: GamePrompt) => void,
    onPromptClosed?: (playerId: string, reason: 'timeout' | 'cancelled') => void,
  ) {
    this.emitPrompt = emitPrompt;
    this.onPromptClosed = onPromptClosed;
  }

  async askForResponse(prompt: GamePrompt, player: Player, game: Game): Promise<CardResponse> {
    return new Promise<CardResponse>((resolve) => {
      const timeoutMs = (prompt.timeout ?? 30) * 1000;

      const timeoutHandle = setTimeout(() => {
        this.pending.delete(player.id);
        resolve({ playerId: player.id, type: 'none' });
        this.onPromptClosed?.(player.id, 'timeout');
      }, timeoutMs);

      this.pending.set(player.id, {
        resolve,
        prompt,
        game,
        playerId: player.id,
        timeout: timeoutHandle,
      });

      // F045:wire 副本注入 remainingMs(B1 定案相对量,与上方 timeoutMs 同 tick
      // 同源,精确相等)。字段在场性=「server 真在为此窗计时」的一手声明(B4 gate):
      // 裸 emit 窗不经本单点、永不带此字段,client 缺字段=无 bar。只增广 wire 副本,
      // pending.prompt 保持原对象(进程内 AI 应答与引擎校验零触碰)。
      this.emitPrompt(player.id, { ...prompt, remainingMs: timeoutMs });
    });
  }

  handleResponse(playerId: string, action: GameAction): boolean {
    const pending = this.pending.get(playerId);
    if (!pending) return false;

    // F039 攒批(000464 收口注记#2):窗弃权分语义——declinePrompt 在窗内在位时
    // 归一化为 pass 应答,下游四条窗型分支(viewTop/chooseTarget/chooseSuit/通用)
    // 的既有放弃语义零改;未升级老 client 的 pass 弃权同路向后兼容。
    if (action.type === 'declinePrompt') action = { ...action, type: 'pass' };

    if (pending.timeout) {
      clearTimeout(pending.timeout);
    }

    this.pending.delete(playerId);

    // F001 #9 观星:viewTopRearrange 响应通道——透传 topIds/bottomIds 划分,
    // pass=不发动;合法性(恰为被查看集划分/无重复/无外来 ID)由引擎权威校验。
    if (pending.prompt.type === 'viewTopRearrange') {
      if (action.type === 'pass') {
        pending.resolve({ playerId, type: 'none', cancelled: true });
      } else {
        pending.resolve({
          playerId,
          type: 'none',
          topIds: action.topIds ?? [],
          bottomIds: action.bottomIds ?? [],
        });
      }
      return true;
    }

    // operator 6连:chooseFromRevealed(五谷选牌)/chooseFromZone(过拆/顺牵选区)响应通道——
    // 透传 cardId(chooseFromZone 可为 HAND_RANDOM_PICK 哨兵);合法性(∈候选集/哨兵)
    // 由引擎权威校验,非法/缺省回落确定性兜底。分支必须在通用手牌应答路径之前——
    // 候选牌不在应答者手牌,通用路径会错误解析为 none。
    if (pending.prompt.type === 'chooseFromRevealed' || pending.prompt.type === 'chooseFromZone') {
      pending.resolve({ playerId, type: 'none', chosenCardId: action.cardId });
      return true;
    }

    // F014:chooseTarget 选目标窗应答(雷击 askTarget 询问窗化)——透传 targetIds,
    // pass/缺省=cancelled 不发动。分支必须在通用手牌应答路径之前(上方同位先例:
    // 目标非应答者手牌,通用路径会错误解析为 none=RED 实锤)。合法性(数量/活体/
    // ≠自己)由引擎权威校验(V2-A provider 不可信),此处只编组。雌雄 min0/max0
    // 窗共存零回归:其读 type==='none' 行为不变(管家 001811 观察②)。
    if (pending.prompt.type === 'chooseTarget') {
      if (action.type === 'pass' || !action.targetIds?.length) {
        pending.resolve({ playerId, type: 'none', cancelled: true });
      } else {
        pending.resolve({ playerId, type: 'none', targetIds: action.targetIds });
      }
      return true;
    }

    // 反间:chooseSuit 花色窗应答——透传 action.suit,pass/缺省=resolve none 无
    // suit 字段(引擎 fanjian handler 确定性兜底 spade,官方「选择一种花色」必须
    // 动作的缺省收口)。分支必须在通用手牌应答路径之前:chooseSuit 应答无 cardId,
    // 通用路径会解析为 none 且丢 suit 字段(RED 实锤)。合法性(值域白名单)引擎
    // 单点权威(非法值按缺省兜底零副作用),此处只编组。
    if (pending.prompt.type === 'chooseSuit') {
      if (action.type === 'pass' || !action.suit) {
        pending.resolve({ playerId, type: 'none' });
      } else {
        pending.resolve({ playerId, type: 'none', suit: action.suit });
      }
      return true;
    }

    // F026 批2:窗内技能应答(涅槃濒死窗)——client 发动按钮发 useSkill action,
    // pending 拦截转为 skillId 应答透传;合法性(本人窗/持有/限定技未消耗)引擎
    // 权威校验(Game.askForPeach nirvanaAvailable 复检),此处只编组。分支必须在
    // 通用手牌应答路径之前(useSkill 无 cardId,通用路径会误解析为 none)。
    if (action.type === 'useSkill' && action.skillId) {
      const listed = pending.prompt.skillOptions?.some((s) => s.skillId === action.skillId);
      pending.resolve({
        playerId,
        type: 'none',
        skillId: listed ? action.skillId : undefined, // 窗外技能伪造=无效应答
      });
      return true;
    }

    if (action.type === 'pass' || (!action.cardId && !action.cardIds?.length)) {
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    if (action.cardIds?.length && !action.cardId) {
      // Discard prompt response — discard the specified cards
      for (const cardId of action.cardIds) {
        const player = pending.game.getPlayer(playerId);
        if (player) {
          const idx = player.hand.findIndex((c) => c.id === cardId);
          if (idx !== -1) {
            player.hand.splice(idx, 1);
          }
        }
      }
      pending.game.discardCards(playerId, action.cardIds);
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    const prompt = pending.prompt;
    let responseType: CardResponse['type'] = 'none';

    // F027 拼点窗:无 cardFilter,按 title 结构化标识映射显式应答类型(Game.pindian
    // 权威校验 type==='respondCard'+牌在应答者手中)
    if (prompt.title === '拼点') {
      responseType = 'respondCard';
    } else if (prompt.cardFilter?.types?.includes('dodge')) {
      responseType = 'dodge';
    } else if (prompt.cardFilter?.types?.includes('slash')) {
      responseType = 'slash';
    } else if (prompt.cardFilter?.types?.includes('peach')) {
      responseType = 'peach';
    } else if (prompt.cardFilter?.types?.includes('nullify')) {
      responseType = 'nullify';
    }

    const player = pending.game.getPlayer(playerId);
    // F001 V2-A 纵深防御:找卡域收窄回手牌——原实现含 equipment/judgeCards 跨区,
    // 装备栏任意牌可被冒充为响应(濒死白嫖链入口)。跨区错牌/伪造 ID=无效响应,按放弃处理;
    // 卡名合法性由引擎侧统一校验(Game.askForPeach),不在此处做双重映射。
    // F032 批4:转化应答(action.asName 存在)找卡域扩至装备区——批3 引擎装备消耗
    // 路径(authorizeTransform zones 轴+unequipCard 真扣)的编组前置,离线/在线共用本
    // provider 一处修复双通道。安全论证:①真名响应(无 asName)保持 hand-only,白嫖链
    // 入口原样封死;②判定区永不入候选(官方素材域=手牌+装备区);③带 asName 命中装备
    // 牌后合法性仍引擎单点权威(逐轴授权+真扣),伪造=无效应答走原死亡流。本层只编组。
    let card: Card | undefined = player?.hand.find((c) => c.id === action.cardId);
    if (!card && action.asName && player?.equipment) {
      const eq = player.equipment;
      for (const slot of ['weapon', 'armor', 'horsePlus', 'horseMinus'] as const) {
        if (eq[slot]?.id === action.cardId) {
          card = eq[slot];
          break;
        }
      }
    }

    if (!card) {
      pending.resolve({ playerId, type: 'none' });
      return true;
    }

    pending.resolve({
      playerId,
      type: responseType,
      card,
      // F032 批2:响应窗显式转化应答透传(与 cardId 同组,一步式素材选择)。
      // 只编组不校验——合法性(技能授权+cost 逐轴+素材在手)引擎单点权威
      // (takeResponseCard/askForPeach),伪造/越权 asName 无效应答按放弃处理(V2-A)。
      ...(action.asName ? { asName: action.asName } : {}),
    });

    return true;
  }

  hasPending(playerId: string): boolean {
    return this.pending.has(playerId);
  }

  cancelAll(): void {
    for (const [id, pending] of this.pending) {
      if (pending.timeout) clearTimeout(pending.timeout);
      pending.resolve({ playerId: id, type: 'none' });
      this.onPromptClosed?.(id, 'cancelled');
    }
    this.pending.clear();
  }
}
