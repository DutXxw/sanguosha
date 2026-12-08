import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * HTTP 请求通道守卫钉(F054 卫生小批回审修单-1 衍生,reviewer rev5 强 nit 提案,
 * 作者采纳落库)。
 *
 * Why:server E2E 的 HTTP 请求必须走 integration.helpers httpJson 单源
 * (node:http,与被测 transport 同栈)——undici fetch 撞本机动态端口池
 * (1024-15000)内 WHATWG bad-port 直接 reject(f023 flake 根因)。批A 迁移
 * 靠人眼普查漏了 4 处(f017×3 + f025×1,rev5 抓到):f025 同文件迁 3 漏 1,
 * 人肉扫描不可靠,不变量交给机器——本钉扫 server 全部 *.test.ts,剥离注释
 * 后出现 fetch 调用形状即红,并指向 httpJson。
 *
 * 豁免与自扫描安全:
 * - 注释(块注释+行注释)内提及不触发;
 * - 行注释切割豁免 "://" 协议位(模板串 http://127.0.0.1 不被误切);
 * - 本钉自身源码只持检测正则(无字面调用形状),不自我触发。
 *
 * 检测面=「调用形状」(`fetch` 紧随 `(`):裸引用赋值不在面内(E2E 无此形态,
 * 真需要时它自己会以调用形状出现)。scope=server src/ 测试面(rev6 G3 边界
 * 实测:packages/server/test/ 不在面内——000229 提案原文即 src 下递归全部
 * *.test.ts;test/ 下 auth 用 node:http、offline 纯单测,零风险;client E2E
 * 不打本机随机端口 HTTP,也不在暴露面)。
 */

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));

function collectTestFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTestFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

/** 剥块注释+行注释;行注释切割豁免 "://" 协议位(模板串 URL 不误切)。
 * 块注释替换保行数(rev6 观察-1:直接删串会吞换行,报错行号偏小)。 */
function stripComments(source: string): string[] {
  const noBlock = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\r\n]/g, ''));
  return noBlock.split(/\r?\n/).map((line) => {
    let idx = line.indexOf('//');
    while (idx > 0 && line[idx - 1] === ':') idx = line.indexOf('//', idx + 2);
    return idx >= 0 ? line.slice(0, idx) : line;
  });
}

describe('HTTP 通道守卫钉:server 测试零 undici fetch 调用形状', () => {
  it('*.test.ts 剥注释后无调用形状——E2E 请求一律走 httpJson 单源', () => {
    const offenders: string[] = [];
    for (const file of collectTestFiles(SRC_DIR)) {
      const lines = stripComments(fs.readFileSync(file, 'utf8'));
      lines.forEach((line, i) => {
        if (/\bfetch\s*\(/.test(line)) {
          offenders.push(`${path.relative(SRC_DIR, file)}:${i + 1}  ${line.trim()}`);
        }
      });
    }
    expect(
      offenders,
      [
        'server E2E 禁用 undici 请求通道:随机端口撞 WHATWG bad-port 直接',
        'reject(f023 flake 根因)。改用 integration.helpers httpJson',
        '(node:http 同栈)单源。违规位置:',
        ...offenders,
      ].join('\n'),
    ).toEqual([]);
  });
});
