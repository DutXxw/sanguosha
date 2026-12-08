import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { request as httpRequest } from 'node:http';

/**
 * Integration/E2E 测试事件预算——全仓唯一真相源（flake 家族 #3/#4/#7/#8/#9 收口）。
 *
 * Why 独立成模块：三个 integration 文件曾各持一份 5s 硬编码 connect/waitFor 副本，
 * 030e236（flake #4 对策）上调了外层 vi.setConfig testTimeout 却没同步内层副本——
 * 三份拷贝漂移，#7/#8/#9 三次同签名红（identity5 `waitFor("game:state")` 5s 贴边，
 * 5020/5024/5060ms）全部打在这个漂移上。预算只有一份真相源，今后调整只动本文件。
 *
 * 取值依据（2026-09-04 定）：
 * - 单跑基线 145ms，连跑资源竞争放大 ≥35×，#8/#9 实测死在 ~5.02s（事件未达）；
 *   10s ≈ 2× 观测最坏点，留足竞争余量；
 * - 必须严格低于各文件外层 testTimeout（20s），真失败时错误才可归因到具体事件
 *   （`timeout waiting "game:state"`）而非泛化的 vitest 测试超时。
 */
export const CONNECT_TIMEOUT_MS = 10_000;
export const EVENT_TIMEOUT_MS = 10_000;

/**
 * E2E HTTP 请求通道——node:http 单源(f023 fetch bad port flake 收口)。
 *
 * Why 不用 fetch:本机 TCP 动态端口范围是 1024-15000(非 Windows 默认 49152-65535,
 * netsh 实测),内含 WHATWG fetch 封禁端口 19 个(1719/1720、5060/5061、6665-6669
 * 等,成串相邻)。startServer({port:0}) 让 OS 随机分配,撞上封禁端口时 socket.io
 * (Node http 栈,不做端口黑名单校验)全程无感,而 fetch(undici)按 WHATWG
 * bad-port list 直接 reject('bad port')→ server 全量间歇红(2026-12-07 reviewer
 * rev3 预审实测 4 跑 2 红、基线态 5 跑全绿=与本批改动无关的存量环境脆弱点)。
 *
 * 修法=E2E 测试的请求通道与被测 transport 同栈(Node http.request),随机端口
 * 无论落在哪个段都能请求;helper 单源取代各 E2E 文件内联 fetch 的 28 处通道
 * (批A 24 + 回审修单 4;通道守卫钉 httpChannelGuard.test.ts 强制此不变量)。
 * 返回 {status, json} 覆盖既有三形态(纯 json / status+json / POST+status 断言);
 * 非 JSON 响应体回退为原始字符串(404/错误页不炸断言面)。
 */
export interface HttpJsonResult {
  status: number;
  json: unknown;
}

export function httpJson(
  port: number,
  path: string,
  init?: { method?: 'GET' | 'POST'; body?: unknown },
): Promise<HttpJsonResult> {
  return new Promise((resolve, reject) => {
    const payload = init?.body === undefined ? null : JSON.stringify(init.body);
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        path,
        method: init?.method ?? 'GET',
        headers:
          payload === null
            ? {}
            : {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json: unknown = null;
          if (raw) {
            try {
              json = JSON.parse(raw);
            } catch {
              json = raw;
            }
          }
          resolve({ status: res.statusCode ?? 0, json });
        });
      },
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

/**
 * pacing 排查债(任务 000464)诊断插桩——stage 级耗时观测面。
 *
 * Why:家族红相(identity5 方向A game:state 10s 超时/f023 fetch bad port)只在全仓
 * 并行负载下现形,隔离复跑恒绿——健康跑时无法取证。本插桩让「下一次自然红」自带
 * 取证:①单次等待 >2s 即 console.warn 慢事件行(vitest 输出可见);②全程记录在
 * WAIT_LOG,失败现场调 dumpWaitLog() 吐完整 stage 时间分布。
 * 零行为变更:不改超时/不改事件语义;阈值告警不影响判定。
 */
const SLOW_EVENT_WARN_MS = 2_000;

interface WaitRecord {
  event: string;
  socketId: string;
  ms: number;
  at: string;
}

const WAIT_LOG: WaitRecord[] = [];

export function dumpWaitLog(tag = 'pacing'): void {
  for (const r of WAIT_LOG) {
    // eslint-disable-next-line no-console
    console.warn(`[waitlog:${tag}] ${r.at} ${r.socketId} ${r.event} ${r.ms}ms`);
  }
  WAIT_LOG.length = 0;
}

/**
 * pacing 家族债(任务 000464)收口——询问窗自动弃权应答器。
 *
 * 红相根因(2026-09-21 自然复现取证,并行组合 load-round3):identity5 方向A 主公
 * 随机抽中双雄类 optionalConfirm 技武将 → 开局装配 finishTurnSetup 弹「你可以」
 * 确认窗 → SocketResponseProvider 按 prompt.timeout=30s 挂起等 client 应答 →
 * 测试 client 无应答者 → game:state 广播推迟到装配完成(观测 10044ms)→
 * waitFor 预算(10s)先到判红。stage 断流形态:turn:shuangxiongConfirm +3ms →
 * start:resolved +10044ms,预注册判读表「provider 询问窗未归(装配真等待面)」
 * 精确命中。红不红=主公位抽将概率(dealHeroChoices(3) 取首候选),与机器负载无关
 * ——负载轮的红只是样本量累积。
 *
 * 修法:client 侧窄白名单自动弃权。game:prompt 到达且 type ∈ 白名单 → 立即回
 * game:action{type:'declinePrompt'}。语义合法:两类窗均为官方「你可以」可选技,
 * 弃权=零副作用(F034 保守纪律;引擎对放弃/超时/非法应答同路径 fail-closed 收口;
 * declinePrompt 窗内被 provider 归一化为 pass 应答,窗不在位时零副作用——迟到/
 * 漏发弃权永不误终出牌阶段,双应答器竞态面根修,000464 收口注记#2)。
 * 窄白名单纪律:只应答两类已证同族窗——观星(viewTopRearrange)与双雄族
 * (optionalConfirm)同构同险(主公位抽中即同款装配挂起);其余窗型(discard/
 * chooseTarget/respondCard/chooseFromRevealed...)不碰,未来显式应答测试不受
 * 自动应答竞态影响(identity8 attachCtx 的 socket 面 defaultRespond 兜底应答器
 * 与本弃权器并存不冲突:其 expectPrompt 认领面全在桃窗 respondCard 型,不在
 * 白名单;兜底应答同为窗弃权语义,先后到达均被 hasPending 门安全收口——
 * 000524 注记#1 论据修正:原「显式断言全在 offline」表述漏了 identity8 这处
 * socket 面,结论不变)。
 * 先听后发:监听在 socket 构造期注册,先于任何 emit,无事件已逝竞态。
 */
const AUTO_DECLINE_PROMPT_TYPES = new Set(['optionalConfirm', 'viewTopRearrange']);

/** 建连并注册进 registry（测试文件 afterAll 统一断连），超时/连接错误即 reject */
export function connectClient(url: string, registry: ClientSocket[]): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const c = ioClient(url, { transports: ['websocket'], reconnection: false });
    registry.push(c);
    c.on('game:prompt', (prompt: { type?: string }) => {
      if (prompt?.type && AUTO_DECLINE_PROMPT_TYPES.has(prompt.type)) {
        c.emit('game:action', { type: 'declinePrompt' });
      }
    });
    const timer = setTimeout(() => reject(new Error('connect timeout')), CONNECT_TIMEOUT_MS);
    c.on('connect', () => {
      clearTimeout(timer);
      resolve(c);
    });
    c.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

/**
 * 等待 socket 单发事件（once 语义）。「先听后发」的调用姿势由调用方保证——
 * 入座/开局类事件在注册前已逝则永不再触发（identity5/8 setup 内有教训注释在案）。
 */
export function waitFor(
  socket: ClientSocket,
  event: string,
  timeoutMs: number = EVENT_TIMEOUT_MS,
): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setTimeout(() => {
      recordWait(socket, event, Date.now() - started);
      reject(new Error(`timeout waiting "${event}"`));
    }, timeoutMs);
    socket.once(event, (data: Record<string, any>) => {
      clearTimeout(timer);
      recordWait(socket, event, Date.now() - started);
      resolve(data ?? {});
    });
  });
}

/** 单次等待落账:>2s 即慢事件告警(自然红取证面),全部记录入 WAIT_LOG 供 dump */
function recordWait(socket: ClientSocket, event: string, ms: number): void {
  const transport = (socket.io?.engine?.transport?.name as string) ?? 'unknown';
  WAIT_LOG.push({ event, socketId: transport, ms, at: new Date().toISOString().slice(11, 23) });
  if (ms > SLOW_EVENT_WARN_MS) {
    // eslint-disable-next-line no-console
    console.warn(`[pacing:slow-wait] ${socket.id ?? '?'} "${event}" ${transport} 耗时 ${ms}ms(阈值 ${SLOW_EVENT_WARN_MS}ms)`);
  }
}
