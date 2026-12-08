// 000249 优化点:页面中央弹窗(prompt)显示英雄名而非座位名(AI1/玩家)。
// 红因(旧码):prompt 模板插值 player.name(座位名),真人局显示
// 「AI1 对AI2使用了锦囊牌」缺乏英雄语境(operator 000249 原诉)。
// 新契约:玩家名插值统一经 heroDisplayNameOf(heroId 解析英雄名,无匹配英雄
// 回退座位名容错);牌名/技能名插值不受影响(weapon.name/def.name 等)。
import { describe, expect, it } from 'vitest';
import { ResponseManager } from '../src/effects/ResponseManager.js';
import type { CardResponse, ResponseProvider } from '../src/effects/ResponseManager.js';
import { heroDisplayNameOf } from '../src/core/heroDisplayName.js';
import type { Game } from '../src/core/Game.js';
import type { Player } from '../src/core/types.js';
import type { GamePrompt } from '@sanguosha/shared';

const stubGame = { deriveTransformOptions: () => [] } as unknown as Game;

function capturingProvider(captured: GamePrompt[]): ResponseProvider {
  return {
    askForResponse: async (prompt: GamePrompt): Promise<CardResponse> => {
      captured.push(prompt);
      return { playerId: 'p3', type: 'none' };
    },
  };
}

const mkPlayer = (id: string, name: string, heroId: string): Player =>
  ({ id, name, heroId } as unknown as Player);

describe('000249 优化点:弹窗 prompt 显示英雄名', () => {
  it('无懈询问窗(原诉场景):使用者/目标/应答者全显英雄名', async () => {
    const captured: GamePrompt[] = [];
    const rm = new ResponseManager(capturingProvider(captured));
    const source = mkPlayer('p1', 'AI1', 'ganning');
    const target = mkPlayer('p2', 'AI2', 'guanyu');
    const asked = mkPlayer('p3', 'AI3', 'zhangfei');

    await rm.askForNullify(asked, stubGame, target, source);

    expect(captured).toHaveLength(1);
    expect(captured[0].message).toBe('甘宁 对 关羽 使用了锦囊牌，张飞 是否使用无懈可击？');
  });

  it('无懈询问窗判定语境变体(judgeTrickName):同显英雄名', async () => {
    const captured: GamePrompt[] = [];
    const rm = new ResponseManager(capturingProvider(captured));
    const target = mkPlayer('p2', 'AI2', 'guanyu');
    const asked = mkPlayer('p3', 'AI3', 'zhangfei');

    await rm.askForNullify(asked, stubGame, target, mkPlayer('p1', 'AI1', 'ganning'), {
      judgeTrickName: '乐不思蜀',
    });

    expect(captured[0].message).toBe('关羽 判定阶段【乐不思蜀】生效前，张飞 是否使用无懈可击？');
  });

  it('闪询问窗:目标显英雄名', async () => {
    const captured: GamePrompt[] = [];
    const rm = new ResponseManager(capturingProvider(captured));
    const target = mkPlayer('p2', '玩家', 'guanyu');

    await rm.askForDodge(target, stubGame);

    expect(captured[0].message).toBe('关羽 被杀，是否使用闪？');
  });

  it('heroId 无匹配英雄 → 回退座位名(容错,不抛错)', async () => {
    const captured: GamePrompt[] = [];
    const rm = new ResponseManager(capturingProvider(captured));
    const target = mkPlayer('p2', '玩家X', 'no-such-hero');

    await rm.askForDodge(target, stubGame);

    expect(captured[0].message).toBe('玩家X 被杀，是否使用闪？');
  });

  it('heroDisplayNameOf 纯函数:heroId 解析英雄名/无匹配回退座位名', () => {
    expect(heroDisplayNameOf(mkPlayer('p1', 'AI1', 'ganning'), stubGame)).toBe('甘宁');
    expect(heroDisplayNameOf(mkPlayer('p1', '座位名', 'no-such-hero'), stubGame)).toBe('座位名');
  });
});
