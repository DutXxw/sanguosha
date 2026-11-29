import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameRoom } from './GameRoom.js';
import type { GamePrompt } from '@sanguosha/shared';
import { STANDARD_HEROES } from '@sanguosha/engine';

// F048 在线轴收尾批:断线 AI 兜底观星接入 v3 阵营感知划分(spec §五.1 留痕工作块兑现)。
// 红相:兜底走 AutoResponseProvider 观星 case=type:'none'(ResponseManager 显式钉死
// 「AI 不发动观星...留待 v2」)→ GameRoom 映射 pass → resolve cancelled 原序,观星白瞎;
// 修后:兜底先走 aiGuanxingResponse(与 OfflineGameMode 接线逐字同构)→ resolve 带 v3 划分。
// 具体划分语义由 f048-guanxing-v3-wiring.test.ts W1-W3 纯函数钉保证,本文件只钉兜底路由。

function addPlayerWithHero(room: GameRoom, socketId: string, name: string, heroId: string): void {
  room.addPlayer(socketId, name);
  const player = (room as any).players.find((p: any) => p.socketId === socketId);
  if (player) {
    player.heroChoices = STANDARD_HEROES.map((h) => h.id);
  }
  room.selectHero(socketId, heroId);
}

// 已知牌面观星窗(viewed 集 = v1..v5;桃5/无懈4/八卦3/杀2/闪2 同 F048 W 钉族价值面)
function guanxingPrompt(): GamePrompt {
  return {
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
  } as GamePrompt;
}

describe('F048 在线轴:断线 AI 兜底观星接入 v3', () => {
  let emitToPlayer: ReturnType<typeof vi.fn>;
  let emitToRoom: ReturnType<typeof vi.fn>;
  let room: GameRoom;

  beforeEach(() => {
    emitToPlayer = vi.fn();
    emitToRoom = vi.fn();
    room = new GameRoom(
      'room-gx',
      { mode: 'identity-5' },
      (socketId, event, data) => emitToPlayer(socketId, event, data),
      (event, data) => emitToRoom(event, data),
    );
  });

  it('断线玩家观星窗兜底=v3 划分回灌(修前=cancelled 原序观星白瞎)', async () => {
    // zhugeliang=player_4(主公序 player_0=liubei=lord;观星技属 zhugeliang,provider 层
    // 路由不依赖引擎技能 gate——引擎 gate 由真实回合流负责,此处直接构造窗测兜底路由)
    const heroes = ['liubei', 'caocao', 'sunquan', 'huatuo', 'zhugeliang'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `P${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(emitToRoom).toHaveBeenCalledWith('game:start', expect.any(Object));

    // 断线诸葛亮:removePlayer 标记 disconnected + socketId=''(getSocketId → undefined
    // → 兜底分支可达;不 cancelAll,已有 pending 不受扰)
    room.removePlayer('socket4');
    const game = (room as any).game;
    const zhuge = game.getPlayer('player_4');
    expect(zhuge).toBeTruthy();

    const provider = (room as any).responseProvider;
    const resolved = await provider.askForResponse(guanxingPrompt(), zhuge, game);

    // 修前红:autoProvider 观星 case=none → GameRoom 映射 pass → {cancelled:true}
    // 修后绿:v3 划分回灌(resolve 带 topIds/bottomIds,恰为被查看集划分)
    expect(resolved.cancelled).toBeFalsy();
    const topIds: string[] = resolved.topIds ?? [];
    const bottomIds: string[] = resolved.bottomIds ?? [];
    expect(topIds.length + bottomIds.length).toBe(5);
    expect([...topIds, ...bottomIds].sort()).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
  });

  it('在线玩家观星窗照旧 emit socket(人类路径零扰动)', async () => {
    const heroes = ['liubei', 'caocao', 'sunquan', 'huatuo', 'zhugeliang'];
    for (let i = 0; i < 5; i++) {
      addPlayerWithHero(room, `socket${i}`, `P${i}`, heroes[i]);
      room.setReady(`socket${i}`, true);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));

    // 在线诸葛亮(socket 在)观星窗 → emitToPlayer(game:prompt)而非兜底;
    // 无 socket 应答者 → 30s 超时弃权是既有行为,本钉只断 emit 路由形状。
    const game = (room as any).game;
    const zhuge = game.getPlayer('player_4');
    const provider = (room as any).responseProvider;
    const pendingPromise = provider.askForResponse(guanxingPrompt(), zhuge, game);

    expect(emitToPlayer).toHaveBeenCalledWith('socket4', 'game:prompt', expect.objectContaining({ type: 'viewTopRearrange' }));
    // 清理:手动 resolve 防 30s 超时挂起 vitest
    provider.handleResponse('player_4', { type: 'pass' });
    const resolved = await pendingPromise;
    expect(resolved.cancelled).toBe(true);
  });
});
