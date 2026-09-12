/**
 * 对局工具栏(批②自 App.tsx 拆出,2026-09-02)。
 * 纯展示组件:准备/出牌/当杀/弃牌/技能/跳过/退出的处理器由 App 注入,
 * 门控布尔值(canPlay 等)在 App 侧按原条件计算后传入。
 * 技能目标轴提示复用 skillTargeting 纯函数(与 App 同一单源)。
 * 样式:sg-toolbar*(见 styles/screens.css)。
 */
import { getSkillTargetSpec } from '../skillTargeting';

interface GameToolbarProps {
  modeLabel: string;
  playerId: string;
  canReady: boolean;
  canPlay: boolean;
  asCardMode: boolean;
  showSpear: boolean;
  /** F032 批3:出牌阶段技能转化按钮(选中牌 × HeroInfo transformAxes 推导;缺省=无可用轴不显示) */
  transformLabel?: string;
  transformActive?: boolean;
  onToggleTransform: () => void;
  canDiscard: boolean;
  skills: { id: string; name: string }[];
  selectedSkill: string;
  costCount: number;
  targetCount: number;
  /** 体验优化⑦:respondCard 响应窗活跃——「跳过」禁用(放弃响应走 RespondPanel 专钮,语义分离) */
  respondPromptActive?: boolean;
  /** F012 批B:弃牌多选进度「X/N」(OQ4 定案:工具栏承载,缺省=降级/非弃牌态不显示) */
  discardProgress?: string;
  onReady: () => void;
  onPlayCard: () => void;
  onToggleAsCard: () => void;
  onDiscard: () => void;
  onSkillChange: (skillId: string) => void;
  onUseSkill: () => void;
  onPass: () => void;
  onExit: () => void;
}

export function GameToolbar({
  modeLabel,
  playerId,
  canReady,
  canPlay,
  asCardMode,
  showSpear,
  transformLabel,
  transformActive = false,
  onToggleTransform,
  canDiscard,
  skills,
  selectedSkill,
  costCount,
  targetCount,
  respondPromptActive = false,
  discardProgress,
  onReady,
  onPlayCard,
  onToggleAsCard,
  onDiscard,
  onSkillChange,
  onUseSkill,
  onPass,
  onExit,
}: GameToolbarProps) {
  const skillSpec = getSkillTargetSpec(selectedSkill);
  return (
    <div className="sg-toolbar">
      <button className="sg-toolbar__btn" onClick={onReady} disabled={!canReady}>
        准备
      </button>
      <button className="sg-toolbar__btn sg-toolbar__btn--primary" onClick={onPlayCard} disabled={!canPlay}>
        出牌{asCardMode ? '(当杀)' : transformActive && transformLabel ? `(${transformLabel})` : ''}
      </button>
      {transformLabel && (
        <button
          className={`sg-toolbar__btn${transformActive ? ' is-active' : ''}`}
          onClick={onToggleTransform}
          title={`技能转化:将选中的这张牌当${transformLabel.slice(1)}使用(单素材,合法性引擎权威校验)`}
        >
          {transformActive ? '退出转化' : transformLabel}
        </button>
      )}
      {showSpear && (
        <button
          className={`sg-toolbar__btn${asCardMode ? ' is-active' : ''}`}
          onClick={onToggleAsCard}
          title="丈八蛇矛:两张手牌当杀使用。先选一张主卡,再点此按钮进入当杀模式,然后点另一张手牌作素材"
        >
          {asCardMode ? '退出当杀' : '当杀(蛇矛)'}
        </button>
      )}
      <button
        className="sg-toolbar__btn"
        onClick={onDiscard}
        disabled={!canDiscard}
        title="operator bug③:只有弃牌阶段(轮到自己)可以主动弃牌;F012:选中数需恰好等于需弃张数"
      >
        弃牌{discardProgress ? ` (${discardProgress})` : ''}
      </button>
      <select
        className="sg-toolbar__select"
        value={selectedSkill}
        onChange={(e) => onSkillChange(e.target.value)}
      >
        <option value="">技能...</option>
        {skills.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      <button
        className="sg-toolbar__btn"
        onClick={onUseSkill}
        disabled={!selectedSkill}
        title={selectedSkill ? '选牌可多选:点手牌加入/移出(cost 弃牌类技能如制衡)' : undefined}
      >
        使用技能{selectedSkill && costCount > 0 ? `(已选${costCount}张)` : ''}
        {selectedSkill && targetCount > 0 ? `(目标${targetCount}个)` : ''}
      </button>
      {/* 甲·离间:带目标规格技能的操作提示(点击序即协议序) */}
      {skillSpec && (
        <span className="sg-toolbar__hint">{skillSpec.hint}</span>
      )}
      {/* 体验优化⑦:响应窗活跃时禁用——放弃响应请用响应面板专钮,不再语义混用 */}
      <button
        className="sg-toolbar__btn"
        onClick={onPass}
        disabled={respondPromptActive}
        title={respondPromptActive ? '响应询问进行中——请在响应面板放弃响应' : undefined}
      >
        跳过
      </button>
      <button className="sg-toolbar__btn sg-toolbar__spacer" onClick={onExit}>
        ← 退出
      </button>
      <span className="sg-toolbar__meta">
        {modeLabel} | 玩家: {playerId || '...'}
      </span>
    </div>
  );
}
