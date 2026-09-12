// F032 批4 client 面:响应窗装备素材选牌(zones 轴消费+装备区 affordance)。
// spec: docs/features/F032-card-highlight.md 批4-UI 装备提交链段(砚砚 OQ① 裁批4)。
// 旧码红因:①transformOptionOf 无 zone 参数——装备区牌永远按 hand 判 zones,急救
// 红装无 affordance;②EquipArea 无 respond 通道——装备牌在响应窗无「当X」批注。
// 防误导钉(批2a 000092 同源):zones 缺省(=hand-only 技如武圣)时装备区牌不挂批注
// ——引擎会拒的面绝不让用户点。渲染断言沿 f032-b2 先例(renderToString+类名)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { transformOptionOf } from './Card';
import { EquipArea } from './EquipArea';
import type { Card as CardType, GamePrompt } from '../socketClient';

const redEquip: CardType = { id: 'eq1', name: '方天画戟', suit: 'diamond', number: 1, type: 'equip' };
const redHandSlash: CardType = { id: 'hs1', name: '杀', suit: 'heart', number: 7, type: 'basic' };

const JIJIU_OPT = [{ skillId: 'jijiu', skillName: '急救', asName: '桃', color: 'red', zones: ['hand', 'equip'] }];
const WUSHENG_OPT = [{ skillId: 'wusheng', skillName: '武圣', asName: '杀', color: 'red' }];

function dyingPrompt(transformOptions?: unknown): GamePrompt {
  return {
    type: 'respondCard',
    message: 'test',
    cardFilter: { types: ['peach'] },
    ...(transformOptions ? { transformOptions: transformOptions as GamePrompt['transformOptions'] } : {}),
  } as GamePrompt;
}

describe('transformOptionOf zones 轴(F032 批4 纯函数扩展)', () => {
  it('钉(既有行为 zones 化零回归):手牌+zones 含 hand → 命中(急救红手牌当桃)', () => {
    const opt = transformOptionOf(redHandSlash, dyingPrompt(JIJIU_OPT));
    expect(opt).toBeDefined();
    expect(opt!.asName).toBe('桃');
  });

  it('红:装备区牌+zones 含 equip → 命中——旧码无 zone 参数,装备素材不可判', () => {
    const opt = transformOptionOf(redEquip, dyingPrompt(JIJIU_OPT), 'equip');
    expect(opt).toEqual({
      skillId: 'jijiu',
      skillName: '急救',
      asName: '桃',
      color: 'red',
      zones: ['hand', 'equip'],
    });
  });

  it('钉(防误导):装备区牌+zones 缺省(武圣,hand-only) → undefined——引擎拒的面不挂批注', () => {
    expect(transformOptionOf(redEquip, dyingPrompt(WUSHENG_OPT), 'equip')).toBeUndefined();
  });

  it('钉(防误导):手牌+zones 仅 equip(假想技) → undefined——zones 轴按位精确判', () => {
    const equipOnly = [{ skillId: 'x', skillName: '假想', asName: '桃', color: 'red', zones: ['equip'] }];
    expect(transformOptionOf(redHandSlash, dyingPrompt(equipOnly), 'hand')).toBeUndefined();
  });
});

describe('EquipArea 装备素材 affordance(F032 批4)', () => {
  it('红:急救窗红装备挂「当桃」批注——旧码装备区无 respond 通道零批注', () => {
    const html = renderToString(
      React.createElement(EquipArea, {
        equip: [redEquip],
        respondPrompt: dyingPrompt(JIJIU_OPT),
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('当桃'); // 旧码零批注(红)
    expect(html).toContain('sg-card--transform');
  });

  it('钉(防误导):武圣窗(zones 缺省)装备区零批注——hand-only 技的装备不可当素材', () => {
    const html = renderToString(
      React.createElement(EquipArea, {
        equip: [redEquip],
        respondPrompt: dyingPrompt(WUSHENG_OPT),
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).not.toContain('当桃');
    expect(html).not.toContain('sg-card--transform');
  });

  it('钉(零污染):无 prompt 装备区常态渲染(无批注无 transform 类)', () => {
    const html = renderToString(
      React.createElement(EquipArea, { equip: [redEquip] }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-zone');
    expect(html).not.toContain('sg-card--transform');
  });

  it('钉(选中态):selectedCardId 命中装备牌挂 selected 类(与手牌选区同态)', () => {
    const html = renderToString(
      React.createElement(EquipArea, {
        equip: [redEquip],
        respondPrompt: dyingPrompt(JIJIU_OPT),
        selectedCardId: 'eq1',
      }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-card--selected');
  });
});
