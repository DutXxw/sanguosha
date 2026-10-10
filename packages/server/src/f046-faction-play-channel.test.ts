/**
 * F046 批1:势力代出交互链——手动通道三通道钉(server 层)
 * spec: docs/features/F046-jijiang-hujia-faction-play.md 修单①(F044 OQ-③ manual 轴兑现)
 *
 * 通道职责面(F044 家风:判据落通道层):F044 门判据扩 `active ∪ manual ∪ zhu∧actor='others'`
 * + factionPlay 交互技分诊→Game 级窗链编排(resolve 语义不匹配)。本文件钉:
 *   - AC-8① 端到端:无杀 play 相位 useSkill{jijiang,targetIds} → 受理(扩展判据放行)
 *     → 异步 actionResult success:true → 虚拟杀落原选目标(离线通道 OfflineGameMode;
 *     在线 GameRoom 与 AI 通道同构改法,由 AC-7 全量+等价性钉承接)
 *   - AC-8② 通道等价性:manual 轴外技(zhu 无 actor 的救援/passive 奸雄)play 相位
 *     useSkill 恒拒——判据扩展只加 manual 声明技,存量零放宽(fail-closed 回归)
 * 红先绿后:实现前 useSkill{jijiang} 被 F044 门拒(判据无 manual 轴)=本文件红。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { OfflineGameMode } from './game/OfflineGameMode.js';
import type { Card, Player } from '@sanguosha/engine';
import type { GamePrompt } from '@sanguosha/shared';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'] = 'spade', number = 7): Card {
  return { id, name, suit, number, type } as Card;
}

/** 录制+脚本 provider:脚本命中走脚本,否则 'none'(离线通道默认 provider 注入面同款) */
function makeScriptedProvider(script: (prompt: GamePrompt, player: Player) => Record<string, unknown> | undefined) {
  return {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const scripted = script(prompt, player);
      if (scripted) return { playerId: player.id, ...scripted };
      return { playerId: player.id, type: 'none' as const };
    },
  };
}

/** 离线身份局:human=刘备(主公,无杀),ai_1 改造为蜀活体(代出候选),ai_4=射程内目标 */
function makeOfflineFactionMode() {
  const mode = new OfflineGameMode({
    humanPlayerId: 'human',
    humanName: '刘备玩家',
    humanHeroId: 'liubei',
    emitToHuman: () => {},
  });
  mode.start();
  const game = mode.getGame();
  const human = game.getPlayer('human')!;
  const gySlash = makeCard('gy_slash', '杀', 'basic');
  // 池序离线局无蜀 AI(human 取走刘备后 AI=曹操/孙权/张角/华佗)——测试级 mutation
  // 补蜀活体(引擎测试同款手法):ai_1 关羽化(代出候选)
  const ai1 = game.getPlayer('ai_1')!;
  ai1.heroId = 'guanyu';
  ai1.faction = 'shu';
  ai1.hand = [gySlash];
  human.hand = []; // 无杀——招牌场景
  game.getPhaseMachine().jumpTo('play');
  return { mode, game, human, ai1, gySlash };
}

const drain = async () => new Promise((resolve) => setTimeout(resolve, 0));

describe('F046 批1 手动通道(离线轴):F044 门 manual 轴扩展', () => {
  it('AC-8① 端到端:无杀 play 相位 useSkill{jijiang}→受理+异步 success:true→虚拟杀落原选目标', async () => {
    const { mode, game, ai1, gySlash } = makeOfflineFactionMode();
    const ai4 = game.getPlayer('ai_4')!;
    ai4.hand = [];
    const ai4HpBefore = ai4.hp;
    // 脚本:蜀活体代出窗(title '激将')应答杀(离线默认 AI provider 批1 对该窗拒绝=保守,
    // 端到端成功路径须脚本注入——离线 UI 人类通道同理由)
    game.setResponseProvider(
      makeScriptedProvider((prompt, player) => {
        if (prompt.type === 'respondCard' && prompt.title === '激将' && player.id === 'ai_1') {
          return { type: 'slash', card: gySlash };
        }
        return undefined;
      }) as never,
    );

    // 受理=扩展判据放行(实现前 F044 门拒 zhu 无 actor 技=红相面)
    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'jijiang', targetIds: ['ai_4'] });
    expect(accepted).toBe(true);

    await drain();
    const events = mode.drainEvents() as Array<{ event: string; data: { success?: boolean } }>;
    const result = events.find((e) => e.event === 'game:actionResult');
    expect(result).toBeDefined();
    expect(result!.data.success).toBe(true);
    // 虚拟杀按声明目标结算:ai_4 吃 1 伤,代出者真牌离手,使用计数记刘备名下
    expect(ai4.hp).toBe(ai4HpBefore - 1);
    expect(ai1.hand).toHaveLength(0);
    expect(game.getExtraState('slashUsedThisTurn_human')).toBe(1);
  });

  it('AC-8② 通道等价性:manual 轴外技 play 相位 useSkill 恒拒(zhu 无 actor 救援+passive 奸雄)', () => {
    const { mode } = makeOfflineFactionMode();
    // 救援(zhu,无 actor,未声明 manual)——判据扩展前拒,扩展后仍拒(只加 manual 声明技)
    expect(mode.handleHumanAction({ type: 'useSkill', skillId: 'jiuyuan', targetIds: [] })).toBe(false);
    // 奸雄(passive)——存量 fail-closed 面原样
    expect(mode.handleHumanAction({ type: 'useSkill', skillId: 'jianxiong', targetIds: [] })).toBe(false);
  });

  it('AC-8④ 通道相位轴:非 play 相位 useSkill{jijiang} 拒(canTrigger 相位匹配,F044 轴复用)', async () => {
    const { mode, game } = makeOfflineFactionMode();
    game.getPhaseMachine().jumpTo('draw');
    const accepted = mode.handleHumanAction({ type: 'useSkill', skillId: 'jijiang', targetIds: ['ai_4'] });
    // 受理面(F044 判据放行)但异步激活被引擎相位轴拒——actionResult success:false 如实上报
    expect(accepted).toBe(true);
    await drain();
    const events = mode.drainEvents() as Array<{ event: string; data: { success?: boolean } }>;
    const result = events.find((e) => e.event === 'game:actionResult');
    expect(result!.data.success).toBe(false);
  });
});
