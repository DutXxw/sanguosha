import React from 'react';
import { getHeroById } from '@sanguosha/engine';
import { HandArea } from './HandArea';
import { JudgeArea } from './JudgeArea';
import { EquipArea } from './EquipArea';
import { HeroArt } from './HeroArt';
import { PlayerState } from '../gameStore';
import { GamePrompt } from '../socketClient';
import { FACTION_COLORS } from '../types';
import { formatIdentityLabel } from '../gameOverUi';
import { shouldShowAnnoEntry, IdentityAnnotationMenu } from './identityAnnotation';

interface PlayerSeatProps {
  player: PlayerState;
  isSelf: boolean;
  onCardClick?: (cardId: string) => void;
  selectedCardId?: string | null;
  /** F001 #6: 该座位被选为出牌目标(绿色高亮) */
  targeted?: boolean;
  /** F032 批1: 该座位在当前技能目标轴 eligible 集内(琥珀呼吸光,点必中引导;
   *  推导=isPlayerEligibleForTargetSpec 纯函数,镜像点击四轴+isDead 门) */
  eligible?: boolean;
  /** F001 #6: 蛇矛当杀模式素材卡 ID(透传 HandArea 高亮) */
  materialCardIds?: string[];
  /** operator bug④: 技能 cost 弃牌多选已选卡 ID(透传 HandArea 高亮) */
  skillCostCardIds?: string[];
  /** F012 批B: 弃牌阶段多选已选卡 ID(透传 HandArea 高亮) */
  discardCardIds?: string[];
  /** F032 批5: 出牌阶段转化语境批注(cardId→asName,仅自己座位 HandArea 消费) */
  transformableHints?: Record<string, string>;
  /** F055: 出牌阶段转化批注·装备区(仅自己座位 EquipArea 消费,与手牌聚合同杠位) */
  equipTransformHints?: Record<string, string>;
  /** F032 批6:出牌阶段不可直出置灰(HandArea 透传) */
  unplayableCardIds?: string[];
  /** operator 6连:装备牌点选(制衡官方含装备区,仅自己座位生效) */
  onEquipClick?: (cardId: string) => void;
  disabled?: boolean;
  onClick?: () => void;
  currentPrompt?: GamePrompt | null;
  disconnected?: boolean;
  /** F015:身份局门禁(identity-5/8)——阵亡座位亮身份徽标;KOF/1v1 不呈现(AC-5) */
  showIdentityLabels?: boolean;
  /** F041:本人标注身份(阵亡前呈现,真身替代后不再渲染;null/缺省=无标注) */
  annotation?: string | null;
  /** F041:标注选择回调(四身份之一或 null=清除);缺省=入口不呈现 */
  onAnnotate?: (label: string | null) => void;
  /** F020:掉血受击层指令(单槽,GameBoard 按 playerId 比对透传;null=常态零渲染) */
  hitFx?: { seq: number; amount: number } | null;
  /** 体验优化⑨:环形排布槽位定位(grid-area,由 GameBoard 传 seatLayout 解析值) */
  style?: React.CSSProperties;
}

/**
 * 批④(体验优化④):武将悬停 tooltip。
 * 单源=engine standardHeroes 技能描述(F003 DSL 数据),client 零拷贝;
 * 武将中文名同源取自 registry(收编旧 client 本地 HERO_NAMES 冗余映射,防两处漂移);
 * 未知 heroId 回退 undefined/原 id → 静默降级。
 */
export const formatHeroTip = (heroId: string): string | undefined => {
  const hero = getHeroById(heroId);
  if (!hero) return undefined;
  return hero.skills.map((s) => `【${s.name}】${s.description}`).join('\n');
};

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  isSelf,
  onCardClick,
  selectedCardId,
  targeted,
  eligible,
  materialCardIds,
  skillCostCardIds,
  discardCardIds,
  transformableHints,
  equipTransformHints,
  unplayableCardIds,
  onEquipClick,
  disabled,
  onClick,
  currentPrompt,
  disconnected,
  showIdentityLabels,
  annotation,
  onAnnotate,
  hitFx,
  style,
}) => {
  const factionColor = FACTION_COLORS[player.faction] || '#999';
  const heroName = getHeroById(player.heroId)?.name ?? player.heroId;
  // F041:标注菜单开合(纯 UI 瞬态,不入任何 store/协议)
  const [annoOpen, setAnnoOpen] = React.useState(false);

  // 批①样式层迁移:状态走语义类(is-*),表现收敛到 styles/game.css;
  // 势力色是动态值,avatar 背景保留内联
  const seatClasses = [
    'sg-seat',
    targeted ? 'sg-seat--targeted' : player.isCurrentPlayer ? 'sg-seat--current' : '',
    eligible ? 'sg-seat--eligible' : '',
    onClick ? 'sg-seat--clickable' : '',
    disconnected ? 'sg-seat--disconnected' : '',
    isSelf ? 'sg-seat--self' : '',
    // F040:阵亡置灰(operator 000426)——isDead 单源驱动(AC-1/AC-4 无 mode 门禁),
    // 缺省 undefined 不落类(AC-3 旧载荷零渲染变化);呈现本体在 game.css
    player.isDead ? 'sg-seat--dead' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={seatClasses} data-player-id={player.id} onClick={onClick} style={style}>
      <div className="sg-seat__header">
        <div className="sg-seat__identity">
          <div className="sg-seat__avatar" style={{ background: factionColor }}>
            {/* F019 批1:注册武将渲染纹章(反白),未注册回退势力首字母(原形态) */}
            <HeroArt heroId={player.heroId} fallback={player.faction.charAt(0).toUpperCase()} />
            {/* F020:掉血受击层(key=seq remount 重播,amount→power 时长反比);
                aria-hidden 纯装饰——信息权威=HP 数字+日志 formatDamageLog(F009 原则) */}
            {hitFx && (
              <span
                key={hitFx.seq}
                className="sg-seat__hit"
                aria-hidden="true"
                style={{ ['--sg-hit-power' as string]: String(hitFx.amount) }}
              />
            )}
          </div>
          <div>
            <div className="sg-seat__name">{player.name}</div>
            <div className="sg-seat__hero" data-tip={formatHeroTip(player.heroId)}>
              {heroName}
            </div>
          </div>
        </div>
        <div className="sg-seat__status">
          <div className="sg-seat__hp">
            HP: {player.hp}/{player.maxHp}
          </div>
          {disconnected && (
            <div className="sg-seat__badge sg-seat__badge--disconnected">断线</div>
          )}
          {player.isCurrentPlayer && !disconnected && (
            <div className="sg-seat__badge sg-seat__badge--current">当前回合</div>
          )}
          {player.isChained && (
            <div className="sg-seat__badge sg-seat__badge--chained" title="连环状态：受到属性伤害将传导至其他横置角色">🔗连环</div>
          )}
          {/* F036 批4a:翻面状态 v1 最简徽标(背面朝上→其回合开始前翻回正面并跳过该回合)。
              isDead 双条件=死亡防御钉(官方死亡=武将牌重置,翻面随死亡解除,engine killPlayer
              已复位——前端镜像不变量,防异常载荷) */}
          {!player.isDead && player.isTurnedOver && (
            <div className="sg-seat__badge sg-seat__badge--turnedover" title="武将牌背面朝上：其回合开始前翻回正面并跳过该回合">背面朝上</div>
          )}
          {showIdentityLabels && player.isDead && formatIdentityLabel(player.identity) && (
            // F015:阵亡亮身份(operator 12:46 诉求)——官方死亡即亮身份牌。
            // 双条件渲染:isDead(死亡事实) × identity 有词(在线防作弊投影下
            // 仅死亡者/自己/主公为真实值;unknown/缺失时 formatIdentityLabel
            // 回退 undefined 不渲染);mode 门禁(AC-5)由 showIdentityLabels 承担
            <div className="sg-seat__badge sg-seat__badge--identity">
              {formatIdentityLabel(player.identity)}
            </div>
          )}
          {shouldShowAnnoEntry({ isSelf, isDead: player.isDead, identity: player.identity }, showIdentityLabels) && onAnnotate && (
            // F041:标注入口——包裹层 stopPropagation 隔离座位 onClick(目标选择
            // 语义,AC-4 不劫持);门禁纯函数 shouldShowAnnoEntry 单源
            <div className="sg-seat__anno-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                className={`sg-seat__anno-btn${annoOpen ? ' sg-seat__anno-btn--open' : ''}`}
                title="标注推断身份(仅本人可见)"
                onClick={() => setAnnoOpen((o) => !o)}
              >
                标
              </button>
              {annoOpen && (
                <IdentityAnnotationMenu
                  value={annotation ?? undefined}
                  onSelect={(label) => {
                    onAnnotate(label);
                    setAnnoOpen(false);
                  }}
                />
              )}
            </div>
          )}
          {!player.isDead && annotation && (
            // F041:本人标注徽标(阵亡前呈现;猜·前缀+虚线样式与官方实线徽标
            // 视觉可区分 AC-1)。真身替代=阵亡后由上方 F015 官方徽标呈现,
            // 标注不再单独渲染(AC-2 真身优先,与 F015 徽标 isDead 条件互补不双显)
            <div className="sg-seat__badge sg-seat__badge--anno">猜·{annotation}</div>
          )}
        </div>
      </div>

      <div className="sg-seat__zones">
        <div className="sg-seat__zone-col">
          <div className="sg-seat__zone-label">装备</div>
          <EquipArea
            equip={player.equip}
            onCardClick={isSelf && onEquipClick ? onEquipClick : undefined}
            skillCostCardIds={skillCostCardIds}
            respondPrompt={isSelf ? currentPrompt : undefined}
            transformHints={isSelf ? equipTransformHints : undefined}
            selectedCardId={selectedCardId}
          />
        </div>
        <div className="sg-seat__zone-col">
          <div className="sg-seat__zone-label">判定</div>
          <JudgeArea cards={player.judgeCards} />
        </div>
      </div>

      <div>
        <div className="sg-seat__zone-label">
          手牌 ({player.handCount ?? player.hand.length})
        </div>
        {isSelf ? (
          <HandArea
            cards={player.hand}
            onCardClick={onCardClick}
            selectedCardId={selectedCardId}
            materialCardIds={materialCardIds}
            skillCostCardIds={skillCostCardIds}
            discardCardIds={discardCardIds}
            transformableHints={transformableHints}
            unplayableCardIds={unplayableCardIds}
            disabled={disabled}
            currentPrompt={currentPrompt}
          />
        ) : (
          // 000244-②:横向裁剪职责收窄到此修饰类——装备/判定区(.sg-zone 基类)
          // 恢复 overflow visible,批④ tooltip 朝上弹层不再被容器裁剪
          <div className="sg-zone sg-zone--clipped">
            {Array.from({ length: player.handCount ?? 0 }).map((_, i) => (
              <div key={i} className="sg-card sg-card-back">
                ?
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};