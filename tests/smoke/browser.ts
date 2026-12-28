// Chrome thật + Next production, API fixture cô lập. Chạy sau npm run build.
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  chromePathCandidates,
  chromeSandboxArgs,
  parseChromeDebuggingPort,
} from './chrome-debugging-port.ts';
import { enumerateDays, formatDay, formatMoney, isWeekend, shiftDay } from '../../src/lib/trip-ui.ts';
import { draftKey } from '../../src/lib/form-draft.ts';
import { base, tripId, start, end, state, trip, fixture } from './browser-fixture.ts';

const chromePath = process.env.CHROME_PATH ?? chromePathCandidates(process.platform).find(existsSync);
assert.ok(chromePath, 'Đặt CHROME_PATH tới Chrome/Chromium để chạy kiểm thử trình duyệt.');
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const counts = new Map<string, number>(),
  errors: string[] = [];
const resourceFaults = new Map<string, { status: number; delay?: number }>();
let backgroundVideoRequests = 0;
const requestKeys = new Map<string, string>();
const reserve = createServer();
reserve.listen(0, '127.0.0.1');
await once(reserve, 'listening');
const nextPort = (reserve.address() as { port: number }).port;
await new Promise<void>((resolve) => reserve.close(() => resolve()));
const next = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(nextPort)],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
);
let nextLog = '';
next.stdout?.on('data', (chunk) => {
  nextLog += chunk;
});
next.stderr?.on('data', (chunk) => {
  nextLog += chunk;
});
const server = createServer(async (req, res) => {
  if (!req.url?.startsWith('/api/')) {
    if (req.url?.startsWith('/videos/coastal-escape.mp4')) backgroundVideoRequests++;
    const upstream = request(
      { hostname: '127.0.0.1', port: nextPort, path: req.url, method: req.method, headers: req.headers },
      (response) => {
        res.writeHead(response.statusCode!, response.headers);
        response.pipe(res);
      },
    );
    upstream.on('error', () => {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
    return;
  }
  try {
    const key = req.method + ' ' + req.url;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (req.headers['idempotency-key']) requestKeys.set(key, String(req.headers['idempotency-key']));
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    if (req.method !== 'GET') await pause(180);
    const fault = req.method === 'GET' ? resourceFaults.get(req.url) : undefined;
    if (fault?.delay) await pause(fault.delay);
    const result = fault
      ? {
          status: fault.status,
          body: {
            error: {
              code: fault.status === 401 ? 'ERR_UNAUTHENTICATED' : 'ERR_INTERNAL',
              message: fault.status === 401 ? 'Cần đăng nhập.' : 'Không tải được dữ liệu. Hãy thử lại.',
            },
          },
        }
      : fixture(req.method!, req.url, body);
    res.writeHead(result.status ?? 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(result.body));
  } catch (error) {
    errors.push(String(error));
    res.writeHead(500);
    res.end('{}');
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const app = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
const profile = mkdtempSync(join(tmpdir(), 'chot-keo-browser-'));
let chromeLog = '';
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--disable-gpu',
    '--no-first-run',
    ...chromeSandboxArgs(process.platform, process.env.CI === 'true'),
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
);
chrome.stderr?.on('data', (chunk) => {
  chromeLog = (chromeLog + chunk).slice(-4000);
});
console.log(`Chrome executable: ${chromePath}`);
let socket: WebSocket | undefined;
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${nextPort}/login`)).ok) break;
    } catch {
      /* Chờ Next. */
    }
    if (next.exitCode !== null || i === 99) throw new Error('Next không khởi động: ' + nextLog);
    await pause(100);
  }
  const debuggingPortPath = join(profile, 'DevToolsActivePort');
  let port: number | undefined;
  for (let i = 0; i < 100 && port === undefined; i++) {
    if (existsSync(debuggingPortPath)) {
      port = parseChromeDebuggingPort(readFileSync(debuggingPortPath, 'utf8'));
    }
    if (port !== undefined) break;
    if (chrome.exitCode !== null) {
      throw new Error(`Chrome (${chromePath}) đã thoát với mã ${chrome.exitCode}. ${chromeLog.slice(-4000)}`);
    }
    if (i === 99) {
      throw new Error(`Chrome (${chromePath}) không mở cổng DevTools. ${chromeLog.slice(-4000)}`);
    }
    await pause(100);
  }
  assert.ok(port, 'Chrome không ghi cổng DevTools hợp lệ.');
  const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
    type: string;
    webSocketDebuggerUrl: string;
  }[];
  socket = new WebSocket(targets.find((target) => target.type === 'page')!.webSocketDebuggerUrl);
  await new Promise<void>((resolve) => socket!.addEventListener('open', () => resolve(), { once: true }));
  let serial = 0;
  const pending = new Map<
    number,
    { resolve: (result: any) => void; reject: (error: unknown) => void; timer: ReturnType<typeof setTimeout> }
  >();
  socket.addEventListener('close', () => {
    for (const item of pending.values()) {
      clearTimeout(item.timer);
      item.reject(new Error('Trình duyệt đã ngắt kết nối.'));
    }
    pending.clear();
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === 'Page.javascriptDialogOpening' && message.params.type === 'beforeunload')
      void call('Page.handleJavaScriptDialog', { accept: true });
    if (message.method === 'Runtime.exceptionThrown')
      errors.push(
        message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text,
      );
    const item = pending.get(message.id);
    if (item) {
      clearTimeout(item.timer);
      pending.delete(message.id);
      if (message.error) item.reject(message.error);
      else item.resolve(message.result);
    }
  });
  function call(method: string, params: object = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      if (socket?.readyState !== WebSocket.OPEN) return reject(new Error('Mất kết nối: ' + method));
      const id = ++serial;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('CDP timeout: ' + method));
      }, 15_000);
      pending.set(id, { resolve, reject, timer });
      socket!.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression: string): Promise<any> {
    const response = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails)
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  }
  async function waitFor(expression: string) {
    const deadline = performance.now() + 15_000;
    while (performance.now() < deadline) {
      try {
        if (await evaluate(expression)) return;
      } catch (error) {
        if (socket?.readyState !== WebSocket.OPEN || performance.now() >= deadline)
          throw new Error('Mất kết nối hoặc hết thời gian chờ: ' + expression, { cause: error });
      }
      await pause(80);
    }
    throw new Error(
      'Không thấy điều kiện: ' + expression + '\n' + (await evaluate('document.body.innerText')),
    );
  }
  const axeSource = readFileSync(resolve('node_modules/axe-core/axe.min.js'), 'utf8');
  const reports: { name: string; violations: unknown[] }[] = [];
  async function auditAccessibility(name: string) {
    if (!(await evaluate('!!window.axe'))) await evaluate(axeSource + '\ntrue');
    const result =
      await evaluate(`axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }).then(report => ({
      passes: report.passes.length,
      width: innerWidth,
      incomplete: report.incomplete.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })),
      violations: report.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }))
    }))`);
    assert.ok(result.passes > 0, 'Không có quy tắc axe nào đạt trên ' + name);
    reports.push({ name, ...result });
    writeFileSync(join(artifacts, 'accessibility.json'), JSON.stringify(reports, null, 2));
    if (result.violations.length) console.error(name, JSON.stringify(result.violations));
    console.log(`axe WCAG 2.2 AA: ${name} — ${result.passes} quy tắc đạt`);
  }
  async function navigate(path: string, ready: string) {
    await call('Page.navigate', { url: app + path });
    await waitFor(ready);
  }
  async function fill(selector: string, value: string) {
    await evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); })()`,
    );
  }
  const click = (selector: string) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const clickLabel = (text: string) =>
    evaluate(
      `Array.from(document.querySelectorAll('button, summary')).find(el => el.textContent.trim() === ${JSON.stringify(text)}).click()`,
    );
  async function submitTwice(selector: string) {
    assert.equal(
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).checkValidity()`),
      true,
      selector + ' hợp lệ',
    );
    await evaluate(
      `(() => { const form = document.querySelector(${JSON.stringify(selector)}); form.dispatchEvent(new Event('submit', {bubbles:true,cancelable:true})); form.dispatchEvent(new Event('submit', {bubbles:true,cancelable:true})); })()`,
    );
  }
  await call('Runtime.enable');
  await call('Page.enable');
  const artifacts = resolve('.next/browser-artifacts');
  mkdirSync(artifacts, { recursive: true });
  const audits: {
    name: string;
    width: number;
    overflow: boolean;
    smallTargets: string[];
    smallFields: string[];
  }[] = [];
  async function auditSurface(name: string) {
    const report = await evaluate(`(() => {
      const visible = selector => [...document.querySelectorAll(selector)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
      const controls = visible('main button, main a.button, main summary, main .live-switch');
      const fields = visible('main input:not([type=checkbox],[type=radio],[type=range],[type=hidden]), main select, main textarea');
      return {
        width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth,
        controls: controls.length, fields: fields.length,
        smallTargets: controls.filter(e => e.offsetHeight < 44 || e.offsetWidth < 44).map(e => [e.className, e.offsetWidth, e.offsetHeight].join(' ')),
        smallFields: fields.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.name || e.id || e.tagName)
      };
    })()`);
    audits.push({ name, ...report });
  }
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: artifacts });
  for (const filename of ['chot-keo-chuyen-di.ics', 'chot-keo-khoan-chi.csv', 'chot-keo-chuan-bi.txt']) {
    const file = join(artifacts, filename);
    if (existsSync(file)) unlinkSync(file);
  }
  async function downloaded(filename: string) {
    const file = join(artifacts, filename);
    for (let i = 0; i < 100; i++) {
      if (existsSync(file)) return readFileSync(file, 'utf8');
      await pause(80);
    }
    throw new Error('Không tải được tệp: ' + filename);
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const security = (await fetch(app + '/')).headers;
  const policy = security.get('content-security-policy') ?? '';
  assert.ok(
    policy.includes("frame-ancestors 'none'") &&
      policy.includes("object-src 'none'") &&
      !policy.includes("'unsafe-eval'"),
  );
  assert.equal(security.get('referrer-policy'), 'no-referrer');
  console.log('Khám phá: tìm không dấu, sắp xếp, dự trù nhóm và lối tắt đi biển.');
  await navigate('/', '!!document.querySelector(".gsap-motion")');
  await auditAccessibility('trang chủ');
  assert.equal(
    await evaluate('document.querySelectorAll("main").length'),
    1,
    'Trang chủ có đúng một vùng nội dung chính',
  );
  assert.ok(
    await evaluate('!!document.querySelector("main > .escape-hero") && !document.querySelector("main main")'),
    'Các section trang chủ có cấu trúc trực tiếp, không lồng main',
  );
  await pause(1100);
  assert.ok(
    await evaluate(`(() => {
    const hero=document.querySelector('.escape-hero').getBoundingClientRect();
    const header=document.querySelector('.site-header').getBoundingClientRect();
    const title=document.querySelector('.escape-copy').getBoundingClientRect();
    const brand=document.querySelector('.site-nav .brand').getBoundingClientRect();
      return Math.abs(hero.left)<1 && Math.abs(hero.right-document.documentElement.clientWidth)<1 &&
      Math.abs(hero.top-header.bottom)<1 && Math.abs(title.left-brand.left)<1;
  })()`),
    'Hero liền với header, phủ ngang màn hình và chữ cùng lề thương hiệu',
  );
  assert.ok(
    await evaluate(`(() => {
    const starts=['.story-copy','.faq-list','.mood-result','.departure-photo','.footer-main nav'].map(s=>document.querySelector(s).getBoundingClientRect().left);
    return Math.max(...starts)-Math.min(...starts)<1;
  })()`),
    'Các cột nội dung bên phải và chân trang dùng cùng lưới',
  );
  assert.ok(
    await evaluate(`(() => {
    const positions=[...document.querySelectorAll('.idea-card-bottom a')].map(e=>e.getBoundingClientRect().top);
    return Math.max(...positions)-Math.min(...positions)<1 && !document.querySelector('.idea-index');
  })()`),
    'Nút trên các thẻ cùng hàng thẳng nhau, không còn số thứ tự trang trí',
  );
  console.log('Bộ lọc dùng chung: gỡ riêng, giữ lựa chọn còn lại và phục hồi focus.');
  await fill('#idea-search', 'bien');
  await fill('#idea-sort', 'budget');
  await evaluate(
    `document.querySelector('[data-filter-remove=query]').focus(); window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); document.querySelector('[data-filter-remove=query]').click()`,
  );
  await waitFor('document.activeElement.dataset.filterRemove === "sort"');
  assert.equal(await evaluate('document.querySelector("#idea-search").value'), '');
  assert.equal(await evaluate('document.querySelector("#idea-sort").value'), 'budget');
  await click('[data-filter-remove=sort]');
  await waitFor('document.activeElement.id === "idea-search"');
  assert.equal(await evaluate('document.querySelector("#idea-sort").value'), 'recommended');
  await evaluate('window.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');
  await click('.idea-card .save-idea');
  await click('.saved-filter');
  await fill('#idea-search', 'khong-khop-danh-sach');
  assert.ok(
    (await evaluate('document.querySelector(".discovery-empty h3").textContent')).includes('đã lưu'),
    'Danh sách đã lưu không bị mô tả nhầm thành chưa lưu gì',
  );
  await evaluate('document.querySelector(".discovery-empty button").focus()');
  await click('.discovery-empty button');
  await waitFor('document.activeElement.id === "idea-results"');
  assert.equal(
    await evaluate('document.querySelector(".saved-filter").getAttribute("aria-pressed")'),
    'true',
  );
  assert.equal(await evaluate('document.querySelectorAll(".idea-card").length'), 1);
  await click('.idea-card .save-idea');
  await clickLabel('Xóa bộ lọc');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await fill('#idea-search', 'x'.repeat(80));
  await pause(150);
  await auditSurface('Bộ lọc khám phá với từ khóa dài');
  await evaluate(
    `document.querySelector('[aria-label="Bộ lọc đang áp dụng"]').scrollIntoView({block:'center',behavior:'instant'})`,
  );
  const filterShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'filters-home-320.png'), Buffer.from(filterShot.data, 'base64'));
  await clickLabel('Xóa bộ lọc');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    'window.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true})); window.scrollTo({top:0,behavior:"instant"})',
  );
  await pause(150);
  const actionHeights = await evaluate(`[
    '.escape-primary', '.hero-watch-film', '.film-text-play', '.more-ideas button',
    '.comparison-toolbar button', '.story-copy > .button', '.departure-banner .button', '.idea-card-bottom a'
  ].map(selector => ({selector, height:document.querySelector(selector).getBoundingClientRect().height}))`);
  assert.ok(
    Math.max(...actionHeights.map((item: { height: number }) => item.height)) -
      Math.min(...actionHeights.map((item: { height: number }) => item.height)) <
      1,
    'Các nút hành động cùng vai trò có cùng chiều cao trên desktop: ' + JSON.stringify(actionHeights),
  );
  assert.ok(
    await evaluate(`(() => {
      const main=document.querySelector('.footer-main'), brand=main.querySelector('.footer-brand'), bottom=document.querySelector('.footer-bottom');
      const edge=main.getBoundingClientRect().left+parseFloat(getComputedStyle(main).paddingLeft);
      return Math.abs(brand.getBoundingClientRect().left-edge)<1 && Math.abs(bottom.getBoundingClientRect().left+parseFloat(getComputedStyle(bottom).paddingLeft)-edge)<1;
    })()`),
    'Logo, nội dung và dòng kết chân trang cùng lề đọc',
  );
  assert.ok(
    await evaluate(
      `!document.querySelector('.faq-number') && [...document.querySelectorAll('.faq-list summary')].every(el => el.querySelector('.faq-plus svg[aria-hidden=true]'))`,
    ),
    'Hỏi đáp dùng cùng bộ biểu tượng, không có số thứ tự trang trí',
  );
  console.log('Hành trình: đường nối theo thứ tự, ngắt bằng bàn phím và không phát lại.');
  await evaluate(
    'document.querySelector(".journey-steps").scrollIntoView({block:"center",behavior:"instant"})',
  );
  await waitFor('!!document.querySelector(".step-route-fill").style.transform');
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('.journey-steps article')].every(el => getComputedStyle(el).opacity === '1' && getComputedStyle(el).transform === 'none')`,
    ),
    'Hướng dẫn đứng yên và đọc được trong khi đường hành trình chạy',
  );
  const storyFrame = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'journey-story-active.png'), Buffer.from(storyFrame.data, 'base64'));
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Shift',
    code: 'ShiftLeft',
    windowsVirtualKeyCode: 16,
  });
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Shift',
    code: 'ShiftLeft',
    windowsVirtualKeyCode: 16,
  });
  await waitFor(
    `[...document.querySelectorAll('.step-route-fill, .step-top > svg, .story-collage img')].every(el => !el.style.transform)`,
  );
  const storySettled = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'journey-story-settled.png'), Buffer.from(storySettled.data, 'base64'));
  await evaluate(
    'window.dispatchEvent(new PointerEvent("pointerdown")); window.scrollTo({top:0,behavior:"instant"})',
  );
  await pause(100);
  await evaluate(
    'document.querySelector(".journey-steps").scrollIntoView({block:"center",behavior:"instant"})',
  );
  await pause(100);
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('.step-route-fill, .step-top > svg, .story-collage img')].every(el => !el.style.transform)`,
    ),
    'Cuộn trở lại không phát lại chuyển động đã xem',
  );
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');
  const desktopHeroTransform = await evaluate(
    'getComputedStyle(document.querySelector(".hero-media-layer img")).transform',
  );
  await evaluate('window.scrollTo({top: 400, behavior: "instant"})');
  await pause(120);
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".hero-media-layer img")).transform'),
    desktopHeroTransform,
    'Cuộn desktop giữ ảnh hero ổn định',
  );
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('main > section')].length >= 6 && [...document.querySelectorAll('main > section')].every(el => getComputedStyle(el).opacity === '1')`,
    ),
    'Nội dung được đọc ngay, không chờ hiệu ứng cuộn',
  );
  await evaluate('window.scrollTo({top: 0, behavior: "instant"})');
  assert.ok(
    await evaluate(
      `(() => {const bottom=document.querySelector('.hero-bottom > :last-child').getBoundingClientRect(), hero=document.querySelector('.escape-hero');return bottom.bottom<=innerHeight && hero.scrollHeight<=hero.clientHeight+1;})()`,
    ),
    'Chỉ dẫn hero nằm trong màn hình, ảnh parallax không làm khung cuộn nội bộ',
  );
  assert.equal(
    await evaluate('document.querySelector(".hero-travel-video").getAttribute("src")'),
    null,
    'Video trang trí chưa tải khi chưa được yêu cầu',
  );
  assert.equal(backgroundVideoRequests, 0, 'Không gửi yêu cầu video trong lần mở trang đầu tiên');
  await evaluate('document.fonts.ready.then(() => true)');
  assert.ok(
    await evaluate(
      `[...document.fonts].filter(face => face.family.includes('Manrope') && face.status === 'loaded').length >= 2`,
    ),
    'Đã tải cả hai bộ ký tự tiếng Việt và Latin',
  );
  const homeShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'coastal-home.png'), Buffer.from(homeShot.data, 'base64'));
  const baseSize = await evaluate('parseFloat(getComputedStyle(document.body).fontSize)');
  assert.ok(baseSize >= 18, 'Chữ mặc định trên laptop đủ 18px');
  await click('.settings-trigger');
  await click('.text-size-setting input[value=large]');
  await waitFor('getComputedStyle(document.body).fontSize === "20px"');
  await navigate(
    '/',
    'document.documentElement.dataset.textSize === "large" && !!document.querySelector(".gsap-motion")',
  );
  for (const width of [390, 960, 1024, 1366, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width === 390,
    });
    await pause(250);
    assert.equal(
      await evaluate('parseFloat(getComputedStyle(document.body).fontSize)'),
      width === 390 ? 16 : 20,
    );
    assert.ok(
      await evaluate(
        'document.documentElement.scrollWidth <= innerWidth && document.querySelector(".site-nav").scrollWidth <= innerWidth',
      ),
      'Đổi cỡ chữ ở ' + width,
    );
    await auditSurface('Cỡ chữ lớn');
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click('.settings-trigger');
  await click('.text-size-setting input[value=compact]');
  await waitFor('getComputedStyle(document.body).fontSize === "16px"');
  await click('.text-size-setting input[value=auto]');
  await waitFor('!document.documentElement.dataset.textSize && !localStorage.getItem("chotkeo:text-size")');
  await click('.settings-trigger');
  await pause(400);
  await click('.hero-scroll-hint');
  await waitFor('document.activeElement.id === "finder-title"');
  assert.ok(
    await evaluate(
      'document.querySelector("#finder-title").getBoundingClientRect().top >= document.querySelector(".site-header").getBoundingClientRect().bottom',
    ),
  );
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');
  await pause(900);
  await click('.hero-video-toggle');
  await waitFor(
    '!document.querySelector(".hero-travel-video").paused && document.querySelector(".hero-travel-video").readyState >= 2',
  );
  assert.ok(backgroundVideoRequests > 0, 'Chỉ tải video sau khi bấm phát');
  await click('.hero-video-toggle');
  await waitFor('document.querySelector(".hero-travel-video").paused');
  const initialHeroTransform = await evaluate(
    'getComputedStyle(document.querySelector(".hero-media-layer img")).transform',
  );
  await evaluate('window.scrollTo({top: 500, behavior:"instant"})');
  await pause(850);
  const readingProgress = await evaluate(
    'new DOMMatrixReadOnly(getComputedStyle(document.querySelector(".reading-progress")).transform).a',
  );
  assert.ok(readingProgress > 0 && readingProgress <= 1, 'Thanh tiến trình cập nhật trực tiếp khi cuộn');
  assert.equal(
    await evaluate('document.documentElement.style.getPropertyValue("--scroll-progress")'),
    '',
    'Cuộn không ghi biến CSS kế thừa trên toàn trang',
  );
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".hero-media-layer img")).transform'),
    initialHeroTransform,
    'Ảnh biển giữ ổn định khi cuộn trên desktop',
  );
  await click('.settings-trigger');
  assert.ok(
    await evaluate(
      'document.querySelector(".motion-toggle").getBoundingClientRect().height >= 44 && document.querySelector(".motion-toggle").getAttribute("aria-checked") === "true"',
    ),
  );
  const settingsShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'appearance-desktop.png'), Buffer.from(settingsShot.data, 'base64'));
  await click('.motion-toggle');
  await click('.settings-trigger');
  await waitFor(
    'document.documentElement.dataset.motion === "paused" && !document.querySelector(".gsap-motion")',
  );
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".modern-toggle__thumb")).transitionDuration'),
    '0s',
    'Dừng hiệu ứng cũng bỏ chuyển động của công tắc ThreeUI',
  );
  assert.equal(
    await evaluate('document.querySelector(".hero-media-layer img").style.transform'),
    '',
    'Tắt hiệu ứng dọn transform GSAP',
  );
  await click('.hero-video-toggle');
  await waitFor('!document.querySelector(".hero-travel-video").paused');
  assert.equal(
    await evaluate('document.documentElement.dataset.motion'),
    'paused',
    'Phát video không bật lại hiệu ứng toàn trang',
  );
  await click('.hero-video-toggle');
  await waitFor('document.querySelector(".hero-travel-video").paused');
  assert.ok(
    await evaluate(
      'Array.from(document.querySelectorAll("main > section")).every(el => getComputedStyle(el).opacity === "1")',
    ),
  );
  await click('.motion-toggle');
  await waitFor('!!document.querySelector(".gsap-motion")');
  console.log('GSAP: cuộn có thể ngắt, khôi phục kiểu cuộn và focus khi hoàn tất.');
  await evaluate('window.scrollTo({top:1800,behavior:"instant"})');
  await waitFor('!document.querySelector(".back-to-top").hidden');
  await click('.back-to-top');
  await waitFor('document.documentElement.style.scrollBehavior === "auto"');
  await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 900, y: 450, deltaX: 0, deltaY: 150 });
  await waitFor('document.documentElement.style.scrollBehavior === ""');
  await pause(150);
  assert.notEqual(
    await evaluate('document.activeElement.id'),
    'main-content',
    'Cuộn tay ngắt và không giành focus',
  );
  await evaluate('window.scrollTo({top:1800,behavior:"instant"})');
  await waitFor('!document.querySelector(".back-to-top").hidden');
  await click('.back-to-top');
  await waitFor('window.scrollY < 2 && document.activeElement.id === "main-content"');
  assert.equal(
    await evaluate('document.documentElement.style.scrollBehavior'),
    '',
    'Hoàn tất cuộn khôi phục kiểu cuộn',
  );
  await evaluate('window.scrollTo({top:1800,behavior:"instant"})');
  await waitFor('!document.querySelector(".back-to-top").hidden');
  await click('.back-to-top');
  await waitFor('document.documentElement.style.scrollBehavior === "auto"');
  const stoppedAt = await evaluate(
    '(() => {document.querySelector(".motion-toggle").click();return scrollY;})()',
  );
  await waitFor(
    'document.documentElement.dataset.motion === "paused" && document.documentElement.style.scrollBehavior === ""',
  );
  await pause(100);
  assert.ok(
    Math.abs((await evaluate('scrollY')) - stoppedAt) < 2,
    'Tắt chuyển động dừng cuộn tại chỗ, không tua về vị trí cũ',
  );
  await click('.back-to-top');
  assert.equal(await evaluate('scrollY'), 0, 'Chế độ dừng cuộn ngay đến đích');
  await click('.motion-toggle');
  await waitFor('!!document.querySelector(".gsap-motion")');
  await evaluate('document.querySelector(".idea-finder").requestSubmit()');
  await waitFor('document.activeElement.id === "kham-pha"');
  await waitFor('document.querySelector(".nav-discover[aria-current=location]")?.hash === "#kham-pha"');
  assert.ok(
    await evaluate(
      'document.querySelector("#kham-pha").getBoundingClientRect().top >= document.querySelector(".site-header").getBoundingClientRect().height',
    ),
    'Kết quả nằm dưới thanh điều hướng',
  );
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await fill('#idea-sort', 'days');
  assert.ok(
    await evaluate('[...document.querySelectorAll(".idea-card")].every(el => el.style.transform === "")'),
    'Thao tác bàn phím không chờ chuyển động sắp xếp',
  );
  await evaluate('document.querySelector(".idea-finder").requestSubmit()');
  await waitFor('document.activeElement.id === "kham-pha"');
  assert.equal(
    await evaluate('document.documentElement.style.scrollBehavior'),
    '',
    'Tìm bằng bàn phím không tạo tween cuộn',
  );
  await call('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: 5,
    y: 100,
    button: 'left',
    clickCount: 1,
  });
  await call('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: 5,
    y: 100,
    button: 'left',
    clickCount: 1,
  });
  await fill('#idea-sort', 'budget');
  await waitFor('document.querySelectorAll(".idea-card").length === 6');
  await fill('#idea-search', 'bien');
  await fill('#idea-search', 'khong-co-y-tuong');
  await fill('#idea-search', '');
  await fill('#idea-sort', 'days');
  await pause(650);
  assert.equal(
    await evaluate('document.querySelectorAll(".idea-card").length'),
    6,
    'Lọc nhanh không để lại thẻ ảo',
  );
  assert.ok(
    await evaluate(
      `(() => { const boxes = [...document.querySelectorAll('.idea-card')].map(el => el.getBoundingClientRect()); return boxes.every((a,i) => boxes.every((b,j) => i===j || a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top)); })()`,
    ),
    'Thẻ không chồng nhau sau khi sắp xếp',
  );
  await click('.mood-peach');
  await waitFor('!!document.querySelector(".mood-ticket-result")');
  const moodTitle = await evaluate('document.querySelector(".ticket-result-body h3").textContent');
  await click('.mood-peach');
  assert.notEqual(
    await evaluate('document.querySelector(".ticket-result-body h3").textContent'),
    moodTitle,
    'Bấm lại mở ý tưởng khác',
  );
  await click('.mood-lime');
  await click('.mood-lilac');
  await click('.mood-peach');
  await click('.motion-toggle');
  await waitFor('!document.querySelector(".gsap-motion")');
  assert.equal(await evaluate('document.querySelectorAll(".mood-ticket-result").length'), 1);
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".mood-ticket-result")).opacity'),
    '1',
    'Dừng hiệu ứng giữa chừng vẫn đọc được vé',
  );
  assert.ok(await evaluate('document.querySelector(".ticket-confetti") === null'));
  await click('.motion-toggle');
  await waitFor('!!document.querySelector(".gsap-motion")');
  assert.equal(
    await evaluate('document.body.style.overflow'),
    '',
    'Trang không bị khóa cuộn trước khi mở phim',
  );
  await evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    document.querySelector('.hero-watch-film').focus();
  })()`);
  await click('.hero-watch-film');
  await waitFor('document.querySelector(".travel-film-dialog").open');
  assert.equal(
    await evaluate('document.querySelector(".travel-film-dialog").style.transform'),
    '',
    'Mở phim bằng bàn phím không chạy chuyển động không gian',
  );
  await click('.film-dialog-close');
  await waitFor('!document.querySelector(".travel-film-dialog").open && document.body.style.overflow === ""');
  await evaluate(
    `window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }))`,
  );
  await evaluate('document.querySelector(".hero-watch-film").focus()');
  await click('.hero-watch-film');
  await waitFor('document.querySelector(".travel-film-dialog").open');
  await pause(350);
  const filmBounds = await evaluate(
    `(() => { const r = document.querySelector('.travel-film-dialog').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const filmShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: filmBounds,
  });
  writeFileSync('.next/browser-artifacts/gsap-film-desktop.png', Buffer.from(filmShot.data, 'base64'));
  assert.equal(await evaluate('document.body.style.overflow'), 'hidden');
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await waitFor('!document.querySelector(".travel-film-dialog").open && document.body.style.overflow === ""');
  assert.equal(await evaluate('document.body.style.overflow'), '');
  assert.ok(
    await evaluate('document.activeElement.classList.contains("hero-watch-film")'),
    'Đóng phim trả focus về nút mở',
  );
  await click('.hero-watch-film');
  await waitFor('document.querySelector(".travel-film-dialog").open');
  await click('.film-dialog-close');
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await waitFor('!document.querySelector(".travel-film-dialog").open && document.body.style.overflow === ""');
  assert.equal(
    await evaluate('document.querySelector(".travel-film-dialog video").paused'),
    true,
    'Đóng phim dừng video ngay cả khi chế độ chuyển động đổi',
  );
  await call('Emulation.setEmulatedMedia', { features: [] });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  assert.equal(await evaluate('matchMedia("(hover: hover) and (pointer: fine)").matches'), false);
  await call('DOM.enable');
  await call('CSS.enable');
  const touchDocument = await call('DOM.getDocument');
  const touchVideoButton = await call('DOM.querySelector', {
    nodeId: touchDocument.root.nodeId,
    selector: '.hero-video-toggle',
  });
  const touchButtonColor = await evaluate(
    'getComputedStyle(document.querySelector(".hero-video-toggle")).backgroundColor',
  );
  await call('CSS.forcePseudoState', { nodeId: touchVideoButton.nodeId, forcedPseudoClasses: ['hover'] });
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".hero-video-toggle")).backgroundColor'),
    touchButtonColor,
    'Cảm ứng không giữ màu hover trên nút video',
  );
  await call('CSS.forcePseudoState', { nodeId: touchVideoButton.nodeId, forcedPseudoClasses: [] });
  await waitFor(
    'document.documentElement.dataset.motion === "active" && document.querySelector(".hero-media-layer img").style.transform === ""',
  );
  const mobileHero = await evaluate(
    'getComputedStyle(document.querySelector(".hero-media-layer img")).transform',
  );
  assert.ok(
    await evaluate('document.querySelector("meta[name=viewport]").content.includes("viewport-fit=cover")'),
    'Viewport hỗ trợ vùng an toàn',
  );
  assert.ok(
    await evaluate(
      '[...document.querySelectorAll(".idea-finder select, .discovery-controls input, .discovery-controls select")].every(el => parseFloat(getComputedStyle(el).fontSize)>=16)',
    ),
    'Ô nhập trên điện thoại đủ 16px',
  );
  assert.ok(
    await evaluate('document.querySelector(".hero-video-toggle").getBoundingClientRect().height >= 44'),
    'Nút video đủ vùng chạm',
  );
  for (const width of [320, 360, 390, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await evaluate('window.scrollTo({top:0,behavior:"instant"})');
    await pause(200);
    assert.ok(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      'Trang không tràn ngang ở ' + width + 'px',
    );
    await auditSurface('Trang chủ');
    assert.equal(await evaluate('document.querySelectorAll("#cach-hoat-dong article").length'), 4);
    assert.ok(
      await evaluate(`['.finder-section','.discovery-section','.story-copy','.mood-playground','.departure-content'].every(selector=>{
      const el=document.querySelector(selector)
      return el.scrollWidth<=el.clientWidth+1
    })`),
      'Các khối trang chủ vừa chiều rộng ở ' + width,
    );
    assert.ok(
      await evaluate(
        `(() => { const s=getComputedStyle(document.querySelector('.hero-video-toggle')); const lum=c=>{const rgb=c.match(/[\\d.]+/g).slice(0,3).map(n=>{const v=Number(n)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}; const a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5;})()`,
      ),
      'Chữ nút video giữ tương phản trên điện thoại ở ' + width + 'px',
    );
    const navLayout = await evaluate(`(() => {
      const selectors=['.site-nav .brand','.site-nav .nav-trips','.mobile-menu-toggle'];
      const boxes=selectors.map(selector=>{
        const element=document.querySelector(selector), rect=element.getBoundingClientRect();
        return {selector,left:rect.left,right:rect.right,width:rect.width,height:rect.height,fontSize:getComputedStyle(element).fontSize,text:element.textContent.trim()};
      });
      const valid=boxes.every(r=>r.height>=44 && r.left>=0 && r.right<=innerWidth) &&
        boxes.every((a,i)=>boxes.every((b,j)=>i===j || a.right<=b.left || b.right<=a.left));
      return {valid,viewport:innerWidth,navWidth:document.querySelector('.site-nav').getBoundingClientRect().width,boxes};
    })()`);
    if (!navLayout.valid) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(artifacts, 'mobile-nav-' + width + '.png'), Buffer.from(shot.data, 'base64'));
    }
    assert.ok(
      navLayout.valid,
      'Logo và điều hướng đủ vùng chạm, không chồng nhau ở ' + width + 'px: ' + JSON.stringify(navLayout),
    );
    assert.ok(
      await evaluate(
        '!document.querySelector(".page-tools") && parseFloat(getComputedStyle(document.body).paddingBottom) === 0',
      ),
      'Không còn thanh trắng hoặc khoảng đệm ở ' + width,
    );
    assert.ok(
      await evaluate(
        '!document.querySelector(".escape-hero .idea-finder") && !!document.querySelector(".finder-section .idea-finder")',
      ),
      'Biểu mẫu tách khỏi khung ảnh',
    );
    const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(artifacts, 'mobile-audit-' + width + '.png'), Buffer.from(shot.data, 'base64'));
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await evaluate(
    'window.scrollTo({top:scrollY+document.querySelector("#idea-group-size").getBoundingClientRect().bottom-innerHeight+16,behavior:"instant"})',
  );
  await waitFor('getComputedStyle(document.querySelector(".back-to-top")).visibility === "hidden"');
  assert.ok(
    await evaluate(
      '(() => {const e=document.querySelector("#idea-group-size"),r=e.getBoundingClientRect(); return document.elementFromPoint(r.right-20,r.top+24)===e})()',
    ),
    'Nút về đầu trang nhường chỗ cho ô chọn số người',
  );
  await evaluate('document.querySelector("#idea-search").focus()');
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".back-to-top")).display'),
    'none',
    'Ẩn nút nổi khi nhập để chừa không gian cho bàn phím',
  );
  await evaluate('document.activeElement.blur()');
  await evaluate('window.scrollTo({top:400,behavior:"instant"})');
  await pause(300);
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".hero-media-layer img")).transform'),
    mobileHero,
    'Điện thoại không chạy parallax',
  );
  await fill('#idea-search', 'bien');
  await fill('#idea-search', '');
  await fill('#idea-sort', 'budget');
  await pause(350);
  assert.equal(await evaluate('document.querySelectorAll(".idea-card").length'), 6);
  assert.ok(
    await evaluate(
      '[...document.querySelectorAll(".idea-card")].every(el => {const r=el.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth;})',
    ),
    'Lọc nhanh trên điện thoại không tràn thẻ',
  );
  await click('.mood-peach');
  await click('.mood-lime');
  await click('.mood-peach');
  await pause(300);
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".mood-ticket-result")).opacity'),
    '1',
  );
  assert.ok(
    await evaluate('document.querySelector(".ticket-confetti") === null'),
    'Điện thoại không tạo mảnh trang trí chuyển động',
  );
  assert.equal(
    await evaluate('document.querySelector(".ticket-result-image img").style.transform'),
    '',
    'Điện thoại không phóng ảnh vé',
  );
  async function tap(selector: string) {
    await evaluate(
      `(() => {const el=document.querySelector(${JSON.stringify(selector)});const r=el.getBoundingClientRect();if(r.top<80 || r.bottom>innerHeight-60) el.scrollIntoView({block:'center',behavior:'instant'});})()`,
    );
    await pause(200);
    const point = await evaluate(
      `(() => {const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,width:innerWidth,height:innerHeight};})()`,
    );
    assert.ok(
      point.x >= 0 && point.x <= point.width && point.y >= 0 && point.y <= point.height,
      'Vùng chạm nằm trong màn hình',
    );
    await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y }] });
    await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await tap('.mobile-menu-toggle');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "true"');
  await pause(300);
  await tap('.motion-toggle');
  await waitFor('document.documentElement.dataset.motion === "paused"');
  await waitFor(
    'getComputedStyle(document.querySelector(".modern-toggle [data-mark=dash]")).opacity === "1"',
  );
  await tap('.motion-toggle');
  await waitFor('document.documentElement.dataset.motion === "active"');
  await waitFor(
    'getComputedStyle(document.querySelector(".modern-toggle [data-mark=check]")).opacity === "1"',
  );
  const motionSize = await evaluate(
    '(() => {const r=document.querySelector(".motion-toggle").getBoundingClientRect();return {width:r.width,height:r.height};})()',
  );
  assert.ok(motionSize.width >= 44 && motionSize.height >= 44, 'Nút hiệu ứng đủ vùng chạm');
  assert.ok(
    await evaluate(
      '[...document.querySelectorAll(".mobile-navigation a")].every(el => el.getBoundingClientRect().height>=44)',
    ),
  );
  const menuShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync('.next/browser-artifacts/gsap-mobile-menu.png', Buffer.from(menuShot.data, 'base64'));
  await evaluate('document.querySelector(".mobile-menu-toggle").focus()');
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "false"');
  assert.ok(
    await evaluate('document.activeElement.classList.contains("mobile-menu-toggle")'),
    'Escape từ nút mở cũng đóng menu và giữ focus đúng',
  );
  await tap('.mobile-menu-toggle');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "true"');
  await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 380, y: 744 }] });
  await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "false"');
  await tap('.mobile-menu-toggle');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "true"');
  await evaluate('document.querySelector(".hero-watch-film").focus()');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "false"');
  assert.ok(
    await evaluate('document.activeElement.classList.contains("hero-watch-film")'),
    'Rời menu bằng bàn phím không bị giành lại focus',
  );
  await tap('.mobile-menu-toggle');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "true"');
  await tap('.mobile-navigation a');
  await waitFor('document.querySelector(".mobile-menu-toggle").getAttribute("aria-expanded") === "false"');
  await waitFor('location.hash === "#kham-pha"');
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');
  await pause(150);
  await tap('.hero-watch-film');
  await waitFor('document.querySelector(".travel-film-dialog").open');
  await pause(250);
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Khung phim trên điện thoại không tràn trang',
  );
  await waitFor('document.querySelector(".travel-film-dialog video").readyState >= 2');
  await evaluate('document.querySelector(".travel-film-dialog video").dispatchEvent(new Event("error"))');
  await waitFor('!!document.querySelector(".film-failure button")');
  await tap('.film-failure button');
  await waitFor(
    '!document.querySelector(".film-failure") && document.querySelector(".travel-film-dialog video").readyState >= 2',
  );
  await tap('.film-dialog-close');
  await waitFor('!document.querySelector(".travel-film-dialog").open && document.body.style.overflow === ""');
  for (const section of ['phim-chuyen-di', 'cach-hoat-dong']) {
    await evaluate('document.getElementById("' + section + '").scrollIntoView({behavior:"instant"})');
    await pause(300);
    const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(artifacts, section + '-mobile.png'), Buffer.from(shot.data, 'base64'));
  }
  await call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await navigate('/', '!!document.querySelector("#idea-search")?._valueTracker');
  await waitFor('!document.querySelector(".gsap-motion")');
  await click('.mood-peach');
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".mood-ticket-result")).opacity'),
    '1',
    'Giảm chuyển động vẫn đổi được vé',
  );
  await waitFor('!document.querySelector(".saved-filter").disabled');
  const coastDesktop = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync('.next/browser-artifacts/coastal-desktop.png', Buffer.from(coastDesktop.data, 'base64'));
  await click('.journey-ribbon button');
  await waitFor('document.querySelectorAll(".idea-card").length === 2');
  assert.equal(
    await evaluate('document.querySelector(".journey-ribbon button").getAttribute("aria-pressed")'),
    'true',
    'Lối tắt lọc biển báo trạng thái được chọn',
  );
  await evaluate('document.querySelector(".idea-finder").requestSubmit()');
  await waitFor('document.querySelector(".finder-status").textContent.includes("2 ý tưởng")');
  assert.equal(
    await evaluate('document.querySelector(".finder-status").getAttribute("role")'),
    'status',
    'Kết quả tìm được thông báo trong biểu mẫu',
  );
  await evaluate('document.querySelector(".faq-list summary").click()');
  assert.ok(
    await evaluate(
      'document.querySelector(".faq-list details").open && document.querySelector(".faq-list details p").textContent.includes("Không cần")',
    ),
    'Câu trả lời vẫn đọc được ngay với reduced motion',
  );
  await fill('#idea-search', 'BINH MINH');
  await waitFor('document.querySelectorAll(".idea-card").length === 1');
  assert.equal(await evaluate('document.querySelector(".idea-card").id'), 'idea-coast-weekend');
  await fill('#idea-group-size', '6');
  assert.ok(
    (await evaluate('document.querySelector(".idea-group-budget").textContent')).includes(
      formatMoney(9000000),
    ),
  );
  await fill('#idea-search', '<không có ý tưởng>');
  await waitFor('!!document.querySelector(".discovery-empty")');
  await clickLabel('Xóa bộ lọc');
  await fill('#idea-sort', 'budget');
  await waitFor('document.querySelectorAll(".idea-card").length === 6');
  assert.equal(await evaluate('document.querySelector(".idea-card").id'), 'idea-nature-day');
  for (let i = 1; i <= 3; i++) await click('.idea-card:nth-child(' + i + ') .compare-idea');
  assert.equal(
    await evaluate('document.querySelector(".idea-card:nth-child(4) .compare-idea").disabled'),
    true,
  );
  assert.equal(await evaluate('document.querySelectorAll(".comparison-table thead th").length'), 4);
  await auditAccessibility('bảng so sánh');
  assert.ok(
    (await evaluate('document.querySelector(".comparison-group").textContent')).includes(
      formatMoney(3000000),
    ),
  );
  await click('.idea-card:nth-child(1) .compare-idea');
  assert.equal(
    await evaluate('document.querySelector(".idea-card:nth-child(4) .compare-idea").disabled'),
    false,
  );
  await click('.idea-card:nth-child(4) .compare-idea');
  await fill('#idea-search', 'khong-khop-y-tuong');
  await waitFor('!!document.querySelector(".discovery-empty")');
  assert.equal(
    await evaluate('document.querySelectorAll(".comparison-table thead th").length'),
    4,
    'Giữ so sánh khi bộ lọc ẩn thẻ',
  );
  await clickLabel('Xóa bộ lọc');
  await fill('#idea-sort', 'budget');
  const comparisonBounds = await evaluate(
    `(() => { const r = document.querySelector('.idea-comparison').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const comparisonDesktop = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: comparisonBounds,
  });
  writeFileSync(
    '.next/browser-artifacts/comparison-desktop.png',
    Buffer.from(comparisonDesktop.data, 'base64'),
  );
  await waitFor('document.querySelector(".comparison-scroll-controls").hidden');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await evaluate('document.querySelector("#kham-pha").scrollIntoView({block:"start",behavior:"instant"})');
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Khám phá không tràn ngang trên mobile',
  );
  await auditSurface('Khám phá');
  const coastMobile = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(
    '.next/browser-artifacts/coastal-discovery-mobile.png',
    Buffer.from(coastMobile.data, 'base64'),
  );
  const ideaBounds = await evaluate(
    `(() => { const r = document.querySelector('.idea-card').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const ideaMobile = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: ideaBounds,
  });
  writeFileSync('.next/browser-artifacts/coastal-card-mobile.png', Buffer.from(ideaMobile.data, 'base64'));
  await clickLabel('Xem so sánh (3/3)');
  assert.equal(await evaluate('document.activeElement.id'), 'idea-comparison');
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Bảng so sánh cuộn trong vùng riêng, không tràn trang',
  );
  console.log('So sánh mobile: nhãn cố định, nút chuyển cột, bàn phím và hủy chuyển động.');
  for (const width of [320, 390]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await evaluate('document.querySelector(".comparison-scroll").scrollTo({left:0,behavior:"instant"})');
    await waitFor(
      '!document.querySelector(".comparison-scroll-controls").hidden && document.querySelector(".comparison-previous").disabled',
    );
    assert.ok(
      await evaluate(
        `(() => {const v=document.querySelector('.comparison-scroll'), label=document.querySelector('.comparison-table thead th'), idea=document.querySelector('.comparison-table thead th:nth-child(2)');return idea.getBoundingClientRect().width <= v.clientWidth-label.getBoundingClientRect().width+2 && document.documentElement.scrollWidth<=innerWidth;})()`,
      ),
      'Một ý tưởng nằm trọn cạnh nhãn ở ' + width + 'px',
    );
    const labelLeft = await evaluate(
      'document.querySelector(".comparison-table thead th").getBoundingClientRect().left',
    );
    await click('.comparison-next');
    assert.ok(
      await evaluate('document.querySelector(".comparison-scroll").scrollLeft > 0'),
      'Giảm chuyển động đổi cột ngay',
    );
    assert.ok(
      Math.abs(
        (await evaluate(
          'document.querySelector(".comparison-table thead th").getBoundingClientRect().left',
        )) - labelLeft,
      ) < 2,
      'Nhãn hàng giữ nguyên vị trí',
    );
    for (let i = 0; i < 3; i++) {
      if (await evaluate('document.querySelector(".comparison-next").disabled')) break;
      await click('.comparison-next');
      await pause(60);
    }
    await waitFor('document.querySelector(".comparison-next").disabled');
    assert.ok(
      await evaluate(
        `(() => {const v=document.querySelector('.comparison-scroll'),r=document.querySelector('.comparison-table thead th:last-child').getBoundingClientRect();return Math.abs(v.scrollLeft-(v.scrollWidth-v.clientWidth))<2 && r.right<=v.getBoundingClientRect().right+2;})()`,
      ),
      'Nút dừng đúng ở ý tưởng cuối',
    );
  }
  await call('Emulation.setEmulatedMedia', { features: [] });
  await waitFor('document.documentElement.dataset.motion === "active"');
  await evaluate('document.querySelector(".comparison-scroll").scrollTo({left:0,behavior:"instant"})');
  await waitFor('!document.querySelector(".comparison-next").disabled');
  await evaluate(
    'document.querySelector(".comparison-next").click();document.querySelector(".comparison-next").click()',
  );
  await waitFor('document.querySelector(".comparison-next").disabled');
  assert.ok(
    await evaluate(
      '(() => {const e=document.querySelector(".comparison-scroll");return Math.abs(e.scrollLeft-(e.scrollWidth-e.clientWidth))<2;})()',
    ),
    'Bấm nhanh hai lần vẫn đến đúng ý tưởng cuối',
  );
  await evaluate('document.querySelector(".comparison-scroll").scrollTo({left:0,behavior:"instant"})');
  await waitFor('!document.querySelector(".comparison-next").disabled');
  await click('.comparison-next');
  await waitFor('document.querySelector(".comparison-scroll").scrollLeft>0');
  const interrupted = await evaluate(
    '(() => {const e=document.querySelector(".comparison-scroll");e.dispatchEvent(new Event("touchstart"));return e.scrollLeft;})()',
  );
  await pause(300);
  assert.ok(
    Math.abs((await evaluate('document.querySelector(".comparison-scroll").scrollLeft')) - interrupted) < 2,
    'Chạm tay dừng tween ngang tại chỗ',
  );
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  const beforeKeyboard = await evaluate('document.querySelector(".comparison-scroll").scrollLeft');
  await click('.comparison-next');
  assert.ok(
    (await evaluate('document.querySelector(".comparison-scroll").scrollLeft')) > beforeKeyboard + 10,
    'Bàn phím không chờ tween ngang',
  );
  assert.ok(
    await evaluate(
      `(() => {const e=document.querySelector('.comparison-scroll'),w=e.querySelector('thead th:nth-child(2)').getBoundingClientRect().width;return Math.abs(e.scrollLeft/w-Math.round(e.scrollLeft/w))<.02;})()`,
    ),
    'Sau khi ngắt, nút đưa đến đầu cột thay vì dừng lệch',
  );
  const comparisonShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  });
  writeFileSync('.next/browser-artifacts/comparison-mobile.png', Buffer.from(comparisonShot.data, 'base64'));
  await clickLabel('Bỏ tất cả');
  await waitFor('!document.querySelector("#idea-comparison")');
  await call('Emulation.setEmulatedMedia', { features: [] });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  console.log('1. Đăng nhập, tạo kèo: ràng buộc 90 ngày và chặn gửi trùng.');
  await navigate('/login?confirm=email', '!!document.querySelector(".auth-confirmation .notice")');
  await auditAccessibility('xác nhận email');
  assert.equal(await evaluate('!!document.querySelector(".auth-confirmation form")'), false);
  const verifyKey = 'POST /api/auth/email-verify';
  const beforeVerify = counts.get(verifyKey) ?? 0;
  await navigate(
    '/login?confirm=email#token_hash=fixture-email-confirmation',
    '!location.hash && !!document.querySelector(".auth-confirmation form")',
  );
  assert.equal(await evaluate('document.body.innerText.includes("fixture-email-confirmation")'), false);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(180);
    await auditSurface('Xác nhận email');
    if (width === 390 || width === 1440) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        join(artifacts, 'email-confirmation-' + width + '.png'),
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  assert.equal(counts.get(verifyKey) ?? 0, beforeVerify);
  await submitTwice('.auth-confirmation form');
  await waitFor('!!document.querySelector("#create-trip input[name=name]")');
  assert.equal(counts.get(verifyKey), beforeVerify + 1);
  state.authenticated = false;
  const authNext = encodeURIComponent('/trips?idea=coast-weekend#create-trip');
  await navigate(
    '/login?mode=register&next=' + authNext,
    '!!document.querySelector("#confirm-password")?._valueTracker',
  );
  assert.equal(
    await evaluate('document.querySelectorAll("main").length'),
    1,
    'Trang đăng ký có đúng một vùng nội dung chính',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.ok(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    'Đăng ký không tràn ngang ở 320px',
  );
  await auditSurface('Đăng ký');
  const lampSizes = await evaluate(
    '[...document.querySelectorAll(".password-toggle")].map(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,layoutWidth:el.offsetWidth,layoutHeight:el.offsetHeight};})',
  );
  // Fractional DOMRect rounding is allowed; the actual layout must still be at least 44px.
  assert.ok(
    lampSizes.length === 2 &&
      lampSizes.every(
        (s: { width: number; height: number; layoutWidth: number; layoutHeight: number }) =>
          s.layoutWidth >= 44 && s.layoutHeight >= 44 && s.width >= 43.9 && s.height >= 43.9,
      ),
    'Đèn mật khẩu đủ vùng chạm ở 320px: ' + JSON.stringify(lampSizes),
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Đăng ký không tràn ngang',
  );
  await auditSurface('Đăng ký');
  assert.equal(
    await evaluate('!!document.querySelector(".auth-lamp[aria-controls=email]")'),
    false,
    'Đã chuyển đèn khỏi email',
  );
  await fill('#password', 'Kiểm tra 123!');
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await tap('.auth-lamp[aria-controls=password]');
  await waitFor('document.querySelector("#password").type === "text"');
  await waitFor('getComputedStyle(document.querySelector(".tide-moon")).opacity === "1"');
  assert.ok(await evaluate('document.querySelector(".auth-intro").getBoundingClientRect().height > 100'));
  const registerNight = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'auth-night-mobile.png'), Buffer.from(registerNight.data, 'base64'));
  assert.equal(
    await evaluate('document.querySelector("#password").value'),
    'Kiểm tra 123!',
    'Đèn giữ nguyên ký tự đã nhập',
  );
  assert.equal(
    await evaluate('document.querySelector("#confirm-password").type'),
    'password',
    'Mỗi đèn chỉ mở ô tương ứng',
  );
  await tap('.auth-lamp[aria-controls=password]');
  await waitFor('document.querySelector("#password").type === "password"');
  await tap('.auth-lamp[aria-controls=confirm-password]');
  await waitFor('document.querySelector("#confirm-password").type === "text"');
  assert.equal(await evaluate('document.querySelector("#password").type'), 'password');
  await tap('.auth-lamp[aria-controls=confirm-password]');
  await call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await waitFor('document.querySelector(".password-group[ data-lamp=on]") === null');
  await pause(250);
  const registerShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync('.next/browser-artifacts/auth-register-mobile.png', Buffer.from(registerShot.data, 'base64'));
  await fill('#email', 'an@example.com');
  await fill('#password', 'Travel-test-123');
  await fill('#confirm-password', 'Mismatch-123');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Mật khẩu nhập lại chưa khớp")');
  assert.equal(counts.get('POST /api/auth/register') ?? 0, 0);
  await fill('#confirm-password', 'Travel-test-123');
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#email-code")');
  await fill('#email-code', '012345');
  await click('.auth-submit');
  await waitFor(
    '!!document.querySelector("#create-trip input[name=name]") && !document.querySelector("#create-trip fieldset").disabled',
  );
  assert.equal(await evaluate('document.querySelector("input[name=name]").value'), 'Mang mùa hè đi cùng');
  state.authenticated = false;
  await navigate('/login?next=' + authNext, '!!document.querySelector("#password")?._valueTracker');
  await auditAccessibility('đăng nhập');
  await clickLabel('Dùng mã email');
  assert.equal(await evaluate('!!document.querySelector("#password")'), false);
  await fill('#email', 'an@example.com');
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#email-code")?._valueTracker');
  await fill('#email-code', '012345');
  await click('.auth-submit');
  await waitFor(
    '!!document.querySelector("#create-trip input[name=name]") && !document.querySelector("#create-trip fieldset").disabled',
  );
  state.authenticated = false;
  await navigate('/login?mode=forgot&next=' + authNext, '!!document.querySelector("#email")?._valueTracker');
  await fill('#email', 'an@example.com');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Nếu email này có tài khoản")');
  await navigate(
    '/login?mode=reset&next=' + authNext + '#token_hash=fixture-recovery',
    'location.hash === "" && document.querySelector(".auth-submit")?.textContent === "Xác nhận liên kết"',
  );
  assert.equal(await evaluate('location.hash'), '', 'Xóa proof khỏi URL sau khi đọc');
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#new-password")?._valueTracker');
  await fill('#new-password', 'Travel-new-456');
  await fill('#confirm-password', 'Travel-new-456');
  await click('.auth-submit');
  await waitFor(
    '!!document.querySelector("#create-trip input[name=name]") && !document.querySelector("#create-trip fieldset").disabled',
  );
  state.authenticated = false;
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(
    '/login?mode=reset&next=' + authNext + '&token=neon-fixture-reset',
    '!!document.querySelector("#new-password")?._valueTracker && !location.search.includes("token=")',
  );
  await fill('#new-password', 'Travel-new-456');
  await fill('#confirm-password', 'Mismatch-neon');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Mật khẩu nhập lại chưa khớp")');
  assert.equal(
    counts.get('POST /api/auth/password-reset-token') ?? 0,
    0,
    'Neon reset chặn gửi khi mật khẩu chưa khớp',
  );
  await fill('#confirm-password', 'Travel-new-456');
  await click('.auth-lamp[aria-controls=new-password]');
  assert.equal(
    await evaluate('document.querySelector("#new-password").type'),
    'text',
    'Đèn mật khẩu vẫn hoạt động trong luồng Neon',
  );
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#password")?._valueTracker');
  assert.equal(
    counts.get('POST /api/auth/password-reset-token'),
    1,
    'Neon reset gửi đúng một lần rồi về đăng nhập',
  );
  state.codeRecovery = true;
  await navigate('/login?mode=forgot&next=' + authNext, '!!document.querySelector("#email")?._valueTracker');
  await fill('#email', 'an@example.com');
  const recoveryBefore = counts.get('POST /api/auth/password-recovery') ?? 0;
  await submitTwice('.auth-form');
  await waitFor('!!document.querySelector("#recovery-code")?._valueTracker');
  assert.equal(
    counts.get('POST /api/auth/password-recovery'),
    recoveryBefore + 1,
    'Gửi mã không gửi trùng khi bấm nhanh',
  );
  assert.equal(await evaluate('document.querySelector("#recovery-code").autocomplete'), 'one-time-code');
  assert.equal(await evaluate('document.querySelector(".auth-code-actions button").disabled'), true);
  await click('.auth-code-actions button');
  assert.equal(
    counts.get('POST /api/auth/password-recovery'),
    recoveryBefore + 1,
    'Chưa hết thời gian chờ thì không gửi lại',
  );
  await fill('#recovery-code', '999999');
  await fill('#new-password', 'Travel-code-789');
  await fill('#confirm-password', 'Mismatch-code');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Mật khẩu nhập lại chưa khớp")');
  assert.equal(counts.get('POST /api/auth/password-reset-code') ?? 0, 0);
  await fill('#confirm-password', 'Travel-code-789');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Mã không đúng")');
  assert.equal(
    await evaluate('document.querySelector("#new-password").value'),
    'Travel-code-789',
    'Mã sai giữ mật khẩu vừa nhập để sửa mã',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await pause(200);
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Luồng nhập mã không tràn ngang điện thoại',
  );
  await auditSurface('Luồng nhập mã');
  const codeResetShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(
    '.next/browser-artifacts/password-reset-code-mobile.png',
    Buffer.from(codeResetShot.data, 'base64'),
  );
  await fill('#recovery-code', '012345');
  assert.equal(
    await evaluate('document.querySelector("#recovery-code").value'),
    '012345',
    'Giữ số 0 ở đầu mã',
  );
  await submitTwice('.auth-form');
  await waitFor('!!document.querySelector(".auth-reset-success")');
  assert.equal(counts.get('POST /api/auth/password-reset-code'), 2, 'Đặt lại gửi một lần dù bấm nhanh');
  assert.equal(
    await evaluate('!!document.querySelector("#recovery-code, #new-password")'),
    false,
    'Thành công loại bỏ mã và mật khẩu khỏi biểu mẫu',
  );
  await click('.auth-reset-success a');
  await waitFor('!!document.querySelector("#password")?._valueTracker');
  await fill('#email', 'an@example.com');
  await fill('#password', 'Travel-code-789');
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#create-trip input[name=name]")');
  state.authenticated = false;
  state.codeRecovery = false;
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  state.emailFeatures = false;
  await navigate(
    '/login?next=' + authNext,
    '!!document.querySelector("#password")?._valueTracker && !document.querySelector(".auth-submit").disabled',
  );
  assert.equal(
    await evaluate('!!document.querySelector(".auth-method-switch")'),
    false,
    'Không hiện phương thức đăng nhập email chưa được bật',
  );
  assert.equal(
    await evaluate('!!document.querySelector(".auth-forgot")'),
    true,
    'Luôn có lối vào khôi phục mật khẩu',
  );
  await navigate(
    '/login?mode=forgot',
    'document.body.innerText.includes("Khôi phục qua email hiện chưa khả dụng")',
  );
  assert.equal(
    await evaluate('!!document.querySelector(".auth-form")'),
    false,
    'Không để form khôi phục không hoạt động',
  );
  await navigate(
    '/login?mode=register&next=' + authNext,
    '!!document.querySelector("#confirm-password")?._valueTracker && !document.querySelector(".auth-submit").disabled',
  );
  await fill('#email', 'instant@example.com');
  await fill('#password', 'Travel-new-456');
  await fill('#confirm-password', 'Travel-new-456');
  await click('.auth-submit');
  await waitFor('!!document.querySelector("#create-trip input[name=name]")');
  state.authenticated = false;
  state.emailFeatures = true;
  await navigate('/login?next=' + authNext, '!!document.querySelector("#password")?._valueTracker');
  const loginShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  assert.ok(
    await evaluate(
      'document.querySelector(".tide-backdrop").getBoundingClientRect().width >= document.documentElement.clientWidth',
    ),
    'Cảnh nền phủ hết màn hình ngay khi mở trang',
  );
  writeFileSync('.next/browser-artifacts/auth-login-desktop.png', Buffer.from(loginShot.data, 'base64'));
  await fill('#password', 'KiemTraMau123!');
  // Mouse activation keeps the native input masked; only the clipped overlay reveals text.
  const lampPoint = await evaluate(
    `(() => {const r=document.querySelector('.auth-lamp').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`,
  );
  await call('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    button: 'left',
    clickCount: 1,
    ...lampPoint,
  });
  await call('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    button: 'left',
    clickCount: 1,
    ...lampPoint,
  });
  await waitFor('!!document.querySelector(".password-reveal")');
  assert.equal(
    await evaluate('document.querySelector(".auth-beam").style.opacity'),
    '1',
    'Bật đèn có quầng sáng ngay, không phải rê chuột mới xuất hiện',
  );
  assert.equal(await evaluate('document.querySelector("#password").type'), 'password');
  assert.equal(
    await evaluate('document.querySelector(".password-reveal").getAttribute("aria-hidden")'),
    'true',
  );
  const aim = async (dy: number) => {
    const point = await evaluate(
      `(() => { const r = document.querySelector('.password-field').getBoundingClientRect(); return {x:Math.max(2,r.left-30),y:Math.max(2,r.top+r.height/2+${dy})}; })()`,
    );
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await pause(400);
  };
  const textIsLit = () =>
    evaluate(
      `(() => {const el=document.querySelector('.password-reveal'), text=el.firstElementChild.getBoundingClientRect(), r=el.getBoundingClientRect(), x=text.left-r.left+10,y=text.top-r.top+text.height/2; const pts=el.style.clipPath.match(/-?[\\d.]+px/g).map(Number.parseFloat); let inside=false;for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){const xi=pts[i],yi=pts[i+1],xj=pts[j],yj=pts[j+1];if((yi>y)!=(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;}return inside;})()`,
    );
  await aim(0);
  await waitFor(
    'getComputedStyle(document.querySelector(".tide-moon")).opacity === "1" && getComputedStyle(document.querySelector(".tide-sun")).opacity === "0"',
  );
  const lampShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync('.next/browser-artifacts/auth-lamp-desktop.png', Buffer.from(lampShot.data, 'base64'));
  assert.equal(
    await textIsLit(),
    true,
    'Rọi ngang qua chữ mới lộ mật khẩu: ' +
      JSON.stringify(
        await evaluate(
          `(() => {const el=document.querySelector('.password-reveal'); return {clip:el.style.clipPath, field:el.getBoundingClientRect().toJSON(),text:el.firstElementChild.getBoundingClientRect().toJSON(),beam:document.querySelector('.auth-beam').style.cssText};})()`,
        ),
      ),
  );
  await aim(-220);
  assert.equal(
    await textIsLit(),
    false,
    'Đèn chĩa lên thì chữ lại được che: ' +
      (await evaluate('document.querySelector(".password-reveal").style.clipPath')),
  );
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".auth-lamp")).rotate'),
    'none',
    'Nút và vòng focus không xoay cùng đèn',
  );
  assert.notEqual(
    await evaluate('document.querySelector(".auth-lamp-icon").style.rotate'),
    '0deg',
    'Chỉ biểu tượng đèn xoay theo hướng rọi',
  );
  assert.equal(
    await evaluate(
      'getComputedStyle(document.querySelector(".password-reveal")).backgroundColor === getComputedStyle(document.querySelector("#password")).backgroundColor',
    ),
    true,
    'Không có mảng vàng đặc thay nền ô mật khẩu',
  );
  assert.ok(
    await evaluate('getComputedStyle(document.querySelector(".auth-beam")).filter.includes("blur")'),
    'Quầng sáng có viền mềm như video',
  );
  await aim(220);
  assert.equal(await textIsLit(), false, 'Đèn chĩa xuống thì chữ được che');
  const awayShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync('.next/browser-artifacts/auth-lamp-away-desktop.png', Buffer.from(awayShot.data, 'base64'));
  const closeAim = await evaluate(
    `(() => {const r=document.querySelector('.password-field').getBoundingClientRect();return {x:r.right-90,y:r.top+r.height/2};})()`,
  );
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...closeAim });
  await pause(400);
  assert.equal(await textIsLit(), false, 'Chùm sáng ngắn chưa chạm chữ thì không lộ mật khẩu');
  await evaluate(
    `(() => {window.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:200,clientY:300}));window.dispatchEvent(new Event('blur'));})()`,
  );
  await pause(200);
  assert.equal(
    await evaluate('document.querySelector(".auth-beam").style.opacity'),
    '0',
    'Rời cửa sổ tự che vùng soi',
  );
  await aim(0);
  assert.equal(await textIsLit(), true, 'Đèn hoạt động trở lại sau khi quay về cửa sổ');
  await click('.auth-lamp');
  assert.equal(
    await evaluate('!!document.querySelector(".password-reveal")'),
    false,
    'Tắt đèn loại bỏ lớp chữ rõ',
  );
  await waitFor(
    'getComputedStyle(document.querySelector(".tide-sun")).opacity === "1" && getComputedStyle(document.querySelector(".tide-night")).opacity === "0"',
  );
  await evaluate(
    `(() => {const b=document.querySelector('.auth-lamp');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));b.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));})()`,
  );
  assert.equal(
    await evaluate('document.querySelector("#password").type'),
    'text',
    'Chạm trên máy tính lai cũng xem mật khẩu trực tiếp',
  );
  await click('.auth-lamp');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor('document.documentElement.dataset.motionQuality === "light"');
  await pause(250);
  const narrowLamp = await evaluate(
    '(() => { const r=document.querySelector(".auth-lamp").getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; })()',
  );
  await call('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    button: 'left',
    clickCount: 1,
    ...narrowLamp,
  });
  await call('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    button: 'left',
    clickCount: 1,
    ...narrowLamp,
  });
  await waitFor('!!document.querySelector(".password-reveal")');
  for (const dy of [-100, 100]) {
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: narrowLamp.x, y: narrowLamp.y + dy });
    await pause(300);
    const angle = await evaluate('parseFloat(document.querySelector(".auth-lamp-icon").style.rotate)');
    assert.ok(angle * dy < 0, 'Đèn xoay khi rê chuột dọc ngay trên biểu tượng ở cửa sổ hẹp');
    assert.equal(await textIsLit(), false);
  }
  await aim(0);
  assert.equal(await textIsLit(), true);
  await click('.auth-lamp');
  await fill('#email', 'draft@example.com');
  await click('.auth-switch a');
  await waitFor('!!document.querySelector("#confirm-password")?._valueTracker');
  assert.equal(await evaluate('document.querySelector("#email").value'), 'draft@example.com');
  assert.equal(await evaluate('document.querySelector("#password").value'), '');
  await click('.auth-switch a');
  await waitFor(
    '!document.querySelector("#confirm-password") && !!document.querySelector("#password")?._valueTracker',
  );
  assert.equal(await evaluate('document.querySelector("#email").value'), 'draft@example.com');
  await fill('#password', 'KiemTraMau123!');
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    const layout = await evaluate(
      `(() => {const r=document.querySelector('.auth-card').getBoundingClientRect(), f=document.querySelector('.auth-form').getBoundingClientRect(); return {overflow:document.documentElement.scrollWidth>innerWidth,left:r.left,right:r.right,width:r.width,form:f.width,viewport:document.documentElement.clientWidth};})()`,
    );
    assert.equal(layout.overflow, false, 'Đăng nhập không tràn ngang ở ' + width);
    await auditSurface('Đăng nhập');
    assert.ok(Math.abs(layout.left - (layout.viewport - layout.right)) < 2, 'Căn giữa thẻ ở ' + width);
    assert.ok(layout.form >= Math.min(240, width - 80), 'Biểu mẫu đủ rộng ở ' + width);
    if (width >= 1440) assert.ok(layout.width >= 1200, 'Bố cục tận dụng màn hình máy tính');
    if (width === 390 || width === 1920) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        '.next/browser-artifacts/auth-responsive-' + width + '.png',
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await click('.auth-lamp');
  await pause(300);
  const reducedBeam = await evaluate('getComputedStyle(document.querySelector(".auth-beam")).transform');
  await evaluate(
    `(() => { const card = document.querySelector('.password-group'); const r = card.getBoundingClientRect(); card.dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerType:'mouse',clientX:r.left+10,clientY:r.top+10})); })()`,
  );
  await pause(300);
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".auth-beam")).transform'),
    reducedBeam,
    'Giảm chuyển động giữ tia sáng đứng yên',
  );
  assert.equal(
    await evaluate('document.querySelector("#password").type'),
    'text',
    'Giảm chuyển động vẫn xem được mật khẩu',
  );
  await click('.auth-lamp');
  await call('Emulation.setEmulatedMedia', { features: [] });
  await click('.auth-lamp');
  await evaluate(
    `Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'));`,
  );
  await waitFor('document.querySelector("#password").type === "password"');
  await evaluate('delete document.hidden');
  assert.equal(await evaluate('document.querySelector("#password").value'), 'KiemTraMau123!');
  await fill('#email', 'an@example.com');
  await fill('#password', 'wrong-password');
  await click('.password-toggle');
  assert.equal(await evaluate('document.querySelector("#password").type'), 'text');
  await click('.password-toggle');
  await click('.password-toggle');
  await click('.auth-submit');
  await waitFor('document.body.innerText.includes("Email hoặc mật khẩu không đúng")');
  assert.equal(
    await evaluate('document.querySelector("#password").type'),
    'password',
    'Gửi biểu mẫu tự che lại mật khẩu',
  );
  await fill('#password', 'Travel-new-456');
  await click('.auth-submit');
  await waitFor(
    '!!document.querySelector("#create-trip input[name=name]") && !document.querySelector("#create-trip fieldset").disabled',
  );
  assert.equal(await evaluate('document.querySelector("input[name=name]").value'), 'Mang mùa hè đi cùng');
  assert.ok(await evaluate('!!document.querySelector(".selected-idea-photo img")'));
  assert.equal(await evaluate('document.querySelector(".idea-date-helper button").disabled'), true);
  assert.deepEqual(
    await evaluate('[...document.querySelectorAll(".trips-summary dd")].map(e=>Number(e.textContent))'),
    [0, 0, 0],
    'Tổng quan dùng số liệu thật khi chưa có kèo',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await waitFor('document.querySelector(".trips-empty-photo img").complete');
  const emptyTripsShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  });
  writeFileSync('.next/browser-artifacts/trips-empty-mobile.png', Buffer.from(emptyTripsShot.data, 'base64'));
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}))");
  await click('.trips-empty button');
  await waitFor('document.activeElement.id === "create-trip-name"');
  assert.equal(
    await evaluate('document.querySelector("#create-trip-name").value'),
    'Mang mùa hè đi cùng',
    'Chuyển nhanh đến tạo kèo giữ ý tưởng đã chọn',
  );
  state.created = true;
  state.extraTrips = [
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Biển Đà Nẵng',
      status: 'VOTING',
      windowStart: shiftDay(start, 20),
      windowEnd: shiftDay(start, 22),
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'An Yên',
      status: 'FINALIZED',
      windowStart: shiftDay(start, 10),
      windowEnd: shiftDay(start, 12),
    },
  ];
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate('/trips?idea=coast-weekend', 'document.querySelectorAll(".trip-result-row").length === 3');
  await auditAccessibility('danh sách chuyến đi');
  await waitFor('document.documentElement.dataset.motionQuality === "full"');
  await pause(350);
  assert.deepEqual(
    await evaluate('[...document.querySelectorAll(".trips-summary dd")].map(e=>Number(e.textContent))'),
    [3, 2, 1],
  );
  await evaluate("window.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',bubbles:true}))");
  await fill('select[name=tripSort]', 'NAME');
  await waitFor('document.querySelector(".trip-link strong").textContent.startsWith("An Yên")');
  await pause(300);
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".trip-result-row")].every(e=>getComputedStyle(e).transform==="none" || getComputedStyle(e).transform==="matrix(1, 0, 0, 1, 0, 0)")',
    ),
    true,
    'GSAP hoàn tất sắp xếp không để thẻ lệch vị trí',
  );
  await fill('.trip-list-filters input', 'da nang');
  assert.equal(
    await evaluate('document.querySelectorAll(".trip-result-row").length'),
    1,
    'Tìm tên kèo không dấu',
  );
  await fill('select[name=tripStatus]', 'FINALIZED');
  await waitFor('!!document.querySelector(".trips-no-results")');
  await click('[data-filter-remove=status]');
  assert.equal(await evaluate('document.querySelector(".trip-list-filters input").value'), 'da nang');
  assert.equal(await evaluate('document.querySelector("select[name=tripSort]").value'), 'NAME');
  await waitFor('document.querySelectorAll(".trip-result-row").length === 1');
  await fill('select[name=tripStatus]', 'FINALIZED');
  await waitFor('!!document.querySelector(".trips-no-results")');
  await click('.trips-no-results button');
  await waitFor('document.querySelectorAll(".trip-result-row").length === 3');
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}))");
  await fill('select[name=tripSort]', 'START_DESC');
  assert.equal(
    await evaluate('document.querySelector(".trip-link strong").textContent.startsWith("Biển Đà Nẵng")'),
    true,
    'Sắp xếp bằng bàn phím đổi ngay',
  );
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".trip-result-row")].every(e=>getComputedStyle(e).transform==="none")',
    ),
    true,
    'Bàn phím không chờ chuyển động danh sách',
  );
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(180);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      true,
      'Danh sách kèo không tràn ngang ở ' + width,
    );
    await evaluate('window.scrollTo({top:0,behavior:"instant"})');
    await auditSurface('Danh sách kèo');
    assert.ok(
      await evaluate(
        `[...document.querySelectorAll('.trips-heading-actions > *')].every(el=>el.offsetHeight>=44 && el.scrollWidth<=el.clientWidth+1)`,
      ),
      'Thao tác quản lý kèo đủ chỗ ở ' + width,
    );
    if (width <= 768) {
      assert.ok(
        await evaluate('document.querySelector(".trip-link").getBoundingClientRect().bottom < 844'),
        'Kèo đầu tiên nằm trong màn hình ở ' + width,
      );
      assert.equal(await evaluate('document.querySelector("#trip-options").offsetHeight'), 0);
      await click('.trip-filter-toggle');
      await waitFor('document.querySelector("#trip-options").offsetHeight > 0');
      await auditSurface('Bộ lọc kèo đang mở');
      await click('.trip-filter-toggle');
      assert.equal(
        await evaluate('document.querySelector("select[name=tripSort]").value'),
        'START_DESC',
        'Thu gọn giữ thứ tự đã chọn',
      );
    }
    if (width === 390 || width === 1440) {
      await evaluate('window.scrollTo({top:0,behavior:"instant"})');
      const tripsShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        '.next/browser-artifacts/trips-list-' + width + '.png',
        Buffer.from(tripsShot.data, 'base64'),
      );
    }
  }
  await fill('select[name=tripSort]', 'START_ASC');
  assert.equal(
    await evaluate('document.querySelector(".trip-link").getAttribute("href")'),
    '/trips/' + tripId,
  );
  await call('Emulation.setEmulatedMedia', { features: [] });
  state.created = false;
  state.extraTrips = [];
  await navigate(
    '/trips?idea=coast-weekend',
    '!!document.querySelector(".trips-empty") && !document.querySelector("#create-trip fieldset").disabled',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Thẻ ý tưởng và biểu mẫu tạo kèo không tràn ngang',
  );
  await auditSurface('Thẻ ý tưởng và biểu mẫu tạo kèo');
  const createBounds = await evaluate(
    `(() => { const r = document.querySelector('.create-trip-panel').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const createShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: createBounds,
  });
  writeFileSync('.next/browser-artifacts/selected-idea-mobile.png', Buffer.from(createShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await fill('#create-trip input[name=name]', 'Kèo kiểm thử');
  await fill('input[name=displayName]', 'An');
  await fill('input[name=windowStart]', start);
  await clickLabel('Chọn khung 2 ngày theo gợi ý');
  assert.equal(await evaluate('document.querySelector("input[name=windowEnd]").value'), shiftDay(start, 1));
  await fill('input[name=windowEnd]', shiftDay(start, 90));
  assert.equal(await evaluate('document.querySelector("input[name=windowEnd]").checkValidity()'), false);
  await fill('input[name=windowEnd]', end);
  await submitTwice('#create-trip form');
  console.log('Đang mở kèo vừa tạo.');
  await waitFor('!!document.querySelector("#availability")');
  await auditAccessibility('tổng quan kèo');
  assert.equal(counts.get('POST /api/trips'), 1);
  await waitFor('!!document.querySelector(".room-nav-motion")');
  assert.equal(await evaluate('document.querySelector(".journey-progress").dataset.step'), '0');
  state.badTripOverview = true;
  await navigate(
    '/trips/' + tripId,
    'document.querySelector(".status-card h1")?.textContent === "Có sự cố khi tải trang."',
  );
  assert.equal(
    await evaluate('document.querySelector(".status-card").innerText.includes("Cannot read")'),
    false,
    'Màn hình lỗi không lộ chi tiết nội bộ',
  );
  state.badTripOverview = false;
  await click('.status-actions button');
  await waitFor('!!document.querySelector("#availability")');
  assert.equal(
    await evaluate('document.querySelector(".room-nav").parentElement.classList.contains("trip-room")'),
    true,
    'Thanh chuyển mục không bị giới hạn trong phần tóm tắt ngắn',
  );
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".room-nav")).position'), 'sticky');
  const originalRoomName = trip.name;
  trip.name = 'Chuyến đi biển cùng hội bạn thân, khám phá bờ cát xanh và những miền đất mới';
  await click('.trip-hero button');
  await waitFor(`document.querySelector('.trip-hero h1').textContent === ${JSON.stringify(trip.name)}`);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(180);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      true,
      'Chi tiết kèo với tên dài không tràn ngang ở ' + width,
    );
    await auditSurface('Chi tiết kèo với tên dài');
    if ([320, 390, 1440].includes(width)) {
      await click('.inbox-trigger');
      await waitFor('document.querySelector(".trip-inbox").open');
      await auditSurface('Thông báo');
      assert.ok(
        await evaluate(
          'document.querySelector(".trip-inbox").scrollWidth <= document.querySelector(".trip-inbox").clientWidth',
        ),
      );
      if (width === 390 || width === 1440) {
        const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(join(artifacts, 'inbox-' + width + '.png'), Buffer.from(shot.data, 'base64'));
      }
      if (width === 1440) {
        await click('.inbox-tools button');
        await click('.inbox-mark');
        await waitFor('document.querySelectorAll(".inbox-scroll li").length===2');
        await click('.inbox-tools button:last-child');
        await waitFor('!!document.querySelector(".inbox-empty")');
      }
      await click('.trip-inbox header button');
    }
    assert.ok(
      await evaluate(
        '[...document.querySelectorAll(".room-nav a, .room-section-links a")].every(e=>e.getBoundingClientRect().height>=44)',
      ),
      'Vùng chạm điều hướng đủ lớn ở ' + width,
    );
    assert.ok(
      await evaluate(
        'parseFloat(getComputedStyle(document.querySelector("#availability input[name=budget]")).fontSize)>=16',
      ),
      'Ô nhập đủ cỡ chữ trên ' + width,
    );
    if (width === 390 || width === 1440) {
      await waitFor('document.querySelector(".trip-hero-photo img").complete');
      await evaluate('window.scrollTo({top:0,behavior:"instant"})');
      const roomShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        '.next/browser-artifacts/room-overview-' + width + '.png',
        Buffer.from(roomShot.data, 'base64'),
      );
    }
  }
  trip.name = originalRoomName;
  await click('.trip-hero button');
  await waitFor(
    `document.querySelector('.trip-hero h1').textContent === ${JSON.stringify(originalRoomName)}`,
  );
  assert.equal(await evaluate('document.querySelector(".inbox-count")'), null);
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await pause(200);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}))");
  await click('.room-section-links a[href="#trip-members"]');
  assert.equal(
    await evaluate('document.activeElement.id'),
    'trip-members',
    'Lối tắt bằng bàn phím đến đúng phần thành viên ngay',
  );
  assert.ok(
    await evaluate(
      'document.querySelector("#trip-members").getBoundingClientRect().top>=document.querySelector(".room-nav").getBoundingClientRect().bottom',
    ),
    'Thanh chuyển mục không che phần vừa chuyển tới',
  );
  assert.ok(
    await evaluate(
      'document.querySelector(".room-nav").getBoundingClientRect().top>=0 && document.querySelector(".room-nav").getBoundingClientRect().top<12',
    ),
    'Thanh tổng quan/chi phí vẫn nhìn thấy khi cuộn sâu',
  );
  assert.ok(
    await evaluate(`[...document.querySelectorAll('.room-nav a')].every(a => {
    const r = a.getBoundingClientRect();
    return a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  })`),
    'Cả hai tab nhận được thao tác khi cuộn sâu',
  );
  await evaluate("window.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',bubbles:true}))");
  await click('.room-section-links a[href="#availability"]');
  await waitFor('document.activeElement.id === "availability"');
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (let i = 0; i < 2; i++) {
    await click('.room-nav a:nth-child(2)');
    await waitFor(
      '!!document.querySelector("#expense-title") && document.querySelector(".room-nav a:nth-child(2)").getAttribute("aria-current") === "page"',
    );
    await click('.room-nav a:first-child');
    await waitFor(
      '!!document.querySelector("#availability") && document.querySelector(".room-nav a:first-child").getAttribute("aria-current") === "page"',
    );
  }
  await pause(300);
  assert.ok(
    await evaluate(
      `(() => {const a=document.querySelector('.room-nav [aria-current="page"]').getBoundingClientRect(), b=document.querySelector('.room-nav-indicator').getBoundingClientRect(); return Math.abs(a.left-b.left)<2 && Math.abs(a.width-b.width)<2;})()`,
    ),
    'Gạch chân khớp tab đang chọn sau khi chuyển nhanh',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await pause(250);
  assert.ok(
    await evaluate(
      `(() => {const a=document.querySelector('.room-nav [aria-current="page"]').getBoundingClientRect(), b=document.querySelector('.room-nav-indicator').getBoundingClientRect(); return Math.abs(a.left-b.left)<2 && Math.abs(a.width-b.width)<2;})()`,
    ),
    'Gạch chân căn đúng sau đổi kích thước',
  );
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await waitFor('!document.querySelector(".room-nav-motion")');
  assert.equal(
    await evaluate('getComputedStyle(document.querySelector(".room-nav-indicator")).display'),
    'none',
  );
  assert.notEqual(
    await evaluate(
      'getComputedStyle(document.querySelector(".room-nav [aria-current=page]")).borderBottomColor',
    ),
    'rgba(0, 0, 0, 0)',
    'Tắt hiệu ứng vẫn có dấu tab đang chọn',
  );
  await call('Emulation.setEmulatedMedia', { features: [] });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor('!!document.querySelector(".room-nav-motion")');
  assert.ok(
    await evaluate(
      '!!document.querySelector("[data-task=availability]") && !!document.querySelector("[data-task=open-poll]")',
    ),
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Nhắc việc không tràn ngang trên mobile',
  );
  await auditSurface('Nhắc việc');
  const tasksBounds = await evaluate(
    `(() => { const r = document.querySelector('.trip-task-area').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const tasksShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: tasksBounds,
  });
  writeFileSync(join(artifacts, 'tasks-mobile.png'), Buffer.from(tasksShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await clickLabel('Hoạt động gần đây');
  assert.ok(await evaluate('document.querySelector(".activity-list").innerText.includes("Tạo kèo")'));

  console.log('2. Lịch rảnh, mở bình chọn: ngày đúng thứ tự, khóa lúc gửi, giữ bản nhập khi lỗi.');
  await click('#availability .date-button');
  await fill('#availability input[name=budget]', '1000000');
  await click('.motion-toggle');
  await waitFor('document.documentElement.dataset.motion === "paused"');
  assert.equal(
    await evaluate('document.querySelector("#availability input[name=budget]").value'),
    '1000000',
    'Tắt chuyển động không xóa nội dung nhập',
  );
  await click('.motion-toggle');
  await waitFor('document.documentElement.dataset.motion === "active"');
  assert.equal(
    await evaluate('document.querySelectorAll("#availability .date-button[aria-pressed=true]").length'),
    1,
    'Bật lại hiệu ứng giữ ngày đã chọn',
  );
  await navigate('/trips/' + tripId, `!!document.querySelector('#availability .draft-notice button')`);
  await clickLabel('Khôi phục bản nháp');
  await waitFor('document.querySelector("#availability input[name=budget]").value === "1000000"');
  assert.equal(
    await evaluate(`document.querySelectorAll('#availability .date-button[aria-pressed="true"]').length`),
    1,
  );
  await submitTwice('#availability form');
  await waitFor(
    '!document.querySelector("#availability fieldset").disabled && document.body.innerText.includes("Đã lưu lịch rảnh") && !document.querySelector("[data-task=availability]")',
  );
  assert.equal(counts.get('PUT ' + base + '/me/availability'), 1);
  assert.equal(await evaluate('!!document.querySelector("[data-task=availability]")'), false);
  await waitFor('!!document.querySelector(".group-days-highlights")');
  await click('.date-suggestions summary');
  await fill('.date-suggestions select', '2');
  await waitFor('!!document.querySelector(".date-suggestions p[role=status]")');
  await fill('.date-suggestions select', '1');
  await fill('.date-suggestions label:last-child select', '1');
  await fill('input[name=start-1]', end);
  await fill('input[name=end-1]', end);
  await fill('input[name=title-1]', 'Giữ tên khi chọn lịch');
  await click('.date-suggestions li button');
  await waitFor('document.querySelector("input[name=start-1]").value === "' + start + '"');
  assert.equal(await evaluate('document.querySelector("input[name=end-1]").value'), start);
  assert.equal(
    await evaluate('document.querySelector("input[name=title-1]").value'),
    'Giữ tên khi chọn lịch',
  );
  assert.equal(counts.get('POST ' + base + '/poll') ?? 0, 0);
  await auditSurface('Gợi ý ngày đi chung');
  await click('.date-suggestions summary');
  await fill('#group-availability select', 'popular');
  assert.equal(
    await evaluate('document.querySelector(".group-days-grid li:first-child strong").textContent'),
    formatDay(start),
  );
  await click('#group-availability input[type=checkbox]');
  assert.equal(
    await evaluate('document.querySelectorAll(".group-days-grid > li").length'),
    enumerateDays(start, end).filter(isWeekend).length,
  );
  await click('#group-availability input[type=checkbox]');
  const groupShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(join(artifacts, 'group-desktop.png'), Buffer.from(groupShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Lịch nhóm không tràn ngang trên mobile',
  );
  await auditSurface('Lịch nhóm');
  const groupBounds = await evaluate(
    `(() => { const r = document.querySelector('#group-availability').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const groupMobileShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: groupBounds,
  });
  writeFileSync(join(artifacts, 'group-mobile.png'), Buffer.from(groupMobileShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await clickLabel('Mở quản lý link mời');
  async function checkCode(token: string) {
    await waitFor('!!document.querySelector(".invite-code canvas")');
    const rgba = await evaluate(
      `(()=>{const canvas=document.createElement("canvas"); canvas.width=canvas.height=256;const ctx=canvas.getContext("2d");ctx.drawImage(document.querySelector(".invite-code canvas"),0,0,256,256);return Array.from(ctx.getImageData(0,0,256,256).data)})()`,
    );
    assert.equal(
      jsQR(new Uint8ClampedArray(rgba), 256, 256)?.data,
      (await evaluate('location.origin')) + '/invite/' + token,
    );
  }
  await checkCode('test-link');
  await waitFor(`!!document.querySelector('input[readonly]')`);
  await clickLabel('Khóa link mời');
  await waitFor('document.body.innerText.includes("Link mời đang khóa")');
  assert.equal(await evaluate('!!document.querySelector(".invite-code canvas")'), false);
  await clickLabel('Mở lại link mời');
  await waitFor('document.body.innerText.includes("Link mời đang mở")');
  await clickLabel('Thay link mời');
  await clickLabel('Xác nhận thay link');
  await waitFor(
    `Array.from(document.querySelectorAll('input[readonly]')).some(el => el.value.includes('new-link'))`,
  );
  await checkCode('new-link');
  await clickLabel('Tạo link khôi phục');
  await waitFor(
    `Array.from(document.querySelectorAll('input[readonly]')).some(el => el.value.includes('/recover#'))`,
  );
  assert.equal(counts.get('POST ' + base + '/members/org/recovery-links'), 1);
  for (let i = 0; i < 2; i++) {
    await fill(`input[name=title-${i}]`, 'Phương án ' + (i + 1));
    await fill(`input[name=destination-${i}]`, 'Đà Lạt');
    await fill(`input[name=start-${i}]`, end);
    assert.equal(await evaluate(`document.querySelector('input[name=end-${i}]').checkValidity()`), false);
    await fill(`input[name=end-${i}]`, end);
    await fill(`input[name=cost-${i}]`, '600000');
  }
  await clickLabel('Thêm phương án thứ ba');
  await fill('input[name=title-2]', 'Nháp phương án 3');
  await fill('input[name=destination-2]', 'Huế');
  await navigate('/trips/' + tripId, `!!document.querySelector('#open-poll .draft-notice button')`);
  await clickLabel('Khôi phục bản nháp');
  await waitFor(`document.querySelector('input[name=title-2]')?.value === 'Nháp phương án 3'`);
  assert.equal(await evaluate('document.querySelector("input[name=title-0]").value'), 'Phương án 1');
  assert.equal(await evaluate('document.querySelector("input[name=start-0]").value'), end);
  const pausedReads = state.overviewReads;
  await evaluate(`window.dispatchEvent(new Event('online'))`);
  await pause(350);
  assert.equal(state.overviewReads, pausedReads, 'Không cập nhật đè bản nháp chưa gửi');
  await submitTwice('#open-poll form');
  assert.equal(await evaluate('document.querySelector("#open-poll > form > fieldset").disabled'), true);
  await waitFor('document.body.innerText.includes("Lỗi thử nghiệm")');
  assert.equal(await evaluate('document.querySelector("input[name=title-0]").value'), 'Phương án 1');
  await submitTwice('#open-poll form');
  await waitFor('!!document.querySelector("#poll-options")');
  assert.equal(counts.get('POST ' + base + '/poll'), 2);
  await pause(550);
  assert.equal(await evaluate('document.querySelector(".journey-progress").dataset.step'), '1');
  assert.ok(
    await evaluate(
      'Math.abs(parseFloat(getComputedStyle(document.querySelector(".journey-progress path:last-child")).strokeDasharray)-100)<2',
    ),
    'Nét SVG đến đúng bước bình chọn',
  );
  assert.ok(await evaluate('!!document.querySelector("[data-task=vote]")'));
  await evaluate(
    `Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }); window.dispatchEvent(new Event('offline'))`,
  );
  await waitFor('document.querySelector(".live-updates").dataset.state === "offline"');
  const offlineReads = state.overviewReads;
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await pause(200);
  assert.equal(state.overviewReads, offlineReads, 'Không tải lại khi chưa có mạng');
  await evaluate('delete navigator.onLine');
  trip.name = 'Kèo đã cập nhật từ nhóm';
  await evaluate(`document.activeElement?.blur(); window.dispatchEvent(new Event('online'))`);
  await waitFor('document.querySelector(".trip-hero h1").textContent === "Kèo đã cập nhật từ nhóm"');
  await waitFor('document.querySelector(".live-updates").dataset.state === "on"');
  await click('.live-switch');
  await waitFor(
    'document.querySelector(".live-updates").dataset.state === "off" && document.querySelector(".live-switch .modern-toggle").dataset.on === "false"',
  );
  const disabledReads = state.overviewReads;
  await evaluate(`window.dispatchEvent(new Event('online'))`);
  await pause(350);
  assert.equal(state.overviewReads, disabledReads, 'Tắt tự cập nhật phải dừng truy vấn nền');
  await click('.live-updates input');

  console.log('3. Bình chọn, chi tiết phiếu, chốt sớm và xác nhận tham gia.');
  await click('#poll-options .option-choice input');
  assert.equal(
    await evaluate('document.querySelectorAll("#poll-options .option-card[data-selected=true]").length'),
    1,
  );
  await click('#poll-options .poll-ballot-form > label.check input');
  assert.equal(
    await evaluate('document.querySelectorAll("#poll-options .option-choice input:checked").length'),
    0,
    'Không đi được phương án nào xóa lựa chọn trong bản nhập',
  );
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll("#poll-options .option-choice input")].every(e=>e.disabled)',
    ),
    true,
  );
  await click('#poll-options .poll-ballot-form > label.check input');
  await click('#poll-options .option-choice input');
  await submitTwice('#poll-options form');
  await waitFor(
    'document.body.innerText.includes("Đã lưu phiếu") && !document.querySelector("#poll-options button[type=submit]").disabled && !document.querySelector("[data-task=vote]")',
  );
  assert.equal(counts.get('PUT ' + base + '/me/ballot'), 1);
  assert.ok(
    await evaluate(
      'document.querySelector(".poll-saved-note").textContent.includes("Bạn đã lưu 1 phương án")',
    ),
    'Phân biệt phiếu đã lưu và lựa chọn chưa gửi',
  );
  state.pollTallyOverride = { perOption: { 'option-0': 2, 'option-1': 1 }, none: 0, total: 2 };
  await click('.trip-hero button');
  await waitFor('document.querySelector(".poll-result-track").getAttribute("aria-valuemax") === "2"');
  await pause(300);
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".poll-result-track")].map(e=>[Number(e.getAttribute("aria-valuenow")),Number(e.getAttribute("aria-valuemax"))])',
    ),
    [
      [2, 2],
      [1, 2],
      [0, 2],
    ],
    'Thanh phiếu dùng số người bình chọn, kể cả phương án chưa có phiếu',
  );
  assert.ok(
    await evaluate(
      'getComputedStyle(document.querySelectorAll(".poll-result-track > span")[1]).transform.startsWith("matrix(0.5,")',
    ),
    'Tỷ lệ 1 trong 2 người hiển thị 50%',
  );
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      true,
      'Bình chọn không tràn ngang ở ' + width,
    );
    await auditSurface('Bình chọn');
    assert.ok(
      await evaluate(
        'document.querySelector(".poll-ballot-actions button").getBoundingClientRect().height>=44',
      ),
      'Nút lưu phiếu đủ vùng nhấn',
    );
    if (width === 390 || width === 1440) {
      const bounds = await evaluate(
        `(() => {const r=document.querySelector('#poll-options').getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};})()`,
      );
      const shot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: bounds,
      });
      writeFileSync('.next/browser-artifacts/poll-votes-' + width + '.png', Buffer.from(shot.data, 'base64'));
    }
  }
  state.pollTallyOverride = undefined;
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click('.trip-hero button');
  await waitFor('document.querySelector(".poll-result-track").getAttribute("aria-valuemax") === "1"');
  assert.equal(await evaluate('!!document.querySelector("[data-task=vote]")'), false);
  assert.ok(await evaluate('!!document.querySelector("[data-task=finalize]")'));
  assert.equal(await evaluate('document.body.innerText.includes("Chi tiết phiếu của thành viên")'), true);
  await fill('#finalize select', 'option-0');
  await submitTwice('#finalize form');
  await waitFor(`!!document.querySelector('[aria-label="Xác nhận chốt phương án"]')`);
  await click('[aria-label="Xác nhận chốt phương án"] button');
  await waitFor('!!document.querySelector("#final-plan")');
  await pause(550);
  assert.equal(await evaluate('document.querySelector(".journey-progress").dataset.step'), '2');
  assert.ok(
    await evaluate(
      'Math.abs(parseFloat(getComputedStyle(document.querySelector(".journey-progress path:last-child")).strokeDasharray)-200)<2',
    ),
    'Nét SVG đến đúng bước chốt',
  );
  assert.ok(await evaluate('!!document.querySelector("[data-task=confirm]")'));
  await click('#final-plan button');
  await waitFor('document.querySelector("#final-plan").innerText.includes("Trạng thái của bạn Tham gia")');
  assert.equal(counts.get('PUT ' + base + '/me/participation'), 1);
  assert.equal(await evaluate('!!document.querySelector("[data-task=confirm]")'), false);
  await waitFor(
    '!!document.querySelector("#trip-preparation fieldset") && !document.querySelector("#trip-preparation fieldset").disabled',
  );
  assert.equal(await evaluate('document.querySelectorAll(".preparation-list li").length'), 6);
  await waitFor('!!document.querySelector(".add-stop:enabled")');
  await click('.add-stop');
  await waitFor('!!document.querySelector(".route-form")');
  await fill('input[name=stop-title]', 'Ngắm bình minh');
  await fill('input[name=stop-place]', 'Bãi biển Mỹ Khê, Đà Nẵng');
  await click('.route-form button[type=submit]');
  await waitFor('!!document.querySelector(".stop-list li")');
  assert.ok(
    await evaluate(
      'document.querySelector(".place-map a").href.includes(encodeURIComponent("Bãi biển Mỹ Khê, Đà Nẵng"))',
    ),
  );
  await auditSurface('Lịch trình');
  await click('.preparation-list input');
  await fill('#preparation-new', 'Mang máy ảnh');
  await submitTwice('.preparation-add');
  assert.equal(
    await evaluate('document.querySelectorAll(".preparation-list li").length'),
    7,
    'Không thêm trùng khi gửi nhanh hai lần',
  );
  await clickLabel('Thêm đồ đi biển');
  await clickLabel('Thêm đồ đi biển');
  assert.equal(await evaluate('document.querySelectorAll(".preparation-list li").length'), 10);
  await clickLabel('Tải danh sách');
  const preparation = await downloaded('chot-keo-chuan-bi.txt');
  assert.ok(preparation.includes('[x] Kiểm tra giấy tờ cần mang theo'));
  assert.ok(preparation.includes('[ ] Mang máy ảnh'));
  assert.ok(preparation.includes('1/10'));
  await navigate(
    '/trips/' + tripId,
    '!!document.querySelector("#trip-preparation fieldset") && !document.querySelector("#trip-preparation fieldset").disabled',
  );
  assert.equal(await evaluate('document.querySelectorAll(".preparation-list li").length'), 10);
  assert.equal(await evaluate('document.querySelector(".preparation-list input").checked'), true);
  state.viewer = 'bob';
  await navigate(
    '/trips/' + tripId,
    '!!document.querySelector("#trip-preparation fieldset") && !document.querySelector("#trip-preparation fieldset").disabled',
  );
  assert.equal(
    await evaluate('document.querySelectorAll(".preparation-list li").length'),
    6,
    'Danh sách chuẩn bị tách theo thành viên',
  );
  assert.equal(await evaluate('document.querySelectorAll(".preparation-list input:checked").length'), 0);
  state.viewer = 'org';
  await navigate(
    '/trips/' + tripId,
    '!!document.querySelector("#trip-preparation fieldset") && !document.querySelector("#trip-preparation fieldset").disabled',
  );
  await evaluate(
    `window.__preparationStorageSet = Storage.prototype.setItem; Storage.prototype.setItem = function() { throw new DOMException('Denied', 'SecurityError'); }`,
  );
  await click('.preparation-list li:nth-child(2) input');
  await waitFor('document.querySelector("#trip-preparation").innerText.includes("Trình duyệt chưa cho lưu")');
  assert.equal(await evaluate('document.querySelectorAll(".preparation-list input:checked").length'), 2);
  await evaluate(
    'Storage.prototype.setItem = window.__preparationStorageSet; delete window.__preparationStorageSet',
  );
  await click('.preparation-list li:nth-child(2) input');
  await clickLabel('Đặt lại');
  await clickLabel('Giữ danh sách');
  assert.equal(
    await evaluate('document.querySelectorAll(".preparation-list li").length'),
    10,
    'Hủy đặt lại giữ nguyên danh sách',
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Danh sách chuẩn bị không tràn ngang',
  );
  await auditSurface('Danh sách chuẩn bị');
  const preparationBounds = await evaluate(
    `(() => { const r = document.querySelector('#trip-preparation').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const preparationShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: preparationBounds,
  });
  writeFileSync(
    '.next/browser-artifacts/preparation-mobile.png',
    Buffer.from(preparationShot.data, 'base64'),
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await clickLabel('Tải lịch chuyến đi');
  const calendar = await downloaded('chot-keo-chuyen-di.ics');
  assert.ok(calendar.includes('DTSTART;VALUE=DATE:' + end.replace(/-/g, '')));
  assert.ok(calendar.includes('DTEND;VALUE=DATE:' + shiftDay(end, 1).replace(/-/g, '')));
  await evaluate(
    `Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText:()=>Promise.reject(new DOMException('Denied', 'NotAllowedError'))}})`,
  );
  await clickLabel('Sao chép tóm tắt');
  await waitFor('!!document.querySelector(".plan-tools textarea")');
  await waitFor('document.activeElement === document.querySelector(".plan-tools textarea")');
  assert.equal(
    await evaluate(
      'document.activeElement.selectionEnd - document.activeElement.selectionStart === document.activeElement.value.length',
    ),
    true,
    'Khi clipboard bị chặn, chọn sẵn toàn bộ tóm tắt cho thao tác sao chép thủ công',
  );
  assert.ok(await evaluate('document.querySelector(".plan-tools textarea").value.includes("Đà Lạt")'));
  assert.equal(
    await evaluate('document.querySelector(".plan-tools textarea").value.includes("1.000.000")'),
    false,
  );
  await evaluate(`(() => {
    window.clipboardWrites = [];
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
      writeText: text => { window.clipboardWrites.push(text); return new Promise(resolve => setTimeout(resolve, 180)); }
    }});
    const button = [...document.querySelectorAll('.plan-tools button')].find(el => el.textContent.trim() === 'Sao chép tóm tắt');
    button.click(); button.click();
  })()`);
  await waitFor('document.querySelector(".plan-tools").textContent.includes("Đã sao chép tóm tắt")');
  assert.equal(
    await evaluate('window.clipboardWrites.length'),
    1,
    'Một yêu cầu clipboard cho hai lần nhấn liên tiếp',
  );
  assert.equal(await evaluate('!!document.querySelector(".plan-tools textarea")'), false);
  const intervalReads = state.overviewReads;
  for (let i = 0; state.overviewReads <= intervalReads && i < 180; i++) await pause(100);
  assert.ok(state.overviewReads > intervalReads, 'Tự cập nhật định kỳ sau 15 giây');

  console.log('4. Thêm/lọc/sửa/xóa khoản chi và ghi nhận chuyển tiền hai phía.');
  await navigate('/trips/' + tripId + '?tab=chi-phi', '!!document.querySelector("#expense-title")');
  await auditAccessibility('chi phí chuyến đi');
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      true,
      'Trang chi phí không tràn ngang ở ' + width,
    );
    await auditSurface('Trang chi phí');
    assert.ok(
      await evaluate(
        `(() => {const a=document.querySelector('.room-nav [aria-current="page"]').getBoundingClientRect(),b=document.querySelector('.room-nav-indicator').getBoundingClientRect();return Math.abs(a.left-b.left)<2&&Math.abs(a.width-b.width)<2;})()`,
      ),
      'Gạch chân chi phí khớp ngay sau đổi kích thước ở ' + width,
    );
    if (width === 390 || width === 1440) {
      await evaluate('window.scrollTo({top:0,behavior:"instant"})');
      const ledgerShot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });
      writeFileSync(
        '.next/browser-artifacts/room-costs-' + width + '.png',
        Buffer.from(ledgerShot.data, 'base64'),
      );
    }
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await clickLabel('Thêm khoản chi');
  await fill('input[name=description]', 'Ăn tối');
  await fill('input[name=amountVnd]', '300000');
  await fill('select[name=payerId]', 'bob');
  await fill('select[name=splitMode]', 'CUSTOM');
  await fill('input[name=share-org]', '100000');
  await fill('input[name=share-bob]', '199999');
  assert.equal(
    await evaluate(
      `document.querySelector('form[aria-label="Thêm khoản chi"] button[type=submit]').disabled`,
    ),
    true,
  );
  assert.ok(await evaluate('document.querySelector(".split-preview").innerText.includes("còn thiếu")'));
  await fill('input[name=share-bob]', '200000');
  const expenseDraftKey = draftKey(tripId, 'org', 'expense:new');
  const seed = await evaluate(
    `JSON.parse(sessionStorage.getItem(${JSON.stringify(expenseDraftKey)})).extra.requestSeed`,
  );
  await navigate('/trips/' + tripId + '?tab=chi-phi', '!!document.querySelector("#expense-title")');
  await clickLabel('Thêm khoản chi');
  await waitFor('document.body.innerText.includes("Có bản nháp chưa gửi")');
  await clickLabel('Khôi phục bản nháp');
  await waitFor('document.querySelector("input[name=description]").value === "Ăn tối"');
  assert.equal(await evaluate('document.querySelector("select[name=payerId]").value'), 'bob');
  assert.equal(await evaluate('document.querySelector("select[name=splitMode]").value'), 'CUSTOM');
  assert.equal(await evaluate('document.querySelector("input[name=share-bob]").value'), '200000');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Biểu mẫu chia tiền không tràn ngang',
  );
  await auditSurface('Biểu mẫu chia tiền');
  const splitBounds = await evaluate(
    `(() => { const r = document.querySelector('.ledger-form').getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const splitShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: splitBounds,
  });
  writeFileSync(join(artifacts, 'split-mobile.png'), Buffer.from(splitShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await submitTwice('form[aria-label="Thêm khoản chi"]');
  await waitFor(
    `document.body.innerText.includes('Đã thêm khoản chi') && !document.querySelector('form[aria-label="Thêm khoản chi"]')`,
  );
  assert.equal(counts.get('POST ' + base + '/expenses'), 1);
  assert.ok(requestKeys.get('POST ' + base + '/expenses')!.startsWith(seed + ':'));
  await waitFor('!!document.querySelector(".budget-open:enabled")');
  await click('.budget-open');
  await fill('input[name=limit]', '350000');
  await clickLabel('Lưu hạn mức');
  await waitFor('document.querySelector(".budget-column").dataset.limit==="near"');
  await fill('.chart-heading select', 'payerId');
  await waitFor('document.querySelector(".spending-bars").innerText.includes("Bình")');
  await click('.payout-box summary');
  await clickLabel('Thêm tài khoản nhận tiền');
  await fill('input[name=bank]', 'Test Bank');
  await fill('input[name=account]', '00123456');
  await fill('input[name=holder]', 'AN');
  await clickLabel('Lưu thông tin');
  await waitFor('document.querySelector(".payout-box").innerText.includes("3456")');
  await click('.payout-box summary');
  await click('.receipt summary');
  await evaluate(
    `(async()=>{const canvas=document.createElement('canvas');const blob=await new Promise(r=>canvas.toBlob(r));const files=new DataTransfer();files.items.add(new File([blob],"test.png",{type:"image/png"}));const f=document.querySelector('.receipt input');f.files=files.files;f.dispatchEvent(new Event("change",{bubbles:true}))})()`,
  );
  await waitFor('!!document.querySelector(".save-receipt:enabled")');
  await click('.save-receipt');
  await waitFor('!!document.querySelector(".view-receipt:enabled")');
  await click('.receipt summary');
  await click('.view-receipt');
  await waitFor('document.querySelector(".receipt img")?.naturalWidth>0');
  await click('.receipt summary');
  assert.equal(await evaluate(`sessionStorage.getItem(${JSON.stringify(expenseDraftKey)})`), null);
  await fill('[aria-controls=expense-results][type=search]', 'an toi');
  assert.equal(
    await evaluate('document.querySelector("#expense-results").innerText.includes("Ăn tối")'),
    true,
  );
  await fill('[aria-controls=expense-results][type=search]', 'khong co');
  assert.equal(
    await evaluate('document.querySelector("#expense-results").innerText.includes("Không tìm thấy")'),
    true,
  );
  assert.equal(
    await evaluate(
      `Array.from(document.querySelectorAll('button')).find(el => el.textContent.trim() === 'Xuất kết quả CSV').disabled`,
    ),
    true,
  );
  await fill('[aria-controls=expense-results][type=search]', '');
  await click('#expense-results .actions button');
  assert.equal(await evaluate('document.querySelector("select[name=splitMode]").value'), 'CUSTOM');
  assert.equal(await evaluate('document.querySelector("input[name=share-org]").value'), '100000');
  await fill('input[name=description]', 'Ăn tối cả nhóm');
  await fill('input[name=amountVnd]', '300001');
  assert.equal(
    await evaluate(`document.querySelector('form[aria-label="Sửa khoản chi"] button[type=submit]').disabled`),
    true,
  );
  await fill('input[name=share-bob]', '200001');
  await submitTwice('form[aria-label="Sửa khoản chi"]');
  await waitFor('document.body.innerText.includes("Đã cập nhật khoản chi")');
  await waitFor(`!document.querySelector('form[aria-label="Sửa khoản chi"]')`);
  await waitFor('document.querySelector("#expense-results")?.getAttribute("aria-busy") === "false"');
  await clickLabel('Thêm khoản chi');
  await waitFor('!!document.querySelector("input[name=description]")');
  await fill('input[name=description]', 'Bản nháp thành viên cũ');
  await fill('input[name=amountVnd]', '100000');
  state.inactiveIds = ['bob'];
  await clickLabel('Làm mới chi phí');
  await waitFor(
    'document.querySelector(".split-preview").innerText.includes("Danh sách thành viên đã thay đổi")',
  );
  assert.equal(
    await evaluate(
      `document.querySelector('form[aria-label="Thêm khoản chi"] button[type=submit]').disabled`,
    ),
    true,
  );
  await clickLabel('Quay lại');
  await clickLabel('Thêm khoản chi');
  await waitFor('document.body.innerText.includes("Có bản nháp chưa gửi")');
  await clickLabel('Khôi phục bản nháp');
  await waitFor('document.body.innerText.includes("Bản nháp không còn phù hợp")');
  assert.equal(await evaluate('document.querySelector("input[name=amountVnd]").value'), '');
  await clickLabel('Bỏ bản lưu');
  state.inactiveIds = [];
  await clickLabel('Quay lại');
  await clickLabel('Làm mới chi phí');
  await waitFor(
    `!Array.from(document.querySelectorAll('button')).find(el => el.textContent.trim() === 'Thêm khoản chi').disabled`,
  );
  await clickLabel('Thêm khoản chi');
  await fill('input[name=description]', 'Khoản nhập nhầm');
  await fill('input[name=amountVnd]', '100000');
  await submitTwice('form[aria-label="Thêm khoản chi"]');
  await waitFor('document.querySelectorAll("#expense-results > ul > li").length === 2');
  await evaluate("window.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',bubbles:true}))");
  await fill('select[name=expenseSort]', 'AMOUNT_ASC');
  await waitFor(
    'document.querySelector(".expense-record .ledger-line strong").textContent === "Khoản nhập nhầm"',
  );
  await fill('select[name=expenseSort]', 'AMOUNT_DESC');
  await waitFor(
    'document.querySelector(".expense-record .ledger-line strong").textContent === "Ăn tối cả nhóm"',
  );
  await fill('.expense-filters select:not([name])', 'bob');
  assert.equal(
    await evaluate('document.querySelectorAll(".expense-record").length'),
    1,
    'Kết hợp sắp xếp và lọc người trả',
  );
  await fill('#expense-search', 'an toi');
  const expenseFilterBounds = await evaluate(`(() => {
    const r=document.querySelector('.expense-filters').getBoundingClientRect();
    return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};
  })()`);
  const expenseFilterShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: expenseFilterBounds,
  });
  writeFileSync(join(artifacts, 'filters-expenses.png'), Buffer.from(expenseFilterShot.data, 'base64'));
  await click('[data-filter-remove=payer]');
  assert.equal(
    await evaluate('document.querySelector("#expense-search").value'),
    'an toi',
    'Bỏ người trả không xóa tìm kiếm',
  );
  assert.equal(
    await evaluate('document.querySelector("select[name=expenseSort]").value'),
    'AMOUNT_DESC',
    'Bỏ lọc người trả giữ thứ tự khoản chi',
  );
  await click('[data-filter-remove=query]');
  await waitFor('document.querySelectorAll(".expense-record").length === 2');
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}))");
  await fill('select[name=expenseSort]', 'AMOUNT_ASC');
  assert.equal(
    await evaluate('document.querySelector(".expense-record .ledger-line strong").textContent'),
    'Khoản nhập nhầm',
    'Bàn phím sắp xếp khoản chi ngay',
  );
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Khoản chi đã lọc/sắp xếp không tràn ngang ở ' + width,
    );
    await auditSurface('Khoản chi đã lọc/sắp xếp');
    if (width === 390 || width === 1440) {
      const clip = await evaluate(
        '(()=>{const r=document.querySelector(".spending-panel").getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1}})()',
      );
      const s = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
      writeFileSync(join(artifacts, 'finance-' + width + '.png'), Buffer.from(s.data, 'base64'));
    }
    if (width === 390 || width === 1440) {
      const bounds = await evaluate(
        `(() => {const r=document.querySelector('.expense-workspace').getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};})()`,
      );
      const shot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: bounds,
      });
      writeFileSync(
        '.next/browser-artifacts/expenses-sorted-' + width + '.png',
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  await fill('select[name=expenseSort]', 'DEFAULT');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await fill('[aria-controls=expense-results][type=search]', 'an toi');
  await clickLabel('Xuất kết quả CSV');
  const csv = await downloaded('chot-keo-khoan-chi.csv');
  assert.ok(csv.includes('Ăn tối cả nhóm'));
  assert.equal(csv.includes('Khoản nhập nhầm'), false);
  assert.ok(csv.includes('300001'));
  assert.ok(csv.includes('An: 100000'));
  assert.ok(csv.includes('Bình: 200001'));
  await fill('[aria-controls=expense-results][type=search]', '');
  await click('#expense-results > ul > li:last-child .actions button:last-child');
  await click('[aria-label="Xác nhận xóa khoản chi"] button');
  await waitFor('document.querySelectorAll("#expense-results > ul > li").length === 1');
  await click('[aria-labelledby="payment-title"] > button');
  await fill('form[aria-label="Ghi nhận khoản chuyển"] input[name=amountVnd]', '100000');
  assert.equal(await evaluate('document.querySelector(".recipient b").textContent'), '000123456');
  await evaluate(
    `Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))}})`,
  );
  await clickLabel('Sao chép số tài khoản');
  await waitFor('document.activeElement === document.querySelector(".recipient input")');
  assert.equal(await evaluate('document.activeElement.value'), '000123456');
  assert.equal(
    await evaluate('document.activeElement.selectionEnd - document.activeElement.selectionStart'),
    9,
  );
  for (const width of [320, 390, 1440]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 950,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await auditSurface('Sao chép số tài khoản thủ công');
  }
  await submitTwice('form[aria-label="Ghi nhận khoản chuyển"]');
  await waitFor('document.body.innerText.includes("Người nhận cần xác nhận")');
  assert.equal(counts.get('POST ' + base + '/settlements'), 1);
  await waitFor(
    'document.querySelector(".payment-metrics > div:nth-child(3) strong").textContent === "1 khoản"',
  );
  await clickLabel('Cần tôi xác nhận');
  assert.equal(await evaluate('document.querySelectorAll("#pending-results > li").length'), 0);
  await clickLabel('Tất cả');
  assert.equal(await evaluate('document.querySelectorAll("#pending-results > li").length'), 1);
  state.viewer = 'bob';
  await navigate(
    '/trips/' + tripId + '?tab=chi-phi',
    '!!document.querySelector(".settlement-response button")',
  );
  assert.equal(
    await evaluate('document.querySelector(".payment-metrics > div:nth-child(2) strong").textContent'),
    '1 khoản',
  );
  await clickLabel('Xem khoản cần xác nhận');
  assert.ok(
    await evaluate(
      `Array.from(document.querySelectorAll('.pending-filters button')).some(el => el.textContent === 'Cần tôi xác nhận' && el.getAttribute('aria-pressed') === 'true')`,
    ),
  );
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'Nhắc xác nhận tiền không tràn ngang',
  );
  await auditSurface('Nhắc xác nhận tiền');
  const moneyBounds = await evaluate(
    `(() => { const r = document.querySelector('.payment-attention').parentElement.getBoundingClientRect(); return {x:r.left+scrollX, y:r.top+scrollY, width:r.width, height:r.height, scale:1}; })()`,
  );
  const moneyShot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: moneyBounds,
  });
  writeFileSync(join(artifacts, 'payments-mobile.png'), Buffer.from(moneyShot.data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click('.settlement-response button');
  await waitFor('document.body.innerText.includes("Số dư của nhóm đã cân bằng")');
  assert.equal(
    await evaluate('document.querySelector(".payment-metrics > div:nth-child(2) strong").textContent'),
    '0 khoản',
  );
  await clickLabel('Lịch sử chuyển tiền (1)');
  await fill('select[aria-controls=payment-history]', 'REJECTED');
  assert.equal(await evaluate('document.querySelectorAll("#payment-history > li").length'), 0);
  await fill('select[aria-controls=payment-history]', 'CONFIRMED');
  assert.equal(await evaluate('document.querySelectorAll("#payment-history > li").length'), 1);

  console.log('5. Link mời, khôi phục và bố cục 390px.');
  await navigate('/invite/invalid-link', 'document.body.innerText.includes("Hãy nhờ người tổ chức")');
  assert.equal(
    await evaluate('!!document.querySelector("form")'),
    false,
    'Link mời không hợp lệ không cho nhập thông tin tham gia',
  );
  assert.equal(await evaluate('document.querySelector(".access-return a")?.getAttribute("href")'), '/');
  await navigate(
    '/invite/closed-link',
    'document.body.innerText.includes("Kèo đã ngừng nhận thành viên mới")',
  );
  assert.equal(await evaluate('!!document.querySelector("input[name=consent]")'), false);
  await navigate('/invite/name-conflict', '!!document.querySelector("input[name=consent]")');
  await fill('input[name=displayName]', 'Bình');
  await click('input[name=consent]');
  await submitTwice('form');
  await waitFor(
    'document.querySelector("#invite-name").getAttribute("aria-invalid") === "true" && document.activeElement.id === "invite-name"',
  );
  assert.equal(
    await evaluate('document.activeElement.id'),
    'invite-name',
    'Tên trùng đưa focus về đúng ô để sửa',
  );
  assert.equal(
    await evaluate('document.querySelector("#invite-name").value'),
    'Bình',
    'Lỗi tham gia giữ tên đã nhập',
  );
  assert.equal(counts.get('POST /api/invites/name-conflict/join'), 1);
  await navigate('/invite/test-link', '!!document.querySelector("input[name=consent]")');
  assert.equal(
    await evaluate('document.querySelector("input[name=consent]").checked'),
    false,
    'Không tự đồng ý chia sẻ thông tin',
  );
  await fill('input[name=displayName]', 'Bình');
  assert.equal(
    await evaluate('document.querySelector("form").checkValidity()'),
    false,
    'Phải chủ động đồng ý trước khi tham gia',
  );
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(160);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Lời mời không tràn ngang ở ' + width,
    );
    await auditSurface('Lời mời');
    assert.ok(
      await evaluate('parseFloat(getComputedStyle(document.querySelector("#invite-name")).fontSize)>=16'),
    );
    if (width === 390 || width === 1440) {
      await waitFor('document.querySelector(".access-visual img").naturalWidth>0');
      await evaluate('window.scrollTo({top:0,behavior:"instant"})');
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        '.next/browser-artifacts/invite-entry-' + width + '.png',
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  assert.equal(
    await evaluate('document.querySelector("#invite-name").value'),
    'Bình',
    'Đổi kích thước không làm mất tên đang nhập',
  );
  await click('input[name=consent]');
  await submitTwice('form');
  await waitFor('!!document.querySelector(".trip-hero")');
  assert.equal(counts.get('POST /api/invites/test-link/join'), 1);
  assert.equal(await evaluate('!!document.querySelector(".activity-panel")'), false);
  await navigate('/recover', 'document.body.innerText.includes("Bạn cần link khôi phục")');
  assert.equal(await evaluate('!!document.querySelector("form button")'), false);
  await navigate(
    '/recover#' + 'b'.repeat(43),
    '!!document.querySelector("form button[type=submit]") && !location.hash',
  );
  assert.equal(counts.get('POST /api/recovery/redeem') ?? 0, 0, 'Mở link không tự dùng mã khôi phục');
  await submitTwice('form');
  await waitFor('document.body.innerText.includes("Link đã hết hạn, đã được dùng hoặc không hợp lệ")');
  assert.equal(
    await evaluate('!!document.querySelector("form button")'),
    false,
    'Mã đã bị từ chối không còn nút gửi lại',
  );
  await navigate(
    '/recover#' + 'a'.repeat(43),
    '!!document.querySelector("form button[type=submit]") && !location.hash',
  );
  assert.equal(counts.get('POST /api/recovery/redeem'), 1, 'Đọc link hợp lệ vẫn chưa tiêu thụ mã');
  assert.equal(
    await evaluate('document.body.textContent.includes("a".repeat(43))'),
    false,
    'Không hiển thị mã bí mật lên giao diện',
  );
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(160);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Khôi phục truy cập không tràn ngang ở ' + width,
    );
    await auditSurface('Khôi phục truy cập');
    assert.ok(await evaluate('document.querySelector("form button").getBoundingClientRect().height>=44'));
    if (width === 390 || width === 1440) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        '.next/browser-artifacts/recover-entry-' + width + '.png',
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  await submitTwice('form');
  await waitFor('!!document.querySelector(".trip-hero")');
  assert.equal(counts.get('POST /api/recovery/redeem'), 2);
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  mkdirSync('.next/browser-artifacts', { recursive: true });
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync('.next/browser-artifacts/room-mobile.png', Buffer.from(screenshot.data, 'base64'));

  console.log('6. Tự cập nhật khi hết hạn; người đã đăng nhập mở lại /login.');
  trip.confirmDeadline = new Date(Date.now() + 3000).toISOString();
  await navigate('/trips/' + tripId, '!!document.querySelector(".trip-hero")');
  const before = state.overviewReads;
  for (let i = 0; state.overviewReads <= before && i < 50; i++) await pause(100);
  assert.ok(state.overviewReads > before, 'Tự cập nhật sau hạn xác nhận');
  await waitFor('document.querySelector(".task-deadline").innerText.includes("Đã hết hạn")');
  await navigate(
    '/login?next=' + encodeURIComponent('/trips/' + tripId),
    '!!document.querySelector(".trip-hero")',
  );

  console.log('7. Đóng/hủy kèo có xác nhận số dư, quyền chỉ đọc và xóa dữ liệu.');
  state.viewer = 'org';
  await navigate('/trips/' + tripId, 'document.body.innerText.includes("Quản lý kèo")');
  await clickLabel('Đóng kèo');
  await waitFor('document.activeElement.classList.contains("management-decision")');
  assert.equal(counts.get('POST ' + base + '/close') ?? 0, 0, 'Mở xác nhận không tự đóng kèo');
  await click('.management-decision button.secondary');
  await waitFor('document.activeElement.textContent.trim() === "Đóng kèo"');
  await clickLabel('Đóng kèo');
  await clickLabel('Đóng kèo');
  await waitFor('document.body.innerText.includes("Còn số dư hoặc khoản đang chờ")');
  await clickLabel('Đóng kèo');
  await waitFor(
    'document.body.innerText.includes("Đã đóng kèo") && !document.body.innerText.includes("Quản lý kèo")',
  );
  assert.equal(await evaluate('!!document.querySelector("#availability")'), false);
  assert.equal(await evaluate('!!document.querySelector("#trip-preparation")'), false);
  trip.status = 'COLLECTING';
  trip.version++;
  await navigate('/trips/' + tripId, 'document.body.innerText.includes("Quản lý kèo")');
  await clickLabel('Hủy kèo');
  await clickLabel('Hủy kèo');
  await waitFor('document.body.innerText.includes("Còn số dư hoặc khoản đang chờ")');
  await clickLabel('Hủy kèo');
  await waitFor('document.body.innerText.includes("Kèo đã hủy · Tiến trình đã dừng")');
  assert.equal(await evaluate('!!document.querySelector(".plan-tools")'), false);
  state.viewer = 'bob';
  await navigate('/trips/' + tripId, '!!document.querySelector(".privacy-panel")');
  const bobDraft = draftKey(tripId, 'bob', 'poll'),
    orgDraft = draftKey(tripId, 'org', 'poll');
  await evaluate(
    `sessionStorage.setItem(${JSON.stringify(bobDraft)}, '{}'); sessionStorage.setItem(${JSON.stringify(orgDraft)}, '{}')`,
  );
  await clickLabel('Dữ liệu của tôi');
  await clickLabel('Xóa dữ liệu của tôi');
  await waitFor('document.activeElement.matches(".privacy-confirm input")');
  assert.ok(
    await evaluate(
      `document.activeElement.getAttribute('aria-describedby').split(' ').every(id=>document.getElementById(id)?.textContent.length>0)`,
    ),
    'Ô xác nhận liên kết với thông tin tác động và lịch sử số tiền',
  );
  assert.equal(
    await evaluate('document.querySelector(".privacy-confirm button[type=submit]").disabled'),
    true,
    'Chưa gõ XOA không thể gửi yêu cầu xóa',
  );
  await click('.privacy-confirm button.secondary');
  await waitFor('document.activeElement.classList.contains("privacy-open")');
  assert.equal(counts.get('POST ' + base + '/me/anonymize') ?? 0, 0, 'Quay lại giữ nguyên dữ liệu');
  await clickLabel('Xóa dữ liệu của tôi');
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Dữ liệu cá nhân không tràn ngang ở ' + width,
    );
    await auditSurface('Dữ liệu cá nhân');
    if (width === 390) {
      const r = await evaluate(
        `(() => {const r=document.querySelector('.privacy-panel').getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};})()`,
      );
      const shot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: r,
      });
      writeFileSync('.next/browser-artifacts/privacy-mobile.png', Buffer.from(shot.data, 'base64'));
    }
  }
  await fill('.privacy-panel input[autocomplete=off]', 'XOA');
  await submitTwice('.privacy-panel form');
  await waitFor('document.body.innerText.includes("Đã ẩn danh hồ sơ")');
  assert.equal(counts.get('POST ' + base + '/me/anonymize'), 1);
  await waitFor('document.activeElement.id === "page-status-title"');
  assert.equal(await evaluate(`sessionStorage.getItem(${JSON.stringify(bobDraft)})`), null);
  assert.equal(await evaluate(`sessionStorage.getItem(${JSON.stringify(orgDraft)})`), '{}');
  state.authenticated = true;
  state.viewer = 'org';
  await navigate('/trips', '!!document.querySelector(".privacy-panel")');
  await clickLabel('Tài khoản và dữ liệu');
  await clickLabel('Xóa tài khoản');
  await fill('.privacy-panel input[autocomplete=off]', 'XOA');
  await submitTwice('.privacy-panel form');
  await waitFor('document.body.innerText.includes("Đã xóa tài khoản")');
  assert.equal(counts.get('DELETE /api/account'), 1);
  assert.equal(await evaluate(`sessionStorage.getItem(${JSON.stringify(orgDraft)})`), null);
  console.log('8. Trình duyệt chặn lưu trữ: biểu mẫu vẫn dùng được và có thông báo rõ ràng.');
  state.authenticated = true;
  state.viewer = 'org';
  trip.status = 'COLLECTING';
  trip.version++;
  await navigate('/trips/' + tripId, '!!document.querySelector("#open-poll")');
  await evaluate(
    `Storage.prototype.setItem = function() { throw new DOMException('Denied', 'SecurityError'); }`,
  );
  await fill('input[name=title-0]', 'Vẫn nhập được');
  await waitFor('document.body.innerText.includes("Không lưu được bản nháp")');
  assert.equal(await evaluate('document.querySelector("input[name=title-0]").value'), 'Vẫn nhập được');
  assert.deepEqual(errors, []);
  assert.equal((await fetch(app + '/trang-khong-ton-tai')).status, 404, 'Trang không tồn tại giữ HTTP 404');
  await navigate('/trang-khong-ton-tai', '!!document.querySelector(".status-card")');
  assert.ok(await evaluate('document.querySelector("meta[name=robots]")?.content.includes("noindex")'));
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(150);
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Trang không tìm thấy không tràn ngang ở ' + width,
    );
    await auditSurface('Trang không tìm thấy');
    if (width === 390 || width === 1440) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync('.next/browser-artifacts/not-found-' + width + '.png', Buffer.from(shot.data, 'base64'));
    }
  }
  assert.deepEqual(errors, []);
  await click('.motion-toggle');
  await waitFor('document.documentElement.dataset.motion === "paused"');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 720,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await navigate(
    '/',
    '!!document.querySelector(".escape-hero") && document.querySelector(".motion-toggle:enabled")?.getAttribute("aria-checked") === "false"',
  );
  assert.equal(
    await evaluate('!!document.querySelector(".gsap-motion")'),
    false,
    'Giữ lựa chọn dừng khi mở trang mới',
  );
  await click('.motion-toggle');
  await waitFor('!!document.querySelector(".gsap-motion")');
  await evaluate('window.scrollTo({ top: 900, behavior: "instant" })');
  await waitFor(
    '!document.querySelector(".back-to-top").hidden && !!document.querySelector(".back-to-top circle[pathLength]").style.strokeDashoffset',
  );
  assert.ok(
    await evaluate(`(() => {
    const ring = document.querySelector('.back-to-top circle[pathLength]');
    const expected = scrollY / (document.documentElement.scrollHeight - innerHeight);
    return Math.abs(1 - Number(ring.style.strokeDashoffset)/100 - expected) < .02 &&
      document.documentElement.scrollWidth <= innerWidth;
  })()`),
    'Vòng tiến độ khớp vị trí cuộn và vừa màn hình nhỏ',
  );
  assert.ok(
    await evaluate(
      '(() => { const e=document.querySelector(".back-to-top"),r=e.getBoundingClientRect(); return getComputedStyle(e).position==="fixed" && r.width>=44 && r.width<=48 && r.height===r.width && r.right<=innerWidth && r.left>innerWidth-80 && r.top>innerHeight-80; })()',
    ),
  );
  await evaluate('window.scrollTo({ top: 560, behavior: "instant" })');
  await pause(120);
  assert.equal(await evaluate('document.querySelector(".back-to-top").hidden'), false);
  for (const width of [320, 390, 768, 1440]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 850,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await evaluate('window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})');
    await pause(450);
    await auditSurface('Chân trang');
    assert.ok(
      await evaluate(`[...document.querySelectorAll('.travel-footer a')].every(a => {
      const r = a.getBoundingClientRect();
      return r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
        a.contains(document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)) &&
        (!a.hash || !!document.querySelector(a.hash));
    })`),
      'Liên kết chân trang có đích và không bị che ở ' + width,
    );
    if (width === 390 || width === 1440) {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(artifacts, 'footer-' + width + '.png'), Buffer.from(shot.data, 'base64'));
    }
  }
  assert.deepEqual(errors, []);
  state.authenticated = true;
  await navigate('/account', '!!document.querySelector("#profile-name")');
  await auditAccessibility('tài khoản');
  for (const width of [1440, 320, 390]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 950,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await pause(400);
    await auditSurface('Hồ sơ');
    await waitFor('[...document.querySelectorAll(".account-options img")].every(img=>img.naturalWidth>0)');
    const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(artifacts, 'account-' + width + '.png'), Buffer.from(shot.data, 'base64'));
  }
  await fill('#profile-name', 'Hải Anh');
  await click('.account-options button:nth-child(2)');
  const profileSaves = counts.get('PUT /api/account') ?? 0;
  await submitTwice('.account-edit');
  await waitFor('document.querySelector(".account-summary h2").textContent==="Hải Anh"');
  assert.equal(
    counts.get('PUT /api/account'),
    profileSaves + 1,
    'Lưu hồ sơ không gửi trùng trong cùng một lượt',
  );
  state.accountProfile.name = 'Tên đã cập nhật từ thiết bị khác';
  state.accountProfile.image = '/images/escape-forest.jpg';
  await click('.account-refresh');
  await waitFor('document.querySelector("#profile-name").value === "Tên đã cập nhật từ thiết bị khác"');
  assert.equal(
    await evaluate('document.querySelector(".account-summary h2").textContent'),
    state.accountProfile.name,
  );
  await fill('#profile-name', 'Bản tên đang sửa');
  state.accountProfile.name = 'Tên cập nhật lần hai';
  state.accountProfile.image = '/images/escape-town.jpg';
  await click('.account-refresh');
  await waitFor('document.querySelector(".account-summary h2").textContent === "Tên cập nhật lần hai"');
  assert.equal(await evaluate('document.querySelector("#profile-name").value'), 'Bản tên đang sửa');
  assert.equal(
    await evaluate(
      'document.querySelector(".account-options button[aria-pressed=true]").getAttribute("aria-label")',
    ),
    'Phố cổ',
  );
  await navigate('/account/password', '!!document.querySelector("#old-pass")');
  await auditSurface('Đổi mật khẩu');
  assert.equal(await evaluate('document.querySelectorAll(".auth-lamp").length'), 3);
  await fill('#old-pass', 'sample-previous');
  await fill('#new-pass', 'sample-fresh');
  await fill('#repeat-pass', 'sample-invalid');
  await waitFor('document.body.innerText.includes("chưa khớp")');
  assert.equal(await evaluate('document.querySelector("#repeat-pass").getAttribute("aria-invalid")'), 'true');
  assert.equal(
    await evaluate('document.querySelector("#repeat-pass").getAttribute("aria-describedby")'),
    'account-password-error',
  );
  await fill('#repeat-pass', 'sample-fresh');
  const passwordChanges = counts.get('POST /api/account/password') ?? 0;
  await submitTwice('.account-password form');
  await waitFor('document.body.innerText.includes("Đã đổi mật khẩu")');
  assert.equal(
    counts.get('POST /api/account/password'),
    passwordChanges + 1,
    'Đổi mật khẩu chỉ gửi một yêu cầu',
  );
  state.authenticated = false;
  await navigate(
    '/login?mode=register',
    '!!document.querySelector("#confirm-password")?._valueTracker && !!document.querySelector(".auth-submit:enabled")',
  );
  await fill('#email', 'taken@example.test');
  await fill('#password', 'example-pass');
  await fill('#confirm-password', 'example-pass');
  await click('.auth-submit');
  await waitFor('document.querySelector("#auth-title").textContent==="Đăng nhập"');
  assert.equal(await evaluate('document.querySelector("#email").value'), 'taken@example.test');
  assert.equal(await evaluate('document.querySelector("#password").value'), '');
  await clickLabel('Đăng ký bằng email khác');
  await waitFor('!!document.querySelector("#confirm-password") && !document.querySelector("#email").value');
  await fill('#email', 'draft@example.test');
  await evaluate(
    `Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }); window.dispatchEvent(new Event('offline'))`,
  );
  await waitFor('!!document.querySelector("[data-connection=offline]")');
  await auditSurface('Ngoại tuyến khi nhập tài khoản');
  assert.equal(await evaluate('document.querySelector("#email").value'), 'draft@example.test');
  await evaluate(`delete navigator.onLine; window.dispatchEvent(new Event('online'))`);
  await waitFor('!!document.querySelector("[data-connection=restored]")');
  assert.equal(
    await evaluate('document.querySelector("#email").value'),
    'draft@example.test',
    'Kết nối lại giữ bản nhập',
  );
  // Tải chậm, lỗi và thử lại dùng cùng hệ trạng thái trên các trang làm việc.
  state.authenticated = true;
  for (const surface of [
    { path: '/trips', api: '/api/trips', ready: '!!document.querySelector("#create-trip")', name: 'kèo' },
    {
      path: '/account',
      api: '/api/account',
      ready: '!!document.querySelector("#profile-name")',
      name: 'hồ sơ',
    },
    {
      path: '/trips/' + tripId,
      api: base,
      ready: '!!document.querySelector(".trip-hero")',
      name: 'phòng kèo',
    },
  ]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 950,
      deviceScaleFactor: 1,
      mobile: true,
    });
    resourceFaults.set(surface.api, { status: 503, delay: 2500 });
    await navigate(surface.path, '!!document.querySelector("main .loading-line")');
    await auditSurface('Đang tải ' + surface.name);
    if (surface.api === '/api/trips') {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(artifacts, 'resource-loading-mobile.png'), Buffer.from(shot.data, 'base64'));
    }
    assert.equal(await evaluate('document.querySelectorAll("main h1").length'), 1);
    await waitFor('!!document.querySelector("main [role=alert]")');
    for (const width of [320, 390, 768, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 950,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await auditSurface('Lỗi tải ' + surface.name);
      if (surface.api === '/api/trips' && width === 390) {
        const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(join(artifacts, 'resource-error-mobile.png'), Buffer.from(shot.data, 'base64'));
      }
    }
    if (surface.api === '/api/trips') {
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(artifacts, 'resource-error-desktop.png'), Buffer.from(shot.data, 'base64'));
    }
    resourceFaults.delete(surface.api);
    await clickLabel('Thử lại');
    await waitFor(surface.ready);
    assert.equal(await evaluate('!!document.querySelector("main [role=alert]")'), false);
  }
  // A background refresh must preserve the mounted form, its draft and filters.
  for (const surface of [
    {
      path: '/trips',
      api: '/api/trips',
      field: '#create-trip-name',
      refresh: '.refresh-trips',
      name: 'trips',
    },
    {
      path: '/account',
      api: '/api/account',
      field: '#profile-name',
      refresh: '.account-refresh',
      name: 'account',
    },
    {
      path: '/trips/' + tripId + '?tab=chi-phi',
      api: base + '/expenses',
      field: '#expense-search',
      refresh: '.ledger-toolbar button.secondary',
      name: 'ledger',
    },
  ]) {
    await navigate(surface.path, `!!document.querySelector(${JSON.stringify(surface.field)})`);
    await waitFor(`!document.querySelector(${JSON.stringify(surface.refresh)}).disabled`);
    await fill(surface.field, 'Bản nhập chưa lưu');
    await evaluate(
      `document.querySelector(${JSON.stringify(surface.field)}).dataset.refreshDraft = 'retained'`,
    );
    resourceFaults.set(surface.api, { status: 503, delay: 800 });
    await click(surface.refresh);
    await waitFor('!!document.querySelector("[data-refresh-state=loading]")');
    assert.equal(
      await evaluate(`document.querySelector(${JSON.stringify(surface.field)}).value`),
      'Bản nhập chưa lưu',
      'Giữ bản nhập trong lúc cập nhật ' + surface.name,
    );
    await waitFor('!!document.querySelector("[data-refresh-state=error]")');
    for (const width of [320, 390, 768, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 950,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await auditSurface('Lỗi cập nhật ' + surface.name);
      assert.equal(
        await evaluate(`document.querySelector(${JSON.stringify(surface.field)}).value`),
        'Bản nhập chưa lưu',
      );
      assert.equal(
        await evaluate(`document.querySelector(${JSON.stringify(surface.field)}).dataset.refreshDraft`),
        'retained',
        'Lỗi cập nhật giữ nguyên phần tử nhập ' + surface.name,
      );
      if (width === 390 || width === 1440) {
        const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(
          join(artifacts, 'refresh-error-' + surface.name + '-' + width + '.png'),
          Buffer.from(shot.data, 'base64'),
        );
      }
    }
    resourceFaults.delete(surface.api);
    await clickLabel('Thử cập nhật lại');
    await waitFor('!document.querySelector("[data-refresh-state]")');
    assert.equal(
      await evaluate(`document.querySelector(${JSON.stringify(surface.field)}).value`),
      'Bản nhập chưa lưu',
      'Cập nhật thành công giữ bản nhập ' + surface.name,
    );
    if (surface.name === 'trips') {
      resourceFaults.set(surface.api, { status: 401 });
      await click(surface.refresh);
      await waitFor('!!document.querySelector(".status-card")');
      assert.equal(await evaluate('!!document.querySelector("#create-trip-name")'), false);
      resourceFaults.delete(surface.api);
    }
  }
  console.log('Cập nhật nền: giữ biểu mẫu và bộ lọc khi lỗi, thử lại và thu hồi dữ liệu khi hết phiên.');
  for (const path of ['/account/password', '/trips/' + tripId + '?tab=chi-phi']) {
    const api = path.startsWith('/account') ? '/api/account' : base;
    resourceFaults.set(api, { status: 401 });
    await navigate(path, '!!document.querySelector(".status-card")');
    assert.equal(
      await evaluate(
        'new URL(document.querySelector(".status-content a.button").href).searchParams.get("next")',
      ),
      path,
      'Đăng nhập lại giữ nguyên đích đến',
    );
    for (const width of [320, 390, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 950,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await auditSurface('Cần đăng nhập ' + path);
    }
    resourceFaults.delete(api);
  }
  for (const api of [base + '/expenses', base + '/balances']) resourceFaults.set(api, { status: 503 });
  await navigate(
    '/trips/' + tripId + '?tab=chi-phi',
    'document.body.innerText.includes("Chưa tải được chi phí")',
  );
  await auditSurface('Lỗi tải chi phí');
  assert.equal(
    await evaluate('document.querySelectorAll("main [role=alert]").length'),
    1,
    'Hai yêu cầu chi phí cùng thất bại chỉ hiển thị một thông báo lỗi',
  );
  resourceFaults.clear();
  await clickLabel('Thử lại');
  await waitFor('!!document.querySelector(".expense-workspace")');
  assert.equal(await evaluate('document.body.innerText.includes("Chưa tải được chi phí")'), false);
  for (const path of ['/trips', '/trips/' + tripId, '/account', '/login?mode=reset', '/recover']) {
    const html = await (await fetch(app + path)).text();
    assert.match(
      html,
      /<meta name="robots" content="[^"]*noindex/,
      'Trang riêng tư không được lập chỉ mục: ' + path,
    );
  }
  const sitemapXml = await (await fetch(app + '/sitemap.xml')).text();
  assert.ok(
    !sitemapXml.includes('/trips') && !sitemapXml.includes('/account') && !sitemapXml.includes('/invite/'),
  );
  for (const surface of [
    { path: '/trips', ready: '!!document.querySelector("#create-trip")', name: 'trips' },
    { path: '/account', ready: '!!document.querySelector("#profile-name")', name: 'account' },
    { path: '/trips/' + tripId, ready: '!!document.querySelector(".trip-hero")', name: 'room' },
  ]) {
    for (const width of [390, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 950,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await navigate(surface.path, surface.ready);
      await evaluate(`document.documentElement.style.setProperty('font-size', '200%', 'important')`);
      await pause(120);
      await auditSurface('Chữ 200% ' + surface.path);
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(
        join(artifacts, 'text-200-' + surface.name + '-' + width + '.png'),
        Buffer.from(shot.data, 'base64'),
      );
    }
  }
  await navigate('/', '!!document.querySelector(".escape-primary")');
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
  assert.ok(
    await evaluate(
      `(() => { const s = getComputedStyle(document.querySelector('.escape-primary')); return s.backgroundImage === 'none' && s.color !== s.backgroundColor && parseFloat(s.borderWidth) >= 1; })()`,
    ),
    'Nút chính còn chữ và đường viền trong chế độ tương phản cao',
  );
  assert.ok(
    await evaluate(`(() => {
      const toggle=document.querySelector('.modern-toggle');
      return getComputedStyle(toggle).forcedColorAdjust==='none' &&
        getComputedStyle(toggle.querySelector('.modern-toggle__track')).backgroundColor !==
        getComputedStyle(toggle.querySelector('.modern-toggle__thumb')).backgroundColor;
    })()`),
    'Công tắc vẫn phân biệt được núm và rãnh bằng màu hệ thống trong chế độ tương phản cao',
  );
  await auditSurface('Tương phản cao');
  const contrastShot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, 'contrast-desktop.png'), Buffer.from(contrastShot.data, 'base64'));
  await call('Emulation.setEmulatedMedia', { features: [] });
  assert.deepEqual(errors, []);
  writeFileSync(join(artifacts, 'ui-consistency-audit.json'), JSON.stringify(audits, null, 2));
  assert.deepEqual(
    reports.filter((report) => report.violations.length),
    [],
  );
  assert.deepEqual(
    audits.filter((a) => a.overflow || a.smallTargets.length || a.smallFields.length),
    [],
  );
  console.log(
    `PASS: 8 nhóm luồng, ${audits.length} kiểm tra bố cục và ${reports.length} lượt axe trên trình duyệt với API fixture.`,
  );
} finally {
  socket?.close();
  chrome.kill();
  next.kill();
  server.closeAllConnections();
  server.close();
}
