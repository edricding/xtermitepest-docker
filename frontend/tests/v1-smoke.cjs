'use strict';

// Isolated-environment V1 browser smoke. Credentials come only from the caller's environment.
// Example (PowerShell):
//   $env:PLAYWRIGHT_CORE_PATH = "$env:TEMP\xt-smoke\node_modules\playwright-core"
//   $env:XT_SMOKE_ADMIN_PASSWORD = '<isolated admin password>'
//   $env:XT_SMOKE_STAFF_PASSWORD = '<isolated staff password>' # optional staff checks
//   $env:XT_SMOKE_BROWSER = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
//   node frontend/tests/v1-smoke.cjs
// Optional: XT_SMOKE_BASE, XT_SMOKE_ADMIN_EMAIL, XT_SMOKE_STAFF_EMAIL,
// XT_SMOKE_STAFF_PASSWORD, XT_SMOKE_ALL_SIZES=1, XT_SMOKE_REQUIRE_DETAILS=1.

const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');

const base = (process.env.XT_SMOKE_BASE || 'http://localhost:8080').replace(/\/+$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Use an isolated loopback server');
const browserPath = process.env.XT_SMOKE_BROWSER || undefined;
const allSizes = process.env.XT_SMOKE_ALL_SIZES === '1';
const admin = { email: process.env.XT_SMOKE_ADMIN_EMAIL || 'admin@example.invalid', password: process.env.XT_SMOKE_ADMIN_PASSWORD || '' };
const staff = process.env.XT_SMOKE_STAFF_PASSWORD ? { email: process.env.XT_SMOKE_STAFF_EMAIL || 'staff@example.invalid', password: process.env.XT_SMOKE_STAFF_PASSWORD } : null;
const sizes = allSizes ? [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[375,812]] : [[1366,768],[390,844]];
const adminRoutes = ['home','document','audit-logs','enquiries','accounts','customers','tasks','visits','invoices','calendar','inventory','inventory/stats','finance-overview','finance-reports','payments','expenses','payroll','notifications','settings/home','settings/company','settings/bank','settings/email'];
const publicPages = ['/index.html','/zh.html','/login.html','/login-zh.html','/403.html?lang=zh','/404.html?lang=en','/500.html?lang=zh','/coming-soon.html?lang=en'];
const failures = [];
let checks = 0;

function fail(context, message) { failures.push(`${context}: ${message}`); }
function watch(page) {
  const state = { errors: [], dialogs: [] };
  page.on('pageerror', error => state.errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The login page intentionally probes /api/auth; anonymous 401 is its documented signed-out state.
    if (/\/login(?:-zh)?\.html(?:$|\?)/.test(new URL(page.url()).pathname) && /401 \(UNAUTHORIZED\)/.test(text)) return;
    state.errors.push(`console: ${text}`);
  });
  page.on('dialog', async dialog => { state.dialogs.push(dialog.type()); await dialog.dismiss(); });
  page.on('response', response => {
    if (response.status() < 400) return;
    const url = new URL(response.url());
    if (response.status() === 401 && url.pathname === '/api/auth' && url.origin === base && /\/login(?:-zh)?\.html$/.test(new URL(page.url()).pathname)) return;
    state.errors.push(`http ${response.status()} ${url.pathname}`);
  });
  return state;
}
async function login(page, account) {
  await page.goto(base + '/login.html');
  await page.fill('#email', account.email);
  await page.fill('#password', account.password);
  await page.locator('.login-box button[type=submit]').click();
  await page.waitForURL(/\/dashboard\//, { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector('.portal-busy'), { timeout: 10000 });
}
async function ready(page) {
  await page.waitForSelector('#content h1', { timeout: 12000 });
  await page.waitForFunction(() => !document.querySelector('.portal-busy'), { timeout: 12000 });
  await page.waitForTimeout(250);
}
async function inspect(page, state, label) {
  const result = await page.evaluate(() => {
    const visible = element => { const style = getComputedStyle(element), box = element.getBoundingClientRect(); return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0; };
    const interactive = [...document.querySelectorAll('#content button,#content a,#content input,#content select,#content textarea,main a,main button,main input,main select,main textarea')].filter(visible);
    const unnamed = interactive.filter(element => {
      if (element.matches('input[type=hidden]')) return false;
      if (element.matches('input,select,textarea')) return !(element.labels?.length || element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.getAttribute('placeholder') || element.getAttribute('title'));
      return !(element.innerText.trim() || element.getAttribute('aria-label') || element.getAttribute('title') || element.querySelector('[aria-label]') || [...element.querySelectorAll('img[alt]')].some(img => img.alt.trim()));
    }).map(element => `${element.tagName.toLowerCase()}#${element.id}`).slice(0, 5);
    const ids = [...document.querySelectorAll('#content [id]')].map(element => element.id);
    return { h1: (document.querySelector('#content h1') || document.querySelector('main h1') || document.querySelector('h1'))?.innerText.trim() || '', title: document.title, docWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth, viewport: innerWidth, unnamed, duplicates: [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))] };
  });
  checks++;
  if (!result.h1) fail(label, 'missing page heading');
  if (!result.title) fail(label, 'missing document title');
  if (result.docWidth > result.viewport + 1 || result.bodyWidth > result.viewport + 1) fail(label, `page overflow ${result.docWidth}/${result.bodyWidth} > ${result.viewport}`);
  if (result.unnamed.length) fail(label, `unnamed controls ${result.unnamed.join(', ')}`);
  if (result.duplicates.length) fail(label, `duplicate ids ${result.duplicates.join(', ')}`);
  if (state.errors.length) fail(label, [...new Set(state.errors)].join(' | '));
  if (state.dialogs.length) fail(label, `unexpected native dialog ${state.dialogs.join(', ')}`);
}

async function run() {
  if (!admin.password) throw new Error('XT_SMOKE_ADMIN_PASSWORD is required; never hardcode credentials in this script');
  const browser = await chromium.launch({ headless: true, executablePath: browserPath });
  try {
    // Public pages are anonymous. Do not rely on production data or external services.
    for (const [width, height] of sizes) {
      const context = await browser.newContext({ viewport: { width, height }, locale: 'en-AU', timezoneId: 'Australia/Adelaide' });
      const page = await context.newPage();
      const state = watch(page);
      for (const path of publicPages) {
        state.errors.length = 0; state.dialogs.length = 0;
        await page.goto(base + path);
        await page.waitForTimeout(path.includes('index.html') || path.includes('zh.html') ? 650 : 250);
        await inspect(page, state, `${width}x${height} public ${path}`);
      }
      await context.close();
    }

    for (const lang of ['en', 'zh']) {
      const context = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, locale: lang === 'zh' ? 'zh-CN' : 'en-AU', timezoneId: 'Australia/Adelaide' });
      const page = await context.newPage();
      const state = watch(page);
      await login(page, admin);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        for (const route of adminRoutes) {
          state.errors.length = 0; state.dialogs.length = 0;
          await page.goto(`${base}/dashboard/?lang=${lang}#${route}`);
          await ready(page);
          if ((await page.locator('.error-page').count())) fail(`${width}x${height} ${lang} #${route}`, 'unexpected error page');
          await inspect(page, state, `${width}x${height} ${lang} #${route}`);
        }
      }
      // Source detail pages are optional for empty installations: follow real links when the seed has data.
      {
        const derived = [];
        for (const [list, selector] of [['customers','a[href^="#customers/"]'],['tasks','a[href^="#tasks/detail/"]'],['visits','a[href^="#visits/detail/"]'],['invoices','a[href^="#invoices/detail/"]']]) {
          await page.goto(`${base}/dashboard/?lang=${lang}#${list}`); await ready(page);
          const href = await page.locator('#content ' + selector).first().getAttribute('href', {timeout: 1200}).catch(() => null);
          if (href) derived.push(href.slice(1));
        }
        if (process.env.XT_SMOKE_REQUIRE_DETAILS === '1' && !derived.length) fail(lang,'seeded suite found no source detail links');
        for (const route of derived) {
          for (const [width, height] of sizes) {
            state.errors.length = 0; state.dialogs.length = 0;
            await page.setViewportSize({ width, height }); await page.goto(`${base}/dashboard/?lang=${lang}#${route}`); await ready(page);
            await page.waitForTimeout(350); await inspect(page, state, `${width}x${height} ${lang} #${route}`);
          }
        }
      }
      await context.close();
    }

    // Anonymous admin API must be closed even if the UI route is typed directly.
    const anonymous = await browser.newContext(); const anon = await anonymous.newPage();
    const anonStatus = (await anon.request.get(base + '/api/finance/summary')).status();
    checks++; if (anonStatus !== 401) fail('anonymous', `/api/finance/summary returned ${anonStatus}, expected 401`);
    await anonymous.close();

    if (staff) {
      const lang = 'en';
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-AU', timezoneId: 'Australia/Adelaide' });
      const page = await context.newPage(); const state = watch(page); await login(page, staff);
      const allowed = ['home','customers','tasks','visits','calendar','notifications','accounts'];
      for (const route of allowed) {
        state.errors.length = 0; state.dialogs.length = 0; await page.goto(`${base}/dashboard/?lang=${lang}#${route}`); await ready(page);
        await inspect(page,state,'staff #'+route);
        if ((await page.locator('.error-page').count())) fail('staff #' + route, 'allowed staff route showed an error page');
      }
      const forbidden = ['document','audit-logs','enquiries','inventory','settings/home','settings/email','finance-overview','finance-reports','payments','expenses','payroll'];
      for (const route of forbidden) {
        state.errors.length = 0; state.dialogs.length = 0; await page.goto(`${base}/dashboard/?lang=${lang}#${route}`);
        await page.waitForSelector('.error-page[data-error-status="403"]', { timeout: 7000 });
        if(state.errors.length || state.dialogs.length) fail('staff #'+route,[...state.errors,...state.dialogs].join(' | '));
        checks++; if (await page.locator('#content table').count()) fail('staff #' + route, 'forbidden route displayed data');
      }
      const financeRequest = []; page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/finance/')) financeRequest.push(request.url()); });
      await page.goto(`${base}/dashboard/?lang=en#finance-overview`); await page.waitForTimeout(500);
      checks++; if (financeRequest.length) fail('staff finance', `page issued ${financeRequest.length} finance API requests`);
      const denied = await page.evaluate(async baseUrl => (await fetch(baseUrl + '/api/finance/details?from=2026-12-01&to=2026-12-02&metric=netRevenue&page=1&version=probe')).status, base);
      checks++; if (denied !== 403) fail('staff finance API', `details returned ${denied}, expected 403`);
      // Mobile navigation must open and close without leaving its shade over controls.
      await page.goto(`${base}/dashboard/?lang=en#home`); await ready(page);
      if (!(await page.locator('#shade').isVisible())) {
        await page.locator('#toggle').click();
        checks++; if (!(await page.locator('#shade').isVisible())) fail('mobile sidebar', 'shade did not open');
        await page.keyboard.press('Escape'); await page.waitForTimeout(250);
        checks++; if (await page.locator('#shade').isVisible()) fail('mobile sidebar', 'Escape did not close sidebar');
      }
      await context.close();
    }
  } finally { await browser.close(); }
  console.log(`${failures.length ? 'FAIL' : 'PASS'} V1 frontend smoke: ${checks} checks across ${sizes.length} viewport(s), public pages, admin en/zh, source details when seeded${staff ? ', staff/403/mobile sidebar' : ''}`);
  if (failures.length) { for (const item of failures.slice(0, 40)) console.log(' - ' + item); process.exitCode = 1; }
}
run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
