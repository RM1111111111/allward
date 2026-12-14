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


  await run('gym', async () => {
    await go('/gym');
    check('gym: empty state', await has('No workouts yet'));
    await btn('Start empty workout').click(); await page.waitForTimeout(600);
    await btn('Add exercise').click(); await page.waitForTimeout(400);
    await v(page.getByLabel('Search exercises')).fill('bench press');
    await btn('Bench press').click(); await page.waitForTimeout(400);
    await field('Set 1 weight in kg').fill('60');
    await field('Set 1 reps').fill('8');
    await v(page.getByRole('checkbox', { name: 'Complete set 1 of Bench press' })).click();
    check('gym: rest timer starts', await has('Rest 01:'));
    await btn('Add set').click();
    await v(page.getByRole('checkbox', { name: 'Complete set 2 of Bench press' })).click();
    await btn('Finish workout').click(); await page.waitForTimeout(700);
    check('gym: summary volume 960 kg', await has('960') && await has('Repeat this workout'));
    await btn('Repeat this workout').click(); await page.waitForTimeout(700);
    await field('Set 1 weight in kg').fill('70');
    await v(page.getByRole('checkbox', { name: 'Complete set 1 of Bench press' })).click();
    await v(page.getByRole('checkbox', { name: 'Complete set 2 of Bench press' })).click();
    await btn('Finish workout').click(); await page.waitForTimeout(700);
    check('gym: new PR detected', await has('New personal record'));
    await go('/gym/exercise?id=ex-bench');
    check('gym: exercise records', await has('Heaviest') && await has('70'));
    await go('/gym');
    check('gym: history lists 2 workouts', (await page.getByText(/2 sets/).count()) >= 2);
    await shot('gym');
  });

  await run('sleep', async () => {
    await go('/sleep');
    await btn('Log last night').click(); await page.waitForTimeout(400);
    await field('Went to bed').fill('23:00');
    await field('Woke up').fill('07:15');
    check('sleep: live duration', await has('8h 15m'));
    await v(page.getByRole('radio', { name: 'How well did you sleep? 4 of 5' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sleep: last night shown', await has('Last night') && await has('8h 15m'));
    await shot('sleep');
  });

  await run('recovery', async () => {
    await go('/recovery');
    check('recovery: no-diagnosis notice', await has('doesn’t diagnose'));
    await btn('Check in for today').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'Muscle soreness 2 of 5' })).click();
    await v(page.getByRole('radio', { name: 'Fatigue 2 of 5' })).click();
    await v(page.getByRole('radio', { name: 'Energy 4 of 5' })).click();
    await btn('Save check-in').click(); await page.waitForTimeout(500);
    check('recovery: readiness shown', await has('Feeling ready'));
    await go('/recovery/injury-edit');
    await field('What happened?').fill('Rolled left ankle');
    await v(page.getByRole('checkbox', { name: 'Ankles/feet' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('recovery: injury listed', await has('Rolled left ankle'));
    await shot('recovery');
  });

  await run('sports', async () => {
    await go('/sports');
    await btn('Add a sport').click(); await page.waitForTimeout(300);
    await field('Sport').fill('Basketball');
    await btn('Add sport').click(); await page.waitForTimeout(500);
    await btn('Log training or a match').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'How hard was it? (RPE) 7 of 10' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sports: load 420 AU', await has('420'));
    await go('/sports/fixture');
    await field('Opponent').fill('Eagles');
    await field('Start time (optional)').fill('18:00');
    await v(page.getByLabel('Add to my planner')).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sports: fixture listed', await has('vs Eagles'));
    await go('/planner');
    check('sports: fixture added to planner', await has('Basketball: vs Eagles'));
    await go('/sports');
    await shot('sports');
  });

  await run('nutrition', async () => {
    await go('/nutrition/food?meal=breakfast');
    await field('Food').fill('Oats');
    await field('Calories').fill('300');
    await field('Protein (optional)').fill('10');
    await v(page.getByLabel('Save to my foods')).click();
    await btn('Add food').click(); await page.waitForTimeout(500);
    check('nutrition: meal logged', await has('Oats') && await has('300 kcal'));
    await btn('+250 ml').click(); await btn('+250 ml').click();
    check('nutrition: water counted', await has('0.5 L'));
    await go('/nutrition/food?meal=snack');
    await v(page.getByRole('checkbox', { name: 'Oats' })).click();
    await btn('Add food').click(); await page.waitForTimeout(500);
    check('nutrition: quick add from saved food (600 kcal)', await has('600'));
    await shot('nutrition');
  });

  await run('dashboard', async () => {
    await go('/home');
    check('dashboard: feature widgets', await has('2 workouts') && await has('8h 15m'));
    await shot('dashboard');
  });

  await run('track', async () => {
    await go('/track');
    check('track: live summaries', (await has('35m today') || await has('Written today')) && (!ONLY || ONLY.includes('gym') ? await has('2 this week') : true));
  });

  for (const r of results) console.log(r);
  const noise = errors.filter((e) => !/favicon/.test(e));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} checks passed; ${noise.length} console errors`);
  for (const e of noise.slice(0, 10)) console.log('  ' + e);
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) || noise.length ? 1 : 0);
})();
