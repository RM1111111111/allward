/**
 * Groups, end to end in the browser.
 *
 * The real Supabase project isn't reachable from the test machine, so a small
 * stand-in answers sign-in and the groups database functions. It checks the
 * app's side: the sign-in and birth-year gates, extra safety for under-18s,
 * creating a group and an invite, joining with a code, choosing what to share
 * (and that only weekly totals leave the phone), progress, goals, chat with
 * its safety messages, report, block and admin tools. The server's own rules
 * are tested in supabase/tests/groups_test.sql.
 *
 * Usage: node tests/e2e/groups.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'groups');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const SUPABASE = 'https://lpvujuwqcpfzigwdvidq.supabase.co';
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

const USER = { id: '6f1c1c3e-0000-4000-8000-00000000a11e', email: 'alex@example.com', password: 'correct1horse' };
const SAM = '7a2d2d4f-0000-4000-8000-00000000b22f';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (u) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [{ id: u.id, provider: 'email' }], created_at: '2026-12-01T00:00:00Z' });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const fail = (route, code) => json(route, 400, { code: 'P0001', message: code, details: null, hint: null });

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = new Date();
const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
const WEEK = key(monday);

/** The stand-in's data. */
const db = {
  birthYear: null,
  groups: [],
  members: [],
  invites: [],
  grants: [],
  metrics: [],
  goals: [],
  messages: [],
  blocks: [],
  reports: [],
  calls: [],
};
const profiles = { [USER.id]: 'Alex', [SAM]: 'Sam' };
const roleOf = (g, u) => db.members.find((m) => m.group_id === g && m.user_id === u)?.role ?? null;
const band = () => (db.birthYear == null ? 'unknown' : today.getFullYear() - db.birthYear < 13 ? 'too_young' : today.getFullYear() - db.birthYear <= 18 ? 'minor' : 'adult');

function seedGroupWithSam() {
  // A second group Alex is invited to: Sam owns it and shares workouts.
  db.groups.push({ id: 'g-join', name: 'Saturday Footy', kind: 'sport', description: 'Under 18s training', chat_enabled: true, leaderboard_enabled: true, created_at: '2026-12-01T00:00:00Z' });
  db.members.push({ group_id: 'g-join', user_id: SAM, role: 'owner', joined_at: '2026-12-01T00:00:00Z', muted_until: null });
  db.invites.push({ code: 'JQKM2345', group_id: 'g-join', expires_at: new Date(Date.now() + 86400000 * 3).toISOString(), max_uses: 10, uses: 0, revoked: false, created_at: '2026-12-01T00:00:00Z' });
  db.grants.push({ group_id: 'g-join', user_id: SAM, metric: 'workouts' });
  db.metrics.push({ user_id: SAM, metric: 'workouts', week_start: WEEK, value: 4 });
  db.messages.push({ id: 'm-sam-1', group_id: 'g-join', user_id: SAM, body: 'Training moved to 9am', created_at: new Date(Date.now() - 60000).toISOString(), deleted: false });
}
seedGroupWithSam();

const RPC = {
  my_group_status: () => [{ age_band: band(), birth_year: db.birthYear, groups_enabled: true, min_age: 13, max_members: 50 }],
  set_birth_year: ({ p_year }) => { if (db.birthYear != null) return { error: 'year_already_set' }; db.birthYear = p_year; return band(); },
  create_group: ({ p_name, p_kind, p_description }) => {
    const id = `g-${db.groups.length + 1}`;
    db.groups.push({ id, name: p_name, kind: p_kind, description: p_description, chat_enabled: true, leaderboard_enabled: false, created_at: new Date().toISOString() });
    db.members.push({ group_id: id, user_id: USER.id, role: 'owner', joined_at: new Date().toISOString(), muted_until: null });
    return id;
  },
  create_invite: ({ p_group, p_days, p_max_uses }) => {
    if (!['owner', 'admin'].includes(roleOf(p_group, USER.id))) return { error: 'not_allowed' };
    const code = 'ABCD2345';
    db.invites.push({ code, group_id: p_group, expires_at: new Date(Date.now() + p_days * 86400000).toISOString(), max_uses: p_max_uses, uses: 0, revoked: false, created_at: new Date().toISOString() });
    return code;
  },
  revoke_invite: ({ p_code }) => { const i = db.invites.find((x) => x.code === p_code); if (i) i.revoked = true; return null; },
  preview_invite: ({ p_code }) => {
    const i = db.invites.find((x) => x.code === p_code && !x.revoked);
    if (!i) return [];
    const g = db.groups.find((x) => x.id === i.group_id);
    return [{ group_id: g.id, name: g.name, kind: g.kind, description: g.description, member_count: db.members.filter((m) => m.group_id === g.id).length, already_member: !!roleOf(g.id, USER.id) }];
  },
  join_group: ({ p_code }) => {
    const i = db.invites.find((x) => x.code === p_code && !x.revoked);
    if (!i) return null;
    if (!roleOf(i.group_id, USER.id)) db.members.push({ group_id: i.group_id, user_id: USER.id, role: 'member', joined_at: new Date().toISOString(), muted_until: null });
    i.uses += 1;
    return i.group_id;
  },
  group_member_list: ({ p_group }) => {
    if (!roleOf(p_group, USER.id)) return { error: 'not_member' };
    return db.members.filter((m) => m.group_id === p_group).map((m) => ({ ...m, display_name: profiles[m.user_id], is_me: m.user_id === USER.id, shares: db.grants.filter((s) => s.group_id === p_group && s.user_id === m.user_id).map((s) => s.metric) }));
  },
  mute_member: ({ p_group, p_user, p_minutes }) => {
    const m = db.members.find((x) => x.group_id === p_group && x.user_id === p_user);
    if (roleOf(p_group, USER.id) === 'member' || !m) return { error: 'not_allowed' };
    m.muted_until = p_minutes ? new Date(Date.now() + p_minutes * 60000).toISOString() : null;
    return null;
  },
  set_share: ({ p_group, p_metric, p_on }) => {
    db.grants = db.grants.filter((s) => !(s.group_id === p_group && s.user_id === USER.id && s.metric === p_metric));
    if (p_on) db.grants.push({ group_id: p_group, user_id: USER.id, metric: p_metric });
    return null;
  },
  publish_metrics: ({ p_rows }) => {
    let n = 0;
    for (const r of p_rows) {
      if (!db.grants.some((g) => g.user_id === USER.id && g.metric === r.metric)) continue;
      db.metrics = db.metrics.filter((x) => !(x.user_id === USER.id && x.metric === r.metric && x.week_start === r.week_start));
      db.metrics.push({ user_id: USER.id, ...r });
      n += 1;
    }
    return n;
  },
  group_board: ({ p_group, p_week }) => db.grants.filter((g) => g.group_id === p_group).map((g) => ({
    user_id: g.user_id, display_name: profiles[g.user_id], metric: g.metric, is_me: g.user_id === USER.id,
    value: db.metrics.find((m) => m.user_id === g.user_id && m.metric === g.metric && m.week_start === p_week)?.value ?? 0,
  })),
  group_goal_progress: ({ p_group }) => db.goals.filter((g) => g.group_id === p_group).map((g) => {
    const sharers = db.grants.filter((s) => s.group_id === p_group && s.metric === g.metric).map((s) => s.user_id);
    const val = (u) => db.metrics.filter((m) => m.user_id === u && m.metric === g.metric && m.week_start >= WEEK).reduce((a, m) => a + m.value, 0);
    return { ...g, total: sharers.reduce((a, u) => a + val(u), 0), members_counted: sharers.length, members_done: sharers.filter((u) => val(u) >= g.target).length, my_value: sharers.includes(USER.id) ? val(USER.id) : null };
  }),
  create_group_goal: ({ p_group, p_title, p_metric, p_target, p_mode, p_starts, p_ends }) => {
    const id = `goal-${db.goals.length + 1}`;
    db.goals.push({ id, group_id: p_group, title: p_title, metric: p_metric, target: p_target, mode: p_mode, starts_on: p_starts, ends_on: p_ends });
    return id;
  },
  send_message: ({ p_group, p_body }) => {
    if (/\bretard\b/i.test(p_body)) return { error: 'blocked_words' };
    if (/snap:|@|www\./i.test(p_body) && p_group === 'g-join') return { error: 'contact_details' };
    const m = { id: `m-${db.messages.length + 1}`, group_id: p_group, user_id: USER.id, body: p_body, created_at: new Date().toISOString(), deleted: false };
    db.messages.push(m);
    return [{ id: m.id, created_at: m.created_at }];
  },
  group_chat: ({ p_group }) => db.messages
    .filter((m) => m.group_id === p_group && !db.blocks.includes(m.user_id))
    .map((m) => ({ ...m, display_name: profiles[m.user_id], is_me: m.user_id === USER.id }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  report_content: (args) => { db.reports.push(args); return 'r-1'; },
  blocked_people: () => db.blocks.map((u) => ({ user_id: u, display_name: profiles[u], created_at: new Date().toISOString() })),
};

async function fakeSupabase(ctx) {
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    const p = url.pathname;
    if (p === '/auth/v1/token') return json(route, 200, { access_token: jwt(USER), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user: userJson(USER) });
    if (p === '/rest/v1/backups') return req.method() === 'GET' ? json(route, 200, []) : route.fulfill({ status: 201, headers: CORS });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      db.calls.push({ fn, body });
      if (!RPC[fn]) return json(route, 404, { message: `no ${fn}` });
      const out = RPC[fn](body || {});
      if (out && typeof out === 'object' && !Array.isArray(out) && out.error) return fail(route, out.error);
      return json(route, 200, out);
    }
    const mine = (g) => !!roleOf(g, USER.id);
    if (p === '/rest/v1/groups') return json(route, 200, db.groups.filter((g) => mine(g.id)));
    if (p === '/rest/v1/group_members') return json(route, 200, db.members.filter((m) => mine(m.group_id)));
    if (p === '/rest/v1/group_invites') {
      const g = (url.searchParams.get('group_id') || '').replace('eq.', '');
      return json(route, 200, ['owner', 'admin'].includes(roleOf(g, USER.id)) ? db.invites.filter((i) => i.group_id === g) : []);
    }
    if (p === '/rest/v1/share_grants') return json(route, 200, db.grants.filter((s) => s.user_id === USER.id));
    if (p === '/rest/v1/user_blocks') {
      db.calls.push({ fn: `user_blocks:${req.method()}`, body });
      if (req.method() === 'POST') { const rows = Array.isArray(body) ? body : [body]; for (const r of rows) if (r.blocker === USER.id && !db.blocks.includes(r.blocked)) db.blocks.push(r.blocked); }
      if (req.method() === 'DELETE') db.blocks = db.blocks.filter((u) => `eq.${u}` !== url.searchParams.get('blocked'));
      return route.fulfill({ status: 201, headers: CORS });
    }
    return json(route, 404, { message: 'not handled by test server' });
  });
}

const doc = (state) => JSON.stringify({ state, version: 1 });
const seed = {
  'allward.preferences': doc({ profile: { name: 'Alex', accountType: 'device', email: null, createdAt: '2026-12-01T00:00:00Z' }, onboardingComplete: true, enabledFeatures: ['habits', 'study', 'journal'] }),
  'allward.study': doc({ subjects: [], sessions: [
    { id: 's1', createdAt: '2026-12-01T00:00:00Z', subjectId: null, date: WEEK, minutes: 90, source: 'manual', note: 'PRIVATE STUDY NOTE' },
  ], assessments: [], decks: [], cards: [], active: null }),
  'allward.journal': doc({ entries: [{ id: 'j1', date: WEEK, body: 'PRIVATE JOURNAL TEXT', mood: 4, createdAt: '2026-12-16T00:00:00Z', updatedAt: '2026-12-16T00:00:00Z' }] }),
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await fakeSupabase(ctx);
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, seed);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (400|401)/.test(m.text())) errors.push('console: ' + m.text()); });

  const v = (loc) => loc.filter({ visible: true }).first();
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); };
  const has = async (s) => (await page.evaluate(() => document.body.innerText)).toLowerCase().includes(s.toLowerCase());
  const btn = (name) => v(page.getByRole('button', { name, exact: typeof name === 'string' }));
  const field = (label) => v(page.getByLabel(label, { exact: true }));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const wait = (ms) => page.waitForTimeout(ms);
  const called = (fn) => db.calls.filter((c) => c.fn === fn);
  const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: flow completed`, false, String(e).split('\n')[0]); } };

  await step('signed out', async () => {
    await go('/groups');
    check('signed out: asks to sign in, explains safety', await has('Sign in to use groups') && await has('Invite-only') && await has('No harmful rankings'));
    check('signed out: nothing sent', db.calls.length === 0);
    await shot('signed-out');
  });

  await step('sign in', async () => {
    await go('/sign-in');
    await field('Email').fill(USER.email);
    await field('Password').fill(USER.password);
    await btn('Sign in').click(); await wait(2500);
  });

  await step('birth year', async () => {
    await go('/groups');
    check('birth year: asked before groups', await has('Add your birth year') && !(await has('Create a group')));
    await field('Birth year').fill(String(today.getFullYear() - 11));
    await btn('Continue').click(); await wait(300);
    check('birth year: under 13 refused on the phone', await has('Groups are for people 13 and over') && !called('set_birth_year').length);
    await field('Birth year').fill(String(today.getFullYear() - 16));
    await btn('Continue').click(); await wait(300);
    check('birth year: confirms it can’t be changed', await has('can’t change this later'));
    await btn('Save birth year').click(); await wait(1500);
    check('birth year: saved once', called('set_birth_year').length === 1 && called('set_birth_year')[0].body.p_year === today.getFullYear() - 16);
    check('under 18: extra safety explained', await has('Extra safety is on') && await has('invite code'));
    check('groups: create and join shown', await has('Create a group') && await has('Join with a code') && await has('No groups yet'));
    await shot('home-minor');
  });

  await step('create group', async () => {
    await btn('Create a group').click(); await wait(800);
    await btn('Create group').click(); await wait(300);
    check('create: name required', await has('Give your group a name'));
    await field('Group name').fill('Year 12 Biology');
    await page.getByRole('checkbox', { name: 'Study', exact: true }).first().click();
    await btn('Create group').click(); await wait(1500);
    const c = called('create_group')[0];
    check('create: sent name and kind', c && c.body.p_name === 'Year 12 Biology' && c.body.p_kind === 'study');
    check('create: goes to invite', await has('Year 12 Biology is ready') && await has('Make invite code'));
    await page.getByRole('checkbox', { name: '5', exact: true }).first().click();
    await btn('Make invite code').click(); await wait(1200);
    check('invite: code shown readably', await has('ABCD-2345') && await has('Works for 5 people, for 7 days'));
    check('invite: listed with uses left', await has('5 of 5 left'));
    await shot('invite');
    await btn('Go to the group').click(); await wait(1500);
  });

  await step('sharing', async () => {
    check('group: nothing shared by default', await has('Nothing yet. Your records stay private') && await has('Nobody shares anything'));
    await btn('Choose what to share').click(); await wait(1500);
    check('sharing: five weekly totals, all off', (await page.getByRole('switch').count()) === 5 && (await page.getByRole('switch', { checked: true }).count()) === 0);
    check('sharing: sensitive data never shareable', await has('Finances, journal, nutrition, sleep') && await has('can never be shared'));
    check('sharing: shows this week from this phone', await has('This week so far: 1 h 30 min'));
    await v(page.getByLabel('Share study time with this group')).click(); await wait(1500);
    const s = called('set_share').at(-1);
    check('sharing: turns on one metric for one group', s && s.body.p_metric === 'study_minutes' && s.body.p_on === true && s.body.p_group === 'g-2');
    const pub = called('publish_metrics').at(-1);
    check('sharing: only shared weekly totals are sent', pub && pub.body.p_rows.length === 2 && pub.body.p_rows.every((r) => r.metric === 'study_minutes' && Object.keys(r).sort().join() === 'metric,value,week_start'));
    check('sharing: this week’s total is right', pub && pub.body.p_rows.find((r) => r.week_start === WEEK)?.value === 90);
    check('sharing: no private text leaves the phone', !JSON.stringify(db.calls).includes('PRIVATE'));
    await shot('sharing');
  });

  await step('progress and goal', async () => {
    await go(`/groups/group?id=g-2`);
    check('progress: shows my shared total', await has('Alex (you)') && await has('1 h 30 min'));
    await page.getByText('Add goal', { exact: true }).click(); await wait(800);
    await btn('Add goal').click(); await wait(1500);
    const g = called('create_group_goal')[0];
    check('goal: 10 hours together this week', g && g.body.p_target === 600 && g.body.p_mode === 'together' && g.body.p_metric === 'study_minutes');
    check('goal: progress shown', await has('1 h 30 min of 10 h'));
    await shot('progress');
  });

  await step('join with a code', async () => {
    await go('/groups/join');
    await field('Invite code').fill('zzzz-2345');
    await btn('Check code').click(); await wait(1000);
    check('join: wrong code explained', await has('That code isn’t valid'));
    await field('Invite code').fill('jqkm 2345');
    await btn('Check code').click(); await wait(1000);
    check('join: preview before joining', await has('Saturday Footy') && await has('1 member') && await has('Nothing else is shared until you turn it on'));
    await btn('Join Saturday Footy').click(); await wait(1800);
    check('join: joined as a member', db.members.some((m) => m.group_id === 'g-join' && m.user_id === USER.id && m.role === 'member') && await has('You joined Saturday Footy'));
    check('join: leaderboard ranks shared metrics', await has('Leaderboard') && await has('4 workouts'));
  });

  await step('chat', async () => {
    await page.getByRole('radio', { name: 'Chat' }).click(); await wait(1500);
    check('chat: safety note and messages', await has('Be kind') && await has('Training moved to 9am'));
    await field('Message the group').fill('See you there');
    await btn('Send').click(); await wait(1500);
    check('chat: message sent and shown', called('send_message').some((c) => c.body.p_body === 'See you there') && await has('See you there'));
    await field('Message the group').fill('add my snap: alex_x');
    await btn('Send').click(); await wait(1200);
    check('chat: contact details refusal explained', await has('Links, emails, phone numbers and social handles aren’t allowed'));
    await field('Message the group').fill('you are a retard');
    await btn('Send').click(); await wait(1200);
    check('chat: harmful words refusal explained', await has('words that aren’t allowed'));
    await wait(5500); // a chat refresh must not hide why a message wasn't sent
    check('chat: refusal stays after a refresh', await has('words that aren’t allowed') && called('group_chat').length >= 3);
    await shot('chat');
  });

  await step('report and block', async () => {
    await v(page.getByRole('button', { name: /^Message from Sam/ })).click(); await wait(800);
    check('message menu: report and block, no delete for a member', await has('Report message') && await has('Block Sam') && !(await has('Delete message')));
    await page.getByRole('button', { name: 'Report message' }).click(); await wait(1200);
    await btn('Send report').click(); await wait(300);
    check('report: reason required', await has('Choose what’s wrong'));
    await page.getByRole('button', { name: 'Bullying' }).click();
    await btn('Send report').click(); await wait(1200);
    const r = db.reports[0];
    check('report: sent with the message', r && r.p_message === 'm-sam-1' && r.p_reason === 'bullying' && r.p_group === 'g-join');
    check('report: thanks and help numbers', await has('Thanks for telling us') && await has('isn’t told who reported them'));
    await btn('Block Sam too').click(); await wait(1200);
    check('block: saved for me only', db.blocks.includes(SAM) && called('user_blocks:POST')[0].body.blocker === USER.id);
    await go('/groups/group?id=g-join');
    await page.getByRole('radio', { name: 'Chat' }).click(); await wait(1500);
    check('block: their messages are hidden', !(await has('Training moved to 9am')) && await has('See you there'));
    await go('/settings/blocked');
    check('blocked list: shows Sam', await has('Sam') && await has('Unblock'));
    await btn('Unblock').click(); await wait(1000);
    check('blocked list: unblock works', !db.blocks.includes(SAM));
  });

  await step('admin tools', async () => {
    await go('/groups/group?id=g-join');
    await page.getByRole('radio', { name: /^Members/ }).click(); await wait(600);
    check('members: roles shown, member can’t invite', await has('Sam') && await has('Owner') && !(await has('Invite people')));
    // In my own group I'm the owner: invite Sam in the stand-in, then mute.
    db.members.push({ group_id: 'g-2', user_id: SAM, role: 'member', joined_at: new Date().toISOString(), muted_until: null });
    await go('/groups/group?id=g-2');
    await page.getByRole('radio', { name: /^Members/ }).click(); await wait(800);
    check('members: owner can invite', await has('Invite people'));
    await page.getByRole('button', { name: 'Sam', exact: true }).click(); await wait(800);
    check('member menu: owner tools', await has('Make admin') && await has('Mute for 1 hour') && await has('Remove and don’t let them back'));
    await page.getByRole('button', { name: 'Mute for 1 hour' }).click(); await wait(1500);
    const m = called('mute_member')[0];
    check('mute: one hour', m && m.body.p_minutes === 60 && m.body.p_user === SAM);
    check('mute: shown in the list', await has('muted'));
    await shot('members');
  });

  await step('home lists groups', async () => {
    await go('/groups');
    check('home: both groups listed with roles', await has('Year 12 Biology') && await has('Saturday Footy') && await has('Owner') && await has('Member'));
    await shot('home');
  });

  await browser.close();
  for (const r of results) console.log(r);
  for (const e of errors) console.log('ERROR', e);
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed}/${results.length} checks passed; ${errors.length} console errors`);
  process.exit(failed || errors.length ? 1 : 0);
})();
