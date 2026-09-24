// F039 批5c-3:颂威(曹丕,主公技)——「当其他魏势力角色的黑色判定牌生效后，其可以令你
// 摸一张牌」(operator 000475 一手贴文)
// 实现面:performJudge 显式驱动(zhu 技 triggerSkills 跳过 :1931,事件路由不可达,定案#8);
// 门禁=判定者存活+非曹丕本人+判定者势力魏(p.faction)+最终生效牌黑色(spade/club=
// matchesJudgeColor 口径,鬼道替换已在 settleSuccess 收敛);窗=optionalConfirm 问判定者
// (决策权=「其」;窗协议不含归属校验,client 按 promptQueue[0].type 通用渲染=零协议 diff);
// AI 判定者 default 早退不授予(F034)。主公技身份门 v1 不做(池现状,OQ5)。
// 判定牌确定性:makeCard 入 p2 手→discardCards 入弃堆→debugDealTop 压顶(F017,牌源含弃牌堆)。
// 红轮预期:AC-1 声明/AC-2 全链/AC-4 非魏/AC-5 拒绝/AC-6 本人判定/AC-7 红牌=真红;
// AC-3(红牌无窗)/AC-8(AI 保守)=负向钉(红相预期内)。
import { describe, it, expect } from 'vitest';
import { Game } from '../src/index.js';
import { getHeroById } from '../src/heroes/standardHeroes.js';
import type { Card, GamePrompt, Player, PlayerConfig } from '../src/core/types.js';

function makeCard(id: string, name: string, type: Card['type'], suit: Card['suit'], number = 1): Card {
  return { id, name, suit, number, type };
}

interface SongweiScript {
  grant?: boolean;
}

function makeProvider(script: SongweiScript) {
  const prompts: Array<{ playerId: string; type?: string; songweiConfirm: boolean; message?: string }> = [];
  const provider = {
    askForResponse: async (prompt: GamePrompt, player: Player) => {
      const isSongwei =
        prompt.type === 'optionalConfirm' &&
        (prompt.skillOptions ?? []).some((s) => s.skillId === 'songwei');
      prompts.push({ playerId: player.id, type: prompt.type, songweiConfirm: isSongwei, message: prompt.message });
      if (isSongwei) {
        return script.grant
          ? { playerId: player.id, type: 'none' as const, skillId: 'songwei' }
          : { playerId: player.id, type: 'none' as const };
      }
      return { playerId: player.id, type: 'none' as const };
    },
  };
  return { prompts, provider };
}

async function makeGame(script: SongweiScript, opts: { noProvider?: boolean } = {}) {
  const players: PlayerConfig[] = [
    { id: 'p0', name: '曹丕', heroId: 'caopi', faction: 'wei' },
    { id: 'p1', name: '曹操方', heroId: 'caocao', faction: 'wei' },
    { id: 'p2', name: '孙权方', heroId: 'sunquan', faction: 'wu' },
  ];
  const game = new Game({ players, mode: 'identity-5' });
  let prompts: Array<{ playerId: string; type?: string; songweiConfirm: boolean; message?: string }> = [];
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

/** 判定牌确定性供给:known 卡入 p2 手→弃堆→debugDealTop 压顶→performJudge 摸到 */
function supplyJudgeCard(game: Game, card: Card): void {
  const p2 = game.getPlayer('p2')!;
  p2.hand = [card];
  game.discardCards('p2', [card.id]);
  game.debugDealTop([card.id]);
}

async function judgeFor(game: Game, ownerId: string): Promise<{ judgeCardId: string | null }> {
  const result = await game.performJudge({ ownerId, source: 'test' });
  return { judgeCardId: result.judgeCard?.id ?? null };
}

describe('F039 批5c AC-1:颂威声明形态(主公技)', () => {
  it('songwei:type zhu+isLord+零 trigger(performJudge 显式驱动)+零 interaction', () => {
    const hero = getHeroById('caopi');
    expect(hero!.isLord).toBe(true);
    const songwei = hero!.skills.find((s) => s.id === 'songwei');
    expect(songwei!.type).toBe('zhu');
    expect(songwei!.trigger).toBeUndefined(); // zhu 技 triggerSkills 跳过,显式驱动(定案#8)
    expect(songwei!.interaction).toBeUndefined();
  });
});

describe('F039 批5c AC-2:颂威全链(魏角色黑判定→授予→曹丕摸一)', () => {
  it('魏势力 p1 黑桃判定生效→问判定者→确认→曹丕摸 1', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jb1', '杀', 'basic', 'spade', 7));
    const r = await judgeFor(game, 'p1');
    expect(r.judgeCardId).toBe('jb1'); // 判定牌确定性供给成立
    expect(prompts.some((p) => p.songweiConfirm && p.playerId === 'p1')).toBe(true); // 问判定者
    expect(game.getPlayer('p0')!.hand.length).toBe(1); // 曹丕摸一
  });
});

describe('F039 批5c AC-3:红牌判定不触发(负向钉)', () => {
  it('红桃判定→零窗', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jr1', '闪', 'basic', 'heart', 3));
    await judgeFor(game, 'p1');
    expect(prompts.some((p) => p.songweiConfirm)).toBe(false);
    expect(game.getPlayer('p0')!.hand).toHaveLength(0);
  });
});

describe('F039 批5c AC-4:非魏势力判定者不触发', () => {
  it('吴势力 p2 黑桃判定→零窗(势力门)', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jb2', '杀', 'basic', 'spade', 7));
    await judgeFor(game, 'p2');
    expect(prompts.some((p) => p.songweiConfirm)).toBe(false);
    expect(game.getPlayer('p0')!.hand).toHaveLength(0);
  });
});

describe('F039 批5c AC-5:判定者拒绝=不授予', () => {
  it('窗有问但拒绝→曹丕不摸牌', async () => {
    const { game, prompts } = await makeGame({ grant: false });
    supplyJudgeCard(game, makeCard('jb3', '杀', 'basic', 'spade', 7));
    await judgeFor(game, 'p1');
    expect(prompts.some((p) => p.songweiConfirm && p.playerId === 'p1')).toBe(true);
    expect(game.getPlayer('p0')!.hand).toHaveLength(0);
  });
});

describe('F039 批5c AC-6:曹丕本人判定不触发(「其他」门)', async () => {
  it('曹丕自己黑桃判定→零窗', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jb4', '杀', 'basic', 'spade', 7));
    await judgeFor(game, 'p0');
    expect(prompts.some((p) => p.songweiConfirm)).toBe(false);
    expect(game.getPlayer('p0')!.hand).toHaveLength(0);
  });
});

describe('F039 批5c AC-7:梅花=黑色口径(matchesJudgeColor 同源)', () => {
  it('草花判定→窗开可授予', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jc1', '杀', 'basic', 'club', 4));
    await judgeFor(game, 'p1');
    expect(prompts.some((p) => p.songweiConfirm && p.playerId === 'p1')).toBe(true);
    expect(game.getPlayer('p0')!.hand.length).toBe(1);
  });
});

describe('F039 批5c AC-8:AI 保守(F034 optionalConfirm default 早退)', () => {
  it('缺省 provider→判定者不授予', async () => {
    const { game } = await makeGame({}, { noProvider: true });
    supplyJudgeCard(game, makeCard('jb5', '杀', 'basic', 'spade', 7));
    await judgeFor(game, 'p1');
    expect(game.getPlayer('p0')!.hand).toHaveLength(0);
  });
});

// F039 攒批(终审注记#1):窗文案授予方化——决策权在判定者,技属于曹丕,文案应为
// 「判定者 是否令 曹丕 发动【颂威】」而非主语错位的「判定者 是否发动【颂威】」
// (判定者不是发动方,是授予方)。
describe('F039 攒批 AC-9:颂威窗文案授予方化(判定者≠技主)', () => {
  it('窗文案含「是否令」+技主名(曹丕),非「是否发动」主语错位形态', async () => {
    const { game, prompts } = await makeGame({ grant: true });
    supplyJudgeCard(game, makeCard('jb9', '杀', 'basic', 'spade', 7));
    await judgeFor(game, 'p1');
    const msg = prompts.find((p) => p.songweiConfirm)?.message ?? '';
    expect(msg).toContain('是否令'); // RED:当前=「是否发动」(主语错位)
    expect(msg).toContain('曹丕'); // 技主名在窗文案中(授予方显形)
  });
});
