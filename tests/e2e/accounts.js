/**
 * Accounts & cloud backup, end to end in the browser.
 *
 * The real Supabase project isn't reachable from the test machine, so this
 * test answers the app's requests to it with a small in-memory stand-in that
 * speaks the same HTTP API (Auth, the REST API for `backups`, and the
 * delete-account function). It checks the app's side of every flow:
 * sign-in errors, sign-up, first backup, automatic and manual backup, sign-out,
 * restoring on a new phone, choosing between phone and backup, and deleting
 * the account. The database rules themselves are tested in supabase/tests.
 *
 * Usage: node tests/e2e/accounts.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'accounts');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const SUPABASE = 'https://lpvujuwqcpfzigwdvidq.supabase.co';
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

// ───────────── stand-in server ─────────────
const USER = { id: '6f1c1c3e-0000-4000-8000-00000000a11e', email: 'alex@example.com', password: 'correct1horse' };
const server = { backups: new Map(), log: [] }; // backups: store -> { data, updated_at }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (u) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [{ id: u.id, provider: 'email' }], created_at: '2026-12-01T00:00:00Z' });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
const authedUser = (req) => {
  const token = (req.headers()['authorization'] || '').replace('Bearer ', '');
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub === USER.id; } catch { return false; }
};

async function fakeSupabase(ctx) {
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    server.log.push({ method, path: url.pathname, search: url.search, body, authed: authedUser(req) });

    if (url.pathname === '/auth/v1/token') {
      if (body.email === USER.email && body.password === USER.password) {
        return json(route, 200, { access_token: jwt(USER), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'refresh-1', user: userJson(USER) });
      }
      return json(route, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (url.pathname === '/auth/v1/signup') {
      return json(route, 200, { ...userJson({ id: 'new-user-id', email: body.email }), email_confirmed_at: null, user_metadata: body.data || {} });
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS });
    // Password reset: send the email, check the code from it, read and update the signed-in user.
    if (url.pathname === '/auth/v1/recover') return json(route, 200, {});
    if (url.pathname === '/auth/v1/verify') {
      if (body.type === 'recovery' && body.email === USER.email && body.token === '123456') {
        return json(route, 200, { access_token: jwt(USER), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'refresh-r', user: userJson(USER) });
      }
      return json(route, 403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    }
    if (url.pathname === '/auth/v1/user') {
      if (!authedUser(req)) return json(route, 401, { code: 401, error_code: 'session_not_found', msg: 'Session not found' });
      if (method === 'PUT' && body.password) USER.password = body.password;
      return json(route, 200, userJson(USER));
    }
    if (url.pathname === '/rest/v1/backups') {
      if (!authedUser(req)) return json(route, 401, { code: 'PGRST301', message: 'JWT required' });
      if (method === 'GET') {
        const rows = [...server.backups].map(([store, r]) => ({ store, data: r.data, updated_at: r.updated_at }));
        return json(route, 200, rows);
      }
      if (method === 'POST') {
        for (const r of body) server.backups.set(r.store, { data: r.data, updated_at: new Date().toISOString() });
        return route.fulfill({ status: 201, headers: CORS });
      }
      if (method === 'DELETE') {
        const m = /not\.in\.\((.*)\)/.exec(url.searchParams.get('store') || '');
        const keep = new Set(m ? m[1].split(',').map((s) => s.replace(/"/g, '')) : []);
        for (const store of [...server.backups.keys()]) if (!keep.has(store)) server.backups.delete(store);
        return route.fulfill({ status: 204, headers: CORS });
      }
    }
    if (url.pathname === '/functions/v1/delete-account') {
      if (!authedUser(req)) return json(route, 401, { error: 'not_signed_in' });
      server.backups.clear();
      return json(route, 200, { deleted: true });
    }
    return json(route, 404, { message: 'not handled by test server' });
  });
}

// ───────────── device seeds ─────────────
const doc = (state) => JSON.stringify({ state, version: 1 });
const habit = (name) => ({ id: 'h-' + name, name, color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime', reminderMin: null, startDate: '2026-12-01', archived: false, createdAt: '2026-12-01T00:00:00Z' });
const onboardedDevice = (habitName) => ({
  'allward.preferences': doc({ profile: { name: 'Alex', accountType: 'device', email: null, createdAt: '2026-12-01T00:00:00Z' }, onboardingComplete: true, enabledFeatures: ['habits', 'goals', 'calendar'] }),
  'allward.habits': doc({ habits: [habit(habitName)], completions: {} }),
  'allward.photos': doc({ photos: [{ id: 'p1', file: 'data:image/png;base64,AAAA', takenAt: '2026-12-01T00:00:00Z' }] }),
});

(async () => {
  const browser = await chromium.launch();
  const newDevice = async (seed) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await fakeSupabase(ctx);
    if (seed) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, seed);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of (400|401)/.test(m.text())) errors.push('console: ' + m.text()); });
    return { ctx, page };
  };
  const helpers = (page) => {
    const v = (loc) => loc.filter({ visible: true }).first();
    return {
      go: async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); },
      has: async (s) => (await page.evaluate(() => document.body.innerText)).toLowerCase().includes(s.toLowerCase()),
      btn: (name) => v(page.getByRole('button', { name, exact: typeof name === 'string' })),
      field: (label) => v(page.getByLabel(label, { exact: true })),
      local: (key) => page.evaluate((k) => localStorage.getItem(k), key),
      shot: (n) => page.screenshot({ path: `${OUT}/${n}.png` }),
      wait: (ms) => page.waitForTimeout(ms),
    };
  };
  const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: flow completed`, false, String(e).split('\n')[0]); } };

  // ── Phone A: has data, signs in for the first time ──
  const A = await newDevice(onboardedDevice('Read 20 pages'));
  const a = helpers(A.page);

  await step('signed out', async () => {
    await a.go('/settings/account');
    check('account: signed-out invitation shown', await a.has('Sign in or create an account'));
  });

  await step('wrong password', async () => {
    await a.go('/sign-in');
    await a.field('Email').fill(USER.email);
    await a.field('Password').fill('wrong-pass1');
    await a.btn('Sign in').click(); await a.wait(800);
    check('sign-in: wrong password explained', await a.has('don’t match'));
  });

  await step('sign up', async () => {
    await A.page.getByRole('radio', { name: 'Create account' }).click();
    await a.field('Email').fill('new.person@example.com');
    await a.field('Password').fill('short');
    await A.page.getByRole('button', { name: 'Create account' }).last().click(); await a.wait(300);
    check('sign-up: weak password caught before sending', await a.has('Use at least 8 characters'));
    await a.field('Password').fill('longer1password');
    await A.page.getByRole('button', { name: 'Create account' }).last().click(); await a.wait(300);
    check('sign-up: birth year required', await a.has('Enter the year you were born') && !server.log.some((r) => r.path === '/auth/v1/signup'));
    await a.field('Birth year').fill(String(new Date().getFullYear() - 11));
    await A.page.getByRole('button', { name: 'Create account' }).last().click(); await a.wait(300);
    check('sign-up: under 13 refused on the phone', await a.has('13 or older') && !server.log.some((r) => r.path === '/auth/v1/signup'));
    await a.field('Birth year').fill('1998');
    await A.page.getByRole('button', { name: 'Create account' }).last().click(); await a.wait(800);
    check('sign-up: asks to confirm email', await a.has('Check your email') && await a.has('new.person@example.com'));
    const signup = server.log.find((r) => r.path === '/auth/v1/signup');
    check('sign-up: sends the profile name', signup && signup.body.data && signup.body.data.display_name === 'Alex');
    check('sign-up: sends the birth year only', signup && signup.body.data && signup.body.data.birth_year === 1998 && Object.keys(signup.body.data).sort().join(',') === 'birth_year,display_name');
  });

  await step('first sign-in', async () => {
    await a.field('Email').fill(USER.email);
    await a.field('Password').fill(USER.password);
    await a.btn('Sign in').click(); await a.wait(2500);
    check('first sign-in: lands on account with email', await a.has(USER.email) && await a.has('Automatic backup'));
    const stores = [...server.backups.keys()];
    check('first sign-in: this phone became the backup', stores.includes('allward.preferences') && stores.includes('allward.habits'), stores.join(','));
    check('backup: progress photos never uploaded', !stores.includes('allward.photos') && !JSON.stringify([...server.backups.values()]).includes('base64'));
    check('backup: profile marked as cloud', JSON.parse(await a.local('allward.preferences')).state.profile.accountType === 'cloud');
    await a.shot('account-signed-in');
  });

  await step('manual and automatic backup', async () => {
    const before = server.log.filter((r) => r.method === 'POST' && r.path === '/rest/v1/backups').length;
    await a.btn('Back up now').click(); await a.wait(800);
    const after = server.log.filter((r) => r.method === 'POST' && r.path === '/rest/v1/backups').length;
    check('backup now: uploads straight away', after === before + 1 && await a.has('Backed up.'));
    // Change data (rename the profile), then wait for automatic backup.
    await a.field('Name').fill('Alex P');
    await a.btn('Save name').click();
    await a.wait(17000);
    const prefs = server.backups.get('allward.preferences');
    check('automatic backup: change uploaded within ~15 s', prefs && prefs.data.state.profile.name === 'Alex P');
    const lastPost = server.log.filter((r) => r.method === 'POST' && r.path === '/rest/v1/backups').pop();
    check('automatic backup: only changed stores sent', lastPost && lastPost.body.length === 1 && lastPost.body[0].store === 'allward.preferences', lastPost && lastPost.body.map((r) => r.store).join(','));
    check('backup rows always carry the user id', server.log.filter((r) => r.method === 'POST' && r.path === '/rest/v1/backups').every((r) => r.body.every((row) => row.user_id === USER.id)));
  });

  await step('sign out', async () => {
    await a.btn('Sign out').click();
    await A.page.getByRole('button', { name: 'Sign out' }).last().click(); await a.wait(800);
    check('sign out: back to signed-out state', await a.has('Sign in or create an account'));
    check('sign out: data stays on the phone', (await a.local('allward.habits')).includes('Read 20 pages'));
  });

  // ── Phone B: brand new, restores the backup ──
  const B = await newDevice(null);
  const b = helpers(B.page);
  await step('new phone restore', async () => {
    await b.go('/welcome');
    await b.btn('I already have an account').click(); await b.wait(500);
    await b.field('Email').fill(USER.email);
    await b.field('Password').fill(USER.password);
    await b.btn('Sign in').click(); await b.wait(3000);
    const habits = await b.local('allward.habits');
    check('new phone: backup restored', !!habits && habits.includes('Read 20 pages'));
    const prefs = JSON.parse(await b.local('allward.preferences') || '{}');
    check('new phone: skips onboarding', prefs.state && prefs.state.onboardingComplete === true && !B.page.url().includes('onboarding'));
    check('new phone: profile restored and linked', prefs.state.profile.name === 'Alex P' && prefs.state.profile.email === USER.email);
    await b.shot('new-phone-home');
  });

  // ── Phone C: has different data, and the account has a backup ──
  const C = await newDevice(onboardedDevice('Stretch'));
  const c = helpers(C.page);
  await step('choose between phone and backup', async () => {
    await c.go('/sign-in');
    await c.field('Email').fill(USER.email);
    await c.field('Password').fill(USER.password);
    await c.btn('Sign in').click(); await c.wait(2500);
    check('both have data: asks which to keep', await c.has('Which data should we keep?'));
    check('both have data: nothing changed yet', (await c.local('allward.habits')).includes('Stretch') && JSON.stringify([...server.backups.values()]).includes('Read 20 pages'));
    await c.shot('account-sync');
    await c.btn('Keep this phone’s data').click();
    await C.page.getByRole('button', { name: 'Replace backup' }).click(); await c.wait(2500);
    const backedUp = JSON.stringify(server.backups.get('allward.habits'));
    check('keep this phone: backup now matches this phone', backedUp.includes('Stretch') && !backedUp.includes('Read 20 pages'));
    check('keep this phone: lands on account', await c.has('Automatic backup'));
  });

  // ── Phone D: forgot the password ──
  const D = await newDevice();
  const d = helpers(D.page);
  await step('forgot password', async () => {
    await d.go('/sign-in');
    await d.field('Email').fill(USER.email);
    await d.btn('Forgot password?').click(); await d.wait(700);
    check('reset: email carried over', (await d.field('Email').inputValue()) === USER.email);
    await d.btn('Send reset email').click(); await d.wait(1000);
    const recover = server.log.find((r) => r.path === '/auth/v1/recover');
    check('reset: email requested with a link back to the app', recover && recover.body.email === USER.email && /redirect_to=.*reset-password/.test(decodeURIComponent(recover.search)));
    check('reset: doesn’t say whether the account exists', await d.has('If there’s an ALLWARD account for'));
    await d.shot('reset-sent');
    await d.field('Code from the email').fill('123');
    await d.field('New password').fill('newpass99');
    await d.field('Type it again').fill('newpass99');
    await d.btn('Save new password').click(); await d.wait(500);
    check('reset: short code refused on the phone', await d.has('at least 6 digits') && !server.log.some((r) => r.path === '/auth/v1/verify'));
    await d.field('Code from the email').fill('654321');
    await d.btn('Save new password').click(); await d.wait(1000);
    check('reset: wrong code explained', await d.has('expired or was already used') && USER.password === 'correct1horse');
    await d.field('Code from the email').fill('123456');
    await d.field('Type it again').fill('newpass98');
    await d.btn('Save new password').click(); await d.wait(400);
    check('reset: passwords must match', await d.has('don’t match'));
    await d.field('Type it again').fill('newpass99');
    await d.btn('Save new password').click(); await d.wait(2500);
    const put = server.log.find((r) => r.path === '/auth/v1/user' && r.method === 'PUT');
    check('reset: new password saved for the account', put && put.authed && USER.password === 'newpass99');
    check('reset: signed in and backup restored', (await d.local('allward.habits') || '').includes('Stretch'));
  });
  await step('reset links', async () => {
    const E = await newDevice();
    const e = helpers(E.page);
    await e.go('/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    check('reset link: expired link explained', await e.has('expired or was already used') && await e.has('Send a new reset email'));
    await e.go('/reset-password');
    check('reset link: opened without a link explains what to do', await e.has('Open the link from your email'));
    await e.go('/settings'); // a fresh page load, as when the email's link opens the app
    await e.go(`/reset-password#access_token=${jwt(USER)}&expires_in=3600&refresh_token=refresh-l&token_type=bearer&type=recovery`);
    await e.wait(1200);
    check('reset link: opens the new-password form for the account', await e.has(`For ${USER.email}`) && await e.has('Save new password'));
    await e.shot('reset-link');
  });
  await step('journal lock in the browser', async () => {
    const F = await newDevice(onboardedDevice('Journal'));
    const f = helpers(F.page);
    await f.go('/settings/privacy');
    check('journal lock: explains it needs the phone app, with no switch that can’t work', await f.has('works in the ALLWARD phone app') && (await F.page.getByRole('switch', { name: 'Lock journal' }).count()) === 0);
    await f.go('/journal');
    check('journal lock: off by default, journal opens', await f.has('Today’s prompt') && !(await f.has('Your journal is locked')));
  });

  await step('delete account', async () => {
    await c.go('/settings/delete-account');
    check('delete: explains it is permanent', await c.has('can’t be undone'));
    await c.btn('Delete my account').click();
    await C.page.getByRole('button', { name: 'Delete account' }).click(); await c.wait(2000);
    const call = server.log.find((r) => r.path === '/functions/v1/delete-account');
    check('delete: server function called with the session', call && call.authed && call.method === 'POST');
    check('delete: backup gone from server', server.backups.size === 0);
    check('delete: phone erased and back to welcome', (await c.local('allward.habits')) === null && C.page.url().includes('welcome'));
  });

  await browser.close();
  const ownErrors = errors.filter((e) => !/Failed to load resource/.test(e));
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
  console.log(ownErrors.length ? `Console errors (${ownErrors.length}):\n` + ownErrors.join('\n') : 'No console errors');
  process.exit(results.some((r) => r.startsWith('FAIL')) || ownErrors.length ? 1 : 0);
})();
