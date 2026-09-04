/**
 * /api/heroes 响应解析——硬化⑤(BACKLOG 体验优化项⑤)的纯逻辑面。
 * 契约:非数组一律抛错。背景:operator 2026-09-04 实测,僵尸 vite(9/2 启动)占
 * [::1]:3001 具体 socket 压制 API server 双栈通配,代理/劫持面返回 JSON 错误对象
 * 走旧码 Array.isArray false 分支被静默丢弃(连 console 痕迹都没有,reviewer
 * `576adb1` review 补充观察);HTML 冒充 JSON 的解析错误仅 console.warn。两形态都
 * 让 MenuScreen 兜底假「刘备」,把环境故障伪装成「列表里只有刘备」。落错后由 App
 * 的 heroesError 状态显式呈现(失败提示+重试补拉),不再静默回落假数据。
 * 契约 v2(`2ea3db9` 放行 review 非阻塞观察收口):空数组同判异常载荷——
 * server roster 护栏钉死 18 武将,`[]` 只能是 server 侧异常;若透传会让 UI
 * 永远停在「加载中…」态伪装成未完成加载,与静默兜底同族。
 */
import type { HeroInfo } from './types';

export function parseHeroesResponse(data: unknown): HeroInfo[] {
  if (!Array.isArray(data) || data.length === 0) {
    const detail = Array.isArray(data) ? 'empty array' : `unexpected type ${typeof data}`;
    throw new Error(`heroes payload is not a non-empty array (${detail})`);
  }
  return data;
}
