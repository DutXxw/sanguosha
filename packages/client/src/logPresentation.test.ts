// 体验优化⑥(BACKLOG,operator 2026-09-04 指示「右侧游戏日志可读性太差」):v1 分类着色。
// 分类纯函数单源(与组件分离,同 lineupUi 文化);批 2(operator 2026-09-05 裁定:
// 时间戳+分组折叠,不做长文省略)——结构化 LogEntry/回合分组/折叠缺省规则纯函数;
// 批 3(operator 2026-09-05 指示「主语不要用玩家id,直接用武将名」)——对局事件
// 文案 formatter 单源(两通道共用),主语经 registry 武将名化。
import { describe, it, expect } from 'vitest';
import {
  classifyLogTone,
  formatLogTime,
  groupLogEntriesByRound,
  groupExpanded,
  resolvePlayerLabel,
  formatPhaseLog,
  formatCardUsedLog,
  formatDamageLog,
  formatHealLog,
  formatDrawLog,
  formatDeathLog,
  formatJudgeLog,
  formatSkillTriggeredLog,
  type LogEntry,
} from './logPresentation';

// F054 修单-1(回审 000166):B3「可见日志」到玩家眼前——奋威分支渲染牌名+被跳过
// 目标(skillTriggered 载荷 trickName/skippedIds,引擎 Game.doFenweiWindow emit,
// server relay 透传,reviewer PR-S3 实证)。红相=旧码只渲染通用「⚔️ 界甘宁 发动
// 【奋威】」,牌名与跳过目标玩家不可见(reviewer PR-C1 实证)。
describe('F054 修单-1:formatSkillTriggeredLog 奋威分支(B3 可见日志)', () => {
  const players = [
    { id: 'p0', heroId: 'caocao' },
    { id: 'p2', heroId: 'jieganning' },
    { id: 'p3', heroId: 'zhaoyun' },
  ] as any;

  it('红:奋威全载荷渲染(牌名+被跳过目标+发动者)——反间同款全载荷形态', () => {
    const line = formatSkillTriggeredLog(players, {
      skillId: 'fenwei',
      skillName: '奋威',
      player: 'p2',
      trickName: '南蛮入侵',
      skippedIds: ['p3'],
    });
    expect(line).toContain('界甘宁');
    expect(line).toContain('南蛮入侵');
    expect(line).toContain('赵云');
  });

  it('多目标跳过逐一列出(选择序,顿号连接)', () => {
    const line = formatSkillTriggeredLog(players, {
      skillId: 'fenwei',
      skillName: '奋威',
      player: 'p2',
      trickName: '五谷丰登',
      skippedIds: ['p0', 'p3'],
    });
    expect(line).toContain('五谷丰登');
    expect(line).toContain('曹操');
    expect(line).toContain('赵云');
  });

  it('钉:防御形态——载荷缺省(skippedIds 空/缺省)回退通用发动文案不抛', () => {
    expect(
      formatSkillTriggeredLog(players, { skillId: 'fenwei', skillName: '奋威', player: 'p2' }),
    ).toContain('发动【奋威】');
    expect(
      formatSkillTriggeredLog(players, {
        skillId: 'fenwei', skillName: '奋威', player: 'p2', trickName: '南蛮入侵', skippedIds: [],
      }),
    ).toContain('发动【奋威】');
  });
});

describe('体验优化⑥:日志分类纯函数 classifyLogTone', () => {
  it('伤害/治疗/阵亡/胜利四类事件 tone 映射', () => {
    expect(classifyLogTone('⚔️ 玩家A → 玩家B 造成 2 点伤害')).toBe('damage');
    expect(classifyLogTone('💚 玩家B 回复 1 点体力')).toBe('heal');
    expect(classifyLogTone('💀 玩家B 阵亡')).toBe('death');
    expect(classifyLogTone('🏆 游戏结束！胜方: lord')).toBe('victory');
  });

  it('回合分隔与阶段弱化分型:🔄 第N回合开始=round,📖 进入=phase(高频降权)', () => {
    expect(classifyLogTone('🔄 第 3 回合开始')).toBe('round');
    expect(classifyLogTone('📖 玩家A 进入 出牌阶段')).toBe('phase');
  });

  it('换将(🔄 阵亡换将)与回合(🔄 第N回合开始)emoji 撞车正则区分', () => {
    expect(classifyLogTone('🔄 p1 阵亡换将:张飞 上场(前任 关羽,余 1 名替补)')).toBe('replace');
  });

  it('告警族(⚠️/❌/⌛/🚫)统一 warn;玩家动作族(🃏/✨/🌟/🎯/🗑️/📋)=action', () => {
    expect(classifyLogTone('⚠️ 杀 不能对自己使用')).toBe('warn');
    expect(classifyLogTone('❌ 操作失败')).toBe('warn');
    expect(classifyLogTone('⌛ 应答超时，已自动放弃')).toBe('warn');
    expect(classifyLogTone('🚫 放弃响应')).toBe('warn');
    expect(classifyLogTone('🃏 玩家A 使用 杀')).toBe('action');
    expect(classifyLogTone('✨ 使用技能: 制衡')).toBe('action');
    expect(classifyLogTone('📋 编队确认(出场序):刘备 → 关羽 → 张飞')).toBe('action');
  });

  it('未知前缀回落 neutral(系统消息类)', () => {
    expect(classifyLogTone('🔗 已连接到房间 r1')).toBe('neutral');
    expect(classifyLogTone('随便什么文本')).toBe('neutral');
  });
});

// ── 批 2:时间戳 ──────────────────────────────────────────────

describe('体验优化⑥批2:formatLogTime(HH:MM:SS 补零)', () => {
  it('个位时分秒补零为两位', () => {
    // 本地时区固定时刻 09:07:03(构造器入参即本地值,无时区漂移)
    const ts = new Date(2026, 8, 5, 9, 7, 3).getTime();
    expect(formatLogTime(ts)).toBe('09:07:03');
  });
  it('正常两位值原样拼接', () => {
    const ts = new Date(2026, 8, 5, 23, 59, 59).getTime();
    expect(formatLogTime(ts)).toBe('23:59:59');
  });
});

// ── 批 2:回合分组 ────────────────────────────────────────────

const entry = (text: string, ts: number): LogEntry => ({ text, ts });

describe('体验优化⑥批2:groupLogEntriesByRound(回合锚点分组)', () => {
  it('锚点前条目归序章组;🔄 第N回合开始 开新组且自身为组头不重复入组', () => {
    const groups = groupLogEntriesByRound([
      entry('🔗 已连接到房间 r1', 1),
      entry('⚔️ A → B 造成 1 点伤害', 2),
      entry('🔄 第 1 回合开始', 3),
      entry('📖 A 进入 出牌阶段', 4),
    ]);
    expect(groups).toHaveLength(2);
    // 序章组:锚点前的两条
    expect(groups[0].id).toBe('pre');
    expect(groups[0].entries.map((e) => e.text)).toEqual(['🔗 已连接到房间 r1', '⚔️ A → B 造成 1 点伤害']);
    // 回合组:锚点为组头,组内只有锚点之后的条目(锚点不重复)
    expect(groups[1].label).toBe('🔄 第 1 回合开始');
    expect(groups[1].ts).toBe(3);
    expect(groups[1].entries.map((e) => e.text)).toEqual(['📖 A 进入 出牌阶段']);
  });

  it('多回合顺序成组;换将(🔄 阵亡换将)不开新组(撞车消歧归组内条目)', () => {
    const groups = groupLogEntriesByRound([
      entry('🔄 第 1 回合开始', 1),
      entry('🔄 p1 阵亡换将:张飞 上场(前任 关羽,余 1 名替补)', 2),
      entry('🔄 第 2 回合开始', 3),
    ]);
    // 首条即锚点→无序章组:两回合组
    expect(groups).toHaveLength(2);
    expect(groups[0].entries).toHaveLength(1); // 换将行留在第 1 回合组内
    expect(groups[0].entries[0].text).toContain('阵亡换将');
    expect(groups[1].label).toBe('🔄 第 2 回合开始');
  });

  it('无锚点全序章:单组承接全部(开局阶段不丢条目)', () => {
    const groups = groupLogEntriesByRound([entry('🔗 已连接', 1), entry('🃏 A 使用 杀', 2)]);
    expect(groups).toHaveLength(1);
    expect(groups[0].id).toBe('pre');
    expect(groups[0].entries).toHaveLength(2);
  });
});

// ── 批 2:折叠缺省规则 ────────────────────────────────────────

describe('体验优化⑥批2:groupExpanded(缺省=历史收起/当前展开,override 优先)', () => {
  it('未 toggle 过:最后一组展开,历史组收起', () => {
    const none = new Map<string, boolean>();
    expect(groupExpanded('r1', false, none)).toBe(false);
    expect(groupExpanded('r2', true, none)).toBe(true);
  });
  it('override 优先于缺省:历史组可被展开,当前组可被收起', () => {
    expect(groupExpanded('r1', false, new Map([['r1', true]]))).toBe(true);
    expect(groupExpanded('r2', true, new Map([['r2', false]]))).toBe(false);
  });
});

// ── 批 3:对局事件文案单源(主语武将名化) ─────────────────────

// registry 真实武将(liubei=刘备/zhangfei=张飞)保证映射走 engine 单源
const SEATS = [
  { id: 'p1', heroId: 'liubei' },
  { id: 'p2', heroId: 'zhangfei' },
  { id: 'p3', heroId: 'not-a-hero' }, // 无名武将:回退玩家 id
];

describe('体验优化⑥批3:resolvePlayerLabel(玩家id→武将名,registry 单源)', () => {
  it('有映射玩家解析武将名;未知玩家/无名武将回退原始 id 不抛', () => {
    expect(resolvePlayerLabel(SEATS, 'p1')).toBe('刘备');
    expect(resolvePlayerLabel(SEATS, 'p2')).toBe('张飞');
    expect(resolvePlayerLabel(SEATS, 'p3')).toBe('p3');
    expect(resolvePlayerLabel(SEATS, 'ghost')).toBe('ghost');
  });
  it('缺省 id → 空串(沿用既有 `${d.player || ""}` 语义)', () => {
    expect(resolvePlayerLabel(SEATS, undefined)).toBe('');
    expect(resolvePlayerLabel(SEATS)).toBe('');
  });
});

describe('体验优化⑥批3:对局事件 formatter(两通道共用文案单源)', () => {
  it('阶段行:阶段中文化+主语武将名化', () => {
    expect(formatPhaseLog(SEATS, { phase: 'play', player: 'p1' })).toBe('📖 刘备 进入 出牌 阶段');
  });
  it('使用牌:主语+目标双武将名化(在线通道 targetIds);无目标不显示箭头段', () => {
    expect(formatCardUsedLog(SEATS, { source: 'p2', cardName: '杀', targetIds: ['p1'] })).toBe(
      '🃏 张飞 使用 杀 → 刘备',
    );
    expect(formatCardUsedLog(SEATS, { source: 'p1', cardName: '无中生有' })).toBe('🃏 刘备 使用 无中生有');
    // 载荷不含 targetIds 时(如 F009 通道事实修正案的 SkillResolver 濒死求桃
    // 特例路径):同款无目标文案
    expect(formatCardUsedLog(SEATS, { source: 'p1', cardName: '杀' })).toBe('🃏 刘备 使用 杀');
  });
  it('伤害行:无来源伤害(如闪电)主语空串沿用既有语义', () => {
    expect(formatDamageLog(SEATS, { source: 'p2', target: 'p1', amount: 2 })).toBe('⚔️ 张飞 → 刘备 造成 2 点伤害');
    expect(formatDamageLog(SEATS, { target: 'p1', amount: 3 })).toBe('⚔️  → 刘备 造成 3 点伤害');
  });
  // F028 前哨(002292 属性杀可观测性): 日志面属性可见——使用行 subType 前缀、
  // 伤害行 element 中文军语(火焰/雷电)。缺省字段回退既有文案(零迁移)。
  it('使用牌:subType fire/thunder → 火杀/雷杀(属性在日志可辨)', () => {
    expect(formatCardUsedLog(SEATS, { source: 'p2', cardName: '杀', subType: 'fire', targetIds: ['p1'] })).toBe(
      '🃏 张飞 使用 火杀 → 刘备',
    );
    expect(formatCardUsedLog(SEATS, { source: 'p1', cardName: '杀', subType: 'thunder' })).toBe('🃏 刘备 使用 雷杀');
  });
  it('伤害行:element fire/thunder → 火焰/雷电伤害(缺省回退既有文案)', () => {
    expect(formatDamageLog(SEATS, { source: 'p2', target: 'p1', amount: 2, element: 'fire' })).toBe(
      '⚔️ 张飞 → 刘备 造成 2 点火焰伤害',
    );
    expect(formatDamageLog(SEATS, { target: 'p1', amount: 3, element: 'thunder' })).toBe('⚔️  → 刘备 造成 3 点雷电伤害');
    // 普通杀/无 element 载荷 → 既有文案不变
    expect(formatDamageLog(SEATS, { source: 'p2', target: 'p1', amount: 1 })).toBe('⚔️ 张飞 → 刘备 造成 1 点伤害');
  });
  it('治疗/摸牌/阵亡行主语武将名化', () => {
    expect(formatHealLog(SEATS, { target: 'p1', amount: 1 })).toBe('💚 刘备 回复 1 点体力');
    expect(formatDrawLog(SEATS, { player: 'p2', count: 2 })).toBe('🃏 张飞 摸了 2 张牌');
    expect(formatDrawLog(SEATS, { player: 'p2' })).toBe('🃏 张飞 摸了 1 张牌');
    expect(formatDeathLog(SEATS, { player: 'p3' })).toBe('💀 p3 阵亡');
  });
});

describe('formatJudgeLog(判定可见性批:operator「没有判定阶段?判定牌没生效」上报)', () => {
  const JUDGE_SEATS = [{ id: 'p1', heroId: 'liubei' }];
  it('命中:主语武将名化+来源+最终判定牌面(替换后)+命中话术', () => {
    expect(
      formatJudgeLog(JUDGE_SEATS, {
        owner: 'p1',
        source: '乐不思蜀',
        judgeCard: { name: '无懈可击', suit: 'spade', number: 7 },
        success: true,
      }),
    ).toBe('🔍 刘备 判定[乐不思蜀]: 无懈可击 ♠7 → 命中');
  });
  it('未命中话术(闪电未中/乐红桃失效)', () => {
    expect(
      formatJudgeLog(JUDGE_SEATS, {
        owner: 'p1',
        source: '闪电',
        judgeCard: { name: '桃', suit: 'heart', number: 5 },
        success: false,
      }),
    ).toBe('🔍 刘备 判定[闪电]: 桃 ♥5 → 未命中');
  });
  it('未知玩家回退原始 id(降级同款);缺 judgeCard 防御不抛', () => {
    expect(
      formatJudgeLog(JUDGE_SEATS, {
        owner: 'ghost',
        source: '兵粮寸断',
        judgeCard: { name: '杀', suit: 'club', number: 4 },
        success: false,
      }),
    ).toBe('🔍 ghost 判定[兵粮寸断]: 杀 ♣4 → 未命中');
    expect(
      formatJudgeLog(JUDGE_SEATS, { owner: 'p1', source: '刚烈', success: true }),
    ).toBe('🔍 刘备 判定[刚烈]: (判定取消) → 命中');
  });
});

describe('F015:formatDeathLog 身份词(阵亡亮身份)', () => {
  it('身份局:四身份词齐「💀 X 阵亡（主公/忠臣/反贼/内奸）」', () => {
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'rebel' })).toBe('💀 p3 阵亡（反贼）');
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'lord' })).toBe('💀 p3 阵亡（主公）');
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'loyalist' })).toBe('💀 p3 阵亡（忠臣）');
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'spy' })).toBe('💀 p3 阵亡（内奸）');
  });

  it('AC-5 门禁回退:调用方传 undefined(KOF/1v1 换将阵亡)→ 纯阵亡文案', () => {
    expect(formatDeathLog(SEATS, { player: 'p3', identity: undefined })).toBe('💀 p3 阵亡');
  });

  it('未知值防御:unknown/未来身份回退纯文案不渲染裸值(投影面/引擎扩身份不崩)', () => {
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'unknown' })).toBe('💀 p3 阵亡');
    expect(formatDeathLog(SEATS, { player: 'p3', identity: 'future-identity' })).toBe('💀 p3 阵亡');
  });
});
