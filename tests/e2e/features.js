/**
 * Feature smoke test: starts as an onboarded user with every feature enabled,
 * then creates real records in each feature through the UI and checks the
 * results appear. Reports PASS/FAIL per check and any console errors.
 *
 * Usage: node tests/e2e/features.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'features');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const ALL = ['habits', 'goals', 'calendar', 'study', 'education', 'focus', 'journal', 'gym', 'nutrition', 'sports', 'recovery', 'sleep', 'finances', 'business', 'challenges', 'customTrackers', 'templates', 'analytics'];
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await ctx.addInitScript((all) => {
    if (localStorage.getItem('allward.preferences')) return;
    localStorage.setItem('allward.preferences', JSON.stringify({ version: 1, state: {
      profile: { name: 'Alex', accountType: 'device', email: null, createdAt: new Date().toISOString() },
      onboardingComplete: true, enabledFeatures: all,
    } }));
  }, ALL);
  const v = (loc) => loc.filter({ visible: true }).first();
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); };
  const text = async () => page.evaluate(() => document.body.innerText);
  const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase());
  const btn = (name) => v(page.getByRole('button', { name, exact: typeof name === 'string' }));
  const field = (label) => v(page.getByLabel(label, { exact: true }));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const run = async (key, fn) => {
    if (ONLY && !ONLY.includes(key)) return;
    try { await fn(); } catch (e) { check(`${key}: flow completed`, false, String(e).split('\n')[0]); await shot(`${key}-error`); }
  };

  await run('study', async () => {
    await go('/study');
    check('study: empty state', await has('Set up your subjects'));
    await btn('Add a subject').click();
    await field('Name').fill('Chemistry');
    await btn('Add subject').click(); await page.waitForTimeout(500);
    check('study: subject added', await has('Chemistry'));
    await btn('Log study time').click();
    await btn('Increase Duration').click();
    await btn('Save session').click(); await page.waitForTimeout(500);
    check('study: session logged (35m today)', await has('35m'));
    await go('/study/assessment');
    await field('Title').fill('Organic chem exam');
    await v(page.getByRole('checkbox', { name: 'Exam' })).click();
    await v(page.getByRole('checkbox', { name: 'Chemistry' })).click();
    await btn('Add').click(); await page.waitForTimeout(500);
    await go('/study');
    check('study: exam countdown shown', await has('Organic chem exam') && await has('In 7 days'));
    await btn('New deck').click();
    await field('Deck name').fill('Elements');
    await btn('Create deck').click(); await page.waitForTimeout(800);
    await field('Front (question)').fill('Symbol for sodium?');
    await field('Back (answer)').fill('Na');
    await btn('Add card').click(); await page.waitForTimeout(300);
    check('study: card added', await has('Symbol for sodium?'));
    await btn('Review 1 card').click(); await page.waitForTimeout(500);
    await btn('Show answer').click();
    await v(page.getByRole('button', { name: /^Good/ })).click(); await page.waitForTimeout(300);
    check('study: review session completes', await has('Session complete'));
    await go('/study/timer');
    await btn('Start').click(); await page.waitForTimeout(1500);
    check('study: timer runs', await has('Studying') || await has('Chemistry'));
    await btn('Discard').click(); await v(page.getByRole('button', { name: 'Discard', exact: true })).last().click().catch(() => {});
    await shot('study');
  });

  await run('focus', async () => {
    await go('/focus');
    await v(page.getByRole('checkbox', { name: '50 / 10' })).click();
    check('focus: preset applied', await has('50:00'));
    await field('What are you working on? (optional)').fill('Essay');
    await btn('Start focus').click(); await page.waitForTimeout(1200);
    check('focus: countdown running', await has('49:5') && await has('Essay'));
    await btn('Pause').click();
    check('focus: pause works', await has('Paused'));
    await btn('End session early').click();
    await v(page.getByRole('button', { name: 'End session', exact: true })).click(); await page.waitForTimeout(400);
    check('focus: back to ready', await has('Start focus'));
    await shot('focus');
  });

  await run('journal', async () => {
    await go('/journal');
    await btn('Write today’s entry').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'Mood 4 of 5' })).click();
    await field('Entry').fill('Finished my chemistry revision.');
    await field('Gratitude 1').fill('Coffee');
    await btn('Save entry').click(); await page.waitForTimeout(500);
    check('journal: entry listed', await has('Finished my chemistry revision.') && await has('Good'));
    await v(page.getByLabel('Search journal')).fill('zzz');
    check('journal: search filters', await has('No entries match'));
    await shot('journal');
  });

  await run('track', async () => {
    await go('/track');
    check('track: live summaries', await has('35m today') || await has('Written today'));
  });

  for (const r of results) console.log(r);
  const noise = errors.filter((e) => !/favicon/.test(e));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} checks passed; ${noise.length} console errors`);
  for (const e of noise.slice(0, 10)) console.log('  ' + e);
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) || noise.length ? 1 : 0);
})();
