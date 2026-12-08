import React, { useState } from 'react';
import { PlayerSeat } from './PlayerSeat';
import { useGameStore, PlayerState, maskOpponentHand } from '../gameStore';
import { GamePrompt } from '../socketClient';
import { resolveSeatSlots, RingSlot } from '../seatLayout';
import { DamageAnimInstruction } from '../damageAnimation';
import { countdownBarSite } from '../countdown';
import { usePromptCountdown } from '../hooks/usePromptCountdown';
import { CountdownBar } from './CountdownBar';

interface GameBoardProps {
  onCardClick?: (cardId: string) => void;
  onPlayerSelect?: (playerId: string) => void;
  /** operator 6连:装备牌点选(制衡官方含装备区),App 层按座位过滤仅自己生效 */
  onEquipClick?: (playerId: string, cardId: string) => void;
  /** F015:身份局门禁(identity-5/8)——阵亡座位亮身份徽标;KOF/1v1 不呈现(AC-5) */
  showIdentityLabels?: boolean;
  /** F020:掉血受击层指令(单槽,App 双通道入队后按座位比对透传) */
  damageHit?: DamageAnimInstruction | null;
  /** F032 批1: 当前目标轴 eligible 玩家 ID 集(App 推导,空=零高亮常态) */
  eligiblePlayerIds?: string[];
  /** F032 批5: 出牌阶段转化语境批注(cardId→asName,App 按 toolbarHero 聚合;
   *  仅自己座位 HandArea 消费,响应窗语境门控互斥) */
  transformableHints?: Record<string, string>;
  /** F055: 出牌阶段转化批注·装备区(cardId→asName,App playPhaseTransformHints
   *  zone='equip' 聚合;仅自己座位 EquipArea 消费,与手牌聚合同杠位) */
  equipTransformHints?: Record<string, string>;
  /** F032 批6:出牌阶段不可直出置灰(App 层派生,引擎权威面单源) */
  unplayableCardIds?: string[];
}

export const GameBoard: React.FC<GameBoardProps> = ({
  onCardClick,
  onPlayerSelect,
  onEquipClick,
  showIdentityLabels,
  damageHit,
  eligiblePlayerIds,
  transformableHints,
  equipTransformHints,
  unplayableCardIds,
}) => {
  const players = useGameStore((state) => state.players);
  const phase = useGameStore((state) => state.phase);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const myPlayerId = useGameStore((state) => state.myPlayerId);
  const promptQueue = useGameStore((state) => state.promptQueue);
  const selectedCardId = useGameStore((state) => state.selectedCardId);
  const selectedPlayerIds = useGameStore((state) => state.selectedPlayerIds);
  const materialCardIds = useGameStore((state) => state.materialCardIds);
  // operator bug④: 技能 cost 弃牌多选(透传手牌高亮)
  const skillCostCardIds = useGameStore((state) => state.skillCostCardIds);
  // F012 批B: 弃牌多选(透传手牌高亮,仅自己座位 HandArea 消费)
  const discardSelection = useGameStore((state) => state.discardSelection);
  // F041:身份标注(本人私有,playerId→身份词;不入 gameStore/协议——单局内存,
  // GameBoard 卸载=换局自动清,零泄露面零 stale 键;刷新/重连丢失为 v1 已知限制)
  const [annotations, setAnnotations] = useState<Record<string, string>>({});

  const maskedPlayers = maskOpponentHand(players, myPlayerId);
  const playersWithCurrent = maskedPlayers.map((p) => ({
    ...p,
    isCurrentPlayer: p.id === currentPlayerId,
  }));

  // 体验优化⑨:环形排布(参考原版坐一圈,self 底部,1v1/KOF 上下对面)。
  // 回落面(空数组)=旧平铺网格:myPlayerId 缺失/不在局内、1 人局、>8 人局。
  const seatSlots = resolveSeatSlots(players, myPlayerId);
  const ringLayout = seatSlots.length > 0;
  const slotByPlayerId = new Map<string, RingSlot>(
    seatSlots.map((s) => [s.playerId, s.slot]),
  );

  const currentPrompt: GamePrompt | null = promptQueue[0] || null;
  // F045:队首窗倒计时(薄壳捕获接收时刻+interval,数学单源 computeCountdown;
  // B4 gate=remainingMs 缺席恒 null)
  const countdown = usePromptCountdown(currentPrompt);
  const needsTarget = currentPrompt?.type === 'chooseTarget' ||
    (currentPrompt?.minTargets && currentPrompt.minTargets > 0);
  // F001 #9:观星窗由 GuanxingPanel 专用渲染(App 层挂载),此处隐藏默认 prompt 条避免重复
  // operator 6连:选牌窗同款由 ChooseCardPanel 专用渲染
  const showDefaultPrompt = !!currentPrompt &&
    currentPrompt.type !== 'viewTopRearrange' &&
    currentPrompt.type !== 'chooseFromRevealed' &&
    currentPrompt.type !== 'chooseFromZone';

  return (
    <div className="sg-board">
      <div className="sg-board__header">
        <h2>三国杀 Online</h2>
        <div className="sg-board__phase">当前阶段: <strong>{phase}</strong></div>
      </div>

      {showDefaultPrompt && (
        <div className="sg-prompt">
          <div className="sg-prompt__title">
            {currentPrompt.message}
            {promptQueue.length > 1 && (
              <span className="sg-prompt__queue">
                (队列: {promptQueue.length})
              </span>
            )}
          </div>
          <div className="sg-prompt__meta">
            类型: {currentPrompt.type}
            {currentPrompt.cardFilter && (
              <span> | 筛选: {JSON.stringify(currentPrompt.cardFilter)}</span>
            )}
            {needsTarget && (
              <span> | 需要选择 {currentPrompt.minTargets}-{currentPrompt.maxTargets} 个目标</span>
            )}
          </div>
          {/* F045 strip 位 bar(B2 矩阵:仅本站点所有者窗型渲染,双条结构性不可表达) */}
          {countdownBarSite(currentPrompt) === 'strip' && countdown && (
            <CountdownBar leftMs={countdown.leftMs} totalMs={currentPrompt.remainingMs ?? 0} />
          )}
          {(needsTarget || selectedPlayerIds.length > 0) && (
            <div className="sg-prompt__meta-hint">
              {selectedPlayerIds.length > 0 ? `已选目标: ${selectedPlayerIds.join(', ')}` : '点击玩家头像选择目标'}
            </div>
          )}
        </div>
      )}

      <div className={ringLayout ? 'sg-board__ring' : 'sg-board__grid'}>
        {playersWithCurrent.map((player) => (
          <PlayerSeat
            key={player.id}
            player={player as PlayerState}
            isSelf={player.id === myPlayerId}
            style={ringLayout ? { gridArea: slotByPlayerId.get(player.id) } : undefined}
            onCardClick={onCardClick}
            selectedCardId={selectedCardId}
            targeted={selectedPlayerIds.includes(player.id)}
            eligible={eligiblePlayerIds?.includes(player.id) ?? false}
            materialCardIds={materialCardIds}
            skillCostCardIds={skillCostCardIds}
            discardCardIds={discardSelection}
            transformableHints={transformableHints}
            equipTransformHints={equipTransformHints}
            unplayableCardIds={unplayableCardIds}
            onEquipClick={onEquipClick ? (cardId) => onEquipClick(player.id, cardId) : undefined}
            currentPrompt={currentPrompt}
            disconnected={(player as any).disconnected}
            showIdentityLabels={showIdentityLabels}
            annotation={annotations[player.id] ?? null}
            onAnnotate={
              showIdentityLabels
                ? (label) =>
                    setAnnotations((prev) => {
                      const next = { ...prev };
                      if (label === null) delete next[player.id];
                      else next[player.id] = label;
                      return next;
                    })
                : undefined
            }
            hitFx={damageHit && damageHit.playerId === player.id ? damageHit : null}
            onClick={() => onPlayerSelect?.(player.id)}
          />
        ))}
      </div>
    </div>
  );
};
