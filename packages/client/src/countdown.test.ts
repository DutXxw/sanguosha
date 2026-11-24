import { describe, it, expect } from 'vitest';
import {
  URGENT_THRESHOLD_SEC,
  countdownBarSite,
  computeCountdown,
} from './countdown';

/**
 * F045 限时操作倒计时进度条——红相:client 纯函数层钉(spec §3.2,模块未建,导入即红)。
 *
 * B3 定案:倒数数学抽纯函数(props 驱动,零 fake timer 依赖——judgeAnimation.test.ts
 * 仓内形状);hook 退薄壳不单测,契约由本文件 + 组件 renderToString 钉承接。
 *
 * 钉四组:
 * ①countdownBarSite 矩阵——联合 10 窗型逐一钉归位(9 在用 + useSkill 未发射归
 *   strip 防未来启用漏挂,N2 口径),未知窗型 null(零 bar 防御);
 * ②B4 gate 契约(管家红相补钉②)——`remainingMs == null ? null : (MAP[type] ?? null)`
 *   写死在矩阵函数:gate 先于归属矩阵,B4 行(裸 emit 形状)与「未知窗型 null」
 *   走同一返回路径,防实现把 gate 只放组件层;
 * ③computeCountdown 倒数数学——本地接收锚定/偏移免疫(B1 验收钉)/clamp 两界/
 *   ceil 秒/urgent 阈值边界/恰尽零值;
 * ④零/负 remainingMs 防御(管家红相补钉③)——零值态而非 NaN 样式。
 */

/** 公共输入常量(倒数数学与零/负防御两组共用) */
const R = 30000;
const T0 = 1_000_000;

describe('F045:countdownBarSite 窗型→bar 所有者单源矩阵(联合 10 型逐一钉)', () => {
  const stripTypes = [
    'playCard',
    'respondCard',
    'useSkill', // 未发射窗型(N2):仍归 strip 位,防未来启用时漏挂双条
    'discard',
    'chooseTarget',
    'optionalConfirm',
    'chooseSuit',
  ] as const;

  it('strip 位 7 型(GameBoard 默认条所有者)', () => {
    for (const type of stripTypes) {
      expect(countdownBarSite({ type, message: 'x', remainingMs: 30000 } as never)).toBe('strip');
    }
  });

  it('guanxing 位:viewTopRearrange(GuanxingPanel 所有者)', () => {
    expect(
      countdownBarSite({ type: 'viewTopRearrange', message: '观星', remainingMs: 30000 } as never),
    ).toBe('guanxing');
  });

  it('choose-card 位:chooseFromRevealed / chooseFromZone(ChooseCardPanel 所有者)', () => {
    for (const type of ['chooseFromRevealed', 'chooseFromZone'] as const) {
      expect(countdownBarSite({ type, message: 'x', remainingMs: 30000 } as never)).toBe(
        'choose-card',
      );
    }
  });

  it('未知窗型 → null(零 bar 防御:协议未来新增型不渲染幽灵条)', () => {
    expect(countdownBarSite({ type: 'mysteryWindow', message: 'x', remainingMs: 30000 } as never)).toBe(null);
  });
});

describe('F045:B4 gate 契约(管家钉②)——remainingMs 缺席=不可执法窗,矩阵恒 null', () => {
  it('裸 emit 形状(timeout:30 无 remainingMs)已知窗型 → null(离线弃牌提示零假 bar)', () => {
    // OfflineGameMode:524 现场形状:timeout 有值、provider 注入字段缺席
    expect(countdownBarSite({ type: 'discard', message: 'x', timeout: 30 } as never)).toBe(null);
    // 默认条 7/9 窗型同样被 gate 拦住(不是只有专用面板窗型受 gate 管)
    expect(countdownBarSite({ type: 'respondCard', message: 'x', timeout: 30 } as never)).toBe(null);
    expect(countdownBarSite({ type: 'viewTopRearrange', message: 'x', timeout: 30 } as never)).toBe(null);
  });

  it('gate 先于归属矩阵:B4 行与未知窗型走同一 null 返回路径(契约形状,防组件层 gate)', () => {
    // 无 remainingMs 的已知型 → null(gate 拦)
    expect(countdownBarSite({ type: 'playCard', message: 'x', timeout: 30 } as never)).toBe(null);
    // 有 remainingMs 的未知型 → null(矩阵拦)
    expect(countdownBarSite({ type: 'mysteryWindow', message: 'x', remainingMs: 30000 } as never)).toBe(null);
  });

  it('remainingMs 显式 null 同缺席(Gate 用 == null 非严格 !==undefined,null 不渲染)', () => {
    expect(countdownBarSite({ type: 'respondCard', message: 'x', remainingMs: null } as never)).toBe(null);
  });
});

describe('F045:computeCountdown 倒数数学(本地接收锚定,偏移免疫)', () => {
  it('正常倒数:now 递进 → leftMs 递减、fraction 同比、leftSec ceil', () => {
    const s0 = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 });
    const s5 = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + 5000 });
    const s12 = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + 12000 });
    expect(s0.leftMs).toBe(R);
    expect(s0.fraction).toBe(1);
    expect(s5.leftMs).toBe(R - 5000);
    expect(s5.leftSec).toBe(25);
    expect(s12.leftMs).toBe(R - 12000);
    expect(s12.leftSec).toBe(18);
    expect(s12.fraction).toBeCloseTo((R - 12000) / R, 10);
    expect(s12.leftMs).toBeLessThan(s5.leftMs);
  });

  it('时钟偏移钉(B1 验收钉):receivedAt/now 同加 N 分钟 → 输出逐字段不变', () => {
    const OFFSET = 7 * 60 * 1000; // server/client 钟差 7 分钟
    const a = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + 12000 });
    const b = computeCountdown({
      remainingMs: R,
      receivedAtMs: T0 + OFFSET,
      nowMs: T0 + 12000 + OFFSET,
    });
    expect(b).toEqual(a); // 偏移在数学上不可表达
  });

  it('clamp 下界:now 超过 localDeadline → leftMs 0 / fraction 0(窗已尽,不出现负条)', () => {
    const s = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R + 1 });
    expect(s.leftMs).toBe(0);
    expect(s.fraction).toBe(0);
    expect(s.leftSec).toBe(0);
    expect(s.urgent).toBe(true);
  });

  it('clamp 上界:now 早于接收时刻(投递/处理延迟)→ leftMs 封顶 remainingMs(不超窗高估)', () => {
    const s = computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 - 999 });
    expect(s.leftMs).toBe(R);
    expect(s.fraction).toBe(1);
  });

  it('ceil 秒:leftMs=1 → 1s;leftMs 恰尽 → 0s(0 只出现在恰尽边界)', () => {
    expect(computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R - 1 }).leftSec).toBe(1);
    expect(computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R }).leftSec).toBe(0);
    expect(computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R }).leftMs).toBe(0);
  });

  it('urgent 阈值边界:恰 5s 紧迫、6s 不紧迫(URGENT_THRESHOLD_SEC=5 单点,OQ-3 预留)', () => {
    expect(URGENT_THRESHOLD_SEC).toBe(5);
    expect(
      computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R - 5000 }).urgent,
    ).toBe(true);
    expect(
      computeCountdown({ remainingMs: R, receivedAtMs: T0, nowMs: T0 + R - 5001 }).urgent,
    ).toBe(false);
  });
});

describe('F045:computeCountdown 零/负防御(管家钉③——零值态而非 NaN)', () => {
  it('remainingMs=0 → 零值态(fraction 0 / urgent true,无 NaN 样式)', () => {
    const s = computeCountdown({ remainingMs: 0, receivedAtMs: T0, nowMs: T0 });
    expect(s.leftMs).toBe(0);
    expect(s.leftSec).toBe(0);
    expect(s.fraction).toBe(0);
    expect(Number.isNaN(s.fraction)).toBe(false);
    expect(s.urgent).toBe(true);
  });

  it('remainingMs 负值(畸形 wire)→ 同零值态,不产出 NaN/负数', () => {
    const s = computeCountdown({ remainingMs: -123, receivedAtMs: T0, nowMs: T0 + 5000 });
    expect(s.leftMs).toBe(0);
    expect(s.leftSec).toBe(0);
    expect(s.fraction).toBe(0);
    expect(Number.isNaN(s.fraction)).toBe(false);
    expect(Number.isNaN(s.leftMs)).toBe(false);
    expect(s.urgent).toBe(true);
  });
});
