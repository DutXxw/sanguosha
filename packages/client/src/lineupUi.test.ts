import { describe, it, expect } from 'vitest';
import { toggleLineupPick, isLineupMode, formatHeroReplacedLog, buildOfflineStartBody, resolveToolbarHeroId } from './lineupUi';

/**
 * F007 批4:1v1 编队选将 UI 可测内核(纯逻辑)。
 * 客户端测试文化:交互逻辑收纯函数,组件纯展示(renderToString 断言,零 jsdom)。
 * toggleLineupPick / isLineupMode 供选将遮罩;formatHeroReplacedLog 供换将日志呈现。
 */

describe('F007 批4:编队选将 UI 纯逻辑', () => {
  it('toggleLineupPick:未选追加(保出场序),点击已选=移除重选,满 3 再选拒绝', () => {
    expect(toggleLineupPick([], 'a')).toEqual(['a']);
    expect(toggleLineupPick(['a'], 'b')).toEqual(['a', 'b']); // 追加保序=出场序
    expect(toggleLineupPick(['a', 'b'], 'a')).toEqual(['b']); // 移除
    expect(toggleLineupPick(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c']); // 满员拒绝,显式优于隐式挤掉
  });

  it('isLineupMode:仅 kof 走有序编队选(F008 批2);1v1 归位单武将,身份系与未知值回落单选老路径(兼容面)', () => {
    expect(isLineupMode('kof')).toBe(true); // RED:当前仅 '1v1'
    expect(isLineupMode('1v1')).toBe(false); // F008:1v1 归位单武将,无轮换
    expect(isLineupMode('identity-5')).toBe(false);
    expect(isLineupMode('identity-8')).toBe(false);
    expect(isLineupMode(undefined)).toBe(false); // 老 server 无 mode 字段,回落老路径
    expect(isLineupMode('ranked')).toBe(false); // 未知值守卫,显式回落不猜
  });

  it('formatHeroReplacedLog:武将名经 engine registry 单源解析(PlayerSeat 同源),未知名回退 id;批3:主语=前任武将名(非玩家id,事件自带字段防 poll 时序漂移)', () => {
    const line = formatHeroReplacedLog({
      playerId: 'player_1',
      prevHeroId: 'guanyu',
      newHeroId: 'zhangfei',
      remaining: 1,
    });
    expect(line).toContain('关羽'); // 主语=换将者(前任武将名)
    expect(line).toContain('张飞');
    expect(line).toContain('1'); // 替补余量

    const unknown = formatHeroReplacedLog({
      playerId: 'p0',
      prevHeroId: 'nope',
      newHeroId: 'nope2',
      remaining: 0,
    });
    expect(unknown).toContain('nope'); // 主语回退 id,不抛
    expect(unknown).toContain('nope2'); // 回退 id,不抛
  });
});

// 体验优化⑧:离线 KOF 编队开局载荷(server /api/offline/start 已透传 body.lineup
// → OfflineGameMode.humanLineup;heroId=首发将同源语义,offline.test.ts 显式受理用例)
describe('体验优化⑧:离线开局载荷 buildOfflineStartBody', () => {
  it('KOF 携带满编队:heroId=lineup[0](首发将)+lineup 载荷', () => {
    const body = buildOfflineStartBody({
      playerId: 'human_1',
      name: '玩家',
      mode: 'kof',
      selectedHero: 'liubei', // 单选下拉的残值,应被编队首位覆盖
      lineup: ['guanyu', 'zhangfei', 'zhaoyun'],
    });
    expect(body.heroId).toBe('guanyu'); // heroId 覆盖语义单源
    expect(body.lineup).toEqual(['guanyu', 'zhangfei', 'zhaoyun']);
  });

  it('KOF 未满 3:回落单选(不携带 lineup,server synthLineup 降级承接)', () => {
    const body = buildOfflineStartBody({
      playerId: 'h1', name: 'A', mode: 'kof', selectedHero: 'caocao', lineup: ['guanyu'],
    });
    expect(body.heroId).toBe('caocao');
    expect(body.lineup).toBeUndefined();
  });

  it('非 KOF 模式:恒走单选,不携带 lineup(1v1/身份系零变化)', () => {
    const body = buildOfflineStartBody({
      playerId: 'h1', name: 'A', mode: '1v1', selectedHero: 'liubei', lineup: ['a', 'b', 'c'],
    });
    expect(body.heroId).toBe('liubei');
    expect(body.lineup).toBeUndefined();
  });
});

// ③孙权 KOF 技能错位(2026-09-05):技能按钮武将源单解析——单源化到 game state
// 的我的当前武将(heroId 引擎 lineup[0] 权威值随 game:state 双通道下发)
describe('③技能按钮武将源 resolveToolbarHeroId', () => {
  it('KOF 编队主将:game state heroId 权威,单选残值(liubei)被覆盖→孙权显示制衡非仁德', () => {
    const heroId = resolveToolbarHeroId({
      players: [
        { id: 'human_1', heroId: 'sunquan' },
        { id: 'ai_1', heroId: 'caocao' },
      ],
      myPlayerId: 'human_1',
      selectedHero: 'liubei', // 选将界面单选残值(operator 实测错位根源)
    });
    expect(heroId).toBe('sunquan');
  });

  it('KOF 阵亡换将后:跟随 game state 刷新的新 heroId', () => {
    const heroId = resolveToolbarHeroId({
      players: [{ id: 'human_1', heroId: 'zhaoyun' }], // 换将后 game:state 全量同步
      myPlayerId: 'human_1',
      selectedHero: 'sunquan',
    });
    expect(heroId).toBe('zhaoyun');
  });

  it('未进局(玩家列表为空/我未入座):回落 selectedHero 保选将期预览', () => {
    expect(resolveToolbarHeroId({ players: [], myPlayerId: 'human_1', selectedHero: 'liubei' })).toBe('liubei');
    expect(resolveToolbarHeroId({ players: [{ id: 'ai_1', heroId: 'caocao' }], myPlayerId: null, selectedHero: 'guanyu' })).toBe('guanyu');
  });
});
