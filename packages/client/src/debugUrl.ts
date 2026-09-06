/**
 * F017 批2(spec §批2 What-2):调试面板 URL/可见性纯函数单源。
 *
 * - offline=/api/offline/debug/:pid(批1 老路径,零破坏);online=/api/rooms/:roomId/debug/:pid(批2);
 * - 逐段独立编码(F022 教训:复合 URL 段必须分段 encode, roomId/playerId 含
 *   保留字符时整串 encode 会打错路由);
 * - debugPanelVisible 门禁:offline 恒显(批1),online 需 probe true(批2,
 *   服务端 SANGUOSHA_DEBUG 开关的镜像),menu/其他零渲染。
 */

export type DebugSurface = 'offline' | 'online';

export function debugEndpointUrl(surface: DebugSurface, playerId: string, roomId?: string): string {
  if (surface === 'offline') {
    return `/api/offline/debug/${encodeURIComponent(playerId)}`;
  }
  return `/api/rooms/${encodeURIComponent(roomId ?? '')}/debug/${encodeURIComponent(playerId)}`;
}

export function debugPanelVisible(appMode: string, onlineDebugEnabled: boolean): boolean {
  return appMode === 'offline' || (appMode === 'online' && onlineDebugEnabled);
}
