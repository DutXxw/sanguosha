import React from 'react';
import { formatIdentityLabel } from '../gameOverUi';

/**
 * F041:身份标注(阵亡前自标 → 阵亡后真身替代)——纯 client 私有状态,
 * 服务器/协议/引擎零改动(AC-5)。地基=防作弊投影蒙版(GameRoom 三放行:
 * 自己‖主公‖isDead,其余 unknown)——阵亡前他人 identity 前端无真值,
 * 标注=本人推断笔记,不广播不入协议载荷(AC-3)。
 */

/** F041 可标注身份全集(v1 不做自由文本;词面与 IDENTITY_LABELS 同源口径) */
export const IDENTITY_ANNO_OPTIONS = ['主公', '忠臣', '反贼', '内奸'] as const;
export type IdentityAnnoLabel = (typeof IDENTITY_ANNO_OPTIONS)[number];

/**
 * F041 标注入口门(纯函数,渲染钉单源):
 * showIdentityLabels(身份局门禁,与 F015 同源——KOF/1v1 不呈现,AC-3)
 * × 非自己座位 × 存活者(阵亡=官方真身替代,标注无意义,AC-2)
 * × 真身不可见(存活者 formatIdentityLabel 出词=权威蒙版放行位即主公,
 *   其身份已真实可见,标注无意义→入口隐藏)。
 */
export const shouldShowAnnoEntry = (
  player: { isSelf: boolean; isDead?: boolean; identity?: string },
  showIdentityLabels?: boolean,
): boolean =>
  !!showIdentityLabels && !player.isSelf && !player.isDead && !formatIdentityLabel(player.identity);

/** F041 标注菜单(四身份+清除;value=当前标注高亮;onSelect(null)=清除) */
export const IdentityAnnotationMenu: React.FC<{
  value?: string;
  onSelect: (label: string | null) => void;
}> = ({ value, onSelect }) => (
  <div className="sg-seat__anno-menu">
    {IDENTITY_ANNO_OPTIONS.map((label) => (
      <button
        key={label}
        className={`sg-seat__anno-opt${value === label ? ' sg-seat__anno-opt--active' : ''}`}
        onClick={() => onSelect(label)}
      >
        {label}
      </button>
    ))}
    <button className="sg-seat__anno-opt sg-seat__anno-opt--clear" onClick={() => onSelect(null)}>
      清除
    </button>
  </div>
);
