/**
 * Apple Health / Health Connect, end to end in the browser.
 *
 * Browsers have no Apple Health or Health Connect, so this checks what the
 * person sees: the honest web notice in Settings, and how data already read
 * from a phone is shown — nights filling in the Sleep screen (with the
 * person's own log winning), and resting heart rate, HRV, steps and workouts
 * on Recovery. Reading from the phone is covered by tests/phone-health.test.ts.
 *
 * Usage: node tests/e2e/health.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'health');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return key(d); };
const doc = (state) => JSON.stringify({ state, version: 1 });

const TODAY = daysAgo(0);
const YESTERDAY = daysAgo(1);
const nights = Array.from({ length: 6 }, (_, i) => ({ date: daysAgo(i), bedMin: 23 * 60 + 10, wakeMin: 6 * 60 + 50, asleepMin: 7 * 60 + 5 }));
const days = Array.from({ length: 9 }, (_, i) => ({ date: daysAgo(i + 1), steps: 8000, restingHr: 60, hrv: 50 }));
days.push({ date: TODAY, steps: 4200, restingHr: 67, hrv: 40 });
const SEED = {
  'allward.preferences': doc({
    profile: { name: 'Sam', accountType: 'device', email: null, createdAt: '2026-12-01T00:00:00Z' },
    onboardingComplete: true, enabledFeatures: ['habits', 'sleep', 'recovery', 'gym'],
  }),
  // The person's own log for yesterday must win over the phone's night.
  'allward.sleep': doc({ logs: [{ id: 'mine', createdAt: '2026-12-01T00:00:00Z', date: YESTERDAY, bedMin: 22 * 60, wakeMin: 7 * 60, quality: 4 }], targetMin: 480 }),
  'allward.recovery': doc({ checkIns: [{ id: 'c1', createdAt: '2026-12-01T00:00:00Z', date: TODAY, soreness: 2, fatigue: 2, energy: 4, mood: 4, restDay: false }], injuries: [] }),
  'allward.health': doc({
    platform: null, connectedAt: null, dataFrom: 'apple_health', lastSyncAt: new Date().toISOString(), hrvMetric: 'sdnn',
    nights, days,
    workouts: [
      { id: 'w1', kind: 'running', date: daysAgo(2), startMin: 17 * 60 + 30, durationMin: 42, energyKcal: 410 },
      { id: 'w2', kind: 'strength', date: TODAY, startMin: 7 * 60, durationMin: 55, energyKcal: null },
    ],
  }),
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, SEED);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600); };
  const text = () => page.evaluate(() => document.body.innerText);
  const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase());
  const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: flow completed`, false, String(e).split('\n')[0]); } };

  await step('settings', async () => {
    await go('/settings');
    check('settings: Connections row is listed', await has('Apple Health & Health Connect') && await has('Phone app'));
    await go('/settings/health');
    await page.screenshot({ path: `${OUT}/settings-web.png`, fullPage: true });
    check('settings: honest web notice', await has('work in the ALLWARD phone app'));
    check('settings: lists what is read', await has('Resting heart rate and HRV') && await has('Workouts') && await has('Steps'));
    check('settings: privacy explained', await has('isn’t included in cloud backup') && await has('isn’t sent to ALLWARD AI') && await has('never writes'));
    check('settings: no connect button on the web', (await page.getByRole('button', { name: /^Connect/ }).count()) === 0);
  });

  await step('sleep', async () => {
    await go('/sleep');
    await page.screenshot({ path: `${OUT}/sleep.png`, fullPage: true });
    const t = await text();
    check('sleep: last night filled in from Apple Health', t.includes('7h 5m asleep · from Apple Health'));
    check('sleep: the person’s own log wins', t.includes('22:00 → 07:00 · quality 4/5') || t.includes('22:00 → 07:00'));
    const fromHealth = (t.match(/from Apple Health/g) || []).length;
    // 6 phone nights, 1 replaced by the person's own log → 5 in history, plus last night's card = 6.
    check('sleep: phone nights appear in history', fromHealth === 6, `${fromHealth} mentions`);
    check('sleep: averages use filled-in nights', await has('7-day average'));
    check('sleep: link to health settings', await has('Fills in nights you don’t log') || await has('Not connected · fill in nights automatically'));
    check('sleep: old "coming later" note removed', !(await has('Automatic sleep from Apple Health')));
  });

  await step('recovery', async () => {
    await go('/recovery');
    await page.screenshot({ path: `${OUT}/recovery.png`, fullPage: true });
    check('recovery: card shows its source', await has('From Apple Health'));
    check('recovery: resting HR compared with normal', await has('Resting HR') && await has('normal 60') && await has('above your normal'));
    check('recovery: HRV compared with normal', await has('HRV · SDNN') && await has('normal 50') && await has('lower than your normal'));
    check('recovery: steps average', await has('7-day average'));
    check('recovery: recent workouts listed', await has('Run') && await has('42m · 410 kcal') && await has('Strength'));
    check('recovery: no diagnosis wording', !(await has('you are sick')) && await has('not a medical measure'));
  });

  await browser.close();
  const failed = results.filter((r) => r.startsWith('FAIL'));
  console.log(results.join('\n'));
  if (errors.length) console.log('Errors:\n' + errors.join('\n'));
  console.log(`\n${results.length - failed.length}/${results.length} health checks passed, ${errors.length} page errors`);
  process.exit(failed.length || errors.length ? 1 : 0);
})();
