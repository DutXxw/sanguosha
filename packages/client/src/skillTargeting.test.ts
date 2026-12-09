// 甲·离间/乙·缔盟:client 技能目标轴——有序多选的纯函数规格与选区推演。
// 技能目标规格是 UX 提示层,合法性权威校验在引擎(lijian/dimeng handler 五轴)。
import { describe, it, expect } from 'vitest';
import {
  getSkillTargetSpec,
  applySkillTargetPick,
  resolveSkillCostCount,
  isPlayerEligibleForTargetSpec,
  isPanelSkillVisible,
  activeTransformOptionOf,
  playPhaseTransformHints,
  chooseTargetPromptEligibleIds,
  hasCostCardAxis,
  shuangxiongTransformOption,
  huangtianGiverEligible,
  isCostCardAllowed,
  isCostCardSuitAllowed,
  isChooseTargetWindowMountable,
  isChooseTargetCountSatisfied,
  HUANGTIAN_TOOLBAR_SKILL,
  type SkillTargetSpec,
} from './skillTargeting';

describe('getSkillTargetSpec 技能目标规格', () => {
  it('离间:双目标有序,限男性,需 1 张 cost', () => {
    const spec = getSkillTargetSpec('lijian');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(2);
    expect(spec!.ordered).toBe(true);
    expect(spec!.gender).toBe('male');
    expect(spec!.needCostCards).toBe(1);
  });

  it('缔盟(乙·缔盟):双目标无序,动态成本=手牌差', () => {
    const spec = getSkillTargetSpec('dimeng');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(2);
    expect(spec!.ordered).toBe(false);
    expect(spec!.gender).toBeUndefined(); // 官方无性别轴
    expect(spec!.dynamicCost).toBe('handCountDiff');
  });

  it('青囊(华佗①):单目标,injured 镜像+allowSelf 自救', () => {
    const spec = getSkillTargetSpec('qingnang');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(1);
    expect(spec!.ordered).toBe(false);
    expect(spec!.injured).toBe(true); // 满血目标不可选(引擎同轴权威)
    expect(spec!.allowSelf).toBe(true); // 官方「一名已受伤角色」含自己
  });

  it('仁德(F018):单目标,任意数量选牌下限 1,cost 限手牌', () => {
    const spec = getSkillTargetSpec('rende');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(1);
    expect(spec!.ordered).toBe(false);
    expect(spec!.minCostCards).toBe(1); // 「任意数量」轴:至少 1 张,上限=手牌数
    expect(spec!.needCostCards).toBeUndefined(); // 不走精确门(区别于离间)
    expect(spec!.costZones).toEqual(['hand']); // 官方「手牌」——装备点选前置镜像拒
  });

  it('结姻(F021):单目标,受伤男性,恰 2 张 cost 手牌(引擎 discardCards min2 权威同源)', () => {
    const spec = getSkillTargetSpec('jieyin');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(1);
    expect(spec!.ordered).toBe(false);
    expect(spec!.gender).toBe('male'); // 官方「一名已受伤的男性角色」
    expect(spec!.injured).toBe(true); // 满血目标不可选(引擎 injured 轴同源)
    expect(spec!.allowSelf).toBeUndefined(); // 不含自己(官方「男性角色」非自救)
    expect(spec!.needCostCards).toBe(2);
    expect(spec!.costZones).toEqual(['hand']);
  });

  it('连环(F026):0-2 目标区间轴(0=重铸/1-2=转化),allowSelf 自挂,恰 1 张梅花 cost', () => {
    const spec = getSkillTargetSpec('lianhuan');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(2); // 上限 2(官方铁索 1-2 目标)
    expect(spec!.minCount).toBe(0); // 下限 0:解锁"不点目标=重铸"路径
    expect(spec!.ordered).toBe(false);
    expect(spec!.allowSelf).toBe(true); // 铁索不在 SELF_TARGET_FORBIDDEN(可自挂)
    expect(spec!.needCostCards).toBe(1);
    expect(spec!.costZones).toEqual(['hand']); // 官方「梅花**手牌**」限手牌
  });

  it('无目标规格技能(制衡/苦肉)与未选技能:undefined', () => {
    expect(getSkillTargetSpec('zhiheng')).toBeUndefined();
    expect(getSkillTargetSpec('kuru')).toBeUndefined(); // F021 苦肉:无目标轴,走通用弃牌面
    expect(getSkillTargetSpec(undefined)).toBeUndefined();
    expect(getSkillTargetSpec('ghost_skill')).toBeUndefined();
  });
});

describe('resolveSkillCostCount cost 牌数求值(乙·缔盟动态轴)', () => {
  it('缔盟:cost=两名已点目标手牌数的差', () => {
    const dimeng = getSkillTargetSpec('dimeng')!;
    expect(resolveSkillCostCount(dimeng, [3, 1])).toBe(2);
    expect(resolveSkillCostCount(dimeng, [1, 3])).toBe(2); // 与点击序无关
    expect(resolveSkillCostCount(dimeng, [0, 4])).toBe(4);
  });

  it('缔盟:手牌数相同 X=0(免弃牌可发动);未点满目标回落 0(目标门控先行)', () => {
    const dimeng = getSkillTargetSpec('dimeng')!;
    expect(resolveSkillCostCount(dimeng, [2, 2])).toBe(0);
    expect(resolveSkillCostCount(dimeng, [])).toBe(0);
    expect(resolveSkillCostCount(dimeng, [3])).toBe(0);
  });

  it('静态规格(离间):回落 needCostCards,与目标手牌无关', () => {
    const lijian = getSkillTargetSpec('lijian')!;
    expect(resolveSkillCostCount(lijian, [])).toBe(1);
    expect(resolveSkillCostCount(lijian, [5, 7])).toBe(1);
  });

  it('仁德(F018):resolveSkillCostCount 恒 0——任意数量轴不进精确门,门禁走 minCostCards 分支', () => {
    const rende = getSkillTargetSpec('rende')!;
    expect(resolveSkillCostCount(rende, [])).toBe(0);
    expect(resolveSkillCostCount(rende, [2, 5])).toBe(0);
  });

  it('驱虎(F027):恰 1 目标+hpHigherThanSelf 轴+零 cost 选牌(拼点牌在引擎串行窗选出)', () => {
    const quihu = getSkillTargetSpec('quihu')!;
    expect(quihu.count).toBe(1);
    expect(quihu.hpHigherThanSelf).toBe(true);
    expect(quihu.needCostCards).toBe(0);
    expect(resolveSkillCostCount(quihu, [])).toBe(0);
    // 拼点窗协议:F027 拼点选牌不复用本 spec——respondCard 窗 title='拼点' 独立呈现
    expect(quihu.ordered).toBe(false);
  });
});

describe('isPlayerEligibleForTargetSpec 目标 eligible 集推导(F032 批1)', () => {
  // 纯函数镜像 handlePlayerSelect 点击四轴(self 门/gender/injured/hpHigherThanSelf)
  // + isDead 门(死亡座位高亮可选属误导;引擎权威校验兜底,此处仅前置引导)。
  const bare: SkillTargetSpec = { name: 'X', count: 1, ordered: false, hint: '' };
  const self = { id: 'p1', hp: 3, maxHp: 4 };

  it('离间 gender 轴:male spec 排除女性目标(主检测器——002428 离间高亮男性)', () => {
    const spec: SkillTargetSpec = { ...bare, gender: 'male' };
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', gender: 'male', hp: 3, maxHp: 4 }, self)).toBe(true);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', gender: 'female', hp: 3, maxHp: 4 }, self)).toBe(false);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 3, maxHp: 4 }, self)).toBe(false); // 缺性别=不合格(与点击镜像 undefined!=='male' 同判)
  });

  it('青囊 injured 轴:满血排除,受伤放行;allowSelf 时自己可入选', () => {
    const spec: SkillTargetSpec = { ...bare, injured: true, allowSelf: true };
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 3, maxHp: 4 }, self)).toBe(true);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 4, maxHp: 4 }, self)).toBe(false);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p1', hp: 2, maxHp: 4 }, self)).toBe(true); // 自救
  });

  it('驱虎 hpHigherThanSelf 轴:体力≤自己排除;self 缺失时轴不激活(点击镜像同构)', () => {
    const spec: SkillTargetSpec = { ...bare, hpHigherThanSelf: true };
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 4, maxHp: 4 }, self)).toBe(true);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 3, maxHp: 4 }, self)).toBe(false);
    expect(isPlayerEligibleForTargetSpec(spec, { id: 'p2', hp: 1, maxHp: 4 }, undefined)).toBe(true);
  });

  it('无轴规格:存活他人恒合格;自指门缺省排除自己(离间/缔盟语义)', () => {
    expect(isPlayerEligibleForTargetSpec(bare, { id: 'p2', hp: 3, maxHp: 4 }, self)).toBe(true);
    expect(isPlayerEligibleForTargetSpec(bare, { id: 'p1', hp: 3, maxHp: 4 }, self)).toBe(false);
    const allowSelf: SkillTargetSpec = { ...bare, allowSelf: true };
    expect(isPlayerEligibleForTargetSpec(allowSelf, { id: 'p1', hp: 3, maxHp: 4 }, self)).toBe(true);
  });

  it('isDead 门:死亡座位恒不合格(高亮误导防御,严格于点击镜像——引擎权威同判)', () => {
    expect(isPlayerEligibleForTargetSpec(bare, { id: 'p2', hp: 0, maxHp: 4, isDead: true }, self)).toBe(false);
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

// F032 批2a(operator 000092):playAs-only 转化技面板隐藏——引擎声明通道 fail-close
// 后面板按钮=死按钮;响应窗转化走 asName 通道不经面板。旧 server 未下发 playAsOnly
// (undefined)防御性按可见,引擎权威兜底。
describe('isPanelSkillVisible(F032 批2a 技能面板可见性)', () => {
  it('红:playAsOnly=true 的转化技(龙胆/武圣/急救/奇袭)不可见——旧码 active 全可见', () => {
    expect(isPanelSkillVisible({ type: 'active', playAsOnly: true })).toBe(false);
  });

  it('钉:普通主动技(离间/仁德)与限定技可见', () => {
    expect(isPanelSkillVisible({ type: 'active' })).toBe(true);
    expect(isPanelSkillVisible({ type: 'limited' })).toBe(true);
  });

  it('钉:passive/locked 不可见;playAsOnly 缺省(旧 server)按 type 判(防御缺省)', () => {
    expect(isPanelSkillVisible({ type: 'passive' })).toBe(false);
    expect(isPanelSkillVisible({ type: 'locked' })).toBe(false);
    expect(isPanelSkillVisible({ type: 'active', playAsOnly: undefined })).toBe(true);
  });
});

// F032 批3(spec docs/features/F032-batch3-active-transform.md):出牌阶段转化
// affordance 判定(纯函数单源)——选中牌按 HeroInfo.skills[].transformAxes 逐轴
// 推导「当X使用」按钮。批2a 教训延伸:affordance 必须带逆名轴/颜色轴(否则选中桃
// 也显示「当杀」=误导,引擎拒);outOfTurn 轴由 client 回合语境过滤。transformAxes
// 缺省(旧 server)恒 undefined——引擎授权唯一权威,伪造提交零副作用。
describe('activeTransformOptionOf(F032 批3 出牌阶段转化 affordance)', () => {
  const longdanSkills = [
    {
      transformAxes: [
        { asName: '杀', materialNames: ['闪'] },
        { asName: '闪', materialNames: ['杀'] },
      ],
    },
  ];

  it('红:赵云选中闪 → 龙胆当杀轴命中(出「当杀使用」按钮)——旧码函数不存在', () => {
    expect(activeTransformOptionOf({ name: '闪', suit: 'diamond' }, longdanSkills, true)).toEqual({
      asName: '杀',
      materialNames: ['闪'],
    });
  });

  it('钉(负面):逆名轴——选中桃不显示「当杀」(批2a 同源:素材名轴缺不可超发)', () => {
    expect(activeTransformOptionOf({ name: '桃', suit: 'heart' }, longdanSkills, true)).toBeUndefined();
  });

  it('钉(负面):颜色轴——武圣黑牌不显示「当杀」,红牌命中', () => {
    const wushengSkills = [{ transformAxes: [{ asName: '杀', color: 'red' }] }];
    expect(activeTransformOptionOf({ name: '闪', suit: 'club' }, wushengSkills, true)).toBeUndefined();
    expect(activeTransformOptionOf({ name: '闪', suit: 'heart' }, wushengSkills, true)).toEqual({
      asName: '杀',
      color: 'red',
    });
  });

  it('钉:奇袭黑牌 → 「当过河拆桥」轴(trick 目标 affordance 同构)', () => {
    const qixiSkills = [{ transformAxes: [{ asName: '过河拆桥', color: 'black' }] }];
    expect(activeTransformOptionOf({ name: '杀', suit: 'spade' }, qixiSkills, true)).toEqual({
      asName: '过河拆桥',
      color: 'black',
    });
  });

  it('钉:outOfTurn 轴——自家回合急救不显示「当桃」,回合外显示', () => {
    const jijiuSkills = [{ transformAxes: [{ asName: '桃', color: 'red', outOfTurn: true }] }];
    const redCard = { name: '闪', suit: 'diamond' };
    expect(activeTransformOptionOf(redCard, jijiuSkills, true)).toBeUndefined();
    expect(activeTransformOptionOf(redCard, jijiuSkills, false)).toEqual({
      asName: '桃',
      color: 'red',
      outOfTurn: true,
    });
  });

  it('钉(防御缺省):transformAxes 缺省(旧 server)恒 undefined——真名牌走原路', () => {
    expect(activeTransformOptionOf({ name: '闪', suit: 'diamond' }, [{}], true)).toBeUndefined();
    expect(activeTransformOptionOf({ name: '闪', suit: 'diamond' }, [], true)).toBeUndefined();
  });
});

// F032 批5(operator 002428 ①「回合内对应语境高亮可当杀/闪打出的手牌」):
// 出牌阶段转化语境高亮聚合(纯函数单源)——逐张手牌跑 activeTransformOptionOf
// (批3 同一判定,零新协议:transformAxes 批3 已下发),命中牌 cardId→asName。
// 门=isMyPlayPhase(回合外一律空集);批2a 教训延伸:聚合与单判同源,不另起
// client 猜面。响应窗语境不经此函数(server transformOptions 通道,批2/批4)。
describe('playPhaseTransformHints(F032 批5 出牌阶段转化语境高亮)', () => {
  const longdanSkills = [
    {
      transformAxes: [
        { asName: '杀', materialNames: ['闪'] },
        { asName: '闪', materialNames: ['杀'] },
      ],
    },
  ];
  const hand = [
    { id: 'd1', name: '闪', suit: 'diamond' },
    { id: 's1', name: '杀', suit: 'spade' },
    { id: 'p1', name: '桃', suit: 'heart' },
  ];

  // F055 复审 R1 翻转(规则变更随批更新):旧钉断言杀挂「当闪」hint——该面正是
  // R1 杀掉的 affordance 死路(闪恒不可主动使用,引擎 canUseCard 无 playCard 分支,
  // 亮了=可点选提交→恒拒)。修后:闪「当杀」hint 保留(主动面合法),杀零批注
  // (RESPONSE_ONLY_AS_NAMES gate,activeTransformOptionOf 单点过滤)。
  it('红:我的出牌阶段——闪挂「当杀」hint,杀零批注(R1 恒不可主动使用轴 gate),桃零批注', () => {
    expect(playPhaseTransformHints(hand, longdanSkills, true)).toEqual({
      d1: '杀',
    });
  });

  it('钉:非我的出牌阶段(isOwnTurn=false)——恒空集(回合外零批注)', () => {
    expect(playPhaseTransformHints(hand, longdanSkills, false)).toEqual({});
  });

  it('钉:outOfTurn 技(急救)在我的出牌阶段不入聚合——回合外响应窗通道独占', () => {
    const jijiuSkills = [{ transformAxes: [{ asName: '桃', color: 'red', outOfTurn: true }] }];
    expect(playPhaseTransformHints(hand, jijiuSkills, true)).toEqual({});
  });

  it('钉(防御缺省):无技能/transformAxes 缺省(旧 server)——空集零污染', () => {
    expect(playPhaseTransformHints(hand, [], true)).toEqual({});
    expect(playPhaseTransformHints(hand, [{}], true)).toEqual({});
  });
});

// ─────────────── F034:chooseTarget 询问窗 eligible 集(纯函数单源) ───────────────
// operator 实测「节命没法选择目标」client 轴:窗可点集原硬编码「存活非自己」
// (App 内联),节命官方「一名角色」含自己——抽纯函数单源+allowSelfTarget 轴扩。
// 合法性权威在引擎(放弃/死人 id 零副作用),高亮仅引导(点必中哲学,F032 批1)。

describe('chooseTargetPromptEligibleIds chooseTarget 询问窗可点集', () => {
  const players = [
    { id: 'me', isDead: false },
    { id: 'p2', isDead: false },
    { id: 'p3', isDead: true },
  ];

  it('缺省(雷击 askTarget 族):存活非自己——现行为回归钉', () => {
    const ids = chooseTargetPromptEligibleIds({}, players, 'me');
    expect(ids).toEqual(['p2']);
  });

  it('allowSelfTarget: true(节命窗):含自己,死亡仍排除', () => {
    const ids = chooseTargetPromptEligibleIds({ allowSelfTarget: true }, players, 'me');
    expect(ids).toEqual(['me', 'p2']);
  });

  it('allowSelfTarget 字段缺省(涯角修单反面钉,F051 P1):排除自己——引擎「含自己」窗必须显式下发', () => {
    // F051 P1 谱系:涯角 OQ1 定案「含自己」,引擎放行但窗面漏字段 → 本函数
    // `=== true` 判式排除自己=人类 UI 点不了自己(引擎桩 provider 钉的盲区)。
    // 修单后引擎 askForYajiaoTarget 显式下发 true;本钉守缺省语义不漂移。
    const ids = chooseTargetPromptEligibleIds({ allowSelfTarget: undefined }, players, 'me');
    expect(ids).toEqual(['p2']);
  });

  it('钉:全灭/空桌 → 空集', () => {
    expect(chooseTargetPromptEligibleIds({ allowSelfTarget: true }, [{ id: 'me', isDead: true }], 'me')).toEqual([]);
    expect(chooseTargetPromptEligibleIds({}, [], 'me')).toEqual([]);
  });
});

// ─────────────── F035:hasCostCardAxis 技能 cost 选牌轴判定(纯函数单源) ───────────────
// operator 实测「驱虎一直报『两名目标手牌数相同,无需弃牌,可直接发动』」:
// ①handleCardClick 技能待发动时点手牌无条件进 cost 多选,不看 spec 是否声明 cost 轴
// ②handleUseSkill 缔盟式动态校验作为所有非 minCostCards spec 的兜底,对
//   needCostCards=0(显式无轴,quihu)也执行 → 误选 cost 牌后恒报缔盟语境文案
//   且 return 永堵发动。needCostCards: 0 在 SkillTargetSpec 注释里本就是
//   「0=无 cost 选牌」,本函数让两处消费点真正读它——语义已声明,缺口在消费。

describe('hasCostCardAxis 技能 cost 选牌轴(F035 驱虎误报根因钉)', () => {
  it('quihu(needCostCards=0):false——零选牌轴显式声明,点手牌不得进 cost 多选', () => {
    expect(hasCostCardAxis(getSkillTargetSpec('quihu'))).toBe(false);
  });

  it('qingnang(cost 字段缺省):true——可选弃牌通道不退化(引擎青囊 handler 权威)', () => {
    expect(hasCostCardAxis(getSkillTargetSpec('qingnang'))).toBe(true);
  });

  it('静态/动态 cost 轴 spec 全 true(离间/缔盟/仁德/结姻/连环)——既有行为回归钉', () => {
    expect(hasCostCardAxis(getSkillTargetSpec('lijian'))).toBe(true);
    expect(hasCostCardAxis(getSkillTargetSpec('dimeng'))).toBe(true);
    expect(hasCostCardAxis(getSkillTargetSpec('rende'))).toBe(true);
    expect(hasCostCardAxis(getSkillTargetSpec('jieyin'))).toBe(true);
    expect(hasCostCardAxis(getSkillTargetSpec('lianhuan'))).toBe(true);
  });

  it('无 spec(制衡族):true——既有 cost 多选通道保持(引擎权威校验兜底)', () => {
    expect(hasCostCardAxis(undefined)).toBe(true);
  });
});

// ─────────────── F036 批4b 修单 OQ②:双雄动态轴入口(纯函数单源) ───────────────
// 复审裁定(d7bad41 回执 OQ②):「走既有出牌通道」假设证伪——既有「当X使用」
// 链由 transformAxes 静态投影驱动,双雄 effect:[] 无 playAs → 轴恒空 → 人类玩家
// 完全无法发动双雄核心收益。修单=补动态入口:引擎 skillTriggered 带 judgeColor
// 下行 → client 记授权态 → 本纯函数给异色手牌推导「当决斗」轴(与静态轴同构
// TransformAxisView,GameToolbar 通用壳零新 UI)。授权合法性引擎权威单点
// (authorizeTransform 动态分支,批4b 已落),客户端推导仅 affordance。

describe('shuangxiongTransformOption 双雄动态轴(F036 批4b 修单 OQ② 入口可达钉)', () => {
  const auth = { playerId: 'p1', color: 'red' as string };

  it('授权+异色手牌(黑)+我出牌阶段 → 决斗轴(核心入口可达)', () => {
    const axis = shuangxiongTransformOption({ suit: 'spade' }, auth, 'p1', true);
    expect(axis).toBeDefined();
    expect(axis!.asName).toBe('决斗');
  });

  it('授权+同色手牌(红) → undefined(官方「颜色不同」轴)', () => {
    expect(shuangxiongTransformOption({ suit: 'heart' }, auth, 'p1', true)).toBeUndefined();
  });

  it('非我出牌阶段 → undefined(回合外恒空,与静态轴 isOwnTurn 门同构)', () => {
    expect(shuangxiongTransformOption({ suit: 'spade' }, auth, 'p1', false)).toBeUndefined();
  });

  it('授权他人 → undefined(affordance 只给我的授权)', () => {
    expect(shuangxiongTransformOption({ suit: 'spade' }, auth, 'p2', true)).toBeUndefined();
  });

  it('无授权(null/undefined) → undefined(放弃/超时/边界清零后零 affordance)', () => {
    expect(shuangxiongTransformOption({ suit: 'spade' }, null, 'p1', true)).toBeUndefined();
    expect(shuangxiongTransformOption({ suit: 'spade' }, undefined, 'p1', true)).toBeUndefined();
  });
});

// ─────────────── F043 批2:黄天交牌人 affordance(纯函数单源) ───────────────
// 批1(63c783c)engine/server 全链已通(交牌人轴+actor 资格门),但 client 面板
// owner-centric——群势力交牌人(官方发动者)零入口,黄天 UX 层依旧死技。
// 资格纯函数镜像 engine checkActorAxisGate 五轴+canTrigger filter(群势力/notSelf)
// +F042 身份门(张角=主公)中 client 可见面;合法性权威仍在引擎,此处仅前置引导
// (点必中哲学,批1 同款杠位)。once 每交牌人每回合一次轴 server 独占,不镜像
// (二次提交引擎拒,❌ 操作失败日志如实反馈)。

describe('黄天 spec(F043 批2):0 目标+恰 1 张 cost 手牌+牌名轴', () => {
  it('count=0/minCount=0(holder 由 server findSkillOwner 自推导,无需点选目标)', () => {
    const spec = getSkillTargetSpec('huangtian');
    expect(spec).toBeDefined();
    expect(spec!.count).toBe(0);
    expect(spec!.minCount).toBe(0);
    expect(spec!.needCostCards).toBe(1);
    expect(spec!.costZones).toEqual(['hand']);
    expect(spec!.costCardNames).toEqual(['闪', '闪电']);
  });

  it('虚拟工具栏技能项:id=huangtian 注入 skills 下拉(交牌人入口)', () => {
    expect(HUANGTIAN_TOOLBAR_SKILL.id).toBe('huangtian');
    expect(HUANGTIAN_TOOLBAR_SKILL.name).toBe('黄天');
  });
});

describe('isCostCardAllowed 牌名轴(F043 批2 costCardNames)', () => {
  it('spec 无 costCardNames/无 spec → 恒 true(制衡族存量零迁移)', () => {
    expect(isCostCardAllowed(undefined, '桃')).toBe(true);
    expect(isCostCardAllowed(getSkillTargetSpec('lijian'), '杀')).toBe(true);
    expect(isCostCardAllowed(getSkillTargetSpec('rende'), '闪')).toBe(true);
  });

  it('黄天牌名轴:闪/闪电放行,其他拒(点必中,引擎 giveCard cardNames 权威兜底)', () => {
    const spec = getSkillTargetSpec('huangtian');
    expect(isCostCardAllowed(spec, '闪')).toBe(true);
    expect(isCostCardAllowed(spec, '闪电')).toBe(true);
    expect(isCostCardAllowed(spec, '桃')).toBe(false);
    expect(isCostCardAllowed(spec, '杀')).toBe(false);
  });
});

describe('isCostCardSuitAllowed 花色轴(F053 遗留 nit costSuit,000112 批序)', () => {
  it('spec 无 costSuit/无 spec → 恒 true(制衡族/黄天牌名轴存量零迁移)', () => {
    expect(isCostCardSuitAllowed(undefined, 'spade')).toBe(true);
    expect(isCostCardSuitAllowed(getSkillTargetSpec('lijian'), 'spade')).toBe(true);
    expect(isCostCardSuitAllowed(getSkillTargetSpec('huangtian'), 'club')).toBe(true);
  });

  it('国色界版 ♦ 轴:diamond 放行,非♦ 三花色拒(点必中,引擎 handler 花色权威兜底的 client 前置镜像)', () => {
    const spec = getSkillTargetSpec('jieguose');
    expect(spec?.costSuit).toBe('diamond'); // spec 声明轴在位(OQ2 手牌 only 的花色镜像)
    expect(isCostCardSuitAllowed(spec, 'diamond')).toBe(true);
    expect(isCostCardSuitAllowed(spec, 'heart')).toBe(false);
    expect(isCostCardSuitAllowed(spec, 'spade')).toBe(false);
    expect(isCostCardSuitAllowed(spec, 'club')).toBe(false);
  });
});

describe('huangtianGiverEligible 交牌人资格镜像(F043 批2)', () => {
  const lordZhangjiao = { id: 'lord1', heroId: 'zhangjiao', identity: 'lord', faction: 'qun' };
  const giver = { id: 'g1', heroId: 'liubei', identity: 'loyalist', faction: 'qun' };
  const outsider = { id: 'p3', heroId: 'caocao', identity: 'rebel', faction: 'wei' };
  const base = { isIdentityMode: true, isMyPlayPhase: true, myId: 'g1' };

  it('全轴满足:身份局+我出牌阶段+我群势力存活+主公张角存活在场+我非张角 → true', () => {
    expect(huangtianGiverEligible({ ...base, players: [lordZhangjiao, giver, outsider] })).toBe(true);
  });

  it('mode_gate 镜像:非 identity 局(1v1/kof)恒 false——AC-6 同层不可见,不抢跑 F042 批2', () => {
    expect(huangtianGiverEligible({ ...base, isIdentityMode: false, players: [lordZhangjiao, giver] })).toBe(false);
  });

  it('phase_gate 镜像:非我的出牌阶段 false', () => {
    expect(huangtianGiverEligible({ ...base, isMyPlayPhase: false, players: [lordZhangjiao, giver] })).toBe(false);
  });

  it('no_actor/群势力轴镜像:我死亡或非群势力 false', () => {
    expect(huangtianGiverEligible({ ...base, players: [lordZhangjiao, { ...giver, isDead: true }] })).toBe(false);
    expect(huangtianGiverEligible({ ...base, players: [lordZhangjiao, { ...giver, faction: 'wei' }] })).toBe(false);
    expect(huangtianGiverEligible({ ...base, players: [lordZhangjiao, { ...giver, faction: undefined }] })).toBe(false);
  });

  it('no_owner 镜像:主公张角不在场/已死 false', () => {
    expect(huangtianGiverEligible({ ...base, players: [giver, outsider] })).toBe(false);
    expect(huangtianGiverEligible({ ...base, players: [{ ...lordZhangjiao, isDead: true }, giver] })).toBe(false);
  });

  it('F042 身份门镜像:主公在场但非张角(张角非主公局)/张角在场面非主公 → false', () => {
    expect(huangtianGiverEligible({ ...base, players: [{ ...lordZhangjiao, heroId: 'caocao' }, giver] })).toBe(false);
    const zhangjiaoRebel = { id: 'p2', heroId: 'zhangjiao', identity: 'rebel', faction: 'qun' };
    const lordCaocao = { id: 'lord9', heroId: 'caocao', identity: 'lord', faction: 'wei' };
    expect(huangtianGiverEligible({ ...base, players: [zhangjiaoRebel, lordCaocao, giver] })).toBe(false);
  });

  it('identity 缺省(旧 server 载荷)防御 → false(affordance 缺席,引擎权威在局中照常)', () => {
    expect(
      huangtianGiverEligible({ ...base, players: [{ ...lordZhangjiao, identity: undefined }, giver] }),
    ).toBe(false);
  });

  it('self_submit 镜像:我自己就是主公张角 false(官方发动权=其他群势力角色)', () => {
    expect(
      huangtianGiverEligible({
        isIdentityMode: true,
        isMyPlayPhase: true,
        myId: 'lord1',
        players: [lordZhangjiao, { ...giver, id: 'p9' }],
      }),
    ).toBe(false);
  });
});

// ─────────────── F053 国色界版 client 面钉(AC-11,B1 勘正落面) ───────────────
describe('F053 jieguose:handler 技通用 interaction 通道(无 playAs 投影)', () => {
  it('AC-11 spec 形态:恰 1 目标+1 张 cost 手牌+costZones hand(OQ2 手牌 only)+面板可见', () => {
    const spec = getSkillTargetSpec('jieguose');
    expect(spec).toBeDefined();
    expect(spec!.name).toBe('国色');
    expect(spec!.count).toBe(1);
    expect(spec!.ordered).toBe(false);
    expect(spec!.needCostCards).toBe(1);
    expect(spec!.costZones).toEqual(['hand']);
    // 面板可见(active handler 技;B1:按钮通道=handler 通用 interaction,非 playAsOnly 隐藏面)
    expect(isPanelSkillVisible({ type: 'active' })).toBe(true);
  });

  it('B1:jieguose 无 playAs——activeTransformOptionOf 对方片素材恒 undefined(声明式投影不适用)', () => {
    // 防绕行镜像(engine AC-10 同面):♦素材不出现「当乐不思蜀使用」转化按钮,
    // 转化唯一通道=技能按钮(jieguose spec)→useSkill 载荷
    expect(
      activeTransformOptionOf({ name: '杀', suit: 'diamond' }, [{ skills: 'jiedaqiao' } as never], true),
    ).toBeUndefined();
    expect(activeTransformOptionOf({ name: '杀', suit: 'diamond' }, [], true)).toBeUndefined();
  });
});

// ═══════════════ F054 B2:奋威子集窗 client 面(回审勘正落面) ═══════════════
// spec: docs/features/F054-jie-ganning-fenwei.md(v1.1 B2:窗型复用+三处挂载门零改+
// 确认门区间化+candidateTargetIds 字段+雌雄窗不渲染回归钉)。
describe('isChooseTargetWindowMountable B2 挂载门单源', () => {
  it('雌雄 min0/max0 窗不渲染(F014 管家 001811 观察②回归钉)', () => {
    expect(isChooseTargetWindowMountable({ type: 'chooseTarget', minTargets: 0, maxTargets: 0 })).toBe(false);
    expect(isChooseTargetWindowMountable({ type: 'chooseTarget' })).toBe(false); // 缺省 min=0 不挂载
  });
  it('奋威子集窗 min1/maxn 天然过门;雷击/涯角族 min===max 照常;非 chooseTarget 窗型拒', () => {
    expect(isChooseTargetWindowMountable({ type: 'chooseTarget', minTargets: 1, maxTargets: 4 })).toBe(true);
    expect(isChooseTargetWindowMountable({ type: 'chooseTarget', minTargets: 1, maxTargets: 1 })).toBe(true);
    expect(isChooseTargetWindowMountable({ type: 'respondCard', minTargets: 1 })).toBe(false);
    expect(isChooseTargetWindowMountable({ type: 'optionalConfirm' })).toBe(false);
  });
});

describe('isChooseTargetCountSatisfied B2 确认门区间化', () => {
  it('区间窗 [1,4]:1..4 可确认,0/5 不可(奋威「任意名 1..n」OQ2)', () => {
    expect(isChooseTargetCountSatisfied(1, 1, 4)).toBe(true);
    expect(isChooseTargetCountSatisfied(2, 1, 4)).toBe(true);
    expect(isChooseTargetCountSatisfied(4, 1, 4)).toBe(true); // 选满=整卡无效合法
    expect(isChooseTargetCountSatisfied(0, 1, 4)).toBe(false);
    expect(isChooseTargetCountSatisfied(5, 1, 4)).toBe(false);
  });
  it('min===max 存量窗行为零差(精确计数是区间闭退化,雷击/涯角族回归面)', () => {
    expect(isChooseTargetCountSatisfied(1, 1, 1)).toBe(true);
    expect(isChooseTargetCountSatisfied(0, 1, 1)).toBe(false);
    expect(isChooseTargetCountSatisfied(2, 1, 1)).toBe(false);
    expect(isChooseTargetCountSatisfied(2, 2)).toBe(true); // max 缺省取 min
    expect(isChooseTargetCountSatisfied(1, 2)).toBe(false);
    expect(isChooseTargetCountSatisfied(1)).toBe(true); // 全缺省=1(既有 ?? 1 语义)
  });
});

describe('chooseTargetPromptEligibleIds B2 candidateTargetIds 交集', () => {
  const players = [
    { id: 'me' }, { id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'dead', isDead: true },
  ];
  it('candidateTargetIds present:点选面收窄到候选集(引擎派生面,镜像 AC-8)', () => {
    const ids = chooseTargetPromptEligibleIds(
      { allowSelfTarget: true, candidateTargetIds: ['me', 'p2', 'ghost'] }, players, 'me');
    expect(ids).toEqual(['me', 'p2']); // 死人出局+幽灵 id 不可点(引导层收窄)
  });
  it('allowSelfTarget false + 候选含自己:自己仍被排除(两轴独立,雷击族语义不回归)', () => {
    const ids = chooseTargetPromptEligibleIds(
      { allowSelfTarget: false, candidateTargetIds: ['me', 'p1', 'p2'] }, players, 'me');
    expect(ids).toEqual(['p1', 'p2']);
  });
  it('candidateTargetIds 缺省:零迁移(既有窗型行为不变,F054 之前零涉及)', () => {
    expect(chooseTargetPromptEligibleIds({ allowSelfTarget: true }, players, 'me'))
      .toEqual(['me', 'p1', 'p2', 'p3']);
  });
});
