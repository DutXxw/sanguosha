// 000244-②(operator 优化点):装备区悬浮 tooltip 实修——数据面(批④ cardText 单源
// + data-tip 属性 + CSS attr() 弹层)全通,唯一缺口=.sg-zone 容器 overflow:hidden
// (F029 批③为裁对手手牌背横溢而加)把朝上弹出的 ::after 一并裁掉——装备/判定区
// hover 全静默,手牌区(.sg-hand 无裁剪)正常。
// 修法=裁剪职责收窄:overflow:hidden 迁至对手手牌背专用修饰类 sg-zone--clipped,
// 装备/判定区恢复 overflow visible(tooltip 可弹出,批④「默认朝上(手牌/装备/判定区)」
// 设计口径兑现)。检测面=DOM 结构钉(renderToString 先例)+CSS 契约钉(httpChannelGuard
// fs 守卫钉先例——vitest node 侧读源文件,断言规则文本)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PlayerSeat } from './PlayerSeat';
import { EquipArea } from './EquipArea';
import type { Card as CardType } from '../socketClient';
import type { PlayerState } from '../gameStore';

const equipCard: CardType = { id: 'eq1', name: '方天画戟', suit: 'diamond', number: 1, type: 'equip' };

function opponentSeat(handCount: number): { player: PlayerState; isSelf: boolean } {
  const player = {
    id: 'p2',
    name: '对手',
    heroId: 'ganning',
    faction: 'wu',
    hp: 4,
    maxHp: 4,
    hand: [],
    handCount,
    judgeCards: [],
    isCurrentPlayer: false,
  } as PlayerState;
  return { player, isSelf: false };
}

describe('000244-② 裁剪职责收窄:装备区 tooltip 可弹出', () => {
  it('红:对手手牌背容器挂 sg-zone--clipped——横向裁剪职责迁移到专用修饰类', () => {
    const { player, isSelf } = opponentSeat(3);
    const html = renderToString(
      React.createElement(PlayerSeat, { player, isSelf }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-zone--clipped');
  });

  it('钉(结构性互补):EquipArea 根容器不挂 clipped 类——装备区 overflow visible', () => {
    const html = renderToString(
      React.createElement(EquipArea, { equip: [equipCard] }),
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('sg-zone');
    expect(html).not.toContain('sg-zone--clipped');
  });

  it('钉(数据面回归):装备牌 data-tip 携带 cardText 单源效果文案', () => {
    const html = renderToString(
      React.createElement(EquipArea, { equip: [equipCard] }),
    );
    expect(html).toContain('data-tip=');
    expect(html).toContain('最后的手牌'); // 方天画戟官方文案
  });

  it('CSS 契约钉:.sg-zone 基规则无 overflow:hidden(弹层不被裁)/.sg-zone--clipped 有(裁剪单源)', () => {
    const css = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../styles/game.css'),
      'utf8',
    );
    // 剥块注释再断言(httpChannelGuard 同纪律)——注释内提及 overflow 不是规则
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const baseRule = bare.match(/\.sg-zone\s*\{([^}]*)\}/);
    expect(baseRule).not.toBeNull();
    expect(baseRule![1]).not.toContain('overflow');
    const clippedRule = bare.match(/\.sg-zone--clipped\s*\{([^}]*)\}/);
    expect(clippedRule).not.toBeNull();
    expect(clippedRule![1]).toContain('overflow: hidden');
  });
});
