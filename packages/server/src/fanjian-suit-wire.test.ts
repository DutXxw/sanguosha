// 反间 server 面:SocketResponseProvider chooseSuit 窗应答分支(红先绿后,2026-09-14)。
// 官方语义:对方「选择一种花色」=必须动作(无弃权)。人类应答链:client 发
// {type:'respond', suit} → handleResponse → CardResponse.suit 透传引擎(fanjian
// handler 权威兜底非法值)。旧码红因:无 chooseSuit 分支——无 cardId 的 respond
// 落通用路径 L113 解析为 none,suit 字段被丢,AI/人类猜的花色永远到不了引擎。
// GameRoom/OfflineGameMode AI 转换透传(转换闭包内联,asName 先例同款目验面)
// 由 provider 分支钉+引擎兜底钉(红f)覆盖正确性,本文件钉 wire 编组层。
import { describe, it, expect } from 'vitest';
import type { Card, Game, Player } from '@sanguosha/engine';
import { SocketResponseProvider } from './SocketResponseProvider.js';

function makeProvider() {
  const emitted: Array<{ playerId: string; prompt: unknown }> = [];
  const provider = new SocketResponseProvider((playerId, prompt) => emitted.push({ playerId, prompt }));
  return { provider, emitted };
}

function suitWindow(provider: SocketResponseProvider) {
  const stubPlayer = { id: 'p2', hand: [] as Card[] } as unknown as Player;
  const stubGame = { getPlayer: () => stubPlayer } as unknown as Game;
  let resolved: unknown;
  const pending = provider
    .askForResponse(
      {
        type: 'chooseSuit',
        message: '【反间】p2 请选择一种花色',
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

describe('反间:SocketResponseProvider chooseSuit 应答分支', () => {
  it('红:chooseSuit + {type:respond, suit:heart} → CardResponse.suit 透传——旧码 suit 丢弃', async () => {
    const { provider } = makeProvider();
    const { pending, get } = suitWindow(provider);

    provider.handleResponse('p2', { type: 'respond', suit: 'heart' });
    await pending;

    expect(get()).toEqual({
      playerId: 'p2',
      type: 'none',
      suit: 'heart', // 旧码字段被丢(undefined,红因)
    });
  });

  it('钉(向后兼容):chooseSuit 窗 pass 应答 → resolve none 无 suit 字段(引擎兜底接管)', async () => {
    const { provider } = makeProvider();
    const { pending, get } = suitWindow(provider);

    provider.handleResponse('p2', { type: 'pass' });
    await pending;

    const resolved = get() as Record<string, unknown>;
    expect(resolved['type']).toBe('none');
    expect('suit' in resolved).toBe(false);
  });

  it('钉(窗型隔离):respondCard 窗不受 suit 分支误触(闪窗同 action 形状行为不变)', async () => {
    const { provider } = makeProvider();
    const dodgeCard: Card = { id: 'd1', name: '闪', suit: 'heart', number: 2, type: 'basic' } as Card;
    const stubPlayer = { id: 'p1', hand: [dodgeCard] } as unknown as Player;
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

    provider.handleResponse('p1', { type: 'respond', cardId: 'd1' });
    await pending;

    expect(resolved).toEqual({ playerId: 'p1', type: 'dodge', card: dodgeCard });
  });
});
