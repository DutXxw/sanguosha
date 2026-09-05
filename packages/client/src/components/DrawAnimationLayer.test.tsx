import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';

/**
 * F013 批B:摸牌动画层渲染契约(renderToString 零 jsdom——项目测试文化,F011 同款)。
 * 钉五面:①空闲零 DOM 足迹;②牌背数量=count(OQ4 错峰逐张);③目标座位 data 属性
 * 契约(data-draw-player——DOM 查询锚与 PlayerSeat data-player-id 呼应);④全程
 * face-down(牌背类,无牌面信息——operator「牌面是暗着的」,含自己摸牌);⑤装饰层
 * aria-hidden(信息走日志面 formatDrawLog)。
 * 坐标实测(measureSeatCenterOffset)依赖 DOM,SSR 下 target=null 落缺省 0px
 * (容器中央即牌堆示意位起点)——坐标透传面由浏览器运行时承担,接线保真=
 * review 亲验+实机目验(001753 校准口径)。
 */
import { DrawAnimationLayer } from './DrawAnimationLayer';
import { emptyDrawAnimState, enqueueDraw } from '../drawAnimation';

describe('F013 批B:DrawAnimationLayer 渲染契约', () => {
  it('空闲态渲染 null(零 DOM 足迹)', () => {
    const html = renderToString(<DrawAnimationLayer anim={emptyDrawAnimState()} />);
    expect(html).not.toContain('sg-draw-anim');
  });

  it('播放态:牌背数量=count(2 张=2 个 data-draw-card,OQ4 错峰逐张)', () => {
    const anim = enqueueDraw(emptyDrawAnimState(), { player: 'p1', count: 2 });
    const html = renderToString(<DrawAnimationLayer anim={anim} />);
    expect(html).toContain('sg-draw-anim');
    expect(html.match(/data-draw-card=/g)?.length).toBe(2);
  });

  it('目标座位 data 属性契约:data-draw-player=摸牌者 id(DOM 查询锚)', () => {
    const anim = enqueueDraw(emptyDrawAnimState(), { player: 'p2', count: 1 });
    const html = renderToString(<DrawAnimationLayer anim={anim} />);
    expect(html).toContain('data-draw-player="p2"');
  });

  it('全程 face-down:牌背视觉类 sg-card-back,零牌面信息(operator「牌面是暗着的」)', () => {
    const anim = enqueueDraw(emptyDrawAnimState(), { player: 'p1', count: 3 });
    const html = renderToString(<DrawAnimationLayer anim={anim} />);
    expect(html.match(/sg-card-back/g)?.length).toBe(3);
    // 泄漏面呼应:动画层无任何牌名/花色文本节点(牌面只在 game:state 手牌区)
    expect(html).not.toContain('data-judge-card');
  });

  it('装饰层 aria-hidden + 错峰 delay 内联契约(第 2 张 delay 150ms)', () => {
    const anim = enqueueDraw(emptyDrawAnimState(), { player: 'p1', count: 2 });
    const html = renderToString(<DrawAnimationLayer anim={anim} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('animation-delay:0ms');
    expect(html).toContain('animation-delay:150ms');
  });
});
