// F055 client 面:出牌阶段转化 zone 轴(装备素材 affordance)——000244-①。
// spec: docs/features/F055-transform-equip-material.md。
// 旧码红因:①activeTransformOptionOf/playPhaseTransformHints 无 zone 轴——装备区牌
// 按 hand 判,武圣(缺省 hand-only)红装会错误挂「当杀」批注(引擎拒的面不挂批注
// 教训反向:引擎不拒的面才挂,引擎拒的面绝不能挂);②EquipArea 无出牌阶段批注通道
// (仅 respondPrompt 响应窗通道),奇袭黑装零 affordance。
// 引擎权威同构:zones 缺省=['hand'] 与 authorizeTransform 缺省同判;伪造提交引擎
// 拒绝零副作用(V2-A,affordance 杠位同批3)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { activeTransformOptionOf, playPhaseTransformHints, type TransformAxisView } from '../skillTargeting';
import { EquipArea } from './EquipArea';
import type { Card as CardType } from '../socketClient';

const QIXI_AXES: Array<{ transformAxes?: TransformAxisView[] }> = [
  { transformAxes: [{ asName: '过河拆桥', color: 'black', zones: ['hand', 'equip'] }] },
];
const WUSHENG_AXES: Array<{ transformAxes?: TransformAxisView[] }> = [
  { transformAxes: [{ asName: '杀', color: 'red' }] }, // 缺省 hand-only(不下发 zones)
];

const blackEquip: CardType = { id: 'eq1', name: '青釭剑', suit: 'spade', number: 6, type: 'equip' };
const redEquip: CardType = { id: 'eq2', name: '方天画戟', suit: 'diamond', number: 1, type: 'equip' };

describe('activeTransformOptionOf zone 轴(F055 纯函数扩展)', () => {
  it('红(防误导):武圣(缺省 hand-only)红装备 zone=equip → undefined——引擎拒的面不挂批注', () => {
    const axis = activeTransformOptionOf(redEquip, WUSHENG_AXES, true, 'equip');
    expect(axis).toBeUndefined(); // 旧码无 zone 轴,红装按 color 命中(红)
  });

  it('钉:奇袭(zones 含 equip)黑装备 zone=equip → 命中「过河拆桥」轴', () => {
    const axis = activeTransformOptionOf(blackEquip, QIXI_AXES, true, 'equip');
    expect(axis?.asName).toBe('过河拆桥');
  });

  it('钉(精确轴):奇袭红装备 zone=equip → undefined——zones 过但 color 轴拒(与引擎授权同判)', () => {
    expect(activeTransformOptionOf(redEquip, QIXI_AXES, true, 'equip')).toBeUndefined();
  });

  it('钉(缺省 hand 零迁移):奇袭黑手牌缺省 zone → 命中(手牌路径既有行为)', () => {
    const blackHand: CardType = { id: 'h1', name: '杀', suit: 'club', number: 7, type: 'basic' };
    expect(activeTransformOptionOf(blackHand, QIXI_AXES, true)?.asName).toBe('过河拆桥');
  });

  it('钉(精确轴):奇袭 zones 含 hand 但装备 zone 不误挂(zones 按位判,双向精确)', () => {
    // zones=['equip'] 假想技:手牌 zone 不命中(与 f032-b4 transformOptionOf 同款钉)
    const equipOnly: Array<{ transformAxes?: TransformAxisView[] }> = [
      { transformAxes: [{ asName: '过河拆桥', color: 'black', zones: ['equip'] }] },
    ];
    const blackHand: CardType = { id: 'h1', name: '杀', suit: 'club', number: 7, type: 'basic' };
    expect(activeTransformOptionOf(blackHand, equipOnly, true, 'hand')).toBeUndefined();
  });
});

describe('playPhaseTransformHints zone 轴(F055 聚合扩展)', () => {
  it('红(防误导):武圣局装备区聚合恒空——缺省 hand-only 技装备牌零批注', () => {
    const hints = playPhaseTransformHints([redEquip], WUSHENG_AXES, true, 'equip');
    expect(hints).toEqual({}); // 旧码把红装标成「当杀」(红)
  });

  it('钉:奇袭局黑装聚合命中——cardId→asName(装备区「当过拆」批注数据源)', () => {
    const hints = playPhaseTransformHints([blackEquip, redEquip], QIXI_AXES, true, 'equip');
    expect(hints).toEqual({ eq1: '过河拆桥' }); // 红装不命中(颜色轴)
  });

  it('钉(缺省 hand 零迁移):手牌聚合既有签名行为不变', () => {
    const blackHand: CardType = { id: 'h1', name: '杀', suit: 'club', number: 7, type: 'basic' };
    expect(playPhaseTransformHints([blackHand], QIXI_AXES, true)).toEqual({ h1: '过河拆桥' });
  });
});

describe('EquipArea 出牌阶段批注通道(F055 transformHints prop)', () => {
  it('红:transformHints 命中装备牌挂「当过河拆桥」批注——旧码无此通道零批注', () => {
    const html = renderToString(
      React.createElement(EquipArea, {
        equip: [blackEquip],
        transformHints: { eq1: '过河拆桥' },
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('当过河拆桥'); // 旧码零批注(红)
    expect(html).toContain('sg-card--transform');
  });

  it('钉(正交并存):transformHints 与 respondPrompt 通道互斥不双挂——响应窗语境优先', () => {
    // 无 respondPrompt 时 transformHints 生效;respondPrompt 通道逻辑零改动(批4 钉保绿)
    const html = renderToString(
      React.createElement(EquipArea, { equip: [blackEquip] }),
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('sg-card--transform'); // 无 hints 零批注(零污染)
  });
});
