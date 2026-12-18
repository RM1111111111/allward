/**
 * Reminders, end to end in the browser.
 *
 * Browsers can't schedule phone notifications, so this checks everything the
 * person controls and sees: the settings screen (with older saved settings),
 * the honest web notice, reminder times on habits and events with quiet-hours
 * warnings, bedtime and workout reminders, and the live "Coming up" list that
 * shows exactly what the phone app would schedule. Scheduling on the phone is
 * covered by tests/notifier.test.ts.
 *
 * Usage: node tests/e2e/reminders.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'reminders');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

const doc = (state) => JSON.stringify({ state, version: 1 });
// Settings saved by an older version of the app (before the new categories existed).
const OLD_NOTIFICATIONS = { enabled: true, quietStart: 22 * 60, quietEnd: 7 * 60, categories: { habits: true, planner: true, goals: true, ai: false, groups: true } };
const SEED = {
  'allward.preferences': doc({
    profile: { name: 'Sam', accountType: 'device', email: null, createdAt: '2026-12-01T00:00:00Z' },
    onboardingComplete: true, enabledFeatures: ['habits', 'goals', 'calendar', 'sleep', 'gym'], notifications: OLD_NOTIFICATIONS,
  }),
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, SEED);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const v = (loc) => loc.filter({ visible: true }).first();
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600); };
  const text = () => page.evaluate(() => document.body.innerText);
  const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase());
  const sw = (name) => v(page.getByRole('switch', { name, exact: true }));
  const btn = (name) => v(page.getByRole('button', { name, exact: true }));
  const field = (label) => v(page.getByLabel(label, { exact: true }));
  const prefs = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('allward.preferences'))).state.notifications;
  const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: flow completed`, false, String(e).split('\n')[0]); } };

  await step('settings', async () => {
    await go('/settings/notifications');
    await page.screenshot({ path: `${OUT}/settings.png`, fullPage: true });
    check('settings: honest web notice', await has('This web preview can’t send notifications'));
    check('settings: older saved settings load with new categories', await has('Assessments & exams') && await has('Bills & payments') && await has('Bedtime'));
    check('settings: unused features explained', await has('Turn on Study in Features to use this'));
    check('settings: features not built yet are labelled', await has('Coming later: nudges from ALLWARD AI') && await has('Arrives with Groups'));
    check('settings: bedtime reminder on by default and listed', await has('Time to wind down') && await has('Bedtime is 22:30'));
    check('settings: daily time defaults to 08:00', (await field('Daily time').inputValue()) === '08:00');
  });

  await step('habit reminder', async () => {
    await go('/habits/edit');
    await field('Name').fill('Stretch');
    await sw('Reminder').click();
    await field('Reminder time').fill('23:15');
    await page.waitForTimeout(200);
    check('habit: warns when the time is inside quiet hours', await has('inside your quiet hours (22:00–07:00)'));
    await field('Reminder time').fill('09:30');
    await page.waitForTimeout(200);
    check('habit: warning goes away for a normal time', !(await has('inside your quiet hours')));
    await btn('Create habit').click();
    await page.waitForTimeout(500);
    await go('/settings/notifications');
    check('habit: appears in "Coming up"', await has('Stretch') && await has('09:30 · Time for your habit'));
  });

  await step('category switch', async () => {
    await sw('Habits').click();
    await page.waitForTimeout(300);
    check('categories: turning Habits off removes its reminders', !(await has('Time for your habit')));
    check('categories: saved', (await prefs()).categories.habits === false);
    await sw('Habits').click();
    await page.waitForTimeout(300);
    check('categories: turning it back on restores them (nothing deleted)', await has('Time for your habit'));
  });

  await step('event reminder', async () => {
    const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await go(`/planner/event?date=${tomorrow}&start=${15 * 60}&end=${16 * 60}`);
    await field('Title').fill('Physio');
    await field('Before').fill('20');
    await v(page.getByRole('checkbox', { name: '30 min' })).click();
    await page.waitForTimeout(200);
    check('event: explains the reminder counts travel time', await has('30 min before you need to leave'));
    await btn('Add to planner').click();
    await page.waitForTimeout(500);
    const ev = JSON.parse(await page.evaluate(() => localStorage.getItem('allward.planner'))).state.events.find((e) => e.title === 'Physio');
    check('event: reminder saved with the event', ev && ev.reminderMin === 30);
    await go('/settings/notifications');
    check('event: listed 30 min before leaving', await has('Tomorrow · 14:10 · Leave in 30 min · starts at 15:00'));
  });

  await step('workout reminder', async () => {
    await sw('Workout reminder').click();
    await page.waitForTimeout(300);
    check('workout: default days and time shown', (await field('Workout time').inputValue()) === '17:00');
    check('workout: appears in "Coming up"', await has('Workout time'));
    const w = (await prefs()).workout;
    check('workout: saved', w && w.timeMin === 17 * 60 && w.days.join() === '1,3,5');
    await go('/gym');
    check('workout: gym screen shows it', await has('Mon, Wed, Fri · 17:00'));
  });

  await step('bedtime', async () => {
    await go('/sleep');
    check('bedtime: sleep screen shows the reminder', await has('30 min before 22:30'));
    await go('/settings/notifications');
    await v(page.getByRole('checkbox', { name: '45 min before' })).click();
    await page.waitForTimeout(300);
    check('bedtime: lead time can be changed', (await prefs()).bedtimeLeadMin === 45 && await has('21:45 · Bedtime is 22:30'));
  });

  await step('master switch', async () => {
    await sw('Allow notifications').click();
    await page.waitForTimeout(300);
    check('master: pausing hides everything', await has('All reminders are paused') && !(await has('Coming up')));
    check('master: saved', (await prefs()).enabled === false);
    const h = JSON.parse(await page.evaluate(() => localStorage.getItem('allward.habits'))).state.habits.find((x) => x.name === 'Stretch');
    await go(`/habits/edit?id=${h.id}`);
    check('master: habit editor says notifications are off', await has('Notifications are off in Settings → Notifications.'));
    await go('/settings/notifications');
    await sw('Allow notifications').click();
    await page.waitForTimeout(300);
    check('master: turning back on restores the list', await has('Coming up') && /\d+ reminders in the next 14 days/.test(await text()));
    await page.screenshot({ path: `${OUT}/coming-up.png`, fullPage: true });
  });

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
  console.log(errors.length ? `Console errors (${errors.length}):\n` + errors.join('\n') : 'No console errors');
  process.exit(results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0);
})();
