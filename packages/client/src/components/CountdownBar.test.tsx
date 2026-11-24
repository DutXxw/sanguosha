import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { CountdownBar } from './CountdownBar';

/**
 * F045 红相:CountdownBar 纯呈现契约(renderToString,零 jsdom——gameOverUi.test.ts
 * 仓内形状)。组件只吃 leftMs/totalMs 两个 props,呈现面钉四则:
 * ①fraction 内联 width 样式(15000/30000 → 50%);
 * ②秒数文本(ceil 秒 + "s" 后缀)与 urgent 语义类(≤5s);
 * ③零值态类(leftMs=0 → sg-countdown--zero,管家钉③ 呈现面:零值态而非 NaN);
 * ④畸形 totalMs 防御(totalMs=0 → 零值态不崩,零 NaN 痕迹)。
 */

describe('F045:CountdownBar 纯呈现契约', () => {
  it('fraction width 内联样式:leftMs 15000 / totalMs 30000 → width:50%', () => {
    const html = renderToString(<CountdownBar leftMs={15000} totalMs={30000} />);
    expect(html).toContain('sg-countdown');
    expect(html).toContain('width:50%');
  });

  it('秒数文本 + urgent 态:leftMs=4500 → ceil 5s + sg-countdown--urgent', () => {
    const html = renderToString(<CountdownBar leftMs={4500} totalMs={30000} />);
    expect(html).toContain('5s');
    expect(html).toContain('sg-countdown--urgent');
  });

  it('非紧迫态:leftMs=10000 → 10s,无 urgent 类', () => {
    const html = renderToString(<CountdownBar leftMs={10000} totalMs={30000} />);
    expect(html).toContain('10s');
    expect(html).not.toContain('sg-countdown--urgent');
  });

  it('零值态:leftMs=0 → width:0% + zero 类,零 NaN 痕迹(管家钉③ 呈现面)', () => {
    const html = renderToString(<CountdownBar leftMs={0} totalMs={30000} />);
    expect(html).toContain('width:0%');
    expect(html).toContain('sg-countdown--zero');
    expect(html).not.toContain('NaN');
  });

  it('畸形 totalMs=0(防御):零值态不崩,无 NaN', () => {
    const html = renderToString(<CountdownBar leftMs={0} totalMs={0} />);
    expect(html).toContain('sg-countdown--zero');
    expect(html).not.toContain('NaN');
  });
});
