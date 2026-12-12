/**
 * F058 判定书修单正式测试(N-F058-1 余项 + N-F058-2 + R6)——宪宪_研发。
 *
 * 来源:reviewer 复审判定书(0001797048547104)随批审阅探针 r9 移植主树
 * (sg-probe-f055-r3/zz-review-probe-r9.test.ts,R1c/R3a/R3b/R6 四例),
 * 另补 L1 自设探针钉无双第二闪活态门(判定书 §一「L977 无双第二张闪顺手同加一行」)。
 *
 * 病灶与修法(判定书 §一/§二/§三):
 * - R1c:tryQinglongSlash/tryGuanshiAxeForce 在 await 应答窗返回后未复检活态/空城
 *   ——窗期间状态漂移(目标失牌入空城/死亡/终局)后照常消耗素材发起追杀/强命。
 *   修法:await 返回后复检 isRunning && !source.isDead && !target.isDead(青龙另加
 *   空城 cannotBeTarget 复检,与预门 L1817 同谓词)。
 * - R3a/R3b:八卦阵判红路径提前 emit cardEffect{dodged:true,armor:'八卦阵'}(旧
 *   L949),落到单点 emit 再发一次——F058 开放贯石斧/青龙到八卦路径后成矛盾双发
 *   (B9:先 dodged:true 后 dodged:false)/三发(B8:原杀双发+追杀)。修法:删除提前
 *   emit,判红事实记 baguaDodged,单点 emit 仅在 dodged && baguaDodged 附 armor。
 * - L1:首闪 noteDodgePlayed 雷击插入结算致死 source 后,无双第二张闪窗照问
 *   (尸体窗/死源后继续结算)。修法:无双第二闪前加活态门(与两武器块入口同源)。
 * - R6:借刀持械者自出杀=使用轴事件(resolveVirtualSlash 内层单点记 slashUsed),
 *   askSlashWithFactionPlay 默认打轴再记 slashPlayed=跨轴双记。修法:补可选
 *   opts.recordSlashPlay 透传,借刀传 false(D2/D3 全使用轴口径统一)。
 *
 * 突变刀(全绿后验判别力):
 * - 砍 tryQinglongSlash post-await 复检 → R1c 红
 * - 恢复 L949 提前 emit → R3a/R3b 红
 * - 砍无双第二闪活态门 → L1 红
 * - 砍借刀 recordSlashPlay:false 透传 → R6 红
 */

import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import type { Card, PlayerConfig } from '../src/core/types.js';

function makeCard(
  id: string,
  name: string,
  type: Card['type'],
  subType?: string,
  suit: Card['suit'] = 'spade',
  number = 1,
): Card {
  return { id, name, suit, number, type, subType };
}

function equip(game: Game, playerId: string, slot: string, card: Card): void {
  (game.getPlayer(playerId)!.equipment as Record<string, Card | undefined>)[slot] = card;
}

function clearAll(game: Game): void {
  for (const p of game.getAlivePlayers()) {
    p.hand = [];
    (p as unknown as { equipment: Record<string, Card | undefined> }).equipment = {};
    p.judgeCards = [];
  }
}

describe('F058 判定书修单:R1c post-await 复检 / R3a-R3b 八卦单点化 / L1 无双门 / R6 借刀记账', () => {
  it('R1c tryQinglongSlash post-await 状态漂移:等待追杀窗期间目标死亡或入空城 — 应答回来不得消耗素材/发起追杀', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '诸葛亮', heroId: 'zhugeliang', faction: 'shu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    let dodgeAsks = 0;
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const msg = prompt.message ?? '';
        const types = (prompt.cardFilter?.types ?? []) as string[];
        if (prompt.type === 'respondCard' && msg.includes('偃月刀触发')) {
          // 模拟异步等待期间目标失去最后一张手牌进入空城
          game.getPlayer('p2')!.hand = [];
          const k = game.getPlayer(player.id)!.hand.find((c) => c.name === '杀');
          return (k ? { playerId: player.id, type: 'respondCard', card: k } : { playerId: player.id, type: 'none' }) as never;
        }
        if (prompt.type === 'respondCard' && types.includes('dodge')) {
          dodgeAsks += 1;
          const d = game.getPlayer(player.id)!.hand.find((c) => c.name === '闪');
          return (d ? { playerId: player.id, type: 'respondCard', card: d } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic'), makeCard('t1', '桃', 'basic', undefined, 'heart', 3)];
    const hp2 = p2.hp;

    await game.useCard('p1', 'k1', ['p2']);
    expect(dodgeAsks).toBe(1); // 仅原杀闪窗,漂移入空城后不得再发追杀
    expect(p2.hp).toBe(hp2);
    expect(p1.hand.some((c) => c.id === 'k2')).toBe(true); // k2 未被误耗
  });

  it('R3a 八卦判红 + 贯石斧强命:cardEffect 事件观测(核对矛盾双发已单点化)', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const effects: unknown[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if ((prompt.message ?? '').includes('贯石斧')) {
          return { playerId: player.id, type: 'respondCard' } as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    game.getEventBus().on('cardEffect', (e) => effects.push(e.data));
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    equip(game, 'p1', 'weapon', makeCard('gs', '贯石斧', 'equip', 'weapon', 'diamond', 5));
    equip(game, 'p2', 'armor', makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('a1', '桃', 'basic', undefined, 'heart', 3), makeCard('a2', '闪', 'basic', undefined, 'heart', 2)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jr', '桃', 'basic', undefined, 'heart', 3));

    await game.useCard('p1', 'k1', ['p2']);
    // B9 语义:贯石斧改判命中后恰 1 条终局态 cardEffect{dodged:false},无矛盾双发
    expect(effects).toHaveLength(1);
    expect((effects[0] as { dodged: boolean }).dodged).toBe(false);
  });

  it('R3b 八卦判红 + 青龙追杀命中:cardEffect 应恰 2 条(原杀 dodged=true + 追杀 dodged:false),非 3 条', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const effects: { dodged?: boolean; armor?: string }[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if (prompt.type === 'respondCard' && (prompt.message ?? '').includes('偃月刀触发')) {
          const k = game.getPlayer(player.id)!.hand.find((c) => c.name === '杀');
          return (k ? { playerId: player.id, type: 'respondCard', card: k } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    game.getEventBus().on('cardEffect', (e) => effects.push(e.data as { dodged?: boolean; armor?: string }));
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    equip(game, 'p1', 'weapon', makeCard('ql', '青龙偃月刀', 'equip', 'weapon', 'spade', 5));
    equip(game, 'p2', 'armor', makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jb', '杀', 'basic', undefined, 'spade', 8));
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jr', '桃', 'basic', undefined, 'heart', 3));

    await game.useCard('p1', 'k1', ['p2']);
    // B8 语义:原杀恰 1 条(八卦判红带 armor)+ 追杀恰 1 条 = 2 条,非 3 条
    expect(effects).toHaveLength(2);
    expect(effects[0].dodged).toBe(true);
    expect(effects[1].dodged).toBe(false);
  });

  it('L1 无双第二闪活态门:首闪雷击插入结算打死出杀者 — 不得再问第二张闪/死人结算伤', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '吕布', heroId: 'lvbu', faction: 'qun' },
      { id: 'p2', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '关羽', heroId: 'guanyu', faction: 'shu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    let dodgeAsks = 0;
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const types = (prompt.cardFilter?.types ?? []) as string[];
        if (JSON.stringify(prompt).includes('雷击')) {
          // 张角雷击劈出杀者 p1(雷击指定「其他角色」,攻击者是合法对象)
          return { playerId: player.id, type: 'chooseTarget', targetIds: ['p1'] } as never;
        }
        if (prompt.type === 'respondCard' && types.includes('dodge')) {
          dodgeAsks += 1;
          const d = game.getPlayer(player.id)!.hand.find((c) => c.name === '闪');
          return (d ? { playerId: player.id, type: 'respondCard', card: d } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    // 身份精摆:p1/p5=反贼,p3=主公 → p1 死局不终局
    game.getPlayer('p1')!.identity = 'rebel';
    game.getPlayer('p2')!.identity = 'loyalist';
    game.getPlayer('p3')!.identity = 'lord';
    game.getPlayer('p4')!.identity = 'loyalist';
    game.getPlayer('p5')!.identity = 'rebel';
    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    p1.hand = [makeCard('k1', '杀', 'basic')];
    p1.hp = 2; // 雷击 2 点雷伤直接打死出杀者
    p2.hand = [makeCard('d1', '闪', 'basic')]; // 仅一张闪:首闪成立,第二闪必无
    const hp2Before = p2.hp;
    (game.getState().cardPile as unknown as Card[]).push(makeCard('j_spade', '杀', 'basic', undefined, 'spade', 8));

    await game.useCard('p1', 'k1', ['p2']);
    expect(p1.isDead).toBe(true);
    expect(game.status).toBe('running'); // p5 反贼尚存,局未终局
    expect(dodgeAsks).toBe(1); // 仅首闪窗,出杀者死后不得再问无双第二张闪
    expect(p2.hp).toBe(hp2Before); // 死源结算不再对闪不足者补伤
  });

  it('R2a 非终局目标雷击铁索自杀后青龙追杀尸体:target 已死不得开青龙窗/耗杀/对尸体追杀', async () => {
    const idPlayers: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players: idPlayers, mode: 'identity-5' });
    let qinglongAsks = 0;
    const dodgeOnDead: string[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const msg = prompt.message ?? '';
        const types = (prompt.cardFilter?.types ?? []) as string[];
        if (JSON.stringify(prompt).includes('雷击')) {
          return { playerId: player.id, type: 'chooseTarget', targetIds: ['p3'] } as never;
        }
        if (prompt.type === 'respondCard' && msg.includes('偃月刀触发')) {
          qinglongAsks += 1;
          const k = game.getPlayer(player.id)!.hand.find((c) => c.name === '杀');
          return (k ? { playerId: player.id, type: 'respondCard', card: k } : { playerId: player.id, type: 'none' }) as never;
        }
        if (prompt.type === 'respondCard' && types.includes('dodge')) {
          if (game.getPlayer(player.id)!.isDead) dodgeOnDead.push(player.id);
          const d = game.getPlayer(player.id)!.hand.find((c) => c.name === '闪');
          return (d ? { playerId: player.id, type: 'respondCard', card: d } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);

    game.getPlayer('p1')!.identity = 'lord';
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';

    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    equip(game, 'p1', 'weapon', makeCard('ql1', '青龙偃月刀', 'equip', 'weapon', 'spade', 5));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('k2', '杀', 'basic')];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    p2.hp = 1;
    p2.isChained = true;
    p3.hp = 4;
    p3.isChained = true;
    (game.getState().cardPile as unknown as Card[]).push(makeCard('j_spade', '杀', 'basic', undefined, 'spade', 8));

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.isDead).toBe(true);
    expect(game.status).toBe('running');
    expect(qinglongAsks).toBe(0);
    expect(dodgeOnDead).toEqual([]);
    expect(p1.hand.some((c) => c.id === 'k2')).toBe(true);
  });

  it('R2b 非终局目标雷击铁索自杀后贯石斧强命尸体:target 已死不得开贯石斧窗/强弃两牌', async () => {
    const idPlayers: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '张角', heroId: 'zhangjiao', faction: 'qun' },
      { id: 'p3', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p4', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players: idPlayers, mode: 'identity-5' });
    let guanshiAsks = 0;
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        const msg = prompt.message ?? '';
        const types = (prompt.cardFilter?.types ?? []) as string[];
        if (JSON.stringify(prompt).includes('雷击')) {
          return { playerId: player.id, type: 'chooseTarget', targetIds: ['p3'] } as never;
        }
        if (msg.includes('贯石斧')) {
          guanshiAsks += 1;
          return { playerId: player.id, type: 'respondCard' } as never;
        }
        if (prompt.type === 'respondCard' && types.includes('dodge')) {
          const d = game.getPlayer(player.id)!.hand.find((c) => c.name === '闪');
          return (d ? { playerId: player.id, type: 'respondCard', card: d } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);

    game.getPlayer('p1')!.identity = 'lord';
    game.getPlayer('p2')!.identity = 'rebel';
    game.getPlayer('p3')!.identity = 'loyalist';
    game.getPlayer('p4')!.identity = 'rebel';
    game.getPlayer('p5')!.identity = 'spy';

    const p1 = game.getPlayer('p1')!;
    const p2 = game.getPlayer('p2')!;
    const p3 = game.getPlayer('p3')!;
    equip(game, 'p1', 'weapon', makeCard('gs', '贯石斧', 'equip', 'weapon', 'diamond', 5));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('a1', '桃', 'basic', undefined, 'heart', 3), makeCard('a2', '闪', 'basic', undefined, 'heart', 2)];
    p2.hand = [makeCard('d1', '闪', 'basic')];
    p2.hp = 1;
    p2.isChained = true;
    p3.hp = 4;
    p3.isChained = true;
    (game.getState().cardPile as unknown as Card[]).push(makeCard('j_spade', '杀', 'basic', undefined, 'spade', 8));

    await game.useCard('p1', 'k1', ['p2']);

    expect(p2.isDead).toBe(true);
    expect(game.status).toBe('running');
    expect(guanshiAsks).toBe(0);
    // 贯石斧未发动:p1 手牌三张原封(k1 已出,余 a1/a2)
    expect(p1.hand).toHaveLength(2);
  });

  it('L2 tryGuanshiAxeForce post-await 复检:强命窗期间目标死亡 — 不弃牌不强命,普通八卦恰 1 条含 armor', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '孙权', heroId: 'sunquan', faction: 'wu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    const effects: { dodged?: boolean; armor?: string }[] = [];
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if ((prompt.message ?? '').includes('贯石斧')) {
          // 模拟强命窗 await 期间目标死亡(异步插入链)
          game.getPlayer('p2')!.isDead = true;
          return { playerId: player.id, type: 'respondCard' } as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    game.getEventBus().on('cardEffect', (e) => effects.push(e.data as { dodged?: boolean; armor?: string }));
    const p1 = game.getPlayer('p1')!;
    equip(game, 'p1', 'weapon', makeCard('gs', '贯石斧', 'equip', 'weapon', 'diamond', 5));
    equip(game, 'p2', 'armor', makeCard('bg', '八卦阵', 'equip', 'armor', 'spade', 2));
    p1.hand = [makeCard('k1', '杀', 'basic'), makeCard('a1', '桃', 'basic', undefined, 'heart', 3), makeCard('a2', '闪', 'basic', undefined, 'heart', 2)];
    (game.getState().cardPile as unknown as Card[]).push(makeCard('jr', '桃', 'basic', undefined, 'heart', 3));

    await game.useCard('p1', 'k1', ['p2']);
    // 复检拦截:两牌未弃(强命未发动),原杀保持被闪叙事——单点 emit 恰 1 条且带 armor
    // (N-F058-2「普通八卦保留 armor 字段且仅发 1 次」语义同批钉)
    expect(p1.hand.filter((c) => c.id === 'a1' || c.id === 'a2')).toHaveLength(2);
    expect(effects).toHaveLength(1);
    expect(effects[0].dodged).toBe(true);
    expect(effects[0].armor).toBe('八卦阵');
  });

  it('R6 借刀 D3 记账面观测:持械者借刀出杀只记使用轴,不双记打出轴', async () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: '关羽', heroId: 'guanyu', faction: 'shu' },
      { id: 'p2', name: '吕蒙', heroId: 'lvmeng', faction: 'wu' },
      { id: 'p3', name: '曹仁', heroId: 'caoren', faction: 'wei' },
      { id: 'p4', name: '张飞', heroId: 'zhangfei', faction: 'shu' },
      { id: 'p5', name: '孙权', heroId: 'sunquan', faction: 'wu' },
    ];
    const game = new Game({ players, mode: 'identity-5' });
    game.setResponseProvider({
      askForResponse: async (prompt: import('@sanguosha/shared').GamePrompt, player: { id: string }) => {
        if ((prompt.message ?? '').includes('借刀杀人')) {
          const k = game.getPlayer(player.id)!.hand.find((c) => c.name === '杀');
          return (k ? { playerId: player.id, type: 'respondCard', card: k } : { playerId: player.id, type: 'none' }) as never;
        }
        return { playerId: player.id, type: 'none' } as never;
      },
    });
    game.start();
    clearAll(game);
    game.getPlayer('p1')!.hand = [makeCard('jd', '借刀杀人', 'trick', 'immediate', 'spade', 12)];
    game.getPlayer('p2')!.hand = [makeCard('k1', '杀', 'basic')];
    equip(game, 'p2', 'weapon', makeCard('zl', '诸葛连弩', 'equip', 'weapon', 'diamond', 1));

    await game.useCard('p1', 'jd', ['p2', 'p3']);
    expect(game.getExtraState('slashUsedThisTurn_p2')).toBe(1);
    expect((game.getExtraState('slashPlayedThisTurn_p2') as number) ?? 0).toBe(0);
  });
});
