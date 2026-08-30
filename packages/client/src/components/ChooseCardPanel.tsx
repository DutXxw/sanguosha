import React from 'react';
import type { GamePrompt } from '../socketClient';
import { HAND_RANDOM_PICK } from '@sanguosha/shared';

/**
 * operator 6连 选牌窗:
 * - chooseFromRevealed(五谷丰登):从亮出牌中选一张获得。旧 respondCard 通道语义是
 *   "从手牌出牌",候选牌不在手牌 → 无法应答 → 引擎随机兜底(operator 实测"无法选牌"根因)。
 * - chooseFromZone(过河拆桥/顺手牵羊):点名目标角色可见牌(装备区/判定区);手牌不可见,
 *   官方=随机一张 → "随机手牌"选项(HAND_RANDOM_PICK 哨兵)。
 * 选中合法性(∈候选集/哨兵合法)由引擎权威校验,UI 不做重复校验。
 */

interface ChooseCardPanelProps {
  prompt: GamePrompt;
  onChoose: (cardId: string) => void;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spade: '♠',
  heart: '♥',
  club: '♣',
  diamond: '♦',
};
const SUIT_COLORS: Record<string, string> = {
  spade: '#222',
  club: '#222',
  heart: '#c0392b',
  diamond: '#c0392b',
};

export const ChooseCardPanel: React.FC<ChooseCardPanelProps> = ({ prompt, onChoose }) => {
  const cards = prompt.cards ?? [];
  // P1(review 7d49f7e): 空 visible + allowHandPick(目标只有手牌,前期主路径)不可整体早退——
  // 早退会把"随机手牌"按钮一起吞掉 → 用户无 UI 可点 → 恒 30s 超时引擎随机兜底。
  // 仅"空且无哨兵选项"(无任何可应答动作)才不渲染。
  if (cards.length === 0 && !prompt.allowHandPick) return null;

  const isZone = prompt.type === 'chooseFromZone';
  const handPickOnly = isZone && cards.length === 0 && !!prompt.allowHandPick;

  return (
    <div
      style={{
        background: '#fff8e6',
        border: '1px solid #e67e22',
        borderRadius: '8px',
        padding: '12px',
        marginBottom: '16px',
      }}
    >
      <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
        {isZone ? '🎯 选择一张牌' : '🌾 五谷丰登:选择一张获得的牌'}
      </div>
      <div style={{ fontSize: '12px', color: '#665522', marginBottom: '8px' }}>
        {prompt.message}
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: isZone && prompt.allowHandPick ? '8px' : '0' }}>
        {cards.map((card) => (
          <div
            key={card.id}
            onClick={() => onChoose(card.id)}
            style={{
              minWidth: '64px',
              padding: '8px 6px',
              borderRadius: '6px',
              border: '2px solid #999',
              background: '#fff',
              textAlign: 'center',
              cursor: 'pointer',
              userSelect: 'none',
            }}
            title={card.zone === 'equipment' ? '装备区' : card.zone === 'judge' ? '判定区' : '点击选择'}
          >
            {isZone && card.zone && (
              <div style={{ fontSize: '10px', color: '#888' }}>
                {card.zone === 'equipment' ? '装备区' : '判定区'}
              </div>
            )}
            <div style={{ fontSize: '18px', color: SUIT_COLORS[card.suit] ?? '#222' }}>
              {SUIT_SYMBOLS[card.suit] ?? '?'}{card.number}
            </div>
            <div style={{ fontSize: '13px', fontWeight: 'bold' }}>{card.name}</div>
          </div>
        ))}
      </div>
      {handPickOnly && (
        <div style={{ fontSize: '12px', color: '#8a6d3b', marginBottom: '8px' }}>
          目标没有可见牌（装备区/判定区为空），只能随机抽一张手牌
        </div>
      )}
      {isZone && prompt.allowHandPick && (
        <button
          onClick={() => onChoose(HAND_RANDOM_PICK)}
          style={{
            padding: '6px 16px',
            borderRadius: '6px',
            border: '1px solid #999',
            background: '#fff',
            cursor: 'pointer',
          }}
          title="手牌不可见,官方规则=随机抽一张"
        >
          🎲 随机手牌
        </button>
      )}
    </div>
  );
};
