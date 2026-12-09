// @vitest-environment jsdom
/**
 * F055 回审修单批 client 两处(B4a/B4b,reviewer 000266 探针实证)——真实 <App />
 * 挂载(jsdom,基建同 f054-app-wiring)。
 *
 * - B4a:装备区选中牌 × 无转化声明 → 出牌按钮快路径**拒发**(裸 playCard 正好踩
 *   引擎 B2 旧复制洞;引擎已 gate 修复,本钉守「UI 不发出注定失败的载荷」+日志
 *   引导「当X使用」两步。伪造载荷防线=引擎单点权威,本钉是纵深防御非授权面)
 * - B4a 对照钉(绿):合法两步(选装备→点「当过拆」→出牌)照发 asCardName='过河拆桥'
 * - B4b:chooseTarget 窗挂起期点装备 → **不选中**(旧码窗态未判:skill-cost 与
 *   respondCard 两分支在上方分流后,窗态直落出牌阶段分支被选中;挂起窗语境的选区
 *   与快路径正交=误选残留,窗关后残留 selectedCardId 还能再踩快路径)
 *
 * 环境事实:vite.config.ts test.env 钉 NODE_ENV='test'(nit-b 修法);jsdom 桩
 * scrollIntoView(GameLog useEffect);socket.io-client 仅 import 未连接。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';
import { useGameStore, type PlayerState } from './gameStore';
import type { GamePrompt } from './socketClient';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = function () {
    /* no-op */
  };
}

const QIXI_AXES = [{ asName: '过河拆桥', color: 'black', zones: ['hand', 'equip'] }];
const HEROES = [
  { id: 'ganning', name: '甘宁', faction: 'wu', maxHp: 4, skills: [{ id: 'qixi', name: '奇袭', description: '', type: 'active', transformAxes: QIXI_AXES }] },
  { id: 'caocao', name: '曹操', faction: 'wei', maxHp: 4, skills: [{ id: 'jianxiong', name: '奸雄', description: '', type: 'passive' }] },
  { id: 'sunquan', name: '孙权', faction: 'wu', maxHp: 4, skills: [{ id: 'jiuyuan', name: '救援', description: '', type: 'passive' }] },
  { id: 'zhaoyun', name: '赵云', faction: 'shu', maxHp: 4, skills: [{ id: 'longdan', name: '龙胆', description: '', type: 'active' }] },
  { id: 'huatuo', name: '华佗', faction: 'qun', maxHp: 3, skills: [{ id: 'jiji', name: '急救', description: '', type: 'active' }] },
];
const HERO_IDS = HEROES.map((h) => h.id);

const mkPlayers = (): PlayerState[] =>
  HERO_IDS.map((heroId, i) => ({
    id: `p${i}`,
    name: `玩家${i}`,
    heroId,
    faction: 'wu',
    hp: 4,
    maxHp: 4,
    hand: [],
    handCount: 0,
    equip:
      i === 0
        ? [{ id: 'eq1', name: '青釭剑', type: 'equip' as const, subType: 'weapon', suit: 'spade' as const, number: 6 }]
        : [],
    judgeCards: [],
    isCurrentPlayer: i === 0,
  }));

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

let actionBodies: Array<{ playerId: string; action: unknown }> = [];

const fetchMock = vi.fn(async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : (input?.url ?? String(input));
  if (url.endsWith('/health')) return json({ ok: true });
  if (url.endsWith('/api/heroes')) return json(HEROES);
  if (url.endsWith('/api/rooms')) return json({ rooms: [] });
  if (url.endsWith('/api/debug/enabled')) return json({ enabled: false });
  if (url.endsWith('/api/offline/start')) return json({ success: true });
  if (url.includes('/api/offline/state/')) {
    return json({ state: { players: mkPlayers(), currentPlayerId: 'p0', currentPhase: 'play' }, events: [] });
  }
  if (url.endsWith('/api/offline/action')) {
    actionBodies.push(init?.body ? JSON.parse(init.body) : { playerId: '', action: null });
    return json({ success: true });
  }
  return json({});
});

const chooseTargetPrompt: GamePrompt = {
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
  if (!container.querySelector('.sg-board')) throw new Error('game screen not rendered after start');
  act(() => {
    useGameStore.setState({
      players: mkPlayers(),
      myPlayerId: 'p0',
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

const click = (el: Element | null | undefined, label: string) => {
  if (!el) throw new Error(`element not found: ${label}`);
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
};
const selfEquipCard = () => container!.querySelector('.sg-seat[data-player-id="p0"] .sg-zone .sg-card');
const playBtn = () =>
  container!.querySelector<HTMLButtonElement>('.sg-toolbar__btn--primary');
const transformBtn = () =>
  Array.from(container!.querySelectorAll<HTMLButtonElement>('.sg-toolbar button')).find((b) =>
    (b.textContent ?? '').includes('当过河拆桥'),
  );
const logs = () =>
  Array.from(container!.querySelectorAll('.sg-log__entry')).map((e) =>
    (e.textContent ?? '').replace(/^\s*\d{1,2}:\d{2}(:\d{2})?\s*/, ''),
  );
const playActions = () =>
  actionBodies.map((b) => b.action as { type?: string }).filter((a) => a?.type === 'playCard');

beforeEach(() => {
  actionBodies = [];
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

describe('F055 修单批 B4a:装备区选中牌快路径拒发', () => {
  it('红(砚砚 B4a 实证):选装备→直接点出牌 → 裸 playCard 拒发+日志引导(旧码照发,踩引擎 B2 旧洞)', async () => {
    await mountToOffline();
    click(selfEquipCard(), 'self equip card');
    expect(useGameStore.getState().selectedCardId).toBe('eq1'); // zones 轴命中,可选中(F055 既有行为)

    click(playBtn(), '出牌 button');

    await flush(0);
    expect(playActions()).toHaveLength(0); // 旧码 1 条裸 playCard(无 asCardName)
    expect(logs().some((l) => l.includes('当X使用'))).toBe(true); // 引导两步路径
    expect(useGameStore.getState().selectedCardId).toBe('eq1'); // 选区保留(玩家可继续走两步)
  });

  it('钉(对照·合法两步照发):选装备→点「当过拆」→出牌 → asCardName 提交链不受扰', async () => {
    await mountToOffline();
    click(selfEquipCard(), 'self equip card');
    click(transformBtn(), '当过拆 transform button');
    click(playBtn(), '出牌 button');

    await flush(0);
    expect(playActions()).toHaveLength(1);
    expect((playActions()[0] as { asCardName?: string }).asCardName).toBe('过河拆桥');
  });

  it('钉(手牌直出不扰):手牌真名出牌无 asCardName 照发(B4a gate 只拦装备区选中)', async () => {
    await mountToOffline();
    act(() => {
      useGameStore.setState({
        players: mkPlayers().map((p, i) =>
          i === 0
            ? { ...p, equip: [], hand: [{ id: 'h1', name: '杀', type: 'basic' as const, suit: 'spade' as const, number: 7 }] }
            : p,
        ),
        selectedCardId: null,
      });
    });
    await flush(0);
    click(container!.querySelector('.sg-hand .sg-card'), 'hand card');
    click(playBtn(), '出牌 button');

    await flush(0);
    expect(playActions()).toHaveLength(1); // 手牌路径零迁移
    expect((playActions()[0] as { asCardName?: string }).asCardName).toBeUndefined();
  });
});

describe('F055 修单批 B4b:窗挂起期装备选择拒', () => {
  it('红(砚砚 B4b 实证):chooseTarget 窗挂起期点装备 → 不选中+日志(旧码照选)', async () => {
    await mountToOffline();
    act(() => {
      useGameStore.setState({ promptQueue: [chooseTargetPrompt] });
    });
    await flush(0);

    click(selfEquipCard(), 'self equip card with pending prompt');

    expect(useGameStore.getState().selectedCardId).toBeNull(); // 旧码 'eq1'(窗态未判被选中)
    expect(logs().some((l) => l.includes('询问窗'))).toBe(true);
  });

  it('钉(窗清后恢复可选):promptQueue 清空 → 点装备照常选中(F055 既有行为零迁移)', async () => {
    await mountToOffline();
    click(selfEquipCard(), 'self equip card no prompt');
    expect(useGameStore.getState().selectedCardId).toBe('eq1');
  });
});
