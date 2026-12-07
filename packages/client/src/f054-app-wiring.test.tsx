// @vitest-environment jsdom
/**
 * F054 App 接线契约钉(N2,回审 000173 新修单;R1 确认门成员轴钉,预审 000196 补)——
 * 真实 <App /> 挂载(jsdom)。
 *
 * 守护面(两处接线此前零守护,砍掉任一处 client 全量仍全绿——reviewer 隔离树刀验):
 * - handlePlayerSelect 候选集镜像门(拒入/放行取消):AC-10a/b + N1a
 * - 确认门成员轴(isChooseTargetSelectionValid):直塞候选外选区(计数满足但成员越界,
 *   UI 级不可达只能 store 注入,模拟未来新路径)→ 确认零提交
 * - N1 残留选区死锁修复面:窗挂载清选区(N1a/N1b)+ promptClosed 清(N1c)
 * - 存量窗零迁移:无候选集窗(雷击族)不受镜像门约束
 * - 选区存活边界:窗存活期非窗事件不清选区;窗间状态不泄漏(真实 poll 事件序)
 *
 * 环境事实:本机全局 NODE_ENV=production 会让 externalized CJS react 加载生产构建
 * (无 act 导出)→ jsdom 挂载必撞 `(0, act) is not a function`。已由 vite.config.ts
 * test.env 在 config 层钉死 NODE_ENV='test'(预审 nit-b 修法),裸 `pnpm test` 可用。
 *
 * jsdom 桩(零新增依赖):fetch(路由 /api/*)、Element.scrollIntoView(GameLog
 * useEffect 调用,jsdom 25 未实现)。socket.io-client 仅 import 未连接,无需桩。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';
import { useGameStore, type PlayerState } from './gameStore';
import type { GamePrompt } from './socketClient';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
// jsdom 25 无 Element.scrollIntoView;GameLog 的 useEffect 每次日志变更都调
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = function () {
    /* no-op */
  };
}

const HEROES = [
  { id: 'liubei', name: '刘备', faction: 'shu', maxHp: 4, skills: [{ id: 'rende', name: '仁德', description: '', type: 'active' }] },
  { id: 'guanyu', name: '关羽', faction: 'shu', maxHp: 4, skills: [{ id: 'wusheng', name: '武圣', description: '', type: 'active' }] },
  { id: 'zhangfei', name: '张飞', faction: 'shu', maxHp: 4, skills: [{ id: 'paoxiao', name: '咆哮', description: '', type: 'passive' }] },
  { id: 'zhugeliang', name: '诸葛亮', faction: 'shu', maxHp: 3, skills: [{ id: 'guanxing', name: '观星', description: '', type: 'active' }] },
  { id: 'zhaoyun', name: '赵云', faction: 'shu', maxHp: 4, skills: [{ id: 'longdan', name: '龙胆', description: '', type: 'active' }] },
];
const HERO_IDS = HEROES.map((h) => h.id);

const mkPlayers = (): PlayerState[] =>
  HERO_IDS.map((heroId, i) => ({
    id: `p${i}`,
    name: `玩家${i}`,
    heroId,
    faction: 'shu',
    hp: 4,
    maxHp: 4,
    hand: [],
    handCount: 0,
    equip: [],
    judgeCards: [],
    isCurrentPlayer: i === 0,
  }));

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

let actionBodies: Array<{ playerId: string; action: unknown }> = [];
let pollEvents: unknown[] = [];
let pollCount = 0;

const fetchMock = vi.fn(async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : (input?.url ?? String(input));
  if (url.endsWith('/health')) return json({ ok: true });
  if (url.endsWith('/api/heroes')) return json(HEROES);
  if (url.endsWith('/api/rooms')) return json({ rooms: [] });
  if (url.endsWith('/api/debug/enabled')) return json({ enabled: false });
  if (url.endsWith('/api/offline/start')) return json({ success: true });
  if (url.includes('/api/offline/state/')) {
    pollCount += 1;
    const events = pollEvents;
    pollEvents = [];
    return json({ state: { players: mkPlayers(), currentPlayerId: 'p0', currentPhase: 'play' }, events });
  }
  if (url.endsWith('/api/offline/action')) {
    actionBodies.push(init?.body ? JSON.parse(init.body) : { playerId: '', action: null });
    return json({ success: true });
  }
  return json({});
});

const fenweiPrompt: GamePrompt = {
  type: 'chooseTarget',
  message: '是否发动【奋威】',
  minTargets: 1,
  maxTargets: 3,
  allowSelfTarget: true,
  candidateTargetIds: ['p1', 'p2', 'p3'],
  timeout: 30,
  remainingMs: 30000,
};
/** 存量无候选集窗(雷击族)——镜像门零迁移对照组 */
const leijiPrompt: GamePrompt = {
  type: 'chooseTarget',
  message: '【雷击】选择目标',
  minTargets: 1,
  maxTargets: 1,
  timeout: 30,
  remainingMs: 30000,
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

const flush = async (ms = 0) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

async function mountToOffline() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<App />);
  });
  let btn: HTMLButtonElement | undefined;
  for (let i = 0; i < 40; i++) {
    await flush(5);
    btn = Array.from(container.querySelectorAll('button')).find(
      (b) => (b.textContent ?? '').trim() === '开始游戏',
    ) as HTMLButtonElement | undefined;
    if (btn && !btn.disabled) break;
  }
  if (!btn || btn.disabled) throw new Error(`offline start button ${btn ? 'still disabled' : 'not found'}`);
  await act(async () => {
    btn!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await flush(10);
  if (!container.querySelector('.sg-board')) throw new Error('game screen (.sg-board) not rendered after start');
  act(() => {
    useGameStore.setState({
      players: mkPlayers(),
      myPlayerId: 'p2',
      phase: 'play',
      currentPlayerId: 'p0',
      promptQueue: [],
      selectedPlayerIds: [],
      selectedCardId: null,
      gameOver: null,
    });
  });
  await flush(0);
}

const seat = (id: string) =>
  container!.querySelector<HTMLElement>(`.sg-seat[data-player-id="${id}"]`) ??
  container!.querySelector<HTMLElement>(`[data-player-id="${id}"]`);
const click = (el: Element | null | undefined, label: string) => {
  if (!el) throw new Error(`element not found: ${label}`);
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
};
const panelBtn = (text: string) =>
  Array.from(container!.querySelectorAll<HTMLButtonElement>('.sg-panel--skill-target button')).find((b) =>
    (b.textContent ?? '').includes(text),
  );
/** 日志 DOM 面(gameLog 是 App 局部 state,store 不可见;去时间戳前缀) */
const logs = () =>
  Array.from(container!.querySelectorAll('.sg-log__entry')).map((e) =>
    (e.textContent ?? '').replace(/^\s*\d{1,2}:\d{2}(:\d{2})?\s*/, ''),
  );
const sel = () => [...useGameStore.getState().selectedPlayerIds];
const queueLen = () => useGameStore.getState().promptQueue.length;
const actions = () => actionBodies.map((b) => b.action);
const targetedSeats = () =>
  Array.from(container!.querySelectorAll('.sg-seat')).filter((s) =>
    s.classList.contains('sg-seat--targeted'),
  ).length;

beforeEach(() => {
  actionBodies = [];
  pollEvents = [];
  pollCount = 0;
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  useGameStore.getState().resetGame();
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await flush(0);
  if (root) {
    const r = root;
    root = null;
    act(() => r.unmount());
  }
  container?.remove();
  container = null;
});

describe('F054 App 接线契约钉(真实 <App /> 挂载,jsdom)', () => {
  it('AC-10a: 候选内点选→确认→提交 respond+targetIds,选区清空(镜像门放行面)', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    const confirmDisabledBefore = panelBtn('确认发动')?.disabled;
    click(seat('p1'), 'seat p1');
    const selAfterPick = sel();
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(confirmDisabledBefore).toBe(true); // 0 选区时确认禁用(精确计数门)
    expect(selAfterPick).toEqual(['p1']);
    expect(actions()).toEqual([{ type: 'respond', targetIds: ['p1'] }]);
    expect(logs().some((l) => l.includes('技能目标已确认'))).toBe(true);
    expect(sel()).toEqual([]);
    expect(queueLen()).toBe(0);
  });

  it('AC-10b: 候选外点选拒绝并留日志,零提交(镜像门拒入面)', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    click(seat('p0'), 'seat p0');
    await flush(0);
    expect(sel()).toEqual([]);
    expect(actions()).toEqual([]);
    expect(logs().some((l) => l.includes('该目标不在本技能可选范围内'))).toBe(true);
    expect(queueLen()).toBe(1); // 窗未动
  });

  it('N1a: 残留选区(候选外)在窗挂载时被清,确认不可零点击提交,正常流程可用', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().togglePlayerSelection('p0')); // 造残留(候选外)
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    // N1:新窗挂载即清残留——确认 disabled(必须真点),面板不呈现误导性「已选 1/3」
    expect(sel()).toEqual([]);
    expect(panelBtn('确认发动')?.disabled).toBe(true);
    // 清空后 p0 仍是候选外,照拒
    click(seat('p0'), 'seat p0 after mount-clear');
    expect(sel()).toEqual([]);
    // 正常流程可用:点 p1 → 确认 → 提交(死锁出口不再唯一是「放弃」)
    click(seat('p1'), 'seat p1');
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(actions()).toEqual([{ type: 'respond', targetIds: ['p1'] }]);
    expect(sel()).toEqual([]);
    expect(queueLen()).toBe(0);
  });

  it('N1b: 残留选区(候选内)不被预填,陈旧选区不能零点击成为真实技能目标', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().togglePlayerSelection('p3')); // 造残留(候选内)
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    expect(sel()).toEqual([]); // 挂载即清——预填隐患消除
    expect(panelBtn('确认发动')?.disabled).toBe(true); // 不可零点击提交
    // 必须真点 p3 才能确认
    click(seat('p3'), 'seat p3');
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(actions()).toEqual([{ type: 'respond', targetIds: ['p3'] }]);
    expect(sel()).toEqual([]);
  });

  it('N1c: 真实 1s poll 消费 game:promptClosed(timeout) 时同步清选区与座位高亮', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(leijiPrompt)); // 存量无候选集窗
    click(seat('p0'), 'seat p0');
    expect(sel()).toEqual(['p0']);
    pollEvents = [{ event: 'game:promptClosed', data: { reason: 'timeout' } }];
    const before = pollCount;
    for (let i = 0; i < 40 && pollCount === before; i++) await flush(100); // 等真实 poll tick
    expect(pollCount).toBeGreaterThan(before); // 确认真 poll 消费(防空真)
    expect(queueLen()).toBe(0);
    // N1:promptClosed 同步清选区——残留不再滞留到下一窗
    expect(sel()).toEqual([]);
    expect(targetedSeats()).toBe(0); // 座位高亮同步清(陈旧 sg-seat--targeted 消除)
    expect(logs().some((l) => l.includes('应答超时'))).toBe(true);
  });

  it('存量窗零迁移: 无候选集窗(雷击族)点选不受镜像门约束', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(leijiPrompt));
    click(seat('p0'), 'seat p0 (no candidate field)');
    await flush(0);
    expect(sel()).toEqual(['p0']); // 无候选集 → 不拒
    expect(logs().some((l) => l.includes('该目标不在本技能可选范围内'))).toBe(false);
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(actions()).toEqual([{ type: 'respond', targetIds: ['p0'] }]);
  });

  // ───────── R1 确认门成员轴(reviewer 预审 000196 探针改写入库) ─────────
  it('R1 确认门成员轴: 直塞候选外选区(计数满足)→确认=零提交+留日志+窗不动', async () => {
    // N1 修复后候选外选区经 UI 不可达——直塞 store 模拟未来新路径/并发态塞入。
    // 确认门(isChooseTargetSelectionValid)成员轴必须拦住:计数 1/3 满足(计数面放行)
    // 但成员越界(成员面拦截)——KN-RH 刀(确认门退回只看计数)翻红。
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    act(() => useGameStore.setState({ selectedPlayerIds: ['p0'] }));
    expect(panelBtn('确认发动')?.disabled).toBe(false); // 计数面放行(按钮可按)
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(actions()).toEqual([]); // 成员越界:零提交(引擎 AC-8 前的最后 client 门)
    expect(logs().some((l) => l.includes('已取消提交'))).toBe(true);
    expect(queueLen()).toBe(1); // 窗未动
  });

  it('选区存活边界: 窗存活期非窗事件(普通 poll tick)不清选区,确认照常提交', async () => {
    // N1 清选区收口的反向护栏:清只在「窗更替」(enqueue/promptClosed)发生,
    // 窗存活期的普通 poll tick(state 刷新/无关事件)不得误伤在选选区。
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    click(seat('p1'), 'seat p1');
    expect(sel()).toEqual(['p1']);
    pollEvents = [{ event: 'game:draw', data: { player: 'p0', count: 2 } }];
    const before = pollCount;
    for (let i = 0; i < 40 && pollCount < before + 2; i++) await flush(100);
    expect(pollCount).toBeGreaterThanOrEqual(before + 2); // 真实 poll tick 消费(防空真)
    expect(sel()).toEqual(['p1']); // 选区存活
    expect(queueLen()).toBe(1);
    click(panelBtn('确认发动'), 'confirm');
    await flush(0);
    expect(actions()).toEqual([{ type: 'respond', targetIds: ['p1'] }]);
    expect(sel()).toEqual([]);
  });

  it('窗间状态不泄漏: 窗1 选区未提交→超时关闭→窗2 挂载(真实 poll 事件序)→选区/高亮为 0', async () => {
    await mountToOffline();
    act(() => useGameStore.getState().enqueuePrompt(fenweiPrompt));
    click(seat('p1'), 'seat p1');
    click(seat('p2'), 'seat p2');
    expect(sel()).toEqual(['p1', 'p2']);
    // 同一 poll 批:窗1 关闭(timeout)在前、窗2 挂载在后——两道清(关闭清+挂载清)任一
    // 失效都会让窗1 选区泄漏进窗2
    pollEvents = [
      { event: 'game:promptClosed', data: { reason: 'timeout' } },
      { event: 'game:prompt', data: { ...fenweiPrompt, message: '是否发动【奋威】(第二窗)' } },
    ];
    const before = pollCount;
    for (let i = 0; i < 40 && pollCount === before; i++) await flush(100);
    expect(pollCount).toBeGreaterThan(before);
    expect(queueLen()).toBe(1); // 只剩窗2
    expect(sel()).toEqual([]); // 窗1 两目标选区不带入窗2
    expect(targetedSeats()).toBe(0); // 高亮同步清
  });
});
