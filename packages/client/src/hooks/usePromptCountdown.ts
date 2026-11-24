import { useEffect, useRef, useState } from 'react';
import type { GamePrompt } from '../socketClient';
import { computeCountdown, type CountdownState } from '../countdown';

/**
 * F045 薄壳 hook(B3 定案:不单测——仓内零 renderHook/act 基建,契约由
 * computeCountdown 纯函数钉 + CountdownBar renderToString 钉承接,F009/F011 文化):
 * - 捕获 prompt 引用变更时刻作本地接收锚定(B1:receivedAtMs 由本壳在引用变更时
 *   捕获 Date.now,非 wire 字段);
 * - 500ms interval 推 nowMs(每 tick 重算,wall-clock 模式对后台节流自校正);
 * - 倒数数学单源 computeCountdown。
 * prompt 无 remainingMs(裸 emit 窗,B4)→ 恒返回 null:挂点侧零渲染足迹。
 */
export const usePromptCountdown = (prompt: GamePrompt | null): CountdownState | null => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const receivedAtRef = useRef<number | null>(null);
  const promptRef = useRef<GamePrompt | null>(null);

  if (promptRef.current !== prompt) {
    promptRef.current = prompt;
    receivedAtRef.current = prompt ? Date.now() : null;
  }

  useEffect(() => {
    if (!prompt || prompt.remainingMs == null) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [prompt]);

  if (!prompt || prompt.remainingMs == null) return null;
  return computeCountdown({
    remainingMs: prompt.remainingMs,
    receivedAtMs: receivedAtRef.current ?? nowMs,
    nowMs,
  });
};
