// 甲·离间:client 技能目标轴(2026-09-01)。
// 旧态:技能下拉只有"选 cost 牌"轴,目标轴缺席——带目标技能(离间)无法完成发动。
// 本模块是 UX 提示层(规格小映射,沿用方天/借刀 client 侧元数据先例);
// 目标合法性权威校验在引擎 lijian handler(持有权/回合/限一次/男性/空城/cost 六轴)。

export interface SkillTargetSpec {
  /** 技能显示名(日志/提示用) */
  name: string;
  /** 需要点选的目标数 */
  count: number;
  /** 是否有序:true=点击序即协议序(如离间 [出杀者,被杀者]) */
  ordered: boolean;
  /** 目标性别过滤(引擎同样权威校验,此处仅前置引导) */
  gender?: 'male' | 'female';
  /** 需要先点选的 cost 手牌数(0=无 cost 选牌) */
  needCostCards?: number;
  /** 操作提示文案 */
  hint: string;
}

const SKILL_TARGET_SPECS: Record<string, SkillTargetSpec> = {
  lijian: {
    name: '离间',
    count: 2,
    ordered: true,
    gender: 'male',
    needCostCards: 1,
    hint: '先点出杀者,再点被杀者(两名男性角色),并点一张手牌作弃置',
  },
};

export function getSkillTargetSpec(skillId: string | undefined): SkillTargetSpec | undefined {
  if (!skillId) return undefined;
  return SKILL_TARGET_SPECS[skillId];
}

/**
 * 有序选区推演(纯函数):点已选=移除(保序);满员点新=挤掉最早一个。
 * 返回新数组(不改变原数组)。
 */
export function applySkillTargetPick(current: string[], clicked: string, max: number): string[] {
  if (current.includes(clicked)) {
    return current.filter((id) => id !== clicked);
  }
  const next = [...current, clicked];
  while (next.length > max) {
    next.shift();
  }
  return next;
}
