// 丙·UI镜像:出牌自指门控与引擎 SELF_TARGET_FORBIDDEN 跨包单源(2026-08-31)。
// 旧态:client 对"点自己当目标"零门控,非法性全靠引擎 useCard 拒绝——误选后
// 点出牌被静默吞掉,操作者无提前反馈。镜像后目标轴在 UI 层与引擎同一名单,
// 无效交互不发生(canUseCard 权威校验保留为纵深防御)。
import { describe, it, expect } from 'vitest';
import { canTargetSelf } from './targeting';

describe('canTargetSelf 出牌自指门控(引擎名单单源镜像)', () => {
  it('名单牌(含新收编的兵粮寸断):自指拒绝', () => {
    for (const name of ['杀', '决斗', '过河拆桥', '顺手牵羊', '借刀杀人', '乐不思蜀', '兵粮寸断', '火攻']) {
      expect(canTargetSelf(name), `${name} 不应能选自己`).toBe(false);
    }
  });

  it('非名单牌放行:基本牌/AOE/装备', () => {
    for (const name of ['桃', '闪', '无中生有', '南蛮入侵', '万箭齐发', '五谷丰登', '诸葛连弩']) {
      expect(canTargetSelf(name), `${name} 应能选自己(或无目标轴)`).toBe(true);
    }
  });

  it('未选主卡:放行(选人无涉出牌自指轴)', () => {
    expect(canTargetSelf(undefined)).toBe(true);
  });

  it('蛇矛当杀转化:按名义牌"杀"约束(素材名不参判)', () => {
    expect(canTargetSelf('闪', '杀')).toBe(false);
    expect(canTargetSelf('桃', '杀')).toBe(false);
    expect(canTargetSelf('闪')).toBe(true); // 非转化路径闪不受杀约束
  });
});
