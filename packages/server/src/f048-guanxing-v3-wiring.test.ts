import { describe, expect, it } from 'vitest';
import { aiGuanxingResponse, OfflineGameMode } from './game/OfflineGameMode.js';
import type { GamePrompt } from '@sanguosha/shared';

// F048 观星 AI v3 接线钉:aiGuanxingResponse 注入 game/mode 上下文 → next 轴生效
// (红先绿后:红相打在现行 2 参签名——无上下文=v2 资敌行为上;vitest 无类型检查,
//  4 参调用对旧 2 参签名运行期多参忽略,断言红而非编译红,offline.test.ts 既有组不受扰)

function makeMode(heroId: string, mode?: 'identity-5' | '1v1') {
  return new OfflineGameMode({
    humanPlayerId: 'human',
    humanName: '玩家',
    humanHeroId: heroId,
    mode,
    emitToHuman: () => {},
  });
}

describe('F048 观星 AI v3 接线(game/mode 上下文注入)', () => {
  it('W1 1v1 零和局——AI 观星不再把高价值溢出喂对手(enemy 轴生效)', () => {
    const mode = makeMode('liubei', '1v1');
    mode.start();
    const game = mode.getGame();
    const ai = game.getPlayer('ai_1')!;
    const prompt: GamePrompt = {
      type: 'viewTopRearrange',
      message: '观星',
      count: 5,
      cards: [
        { id: 'v1', name: '桃', suit: 'heart', number: 2, type: 'basic' },
        { id: 'v2', name: '无懈可击', suit: 'club', number: 3, type: 'trick' },
        { id: 'v3', name: '八卦阵', suit: 'spade', number: 2, type: 'equip' },
        { id: 'v4', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'v5', name: '闪', suit: 'heart', number: 3, type: 'basic' },
      ],
    };
    const r = aiGuanxingResponse(prompt, ai, game, '1v1')!;
    // self 槽 [v1(5),v2(4)];对手摸牌槽升序 [v4(2),v5(2)];v3(3) 残余沉底
    // (v2 行为=价值降序全喂对手 topIds=['v1','v2','v3','v4','v5'])
    expect(r.topIds).toEqual(['v1', 'v2', 'v4', 'v5']);
    expect(r.bottomIds).toEqual(['v3']);
  });

  it('W2 identity-5——AI 忠臣(ai_1)下家=反贼(ai_2),敌轴判定喂牌生效', () => {
    const mode = makeMode('liubei');
    mode.start();
    const game = mode.getGame();
    const ai1 = game.getPlayer('ai_1')!; // IDENTITY_5 表序:human=lord, ai_1=loyalist, ai_2=rebel
    const ai2 = game.getPlayer('ai_2')!;
    ai2.judgeCards = [{ id: 'j1', name: '乐不思蜀', suit: 'spade', number: 6, type: 'trick', subType: 'delay' }];
    const prompt: GamePrompt = {
      type: 'viewTopRearrange',
      message: '观星',
      count: 5,
      cards: [
        { id: 'v1', name: '桃', suit: 'heart', number: 2, type: 'basic' },
        { id: 'v2', name: '桃', suit: 'diamond', number: 3, type: 'basic' },
        { id: 'v3', name: '无懈可击', suit: 'club', number: 3, type: 'trick' },
        { id: 'v4', name: '桃', suit: 'spade', number: 5, type: 'basic' },
        { id: 'v5', name: '杀', suit: 'heart', number: 6, type: 'basic' },
      ],
    };
    const r = aiGuanxingResponse(prompt, ai1, game, 'identity-5')!;
    // 敌轴:ai_2 判定位喂非红桃最低 v3(无懈♣4,命中=反贼跳出牌);
    // 敌摸牌槽升序 [v5(2),v4(5)]
    // (v2 行为降序 [v1,v2,v4,v3,v5]——位2=桃♠喂反贼摸牌;哨兵突变喂 v5 红桃=资敌救反贼)
    expect(r.topIds).toEqual(['v1', 'v2', 'v3', 'v5', 'v4']);
  });

  it('W3 无 game/mode 调用保持 v2 形状(向后兼容绿钉)', () => {
    const mode = makeMode('liubei');
    mode.start();
    const ai = mode.getGame().getPlayer('ai_1')!;
    ai.judgeCards = [{ id: 'j1', name: '乐不思蜀', suit: 'spade', number: 6, type: 'trick', subType: 'delay' }];
    const prompt: GamePrompt = {
      type: 'viewTopRearrange',
      message: '观星',
      count: 2,
      cards: [
        { id: 'v1', name: '杀', suit: 'spade', number: 7, type: 'basic' },
        { id: 'v2', name: '闪', suit: 'heart', number: 3, type: 'basic' },
      ],
    };
    const r = aiGuanxingResponse(prompt, ai);
    expect(r).not.toBeNull();
    expect(r!.topIds[0]).toBe('v2'); // heart 垫顶解乐不思蜀(v2 保命轴不受扩展扰动)
  });
});
