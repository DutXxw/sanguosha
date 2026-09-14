// F037 观星面板组内调序(红先绿后 2026-09-14,operator 000335)。
// 仓内纯逻辑测试文化(renderToString 渲染护栏+SUIT 实测同款):
// 调序逻辑单源=reorderInGroup 纯函数(组件 setState 薄封装),
// 渲染护栏钉 ◀▶ 按钮存在性+提示文案+零回归(确认/不发动钮)。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { GuanxingPanel, reorderInGroup } from './GuanxingPanel';
import type { GamePrompt } from '../socketClient';

function prompt(cards: { id: string; suit: string; number: number; name: string }[]): GamePrompt {
  return {
    type: 'viewTopRearrange',
    message: '【观星】请安排牌序',
    cards,
    count: cards.length,
  } as unknown as GamePrompt;
}

const FIVE = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
  id,
  suit: i % 2 === 0 ? 'spade' : 'heart',
  number: i + 1,
  name: `牌${i}`,
}));

function renderPanel(cards = FIVE): string {
  return renderToString(
    <GuanxingPanel prompt={prompt(cards)} onSubmit={() => {}} onSkip={() => {}} />,
  ).replace(/<!-- -->/g, '');
}

describe('F037:reorderInGroup 纯函数(组内相邻交换单源)', () => {
  it('prev:与组内前一张交换(更先被判定/摸到)', () => {
    expect(reorderInGroup(['a', 'b', 'c'], 'b', 'prev')).toEqual(['b', 'a', 'c']);
  });
  it('next:与组内后一张交换', () => {
    expect(reorderInGroup(['a', 'b', 'c'], 'b', 'next')).toEqual(['a', 'c', 'b']);
  });
  it('边界无操作:首位 prev/末位 next/不在组内的 id 均原序返回(不可越组)', () => {
    expect(reorderInGroup(['a', 'b', 'c'], 'a', 'prev')).toEqual(['a', 'b', 'c']);
    expect(reorderInGroup(['a', 'b', 'c'], 'c', 'next')).toEqual(['a', 'b', 'c']);
    expect(reorderInGroup(['a', 'b', 'c'], 'x', 'prev')).toEqual(['a', 'b', 'c']);
  });
  it('纯函数无突变:入参数组保持原样(React 状态不可变纪律)', () => {
    const src = ['a', 'b', 'c'];
    reorderInGroup(src, 'b', 'prev');
    expect(src).toEqual(['a', 'b', 'c']);
  });
});

describe('F037:GuanxingPanel 渲染护栏', () => {
  it('每张牌挂 ◀▶ 调序钮(v1 无按钮=组内不可调序的缺口本体;按钮体计数,不含提示文案)', () => {
    const html = renderPanel();
    expect(html.match(/◀<\/button>/g)?.length).toBe(5);
    expect(html.match(/▶<\/button>/g)?.length).toBe(5);
  });
  it('边界禁用属性在位:首位◀/末位▶带 disabled(F037 终审留观①渲染钉;与存在性钉相减=中段 8 钮全启用)', () => {
    const html = renderPanel();
    // 缺省全底组原序 [a,b,c,d,e]:仅首位◀与末位▶各 1 钮禁用
    expect(html.match(/<button[^>]*disabled=""[^>]*>◀<\/button>/g)?.length).toBe(1);
    expect(html.match(/<button[^>]*disabled=""[^>]*>▶<\/button>/g)?.length).toBe(1);
  });
  it('提示文案声明组内调序能力', () => {
    expect(renderPanel()).toContain('调序');
  });
  it('位置标签语义保持:顶N=先被判定/摸到,底N=回堆序(v1 行为零回归)', () => {
    const html = renderPanel();
    expect(html).toContain('底1');
    expect(html).toContain('底5');
    expect(html).toContain('顶');
  });
  it('零回归:确认观星+不发动双钮在位', () => {
    const html = renderPanel();
    expect(html).toContain('确认观星');
    expect(html).toContain('不发动');
  });
});
