/**
 * End-to-end journey test: drives the real web build of ALLWARD through a new
 * user's first session (onboarding → habits → goals → planner → theming →
 * dashboard → feature toggling) and reports PASS/FAIL per check.
 *
 * Usage:  npm run test:e2e         (builds the web version, serves it, runs this)
 * Needs:  Playwright with Chromium (npm i -D playwright && npx playwright install chromium)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots');
require('fs').mkdirSync(OUT, { recursive: true });
const SCALE = Number(process.argv[3] || 1);
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const results = [];
const errors = [];
const check = (name, cond, detail = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true });
  // Run on a school day (the most recent Wednesday, 10 am): several checks
  // expect weekday-only habits and school blocks, which correctly don't
  // appear on weekends.
  const wed = new Date(); wed.setDate(wed.getDate() - ((wed.getDay() + 4) % 7)); wed.setHours(10, 0, 0, 0);
  await ctx.clock.install({ time: wed });
  await ctx.clock.resume();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const v = (loc) => loc.filter({ visible: true }).first();
  const shot = async (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900); };
  const text = async () => page.evaluate(() => document.body.innerText);

  // 1. Welcome
  await go('/');
  check('new user lands on welcome', (await text()).includes('Your potential.'));
  await shot('01-welcome');

  // 2. Onboarding
  await v(page.getByRole('button', { name: 'Get started' })).click();
  await page.waitForTimeout(400);
  await v(page.getByRole('button', { name: 'Continue' })).click();
  await page.waitForTimeout(200);
  check('name step rejects empty name', (await text()).includes('Tell us what to call you'));
  await v(page.getByLabel('First name')).fill('Alex');
  await v(page.getByRole('button', { name: 'Continue' })).click();
  await page.waitForTimeout(500);
  await shot('02-features');
  check('onboarding lists every feature (18)', (await page.getByRole('checkbox').filter({ visible: true }).count()) === 18);
  for (const n of ['Gym', 'Study', 'Finances']) await v(page.getByRole('checkbox', { name: new RegExp('^' + n + '\\.') })).click();
  await v(page.getByRole('button', { name: /Continue · 6 selected/ })).click();
  await page.waitForTimeout(500);
  await shot('03-appearance');
  await v(page.getByRole('button', { name: 'Enter ALLWARD' })).click();
  await page.waitForTimeout(800);
  check('onboarding finishes on Home with greeting', (await text()).includes(', Alex'));
  await shot('04-home-empty');

  // 3. Habits
  await go('/habits/edit');
  await v(page.getByRole('button', { name: 'Create habit' })).click();
  check('habit form validates empty name', (await text()).includes('Give your habit a name'));
  await v(page.getByLabel('Name')).fill('Read 20 pages');
  await v(page.getByRole('button', { name: 'Create habit' })).click();
  await go('/habits/edit');
  await v(page.getByLabel('Name')).fill('Stretch');
  await v(page.getByRole('radio', { name: 'Specific days' })).click();
  await v(page.getByRole('button', { name: 'Create habit' })).click();
  await go('/habits');
  await v(page.getByRole('checkbox', { name: 'Mark Read 20 pages done' })).click();
  await page.waitForTimeout(300);
  check('completing a habit updates the day summary', (await text()).includes('1/2'), (await text()).match(/\d\/\d/)?.[0]);
  await shot('05-habits');

  // 4. Goal linked to habit (cross-feature)
  await go('/goals/edit');
  await v(page.getByLabel('Goal', { exact: true })).fill('Read 30 times this term');
  await v(page.getByRole('radio', { name: 'A habit' })).click();
  await v(page.getByLabel('Target completions')).fill('30');
  await v(page.getByRole('button', { name: 'Create goal' })).click();
  await page.waitForTimeout(600);
  check('habit-linked goal shows progress from existing completions', (await text()).includes('1 / 30 completions'));
  await shot('06-goal');
  const goalUrl = page.url();
  await go('/habits');
  await v(page.getByRole('checkbox', { name: 'Mark Read 20 pages not done' })).click();
  await page.waitForTimeout(400);
  await go(goalUrl.replace(BASE, ''));
  check('un-completing the habit recalculates the goal (no double counting)', (await text()).includes('0 / 30 completions'));
  await go('/habits');
  await v(page.getByRole('checkbox', { name: 'Mark Read 20 pages done' })).click();
  await page.waitForTimeout(400);

  // 5. Planner: school timetable + training + conflict
  await go('/planner/event?weekly=1');
  await v(page.getByLabel('Title')).fill('School');
  await v(page.getByLabel('Start', { exact: true })).fill('08:30');
  await v(page.getByLabel('End', { exact: true })).fill('15:30');
  await v(page.getByRole('button', { name: 'Add to planner' })).click();
  await go('/planner/event');
  await v(page.getByLabel('Title')).fill('Football training');
  await v(page.getByRole('checkbox', { name: 'Training' })).click();
  await v(page.getByLabel('Start', { exact: true })).fill('16:00');
  await v(page.getByLabel('End', { exact: true })).fill('17:30');
  await v(page.getByLabel('Before')).fill('20');
  await v(page.getByLabel('After')).fill('20');
  await v(page.getByRole('button', { name: 'Add to planner' })).click();
  await go('/planner/event');
  await v(page.getByLabel('Title')).fill('Cup match');
  await v(page.getByLabel('Start', { exact: true })).fill('15:00');
  await v(page.getByLabel('End', { exact: true })).fill('16:30');
  await page.waitForTimeout(200);
  check('event editor warns about a conflict before saving', (await text()).includes('Schedule conflict'));
  await shot('07-event-conflict');
  await v(page.getByLabel('End', { exact: true })).fill('15:00');
  await page.waitForTimeout(100);
  check('end-before-start blocked', await (async () => { await v(page.getByRole('button', { name: 'Add to planner' })).click(); return (await text()).includes('end time must be after'); })());
  await go('/settings/schedule');
  await v(page.getByLabel('Bedtime')).fill('22:30');
  await go('/planner');
  const t = await text();
  check('planner shows school and training with real free gaps', t.includes('School') && t.includes('Football training') && t.includes('Free ·'));
  await shot('08-planner-day');
  // availability: Monday 2026-12-14? only check structure if weekday
  await go('/planner/task');
  await v(page.getByLabel('Task')).fill('Maths worksheet');
  await v(page.getByRole('checkbox', { name: 'Read 30 times this term' })).click();
  await v(page.getByRole('button', { name: 'Add task' })).click();
  await page.waitForTimeout(400);
  await go(goalUrl.replace(BASE, ''));
  check('task linked to goal appears on goal page', (await text()).includes('Maths worksheet'));

  // 6. Home with data
  await go('/home');
  await shot('09-home');
  const ht = await text();
  check('home widgets show real data', /free time/i.test(ht) && /up next/i.test(ht) && ht.includes('Read 30 times'));

  // 7. Theme: accent → blue, persists after reload
  await go('/settings/appearance');
  await v(page.getByRole('radio', { name: 'Colour #4DA3FF' })).click();
  await page.waitForTimeout(300);
  await go('/home');
  const tabBg = await page.evaluate(() => getComputedStyle(document.querySelector('[role="tab"][aria-label="Home"]')).backgroundColor);
  check('accent change applies to navigation and persists after reload', tabBg === 'rgb(77, 163, 255)', tabBg);
  await shot('10-home-blue');
  await go('/settings/appearance');
  await v(page.getByRole('radio', { name: 'Light' })).click();
  await go('/home');
  const bodyBg = await page.evaluate(() => getComputedStyle(document.querySelector('[role="tablist"]')).backgroundColor);
  check('light mode applies', bodyBg.includes('255, 255, 255'), bodyBg);
  await shot('11-home-light');
  await go('/settings/appearance');
  await v(page.getByLabel('Custom hex')).fill('#zzz');
  await v(page.getByRole('button', { name: 'Reset to ALLWARD default' })).click();
  await page.waitForTimeout(200);
  check('reset restores default accent in the hex field', (await v(page.getByLabel('Custom hex')).inputValue()) === '#39F58B');

  // 8. Dashboard customisation
  await go('/dashboard-edit');
  await v(page.getByRole('switch', { name: 'Show Habits' })).click();
  await v(page.getByRole('button', { name: "Move Goals up" })).click();
  await go('/home');
  check('hidden widget disappears from home', !(await text()).includes('STREAKS'));
  await shot('12-home-custom');

  // 9. Feature toggling never deletes data
  await go('/settings/features');
  await v(page.getByRole('checkbox', { name: /^Habits\./ })).click();
  await go('/home');
  check('disabling Habits hides its widgets', !(await text()).includes('TODAY\n'));
  await go('/settings/features');
  await v(page.getByRole('checkbox', { name: /^Habits\./ })).click();
  await go('/habits');
  check('re-enabling Habits restores data', (await text()).includes('Read 20 pages'));

  // 10. Track library + planned feature
  await go('/track');
  await shot('13-track');
  await v(page.getByLabel('Search features')).fill('flashcards');
  await page.waitForTimeout(200);
  check('search finds AI Study Tools by scope', (await text()).includes('AI Study Tools'));
  await go('/feature/education');
  check('every feature is built: the old planned link opens AI Study Tools', (await text()).includes('AI Study Tools') && (await text()).includes('Add notes or a document'));
  await go('/feature/gym');
  check('built feature link opens the real section', page.url().endsWith('/gym') && (await text()).includes('Start empty workout'));
  await shot('14-feature-gym');
  await go('/ai');
  await shot('15-ai');
  await go('/groups');
  await shot('16-groups');
  await go('/habits');
  const firstHabit = v(page.getByRole('button', { name: /Read 20 pages, \d+ day streak/ }));
  await firstHabit.click();
  await page.waitForTimeout(500);
  await shot('17-habit-detail');
  await go('/settings');
  await shot('18-settings');

  // 11. Unknown route
  await go('/this-does-not-exist');
  check('unknown route does not crash', !(await text()).includes('Uncaught'));

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} checks passed`);
  console.log('\nErrors:', errors.length ? '\n' + [...new Set(errors)].join('\n') : 'none');
  if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exitCode = 1;
})().catch((e) => { console.log(results.join('\n')); console.error('SCRIPT ERROR', e.message); process.exit(1); });
