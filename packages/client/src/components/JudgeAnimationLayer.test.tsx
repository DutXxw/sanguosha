import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';

/**
 * F011 批1:判定动画层渲染契约(renderToString,零 jsdom——项目测试文化)。
 * 钉五面:①空闲零 DOM 足迹;②判定牌面呈现=牌名 data 属性+花色符号(JUDGE_SUIT_ICONS
 * registry 单源,logPresentation 导出复用不建第二份)+点数;③结果 badge 命中/未中
 * 视觉区分(hit/miss 类);④主语武将名 registry 单源(resolvePlayerLabel);
 * ⑤装饰层无障碍语义 aria-hidden(信息走日志面,读屏不播报)。
 * CSS 本体在 screens.css,呈现面不在此测(F009 同款分工)。
 */
import { JudgeAnimationLayer } from './JudgeAnimationLayer';
import { emptyJudgeAnimState, enqueueJudge } from '../judgeAnimation';

const players = [
  { id: 'p0', heroId: 'caocao' },
  { id: 'p1', heroId: 'liubei' },
];

describe('F011 批1:JudgeAnimationLayer 渲染契约', () => {
  it('空闲态渲染 null(零 DOM 足迹)', () => {
    const html = renderToString(<JudgeAnimationLayer anim={emptyJudgeAnimState()} players={players} />);
    expect(html).not.toContain('sg-judge-anim');
  });

  it('播放态:容器+判定牌面 data 属性+花色符号+点数(单源符号表)', () => {
    const anim = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p0',
      source: '乐不思蜀',
      success: true,
      judgeCard: { name: '红桃', suit: 'heart', number: 7 },
    });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('sg-judge-anim');
    expect(html).toContain('data-judge-card=');
    expect(html).toContain('红桃');
    expect(html).toContain('♥');
    expect(html).toContain('7');
  });

  it('结果 badge:命中 hit 类(视觉区分轴 AC-1)', () => {
    const anim = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p0',
      success: true,
      judgeCard: { name: '红桃', suit: 'heart', number: 7 },
    });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('sg-judge-anim__result--hit');
    expect(html).toContain('命中');
  });

  it('结果 badge:未命中 miss 类(否定面钉死)', () => {
    const anim = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p1',
      success: false,
      judgeCard: { name: '黑桃', suit: 'spade', number: 9 },
    });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('sg-judge-anim__result--miss');
    expect(html).toContain('未命中');
  });

  it('主语武将名 registry 单源(caocao→曹操,resolvePlayerLabel 同源)', () => {
    const anim = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p0',
      judgeCard: { name: '红桃', suit: 'heart', number: 7 },
    });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('曹操');
  });

  it('判定取消:enqueueJudge 恒等返回 → 层仍 null(零渲染,AC-2)', () => {
    let anim = enqueueJudge(emptyJudgeAnimState(), { owner: 'p0', source: '乐不思蜀' });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).not.toContain('sg-judge-anim');
  });

  it('装饰层语义:aria-hidden(信息走日志面,读屏不播报——F009 同款)', () => {
    const anim = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p0',
      judgeCard: { name: '红桃', suit: 'heart', number: 7 },
    });
    const html = renderToString(<JudgeAnimationLayer anim={anim} players={players} />);
    expect(html).toContain('aria-hidden');
  });
});
