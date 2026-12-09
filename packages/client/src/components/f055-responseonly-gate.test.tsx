// F055 复审 R1 修单——出牌阶段转化 affordance「恒不可主动使用轴」过滤(红相)
// spec: docs/features/F055-transform-equip-material.md §7.5(砚砚 delta 复审发现清单)
//
// 背景(砚砚 R1, P2, F055 实现批引入):deriveSkillTransformAxes 产出解围
// [{asName:'无懈可击', zones:['hand','equip']}] 被 F055 装备区批注聚合无条件消费
// →界曹仁出牌阶段整片装备区亮「当无懈可击」→可点选→提交 playCard{asCardName:
// '无懈可击'}→引擎 canUseCard('无懈可击')恒 false(RP-D2 实证拒)=affordance 死路。
// 孪生既有(F032 批3 起):龙胆「杀当闪」轴让手牌杀在出牌阶段亮「当闪」→死路同构
// (闪恒不可主动使用)。
//
// 规域真相:闪/无懈可击结构性仅响应窗牌——引擎 canUseCard 无其 playCard 分支,
// 出牌阶段恒拒;转化技指向它们的轴(asName=闪/无懈可击)在出牌阶段不可能有合法
// 消费面。修法:activeTransformOptionOf 单点过滤(点必中哲学——引擎拒的绝不亮;
// 响应窗通道走 engine transformOptions 下行不经本函数,杀当闪等打出面零扰动)。
// 杠位与批3 复审认可同款:client affordance 同判+引擎权威兜底(伪造提交零副作用)。
import { describe, it, expect } from 'vitest';
import { activeTransformOptionOf, playPhaseTransformHints, type TransformAxisView } from '../skillTargeting';

type SkillStub = Array<{ transformAxes?: TransformAxisView[] }>;

const LONGDAN_AXES: SkillStub = [
  {
    transformAxes: [
      { asName: '闪', materialNames: ['杀'] }, // 杀当闪轴——出牌阶段死路(本批修)
      { asName: '杀', materialNames: ['闪'] }, // 闪当杀轴——出牌阶段合法(保留)
    ],
  },
];
const JIEWEI_AXES: SkillStub = [
  { transformAxes: [{ asName: '无懈可击', zones: ['hand', 'equip'] }] },
];
const JIJIU_AXES: SkillStub = [
  { transformAxes: [{ asName: '桃', color: 'red', outOfTurn: true }] },
];

const handSlash = { id: 'h1', name: '杀', suit: 'spade', number: 7 };
const handDodge = { id: 'h2', name: '闪', suit: 'heart', number: 3 };
const equipSword = { id: 'eq1', name: '青釭剑', suit: 'spade', number: 6 };

describe('activeTransformOptionOf 恒不可主动使用轴过滤(F055 复审 R1)', () => {
  it('红(防误导):龙胆「杀当闪」轴出牌阶段不命中——闪无主动消费面(旧码命中=死路)', () => {
    expect(activeTransformOptionOf(handSlash, LONGDAN_AXES, true)).toBeUndefined();
  });

  it('红(防误导):解围「当无懈可击」轴装备区不命中——无懈恒不可主动使用(旧码命中=死路)', () => {
    expect(activeTransformOptionOf(equipSword, JIEWEI_AXES, true, 'equip')).toBeUndefined();
    expect(activeTransformOptionOf(equipSword, JIEWEI_AXES, true, 'hand')).toBeUndefined();
  });

  it('钉(不误杀):龙胆「闪当杀」轴出牌阶段照常命中——杀有主动消费面', () => {
    expect(activeTransformOptionOf(handDodge, LONGDAN_AXES, true)?.asName).toBe('杀');
  });

  it('钉(不误杀):武圣红牌当杀照常命中(色彩轴回归护栏)', () => {
    const WS_AXES: SkillStub = [{ transformAxes: [{ asName: '杀', color: 'red' }] }];
    expect(activeTransformOptionOf(handDodge, WS_AXES, true)?.asName).toBe('杀');
  });

  it('钉(急救 outOfTurn 语义零迁移):桃不在过滤集,自家回合仍被 outOfTurn 过滤/回合外照常', () => {
    expect(playPhaseTransformHints([handDodge], JIJIU_AXES, true)).toEqual({});
    expect(activeTransformOptionOf(handDodge, JIJIU_AXES, false)?.asName).toBe('桃');
  });
});

describe('playPhaseTransformHints 恒不可主动使用轴过滤(F055 复审 R1 聚合面)', () => {
  it('红(防误导):龙胆局手牌杀零「当闪」批注(旧码:{h1:闪}=死路批注)', () => {
    expect(playPhaseTransformHints([handSlash], LONGDAN_AXES, true)).toEqual({});
  });

  it('红(防误导):解围局装备区零「当无懈可击」批注(砚砚 RP-D/S1 死路原样)', () => {
    expect(playPhaseTransformHints([equipSword], JIEWEI_AXES, true, 'equip')).toEqual({});
  });

  it('钉(不误杀):龙胆局手牌闪「当杀」批注照常', () => {
    expect(playPhaseTransformHints([handDodge], LONGDAN_AXES, true)).toEqual({ h2: '杀' });
  });
});
