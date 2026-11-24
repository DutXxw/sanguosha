import React, { useMemo, useState } from 'react';
import type { GamePrompt } from '../socketClient';
import { countdownBarSite } from '../countdown';
import { usePromptCountdown } from '../hooks/usePromptCountdown';
import { CountdownBar } from './CountdownBar';

/**
 * F001 #9 观星(viewTopRearrange)交互面板。
 * 交互口径(v1):prompt.cards 最顶在前;点击牌在 顶部/底部 两组间切换归属,
 * 组内顺序=点击进入该组的先后序(可表达"任意顺序放回"官方语义,拖拽重排留待后续)。
 * 划分合法性权威校验在引擎(非法响应零副作用回落),UI 层不做重复校验。
 * 批③:内联样式迁往 styles/game.css(sg-panel/sg-pick-card,与选牌窗共用小卡类)。
 * F037(operator 000335):v1 组内已置入牌无法直接调序(须移出再按序点回)——
 * 每张牌挂 ◀▶ 步进钮(方案A,拖拽留待后续),顶/底两组对称可调;
 * 调序逻辑单源=reorderInGroup 纯函数(相邻交换+边界无操作),组件仅 setState 薄封装。
 * v2 语义注:回底组的牌落在底组末尾(v1=原相对位)——官方「任意顺序放回」
 * 语义下更具表达力,落点由位置标签 底N 明示。
 */

interface GuanxingPanelProps {
  prompt: GamePrompt;
  onSubmit: (topIds: string[], bottomIds: string[]) => void;
  onSkip: () => void;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};

const isRedSuit = (suit: string) => suit === 'heart' || suit === 'diamond';

/**
 * F037 调序单源:order 内 id 与相邻一张交换(prev=前移/更先被判定摸到,next=后移)。
 * 边界(首位 prev/末位 next/id 不在组内)原序返回不可越组;纯函数零突变。
 */
export const reorderInGroup = (
  order: string[],
  id: string,
  dir: 'prev' | 'next',
): string[] => {
  const idx = order.indexOf(id);
  if (idx < 0) return order;
  const to = dir === 'prev' ? idx - 1 : idx + 1;
  if (to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[idx], next[to]] = [next[to], next[idx]];
  return next;
};

export const GuanxingPanel: React.FC<GuanxingPanelProps> = ({ prompt, onSubmit, onSkip }) => {
  const cards = useMemo(() => prompt.cards ?? [], [prompt]);
  // 每张牌归属:'top' | 'bottom'(默认全落底=最小操作语义);两组各维护点击序数组
  const [assign, setAssign] = useState<Record<string, 'top' | 'bottom'>>(
    () => Object.fromEntries(cards.map((c) => [c.id, 'bottom' as const])),
  );
  const [topOrder, setTopOrder] = useState<string[]>([]);
  // F037:底组由"派生原序"升级为"独立序状态"(回底组落末尾,◀▶ 对称可调)
  const [bottomOrder, setBottomOrder] = useState<string[]>(() => cards.map((c) => c.id));
  // F045 guanxing 位 bar(规则 of hooks:须在早退前调用;B4 gate 缺 remainingMs 恒 null)
  const countdown = usePromptCountdown(prompt);

  if (cards.length === 0) return null;

  const toggle = (id: string) => {
    const isTop = assign[id] === 'top';
    setAssign((prev) => ({ ...prev, [id]: isTop ? 'bottom' : 'top' }));
    if (isTop) {
      setTopOrder((order) => order.filter((x) => x !== id));
      setBottomOrder((order) => (order.includes(id) ? order : [...order, id]));
    } else {
      setBottomOrder((order) => order.filter((x) => x !== id));
      setTopOrder((order) => (order.includes(id) ? order : [...order, id]));
    }
  };

  // F037:按当前归属组套用相邻交换(两态数组不变式由 toggle 维持,越组不可能)
  const step = (id: string, dir: 'prev' | 'next') => {
    if (assign[id] === 'top') setTopOrder((order) => reorderInGroup(order, id, dir));
    else setBottomOrder((order) => reorderInGroup(order, id, dir));
  };

  const topIds = topOrder;
  const bottomIds = bottomOrder;

  const renderCard = (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return null;
    const isTop = assign[cardId] === 'top';
    const order = isTop ? topOrder : bottomOrder;
    const pos = order.indexOf(cardId);
    const posLabel = `${isTop ? '顶' : '底'}${pos + 1}`;
    return (
      <div
        key={cardId}
        className={`sg-pick-card${isTop ? ' sg-pick-card--top' : ''}`}
        onClick={() => toggle(cardId)}
        title={isTop ? '点击移到牌堆底' : '点击移到牌堆顶'}
      >
        <div className="sg-pick-card__pos">{posLabel}</div>
        <div className={`sg-pick-card__suit${isRedSuit(card.suit) ? ' sg-pick-card__suit--red' : ''}`}>
          {SUIT_SYMBOLS[card.suit] ?? '?'}{card.number}
        </div>
        <div className="sg-pick-card__name">{card.name}</div>
        {/* F037:组内步进调序(禁用于边界;stopPropagation 防误触组切换) */}
        <div className="sg-pick-card__steps">
          <button
            className="sg-pick-card__step"
            disabled={pos <= 0}
            title="前移(更先被判定/摸到)"
            onClick={(e) => {
              e.stopPropagation();
              step(cardId, 'prev');
            }}
          >
            ◀
          </button>
          <button
            className="sg-pick-card__step"
            disabled={pos < 0 || pos >= order.length - 1}
            title="后移"
            onClick={(e) => {
              e.stopPropagation();
              step(cardId, 'next');
            }}
          >
            ▶
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="sg-panel sg-panel--guanxing">
      <div className="sg-panel__title">
        🌟 观星(观看牌堆顶 {prompt.count ?? cards.length} 张,最顶在最左)
      </div>
      <div className="sg-panel__hint">
        点击牌在 顶部/底部 间切换;◀▶ 组内调序(顶组先被判定/摸到);绿框=放回牌堆顶。
      </div>
      {/* F045 guanxing 位 bar(B2 矩阵单源:仅本站点所有者窗型渲染) */}
      {countdownBarSite(prompt) === 'guanxing' && countdown && (
        <CountdownBar leftMs={countdown.leftMs} totalMs={prompt.remainingMs ?? 0} />
      )}
      <div className="sg-panel__row sg-panel__row--gap-md">
        {cards.map((c) => renderCard(c.id))}
      </div>
      <div className="sg-panel__summary">
        顶组({topIds.length}): {topIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
        <span className="sg-panel__summary-sep">|</span>
        底组({bottomIds.length}): {bottomIds.map((id) => cards.find((c) => c.id === id)?.name).join('、') || '无'}
      </div>
      <div className="sg-panel__actions">
        <button
          className="sg-panel-btn sg-panel-btn--confirm"
          onClick={() => onSubmit(topIds, bottomIds)}
        >
          确认观星
        </button>
        <button className="sg-panel-btn" onClick={onSkip}>
          不发动
        </button>
      </div>
    </div>
  );
};
