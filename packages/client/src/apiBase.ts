/**
 * API 连接基址——单一真相源。
 *
 * 默认空串 = 同源相对路径:vite dev 由 server.proxy 把 /api 与 /socket.io
 * 转发到 API(3001);生产部署经反向代理同源暴露。socket 连接基址
 * (SOCKET_URL)缺省取 window.location.origin。
 * 仅前端静态站与 API 跨域部署时才需要设 VITE_API_BASE。
 *
 * 背景(离线开局 Failed to fetch bug):此前 8 处硬编码 http://localhost:3001
 * ——后端未启动,或前端从非 localhost 源(局域网 IP / 代理)访问时,浏览器
 * fetch 打不到目标主机,网络层直接失败;英雄列表的失败被静默吞掉回落默认
 * 武将,用户无感知直到点「开始游戏」才报「TypeError: Failed to fetch」。
 * 改同源 + 代理后,上述访问路径全部成立。
 */
export const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') ?? '';

/** socket.io 连接基址:跨域部署走 VITE_API_BASE,否则同源 */
export const SOCKET_URL: string = API_BASE || window.location.origin;
