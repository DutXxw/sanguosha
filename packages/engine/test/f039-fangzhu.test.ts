// F039 批5c-2:放逐(曹丕)——「当你受到伤害后，你可以令一名其他角色翻面，并令其摸X张牌
// （X为你已损失体力值）」(operator 000475 一手贴文)
// 实现面:damageAfter 标准被动路由(节命 xunyu.ts 同构,handler 注册,triggerSkills 挂载既有);
// 单窗单发(官方「受到伤害后」每伤害事件一发,非节命逐点循环);X=maxHp-hp handler 时点快照;
// 翻面=turnOver toggle 原语同构(已翻面目标再翻=翻回,官方翻面 toggle 语义);窗=chooseTarget
// 复合窗(目标=其他角色,allowSelfTarget 省略),放弃/超时/非法目标 fail-closed 不发动(V2-A)。
// 红轮预期:AC-1 声明/AC-2 全链/AC-3 X 快照/AC-4 放弃/AC-5 非法目标/AC-6 持有过滤=真红;
// AC-7 AI 保守=负向钉(红相预期内,5a 据守 AC-5 同款)。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number = 1): Card {
  return { id, name, suit, number, type };
}

interface FangzhuScript {
  targetIds?: string[];
}

function makeProvider(script: FangzhuScript) {
  const prompts: Array<{ playerId: string; type?: string; fangzhuWindow: boolean }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isFangzhu = prompt.type === 'chooseTarget' && (prompt.message ?? '').includes('放逐');
      prompts.push({ playerId: player.id, type: prompt.type, fangzhuWindow: isFangzhu });
      if (isFangzhu) {
        return { playerId: player.id, type: 'none' as const, targetIds: script.targetIds ?? [] };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { prompts, provider };
}

async function makeGame(script: FangzhuScript, opts: { noProvider?: boolean } = {}) {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  let prompts: Array<{ playerId: string; type?: string; fangzhuWindow: boolean }> = [];
  if (!opts.noProvider) {
    const made = makeProvider(script);
    prompts = made.prompts;
    game.setResponseProvider(made.provider);
  }
  await game.start();
  game.getPlayer('p0')!.hand = [];
  game.getPlayer('p1')!.hand = [];
  game.getPlayer('p2')!.hand = [];
  return { game, prompts };
}

describe('F039 批5c AC-1:放逐声明形态(节命同构)', () => {
  it('fangzhu:passive+damageAfter 触发+零 effect(handler 注册)+零 interaction', () => {
    const hero = getHeroById('caopi');
    const fangzhu = hero!.skills.find((s) => s.id === 'fangzhu');
    expect(fangzhu).toBeDefined();
    expect(fangzhu!.type).toBe('passive');
    expect(fangzhu!.trigger).toBe('damageAfter');
    expect(fangzhu!.effect).toHaveLength(0);
    expect(fangzhu!.interaction).toBeUndefined();
  });
});

describe('F039 批5c AC-2:放逐全链(受伤→翻面+摸X)', () => {
  it('曹丕受 1 伤→复合窗→目标翻面+摸 X 张(X=已损失体力=1)', async () => {
    const { game, prompts } = await makeGame({ targetIds: ['p1'] });
    await game.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(prompts.some((p) => p.fangzhuWindow && p.playerId === 'p0')).toBe(true);
    const p1 = game.getPlayer('p1')!;
    expect(p1.isTurnedOver).toBe(true); // 翻面置位
    expect(p1.hand.length).toBe(1); // X=maxHp3-hp2=1(手牌钉空起)
  });
});

describe('F039 批5c AC-3:X 快照时点(handler 时点=受伤结算后)', () => {
  it('曹丕先损 1 血再受 1 伤→X=maxHp-hp(已损失体力值快照,主公+1maxHp 免疫)', async () => {
    const { game } = await makeGame({ targetIds: ['p1'] });
    const p0 = game.getPlayer('p0')!;
    p0.hp = 2; // 预置已损 maxHp-2(上帝干预面,不触发伤害链)
    await game.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(p0.hp).toBe(1);
    // X=maxHp-hp 动态锚定(identity-5 主公 +1 maxHp 曹操先例,不硬编码 3)
    expect(game.getPlayer('p1')!.hand.length).toBe(p0.maxHp - 1);
  });
});

describe('F039 批5c AC-4:放弃=不发动', () => {
  it('空目标应答→目标不翻面不摸牌', async () => {
    const { game, prompts } = await makeGame({ targetIds: [] });
    await game.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(prompts.some((p) => p.fangzhuWindow)).toBe(true); // 窗有问
    expect(game.getPlayer('p1')!.isTurnedOver).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(0);
  });
});

describe('F039 批5c AC-5:非法目标 fail-closed(V2-A)', () => {
  it('伪造 id/自己=跳过不发动(零副作用)', async () => {
    const { game } = await makeGame({ targetIds: ['ghost'] });
    await game.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(game.getPlayer('p1')!.isTurnedOver).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(0);

    const { game: g2 } = await makeGame({ targetIds: ['p0'] }); // 目标=自己(其他角色门)
    await g2.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(g2.getPlayer('p1')!.isTurnedOver).toBe(false);
  });
});

describe('F039 批5c AC-6:holder 过滤(仅被打者本人触发)', () => {
  it('其他角色受伤→零放逐窗(V2-H holder 过滤既有族)', async () => {
    const { game, prompts } = await makeGame({ targetIds: ['p2'] });
    await game.damage({ source: 'p0', target: 'p1', amount: 1, element: 'normal' });
    expect(prompts.some((p) => p.fangzhuWindow)).toBe(false);
    expect(game.getPlayer('p2')!.isTurnedOver).toBe(false);
  });
});

describe('F039 批5c AC-7:AI 保守(F034 三 provider 复合窗 default 早退)', () => {
  it('缺省 provider→不发动(目标不翻面不摸牌)', async () => {
    const { game } = await makeGame({}, { noProvider: true });
    await game.damage({ source: 'p1', target: 'p0', amount: 1, element: 'normal' });
    expect(game.getPlayer('p1')!.isTurnedOver).toBe(false);
    expect(game.getPlayer('p1')!.hand).toHaveLength(0);
  });
});
