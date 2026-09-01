// 甲·离间:client 技能目标轴——有序多选的纯函数规格与选区推演(2026-09-01)。
// 技能目标规格是 UX 提示层,合法性权威校验在引擎(lijian handler 五轴)。
import { describe, it, expect } from 'vitest';
import { getSkillTargetSpec, applySkillTargetPick } from './skillTargeting';

describe('getSkillTargetSpec 技能目标规格', () => {
  it('离间:双目标有序,限男性,需 1 张 cost', () => {
    const spec = getSkillTargetSpec('lijian');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(2);
    expect(spec!.ordered).toBe(true);
    expect(spec!.gender).toBe('male');
    expect(spec!.needCostCards).toBe(1);
  });

  it('无目标规格技能(制衡)与未选技能:undefined', () => {
    expect(getSkillTargetSpec('zhiheng')).toBeUndefined();
    expect(getSkillTargetSpec(undefined)).toBeUndefined();
    expect(getSkillTargetSpec('ghost_skill')).toBeUndefined();
  });
});

describe('applySkillTargetPick 有序选区推演', () => {
  it('空选区点选:按点击序追加', () => {
    expect(applySkillTargetPick([], 'p2', 2)).toEqual(['p2']);
    expect(applySkillTargetPick(['p2'], 'p3', 2)).toEqual(['p2', 'p3']);
  });

  it('点已选目标:移除(toggle-off),其余保序', () => {
    expect(applySkillTargetPick(['p2', 'p3'], 'p2', 2)).toEqual(['p3']);
    expect(applySkillTargetPick(['p2', 'p3'], 'p3', 2)).toEqual(['p2']);
  });

  it('满员再点新目标:挤掉最早一个(点击序=角色序约定)', () => {
    expect(applySkillTargetPick(['p2', 'p3'], 'p5', 2)).toEqual(['p3', 'p5']);
  });

  it('单目标规格:同型推演', () => {
    expect(applySkillTargetPick(['p2'], 'p3', 1)).toEqual(['p3']);
  });
});
