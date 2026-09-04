// 硬化⑤(BACKLOG 体验优化项⑤):/api/heroes 响应解析契约——两失败形态显式落错。
// 红因(旧码):非数组响应(如代理返回 JSON 错误对象)走 Array.isArray false 分支被
// 静默丢弃,连 console 痕迹都没有(reviewer `576adb1` review 补充观察);HTML 冒充
// JSON 的解析错误仅 console.warn。两形态都让 MenuScreen 兜底假「刘备」,把环境故障
// 伪装成「列表里只有刘备」(operator 2026-09-04 实测)。契约:非数组一律抛错→App 置
// heroesError 显式呈现;数组原样透传。
import { describe, it, expect } from 'vitest';
import { parseHeroesResponse } from './heroesFetch';
import type { HeroInfo } from './types';

const liubei: HeroInfo = {
  id: 'liubei',
  name: '刘备',
  faction: 'shu',
  maxHp: 4,
  skills: [{ id: 'rende', name: '仁德', description: '', type: 'active' }],
};

describe('parseHeroesResponse —— /api/heroes 两失败形态契约(硬化⑤)', () => {
  it('形态②无声面:JSON 错误对象(非数组)必须抛错,不得静默当作空列表', () => {
    expect(() => parseHeroesResponse({ error: 'proxy error' })).toThrow(/heroes payload/);
  });

  it('形态①解析面根基:HTML 冒充/空响应等异形载荷同样抛错', () => {
    expect(() => parseHeroesResponse(undefined)).toThrow(/heroes payload/);
    expect(() => parseHeroesResponse('<!DOCTYPE html>')).toThrow(/heroes payload/);
    expect(() => parseHeroesResponse(null)).toThrow(/heroes payload/);
  });

  it('形态③账实不符面:空数组同样抛错——server roster 护栏钉死 18 武将,[] 只能是异常载荷,不得让 UI 永远卡「加载中」伪装成未完成加载(reviewer `2ea3db9` review 观察落地)', () => {
    expect(() => parseHeroesResponse([])).toThrow(/heroes payload/);
  });

  it('成功面:合法非空数组原样透传,零改造(不回归)', () => {
    expect(parseHeroesResponse([liubei])).toEqual([liubei]);
  });
});
