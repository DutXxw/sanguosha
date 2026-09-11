// F032 批2 server 面:SocketResponseProvider 通用应答路径 asName 编组透传。
// spec: docs/features/F032-card-highlight.md D1——server 只编组不校验(伪造 asName
// 引擎单点拒,V2-A);GameRoom/OfflineGameMode 转发点全量透传 action 零改动。
// 旧码红因:handleResponse 解析 CardResponse 时 asName 字段被丢弃——人类转化应答
// (闪窗点杀牌发 {cardId, asName:闪})到达引擎时只剩 cardId,轴2 真名校验拒绝。
import { describe, it, expect } from 'vitest';
import type { Card, Game, Player } from '@sanguosha/engine';
import { SocketResponseProvider } from './SocketResponseProvider.js';

function makeProvider() {
  const emitted: Array<{ playerId: string; prompt: unknown }> = [];
  const provider = new SocketResponseProvider((playerId, prompt) => emitted.push({ playerId, prompt }));
  return { provider, emitted };
}

const slashCard: Card = { id: 's1', name: '杀', suit: 'club', number: 7, type: 'basic' } as Card;

function dodgeWindow(provider: SocketResponseProvider, hand: Card[]) {
  const stubPlayer = { id: 'p1', hand } as unknown as Player;
  const stubGame = { getPlayer: () => stubPlayer } as unknown as Game;
  let resolved: unknown;
  const pending = provider
    .askForResponse(
      {
        type: 'respondCard',
        message: 'p1 被杀,是否使用闪?',
        cardFilter: { types: ['dodge'] },
        timeout: 30,
      },
      stubPlayer,
      stubGame,
    )
    .then((r) => {
      resolved = r;
    });
  return { pending, get: () => resolved };
}

describe('F032 批2:SocketResponseProvider asName 编组透传', () => {
  it('红:转化应答 {cardId, asName:闪} → CardResponse.asName 透传(type dodge+素材卡)——旧码 asName 丢弃', async () => {
    const { provider } = makeProvider();
    const { pending, get } = dodgeWindow(provider, [slashCard]);

    provider.handleResponse('p1', { type: 'playCard', cardId: 's1', asName: '闪' });
    await pending;

    expect(get()).toEqual({
      playerId: 'p1',
      type: 'dodge',
      card: slashCard,
      asName: '闪', // 旧码字段被丢(undefined,红因)
    });
  });

  it('钉(向后兼容):真名应答不带 asName → CardResponse 无 asName 字段(旧协议零变化)', async () => {
    const { provider } = makeProvider();
    const dodgeCard: Card = { id: 'd1', name: '闪', suit: 'heart', number: 2, type: 'basic' } as Card;
    const { pending, get } = dodgeWindow(provider, [dodgeCard]);

    provider.handleResponse('p1', { type: 'playCard', cardId: 'd1' });
    await pending;

    const resolved = get() as Record<string, unknown>;
    expect(resolved['type']).toBe('dodge');
    expect('asName' in resolved).toBe(false);
  });

  it('钉(pass 语义零扰):pass 应答仍 resolve none', async () => {
    const { provider } = makeProvider();
    const { pending, get } = dodgeWindow(provider, [slashCard]);

    provider.handleResponse('p1', { type: 'pass' });
    await pending;

    expect(get()).toEqual({ playerId: 'p1', type: 'none' });
  });
});
