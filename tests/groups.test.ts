import {
  METRICS, ageBandFor, boardSections, canModerate, checkMessage, formatInviteCode, formatMetric, goalDates, goalSummary,
  groupErrorMessage, inviteMessage, inviteStatus, isMetricId, mergeMessages, normaliseInviteCode, parseBirthYear, rowsToPublish,
  validateGoal, validateGroupName, weeklyValue, type ChatMessage, type GoalProgress, type MetricInputs,
} from '@/features/groups/logic';
import { readFileSync } from 'fs';
import { join } from 'path';

const NOW = new Date(2027, 0, 6, 12); // Wednesday 6 Jan 2027

describe('age', () => {
  it('works from the birth year alone, like the server', () => {
    expect(ageBandFor(null, NOW)).toBe('unknown');
    expect(ageBandFor(2015, NOW)).toBe('too_young'); // 12 by year
    expect(ageBandFor(2014, NOW)).toBe('minor'); // 13 by year
    expect(ageBandFor(2009, NOW)).toBe('minor'); // 18 by year: might be 17
    expect(ageBandFor(2008, NOW)).toBe('adult'); // 19 by year: at least 18
  });
  it('checks typed years', () => {
    expect(parseBirthYear('', NOW)).toEqual({ error: 'Enter the year you were born.' });
    expect(parseBirthYear('04', NOW)).toEqual({ error: 'Enter a four-digit year, like 2004.' });
    expect(parseBirthYear('1850', NOW)).toEqual({ error: 'That year doesn’t look right.' });
    expect(parseBirthYear('2030', NOW)).toEqual({ error: 'That year doesn’t look right.' });
    expect(parseBirthYear('2016', NOW)).toEqual({ error: 'You need to be 13 or older to create an ALLWARD account.' });
    expect(parseBirthYear(' 2004 ', NOW)).toEqual({ year: 2004 });
  });
  it('the minimum age can be raised', () => {
    expect(ageBandFor(2012, NOW, 16)).toBe('too_young'); // 15 by year
    expect(ageBandFor(2011, NOW, 16)).toBe('minor'); // 16 by year
  });
});

describe('what can be shared', () => {
  it('is only these five weekly totals', () => {
    expect(METRICS.map((m) => m.id)).toEqual(['study_minutes', 'focus_minutes', 'workouts', 'sport_sessions', 'habit_checkins']);
    for (const bad of ['finances', 'journal', 'nutrition', 'sleep', 'weight', 'calories', 'recovery', 'health']) expect(isMetricId(bad)).toBe(false);
  });
  it('matches the server’s allowed list exactly', () => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations/20270101000000_groups.sql'), 'utf8');
    const lists = [...sql.matchAll(/metric in \(([^)]*)\)/g)].map((m) => m[1].replace(/[\s']/g, '').split(','));
    expect(lists.length).toBeGreaterThanOrEqual(3);
    for (const l of lists) expect(l).toEqual(METRICS.map((m) => m.id));
  });
  it('formats values', () => {
    expect(formatMetric('study_minutes', 45)).toBe('45 min');
    expect(formatMetric('study_minutes', 120)).toBe('2 h');
    expect(formatMetric('focus_minutes', 135)).toBe('2 h 15 min');
    expect(formatMetric('workouts', 1)).toBe('1 workout');
    expect(formatMetric('workouts', 3)).toBe('3 workouts');
    expect(formatMetric('habit_checkins', 0)).toBe('0 check-ins');
  });
});

const inputs: MetricInputs = {
  studySessions: [
    { id: 's1', createdAt: '', subjectId: null, date: '2027-01-04', minutes: 60, source: 'manual', note: 'PRIVATE' },
    { id: 's2', createdAt: '', subjectId: null, date: '2027-01-06', minutes: 30, source: 'timer' },
    { id: 's3', createdAt: '', subjectId: null, date: '2027-01-03', minutes: 90, source: 'manual' }, // last week (Sunday)
  ],
  focusSessions: [{ id: 'f1', createdAt: '', date: '2027-01-05', startedAt: '', plannedMin: 25, actualMin: 20, completed: false }],
  workouts: [
    { id: 'w1', createdAt: '', date: '2027-01-05', name: 'Push', startedAt: '', endedAt: '2027-01-05T10:00:00Z', exercises: [] },
    { id: 'w2', createdAt: '', date: '2027-01-06', name: 'Pull', startedAt: '', endedAt: null, exercises: [] }, // still going
  ],
  sportSessions: [{ id: 'p1', createdAt: '', sportId: null, date: '2027-01-10', kind: 'training', minutes: 60, rpe: 6 } as never],
  completions: { h1: { '2027-01-04': 'done', '2027-01-05': 'rest', '2027-01-06': 'done' }, h2: { '2027-01-02': 'done' } },
};

describe('weekly totals', () => {
  it('counts each metric for Monday to Sunday', () => {
    expect(weeklyValue('study_minutes', inputs, '2027-01-04')).toBe(90);
    expect(weeklyValue('study_minutes', inputs, '2026-12-28')).toBe(90);
    expect(weeklyValue('focus_minutes', inputs, '2027-01-04')).toBe(20);
    expect(weeklyValue('workouts', inputs, '2027-01-04')).toBe(1); // unfinished workouts don't count
    expect(weeklyValue('sport_sessions', inputs, '2027-01-04')).toBe(1);
    expect(weeklyValue('habit_checkins', inputs, '2027-01-04')).toBe(2); // rest days don't count
  });
  it('publishes this week and last week, only for shared metrics, with no record details', () => {
    const rows = rowsToPublish(['workouts', 'study_minutes', 'finances', 'study_minutes'], inputs, NOW);
    expect(rows).toEqual([
      { metric: 'study_minutes', week_start: '2027-01-04', value: 90 },
      { metric: 'study_minutes', week_start: '2026-12-28', value: 90 },
      { metric: 'workouts', week_start: '2027-01-04', value: 1 },
      { metric: 'workouts', week_start: '2026-12-28', value: 0 },
    ]);
    expect(JSON.stringify(rows)).not.toContain('PRIVATE');
    expect(rowsToPublish([], inputs, NOW)).toEqual([]);
  });
});

describe('progress board', () => {
  const entries = [
    { user_id: 'a', display_name: 'Zoe', metric: 'study_minutes' as const, value: 120, is_me: false },
    { user_id: 'b', display_name: 'Ada', metric: 'study_minutes' as const, value: 60, is_me: true },
    { user_id: 'c', display_name: 'Max', metric: 'study_minutes' as const, value: 120, is_me: false },
    { user_id: 'a', display_name: 'Zoe', metric: 'workouts' as const, value: 2, is_me: false },
  ];
  it('lists names alphabetically with no ranks when the leaderboard is off', () => {
    const [study, gym] = boardSections(entries, false);
    expect(study.rows.map((r) => r.name)).toEqual(['Ada', 'Max', 'Zoe']);
    expect(study.rows.every((r) => r.rank === null)).toBe(true);
    expect(study.total).toBe(300);
    expect(gym.metric).toBe('workouts');
  });
  it('ranks by value when it is on, and ties share a rank', () => {
    const [study] = boardSections(entries, true);
    expect(study.rows.map((r) => [r.name, r.rank])).toEqual([['Max', 1], ['Zoe', 1], ['Ada', 3]]);
  });
  it('has no section for metrics nobody shares', () => {
    expect(boardSections([], true)).toEqual([]);
  });
});

describe('group goals', () => {
  const base: GoalProgress = { id: 'g', title: 'Study', metric: 'study_minutes', target: 600, mode: 'together', starts_on: '2027-01-04', ends_on: '2027-01-10', total: 240, members_counted: 2, members_done: 0, my_value: 120 };
  it('together: total against the target', () => {
    const s = goalSummary(base, '2027-01-06');
    expect(s.ratio).toBeCloseTo(0.4);
    expect(s.headline).toBe('4 h of 10 h');
    expect(s.status).toBe('active');
  });
  it('each: how many people reached it', () => {
    const s = goalSummary({ ...base, mode: 'each', target: 120, members_done: 1 }, '2027-01-11');
    expect(s.ratio).toBe(0.5);
    expect(s.headline).toBe('1 of 2 reached 2 h');
    expect(s.detail).toContain('you: 2 h');
    expect(s.status).toBe('ended');
  });
  it('explains when nobody shares the metric', () => {
    expect(goalSummary({ ...base, members_counted: 0, total: 0 }, '2027-01-06').detail).toContain('Nobody shares study time');
  });
  it('dates end on a Sunday within the server’s 92-day limit', () => {
    expect(goalDates(1, NOW)).toEqual({ starts: '2027-01-06', ends: '2027-01-10' });
    expect(goalDates(4, NOW)).toEqual({ starts: '2027-01-06', ends: '2027-01-31' });
  });
  it('validates', () => {
    expect(validateGoal('', 10)).toBe('Give the goal a name.');
    expect(validateGoal('x', 0)).toBe('Set a target above zero.');
    expect(validateGoal('x', 200000)).toBe('That target is too big.');
    expect(validateGoal('Read', 5)).toBeNull();
  });
});

describe('invites', () => {
  it('tidies typed and pasted codes', () => {
    expect(normaliseInviteCode('abcd-2345')).toBe('ABCD2345');
    expect(normaliseInviteCode(' ABCD 2345 ')).toBe('ABCD2345');
    expect(normaliseInviteCode(inviteMessage('Year 12', 'WXYZ6789'))).toBe('WXYZ6789');
    expect(normaliseInviteCode('ABC')).toBeNull();
    expect(normaliseInviteCode('ABCD1234')).toBeNull(); // 1 is never used in codes
    expect(normaliseInviteCode('OOOO2345')).toBeNull(); // nor O
  });
  it('formats and shares', () => {
    expect(formatInviteCode('ABCD2345')).toBe('ABCD-2345');
    expect(inviteMessage('Gym crew', 'ABCD2345')).toContain('ABCD-2345');
  });
  it('explains a code’s state', () => {
    const i = { code: 'ABCD2345', expires_at: '2027-01-09T12:00:00Z', max_uses: 10, uses: 3, revoked: false };
    expect(inviteStatus(i, NOW)).toEqual({ usable: true, label: '7 of 10 left · 3 days left' });
    expect(inviteStatus({ ...i, revoked: true }, NOW).label).toBe('Turned off');
    expect(inviteStatus({ ...i, uses: 10 }, NOW).label).toBe('Used up');
    expect(inviteStatus({ ...i, expires_at: '2027-01-01T00:00:00Z' }, NOW).label).toBe('Expired');
  });
  it('uses the same alphabet as the server', () => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations/20270101000000_groups.sql'), 'utf8');
    expect(sql).toContain("'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'");
  });
});

describe('roles', () => {
  it('mirrors the server: owners act on anyone else, admins only on members', () => {
    expect(canModerate('owner', 'admin', false)).toBe(true);
    expect(canModerate('owner', 'owner', true)).toBe(false);
    expect(canModerate('admin', 'member', false)).toBe(true);
    expect(canModerate('admin', 'admin', false)).toBe(false);
    expect(canModerate('admin', 'owner', false)).toBe(false);
    expect(canModerate('member', 'member', false)).toBe(false);
    expect(canModerate(null, 'member', false)).toBe(false);
  });
  it('validates group names', () => {
    expect(validateGroupName('  ')).toBe('Give your group a name.');
    expect(validateGroupName('x'.repeat(61))).toBe('Use 60 characters or fewer.');
    expect(validateGroupName('Year 12')).toBeNull();
  });
});

describe('chat', () => {
  const m = (id: string, at: string, body = 'hi', deleted = false): ChatMessage => ({ id, user_id: 'u', display_name: 'U', body, created_at: at, deleted, is_me: false });
  it('merges pages oldest first without repeats, newer copies winning', () => {
    const cur = [m('a', '2027-01-06T10:00:00Z'), m('b', '2027-01-06T10:01:00Z')];
    const next = [m('c', '2027-01-06T10:02:00Z'), m('b', '2027-01-06T10:01:00Z', '', true)];
    const out = mergeMessages(cur, next);
    expect(out.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(out[1].deleted).toBe(true);
  });
  it('checks length before sending', () => {
    expect(checkMessage('   ')).toBe('Write a message first.');
    expect(checkMessage('x'.repeat(1001))).toContain('under 1000');
    expect(checkMessage('hello')).toBeNull();
  });
});

describe('server errors', () => {
  it('has a plain message for every code the server raises', () => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations/20270101000000_groups.sql'), 'utf8');
    const codes = new Set([...sql.matchAll(/group_fail\('([a-z_]+)'\)/g)].map((x) => x[1]));
    codes.add('too_young');
    expect(codes.size).toBeGreaterThan(15);
    for (const c of codes) expect([c, groupErrorMessage(c)]).toEqual([c, expect.any(String)]);
    expect(groupErrorMessage('something_else')).toBeNull();
  });
});
