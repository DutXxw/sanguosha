// F032 批4 server 面:SocketResponseProvider 装备素材编组(asName 门控找卡域扩宽)。
// spec: docs/features/F032-card-highlight.md 批4-UI 装备提交链段(砚砚 OQ① 裁批4)。
// 旧码红因:V2-A 纵深防御把找卡域收窄回手牌(F001 白嫖链修复)——装备牌 cardId 在
// provider 层解析为 none,引擎批3 装备消耗路径(authorizeTransform zones 轴+unequipCard)
// 永远收不到装备素材。批3 集成测试(华佗红装当桃全链)是引擎层直调,绕过本层,缺口未暴露。
// 修法(安全论证):扩宽仅在 action.asName 存在时生效——真名响应找卡域保持 hand-only
// (V2-A 白嫖链入口原样封死);带 asName 时装备区可命中,合法性仍引擎单点权威
// (authorizeTransform 逐轴+unequipCard 真扣,伪造=无效应答走原死亡流);判定区永不入
// 候选(官方急救素材=手牌+装备区)。离线/在线共用本 provider,一处修复双通道。
import { describe, it, expect } from 'vitest';
import type { Card, Game, Player } from '@sanguosha/engine';
import { SocketResponseProvider } from './SocketResponseProvider.js';

function makeProvider() {
  const emitted: Array<{ playerId: string; prompt: unknown }> = [];
  const provider = new SocketResponseProvider((playerId, prompt) => emitted.push({ playerId, prompt }));
  return { provider, emitted };
}

const redEquip: Card = { id: 'eq1', name: '方天画戟', suit: 'diamond', number: 1, type: 'equip' } as Card;
const judgeCard: Card = { id: 'jd1', name: '乐不思蜀', suit: 'spade', number: 6, type: 'trick' } as Card;

function dyingWindow(provider: SocketResponseProvider, playerOverrides: Record<string, unknown>) {
  const stubPlayer = { id: 'p1', hand: [], judgeCards: [], ...playerOverrides } as unknown as Player;
  const stubGame = { getPlayer: () => stubPlayer } as unknown as Game;
  let resolved: unknown;
  const pending = provider
    .askForResponse(
      {
        type: 'respondCard',
        message: 'p2 濒死,是否使用桃?',
        cardFilter: { types: ['peach'] },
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

describe('F032 批4:SocketResponseProvider 装备素材编组(asName 门控扩宽)', () => {
  it('红:转化应答 {cardId:装备牌, asName:桃} → CardResponse 携带装备素材卡——旧码 provider 层解析 none', async () => {
    const { provider } = makeProvider();
    const { pending, get } = dyingWindow(provider, {
      equipment: { weapon: redEquip, armor: undefined, horsePlus: undefined, horseMinus: undefined },
    });

    provider.handleResponse('p1', { type: 'playCard', cardId: 'eq1', asName: '桃' });
    await pending;

    expect(get()).toEqual({
      playerId: 'p1',
      type: 'peach',
      card: redEquip,
      asName: '桃', // 旧码 {playerId,type:'none'}——装备牌 hand 查不中(红因)
    });
  });

  it('钉(V2-A 不回退):真名响应(无 asName)装备牌 cardId → 仍 none——白嫖链入口保持封死', async () => {
    const { provider } = makeProvider();
    const { pending, get } = dyingWindow(provider, {
      equipment: { weapon: redEquip, armor: undefined, horsePlus: undefined, horseMinus: undefined },
    });

    provider.handleResponse('p1', { type: 'playCard', cardId: 'eq1' });
    await pending;

    expect(get()).toEqual({ playerId: 'p1', type: 'none' });
  });

  it('钉(判定区永不入):asName + 判定区牌 cardId → none(官方素材域=手牌+装备区)', async () => {
    const { provider } = makeProvider();
    const { pending, get } = dyingWindow(provider, { judgeCards: [judgeCard] });

    provider.handleResponse('p1', { type: 'playCard', cardId: 'jd1', asName: '桃' });
    await pending;

    expect(get()).toEqual({ playerId: 'p1', type: 'none' });
  });
});
