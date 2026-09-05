// 批②终局交互(operator 实测 2026-09-05 02:03,BACKLOG):胜利面板可测内核。
// 纯函数(formatWinnerLabel)与组件渲染契约(renderToString,零 jsdom)分开钉——
// 同 logPresentation/lineupUi 文化。
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { formatWinnerLabel, WINNER_LABELS, IDENTITY_LABELS, formatIdentityLabel } from './gameOverUi';
import { VictoryOverlay } from './components/VictoryOverlay';

describe('批②终局交互:formatWinnerLabel(引擎 Identity 胜方值→中文)', () => {
  it('checkVictory 全部终值(lord/rebel/spy)覆盖翻译', () => {
    expect(WINNER_LABELS).toHaveProperty('lord');
    expect(WINNER_LABELS).toHaveProperty('rebel');
    expect(WINNER_LABELS).toHaveProperty('spy');
    expect(formatWinnerLabel('lord')).toBe('主公方');
    expect(formatWinnerLabel('rebel')).toBe('反贼方');
    expect(formatWinnerLabel('spy')).toBe('内奸');
  });
  it('未知值回退原文,缺省回退「未知」(引擎扩身份不崩)', () => {
    expect(formatWinnerLabel('future-identity')).toBe('future-identity');
    expect(formatWinnerLabel(undefined)).toBe('未知');
    expect(formatWinnerLabel('')).toBe('未知');
  });
});

describe('批②终局交互:VictoryOverlay 渲染契约', () => {
  it('展示胜方阵营+返回主菜单出口(终局交互缺口的面板面)', () => {
    const html = renderToString(React.createElement(VictoryOverlay, { winner: 'rebel', onBackToMenu: () => {} }));
    expect(html).toContain('对局结束');
    expect(html).toContain('胜方:反贼方'); // 单表达式模板串,无插值伪影
    expect(html).toContain('返回主菜单');
  });
  it('未知胜方回退原文不崩;按钮可点(onBackToMenu 挂接)', () => {
    const html = renderToString(React.createElement(VictoryOverlay, { onBackToMenu: () => {} }));
    expect(html).toContain('胜方:未知');
    expect(html).toContain('<button');
  });
});

describe('F015:IDENTITY_LABELS 身份牌词(与 WINNER_LABELS 互指单源)', () => {
  it('四身份全量映射——loyalist 独立成词(≠阵营终局话术的主公方)', () => {
    expect(IDENTITY_LABELS).toEqual({ lord: '主公', loyalist: '忠臣', rebel: '反贼', spy: '内奸' });
    expect(formatIdentityLabel('loyalist')).toBe('忠臣');
    expect(formatIdentityLabel('spy')).toBe('内奸');
  });
  it('未知/缺失回退 undefined(调用方决定不渲染——徽标双条件兜底面)', () => {
    expect(formatIdentityLabel('unknown')).toBeUndefined();
    expect(formatIdentityLabel(undefined)).toBeUndefined();
    expect(formatIdentityLabel('')).toBeUndefined();
  });
});
