import React from 'react';
import { Card } from './Card';
import { Card as CardType } from '../socketClient';

interface EquipAreaProps {
  equip?: CardType[];
}

export const EquipArea: React.FC<EquipAreaProps> = ({ equip }) => {
  return (
    <div
      style={{
        display: 'flex',
        gap: '4px',
        padding: '4px',
        background: 'rgba(255, 255, 255, 0.7)',
        borderRadius: '4px',
        minHeight: '100px',
        alignItems: 'center',
      }}
    >
      {!equip || equip.length === 0 ? (
        <div style={{ color: '#999', fontSize: '12px' }}>装备区（空）</div>
      ) : (
        equip.map((card) => (
          <Card key={card.id} card={card} disabled />
        ))
      )}
    </div>
  );
};
