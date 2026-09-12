import React from 'react';
import type { GamePrompt } from '../socketClient';

/**
 * 体验优化⑦(BACKLOG,operator 2026-09-04 指示):响应询问窗。
 * 红因(旧码):respondCard 询问(出闪/出桃/无懈/对决出杀)无专门面板——
 * GameToolbar 统一「跳过」按钮兼作放弃响应(语义混用:跳过=出牌阶段跳过 vs
 * 放弃=关窗不作答本次响应)。本窗提供可见的询问话术+需求牌名提示+独立
 * 「放弃响应」按钮;工具栏「跳过」在响应窗活跃时禁用(不再兼作取消)。
 *
 * 应答通道(零改动复用):点手牌对应牌 → 「出牌」按钮(playCard action 被
 * server SocketResponseProvider.handleResponse 拦截转响应,cardFilter 映射
 * responseType);放弃=pass action → resolve none。合法性引擎权威校验。
 * 样式:sg-panel--respond(与观星/选牌窗同族,见 styles/game.css)。
 */

interface RespondPanelProps {
  prompt: GamePrompt;
  onGiveUp: () => void;
  /** F026 批2:窗内技能发动(涅槃濒死窗)——引擎 skillOptions 权威下发,按序渲染按钮 */
  onUseSkill?: (skillId: string) => void;
}

/** cardFilter.types → 中文牌名(引擎 ResponseManager 询问面全集) */
const RESPONSE_CARD_LABELS: Record<string, string> = {
  dodge: '闪',
  slash: '杀',
  peach: '桃',
  wine: '酒', // F010 批1:濒死自救窗(本人) wine 轴
  nullify: '无懈可击',
};

export function formatNeededCards(cardFilter?: GamePrompt['cardFilter']): string {
  const types = cardFilter?.types ?? [];
  if (types.length === 0) return '';
  // F010 批2:'all' 通配(火攻弃牌窗/贯石斧/鬼才)渲染通用话术——带 suits 轴时
  // 提示花色约束,不带则"任意牌"(原样渲染裸 token 'all' 不可读)
  if (types.includes('all')) {
    const suits = cardFilter?.suits ?? [];
    if (suits.length === 0) return '任意牌';
    const suitNames: Record<string, string> = {
      spade: '黑桃',
      heart: '红桃',
      club: '梅花',
      diamond: '方块',
    };
    return `任意牌（限${suits.map((s) => suitNames[s] ?? s).join('/')}）`;
  }
  return types.map((t) => RESPONSE_CARD_LABELS[t] ?? t).join('/');
}

export const RespondPanel: React.FC<RespondPanelProps> = ({ prompt, onGiveUp, onUseSkill }) => {
  const needed = formatNeededCards(prompt.cardFilter);
  return (
    <div className="sg-panel sg-panel--respond">
      <div className="sg-panel__title">🛡️ 响应询问</div>
      <div className="sg-panel__hint">{prompt.message}</div>
      {needed && (
        <div className="sg-panel__note">
          需要：【{needed}】— 点击手牌中的对应牌，再点上方「出牌」确认响应
        </div>
      )}
      {/* F032 批2:转化素材提示(引擎 transformOptions 权威下发)——有选项才渲染,
          无选项窗零渲染(零污染)。F032 批4:zones 轴含 equip 时文案扩「手牌或装备区」 */}
      {prompt.transformOptions?.map((opt) => (
        <div key={opt.skillId} className="sg-panel__note sg-panel__note--transform">
          【{opt.skillName}】可将{opt.zones?.includes('equip') ? '手牌或装备区的牌' : '手牌'}当【
          {opt.asName}】使用或打出 — 点击对应素材牌再点「出牌」
        </div>
      ))}
      {/* F026 批2:窗内技能发动按钮(涅槃濒死窗,自救桃/酒/涅槃并存同窗 OQ① 定案) */}
      {onUseSkill &&
        prompt.skillOptions?.map((opt) => (
          <button
            key={opt.skillId}
            className="sg-panel-btn"
            onClick={() => onUseSkill(opt.skillId)}
            title={`发动【${opt.skillName}】`}
          >
            🔥 发动【{opt.skillName}】
          </button>
        ))}
      <button className="sg-panel-btn" onClick={onGiveUp} title="放弃本次响应机会（不作答，流程继续）">
        🚫 放弃响应
      </button>
    </div>
  );
};
