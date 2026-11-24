import { describe, it, expect } from 'vitest';
import {
  emptyJudgeAnimState,
  enqueueJudge,
  judgeAnimExpiredOnTurnAdvance,
} from './judgeAnimation';

/**
 * F011 批1 spec AC-2/AC-6:judgeAfter 事件流 → 判定动画指令(单槽覆盖纯函数)。
 * 钉四规则:①入队即覆盖(单槽,后到优先=最新判定最相关,无队列——与 F009 出牌
 * 队列互不挤占);②判定取消恒等返回(judgeCard 缺失/null 不可呈现,seq 不变=
 * React key 不变不重播,日志面「(判定取消)」兜底信息不丢);③seq 单调递增
 * (驱动 remount 重播);④缺字段防御(owner/success 缺省安全默认)。
 */
describe('F011 批1:judgeAnimation 单槽纯函数', () => {
  it('空闲态入队:带判定牌面即刻成为 current(单槽无队列)', () => {
    const s1 = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p1',
      source: '乐不思蜀',
      success: true,
      judgeCard: { name: '红桃', suit: 'heart', number: 7 },
    });
    expect(s1.current).toEqual({
      seq: 1,
      cardName: '红桃',
      suit: 'heart',
      number: 7,
      success: true,
      ownerId: 'p1',
      source: '乐不思蜀',
    });
    expect(s1.nextSeq).toBe(2);
  });

  it('单槽覆盖:第二判定直接替换 current,后到优先(seq 递增驱动重播)', () => {
    let s = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p1',
      judgeCard: { name: '闪电', suit: 'spade', number: 2 },
    });
    s = enqueueJudge(s, {
      owner: 'p2',
      source: '雷击',
      success: true,
      judgeCard: { name: '梅花', suit: 'club', number: 5 },
    });
    expect(s.current?.ownerId).toBe('p2');
    expect(s.current?.seq).toBe(2);
  });

  it('判定取消恒等返回:judgeCard 缺失/null 引用不变+seq 不变(O-2 同 seq 不重播)', () => {
    const s0 = emptyJudgeAnimState();
    expect(enqueueJudge(s0, { owner: 'p1', source: '乐不思蜀' })).toBe(s0);
    expect(enqueueJudge(s0, { owner: 'p1', judgeCard: null })).toBe(s0);
    expect(enqueueJudge(s0, { owner: 'p1', judgeCard: { suit: 'heart' } })).toBe(s0); // 有花色无牌名=不可呈现
  });

  it('播放中判定取消:不覆盖正在播放的指令(恒等返回)', () => {
    let s = enqueueJudge(emptyJudgeAnimState(), {
      owner: 'p1',
      judgeCard: { name: '红桃', suit: 'heart', number: 3 },
    });
    const before = s;
    s = enqueueJudge(s, { owner: 'p2' }); // 取消事件不挤掉在播判定
    expect(s).toBe(before);
    expect(s.current?.cardName).toBe('红桃');
  });

  it('缺字段防御:owner/success/source 缺省安全默认(引擎 wire 恒带,防御第三方)', () => {
    const s = enqueueJudge(emptyJudgeAnimState(), {
      judgeCard: { name: '黑桃', suit: 'spade', number: 9 },
    });
    expect(s.current?.ownerId).toBe('');
    expect(s.current?.success).toBe(false);
    expect(s.current?.source).toBe('');
    expect(s.current?.number).toBe(9);
  });

  it('OQ1 驻留语义已由 ⑰ 升级:常量废除(瞬闪不可读→中央驻留至回合推进),旧钉退役', () => {
    // 原 OQ1 钉 JUDGE_ANIM_DURATION_MS === 1000 随常量废除退役(红相 commit 留痕);
    // 驻留新契约由 ⑰ describe 块 judgeAnimExpiredOnTurnAdvance 四钉承接
    expect(judgeAnimExpiredOnTurnAdvance('p1', 'p2')).toBe(true);
  });
});

/**
 * ⑰(operator 点名「判定牌看不到具体的点数和花色,把判定牌展示在页面中间吧」)
 * 驻留退役判定——F011 OQ1 预留口子(operator 目验后单点调)兑现:目验结论=
 * 1000ms 瞬闪不可读,升级为中央驻留至回合推进。驻留的解释面是「本回合」判定
 * 语境(如乐不思蜀未命中→该玩家本回合跳过出牌,驻留牌就是「为什么跳过」的
 * 可见解释);下一次判定覆盖由单槽入队既有承接,本函数只钉回合推进的清槽时机。
 */
describe('⑰:判定牌驻留退役判定(回合推进清槽)', () => {
  it('同回合相位迁移不清:judge→draw→play 同主语,判定语境覆盖整回合', () => {
    expect(judgeAnimExpiredOnTurnAdvance('p1', 'p1')).toBe(false);
  });

  it('回合推进清槽:主语变更=上一回合判定语境过期', () => {
    expect(judgeAnimExpiredOnTurnAdvance('p1', 'p2')).toBe(true);
  });

  it('首回合不清:上回合主语 null(开局/复位后)无可清语境', () => {
    expect(judgeAnimExpiredOnTurnAdvance(null, 'p1')).toBe(false);
  });

  it('防御面:turnPlayer 缺失(wire 异常)不清不推进', () => {
    expect(judgeAnimExpiredOnTurnAdvance('p1', undefined)).toBe(false);
  });
});
