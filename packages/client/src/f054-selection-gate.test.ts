// F054 修单-4(回审 000166,AC-10):chooseTarget 确认门成员校验单源谓词。
// 旧码形态(reviewer PR-C2 实证):确认门只看计数(isChooseTargetCountSatisfied),
// 候选集外成员(残留选区/越界点选)放行提交——引擎 AC-8 fail-closed 静默判放弃,
// client 日志却写「🎯 技能目标已确认」=玩家误以为限定技已发动。
// 本谓词(isChooseTargetSelectionValid)=App handleSkillTargetConfirm 的单一真相源
// (计数+成员同源);点选面镜像门在 App handlePlayerSelect(丙·UI镜像同款先例,
// App 内联回调无单测钉面,真人离线目验兜底[收官目验清单项])。
import { describe, it, expect } from 'vitest';
import { isChooseTargetSelectionValid } from './skillTargeting';

const fenweiPrompt = {
  type: 'chooseTarget',
  minTargets: 1,
  maxTargets: 4,
  candidateTargetIds: ['p1', 'p2', 'p3', 'p4'],
};

describe('F054 修单-4:isChooseTargetSelectionValid 确认门成员校验单源', () => {
  it('红:选集含候选集外成员(锦囊使用者 p0/幽灵 id)→拒绝', () => {
    expect(isChooseTargetSelectionValid(['p0'], fenweiPrompt)).toBe(false);
    expect(isChooseTargetSelectionValid(['p2', 'ghost'], fenweiPrompt)).toBe(false);
    expect(isChooseTargetSelectionValid(['p3', 'p0'], fenweiPrompt)).toBe(false);
  });

  it('候选集内选集 1..n 全放行(选满=整卡无效 OQ2 合法)', () => {
    expect(isChooseTargetSelectionValid(['p2'], fenweiPrompt)).toBe(true);
    expect(isChooseTargetSelectionValid(['p1', 'p3'], fenweiPrompt)).toBe(true);
    expect(isChooseTargetSelectionValid(['p1', 'p2', 'p3', 'p4'], fenweiPrompt)).toBe(true);
  });

  it('计数轴委托区间化单源:空选/超 max 拒绝', () => {
    expect(isChooseTargetSelectionValid([], fenweiPrompt)).toBe(false);
    expect(
      isChooseTargetSelectionValid(['p1', 'p2', 'p3', 'p4'], { ...fenweiPrompt, maxTargets: 3 }),
    ).toBe(false);
  });

  it('存量窗零迁移:candidateTargetIds 缺省不收窄(雷击/涯角族);非 chooseTarget 恒 false', () => {
    expect(
      isChooseTargetSelectionValid(['p9'], { type: 'chooseTarget', minTargets: 1, maxTargets: 1 }),
    ).toBe(true);
    expect(
      isChooseTargetSelectionValid(['p2'], { type: 'respondCard', minTargets: 1, maxTargets: 1 }),
    ).toBe(false);
  });
});
