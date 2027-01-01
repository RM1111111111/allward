/**
 * Groups — pure logic (no React, no network), unit tested in tests/groups.test.ts.
 *
 * The server decides everything that matters for safety and privacy (see
 * supabase/migrations/20270101000000_groups.sql). These helpers mirror its
 * rules so the app can explain them before a request is sent, and work out the
 * weekly totals a person has chosen to share.
 */
import type { IconName } from '@/components/Icon';
import type { FocusSession } from '@/features/focus/types';
import type { Workout } from '@/features/gym/types';
import type { CompletionMap } from '@/features/habits/types';
import type { SportSession } from '@/features/sports/types';
import type { StudySession } from '@/features/study/types';
import { addDays, startOfWeek, todayKey, type DateKey } from '@/utilities/dates';

// ───────────────────────── age ─────────────────────────
export const GROUPS_MIN_AGE = 13;

export type AgeBand = 'unknown' | 'too_young' | 'minor' | 'adult';

/**
 * Only the birth year is asked, so "age" is this year minus the birth year:
 * the person is that age or one less. 18 by year might still be 17, so it
 * counts as a possible minor and gets the extra safety.
 */
export function ageBandFor(birthYear: number | null | undefined, now: Date = new Date(), minAge = GROUPS_MIN_AGE): AgeBand {
  if (birthYear == null || !Number.isInteger(birthYear)) return 'unknown';
  const years = now.getFullYear() - birthYear;
  if (years < minAge) return 'too_young';
  if (years <= 18) return 'minor';
  return 'adult';
}

/** Checks a typed birth year. Returns the year, or a message to show. */
export function parseBirthYear(text: string, now: Date = new Date(), minAge = GROUPS_MIN_AGE): { year: number } | { error: string } {
  const t = text.trim();
  if (!t) return { error: 'Enter the year you were born.' };
  if (!/^\d{4}$/.test(t)) return { error: 'Enter a four-digit year, like 2004.' };
  const year = Number(t);
  if (year < 1900 || year > now.getFullYear()) return { error: 'That year doesn’t look right.' };
  if (ageBandFor(year, now, minAge) === 'too_young') return { error: `You need to be ${minAge} or older to create an ALLWARD account.` };
  return { year };
}

// ───────────────────────── group kinds ─────────────────────────
export type GroupKind = 'school' | 'university' | 'study' | 'sport' | 'fitness' | 'business' | 'friends' | 'tutoring' | 'custom';

export const GROUP_KINDS: { value: GroupKind; label: string; icon: IconName }[] = [
  { value: 'study', label: 'Study', icon: 'book' },
  { value: 'school', label: 'School', icon: 'graduation' },
  { value: 'university', label: 'University', icon: 'graduation' },
  { value: 'tutoring', label: 'Tutoring', icon: 'notebook' },
  { value: 'sport', label: 'Sport team', icon: 'trophy' },
  { value: 'fitness', label: 'Fitness', icon: 'dumbbell' },
  { value: 'business', label: 'Business', icon: 'briefcase' },
  { value: 'friends', label: 'Friends', icon: 'users' },
  { value: 'custom', label: 'Custom', icon: 'star' },
];

export function kindLabel(kind: string): string {
  return GROUP_KINDS.find((k) => k.value === kind)?.label ?? 'Group';
}
export function kindIcon(kind: string): IconName {
  return GROUP_KINDS.find((k) => k.value === kind)?.icon ?? 'users';
}

export function validateGroupName(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Give your group a name.';
  if (n.length > 60) return 'Use 60 characters or fewer.';
  return null;
}

// ───────────────────────── shared metrics ─────────────────────────
/**
 * The only things that can ever be shared with a group: weekly totals, never
 * the records behind them. Finances, journal, nutrition, sleep, recovery, body
 * measurements, documents and health data have no entry here, and the
 * server's check constraint refuses anything else.
 */
export type MetricId = 'study_minutes' | 'focus_minutes' | 'workouts' | 'sport_sessions' | 'habit_checkins';

export interface MetricDef {
  id: MetricId;
  label: string;
  /** What the person shares, in plain words. */
  shares: string;
  icon: IconName;
  unit: 'minutes' | 'count';
  /** Singular/plural noun for counts. */
  noun?: [string, string];
}

export const METRICS: MetricDef[] = [
  { id: 'study_minutes', label: 'Study time', shares: 'Total study time each week (not subjects, notes or grades)', icon: 'book', unit: 'minutes' },
  { id: 'focus_minutes', label: 'Focus time', shares: 'Total focus time each week (not what you focused on)', icon: 'timer', unit: 'minutes' },
  { id: 'workouts', label: 'Workouts', shares: 'Number of workouts each week (not exercises, weights or body data)', icon: 'dumbbell', unit: 'count', noun: ['workout', 'workouts'] },
  { id: 'sport_sessions', label: 'Sport sessions', shares: 'Number of training sessions and games each week (not scores or notes)', icon: 'trophy', unit: 'count', noun: ['session', 'sessions'] },
  { id: 'habit_checkins', label: 'Habit check-ins', shares: 'Number of habits ticked off each week (not which habits)', icon: 'circleCheck', unit: 'count', noun: ['check-in', 'check-ins'] },
];
export const METRIC_MAP = Object.fromEntries(METRICS.map((m) => [m.id, m])) as Record<MetricId, MetricDef>;
export const isMetricId = (v: unknown): v is MetricId => typeof v === 'string' && v in METRIC_MAP;

export function formatMetric(metric: MetricId, value: number): string {
  const def = METRIC_MAP[metric];
  const v = Math.max(0, Math.round(value));
  if (def.unit === 'minutes') {
    if (v < 60) return `${v} min`;
    const h = Math.floor(v / 60);
    const m = v % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const [one, many] = def.noun ?? ['', ''];
  return `${v} ${v === 1 ? one : many}`.trim();
}

export interface MetricInputs {
  studySessions: StudySession[];
  focusSessions: FocusSession[];
  workouts: Workout[];
  sportSessions: SportSession[];
  completions: CompletionMap;
}

/** A week's total for one metric, from the person's own records. */
export function weeklyValue(metric: MetricId, inputs: MetricInputs, weekStart: DateKey): number {
  const end = addDays(weekStart, 6);
  const inWeek = (d: DateKey) => d >= weekStart && d <= end;
  switch (metric) {
    case 'study_minutes':
      return inputs.studySessions.filter((s) => inWeek(s.date)).reduce((a, s) => a + Math.max(0, s.minutes || 0), 0);
    case 'focus_minutes':
      return inputs.focusSessions.filter((s) => inWeek(s.date)).reduce((a, s) => a + Math.max(0, s.actualMin || 0), 0);
    case 'workouts':
      return inputs.workouts.filter((w) => w.endedAt && inWeek(w.date)).length;
    case 'sport_sessions':
      return inputs.sportSessions.filter((s) => inWeek(s.date)).length;
    case 'habit_checkins': {
      let n = 0;
      for (const days of Object.values(inputs.completions)) {
        for (const [d, status] of Object.entries(days)) if (status === 'done' && inWeek(d)) n += 1;
      }
      return n;
    }
  }
}

export interface PublishRow {
  metric: MetricId;
  week_start: DateKey;
  value: number;
}

/** This week and last week, for each metric the person shares with at least one group. */
export function rowsToPublish(shared: Iterable<string>, inputs: MetricInputs, now: Date = new Date()): PublishRow[] {
  const thisWeek = startOfWeek(todayKey(now));
  const weeks = [thisWeek, addDays(thisWeek, -7)];
  const metrics = [...new Set([...shared].filter(isMetricId))].sort();
  return metrics.flatMap((metric) => weeks.map((week_start) => ({ metric, week_start, value: Math.min(100000, weeklyValue(metric, inputs, week_start)) })));
}

// ───────────────────────── progress board ─────────────────────────
export interface BoardEntry {
  user_id: string;
  display_name: string;
  metric: MetricId;
  value: number;
  is_me: boolean;
}

export interface BoardSection {
  metric: MetricId;
  total: number;
  rows: { userId: string; name: string; value: number; isMe: boolean; rank: number | null }[];
}

/**
 * One section per shared metric. Names are listed alphabetically unless the
 * group turned the leaderboard on, in which case they're ordered by value
 * and ranked (ties share a rank).
 */
export function boardSections(entries: BoardEntry[], leaderboard: boolean): BoardSection[] {
  return METRICS.map((m) => m.id)
    .map((metric) => {
      const list = entries.filter((e) => e.metric === metric).map((e) => ({ userId: e.user_id, name: e.display_name, value: Number(e.value) || 0, isMe: e.is_me }));
      if (!list.length) return null;
      list.sort((a, b) => (leaderboard ? b.value - a.value : 0) || a.name.localeCompare(b.name));
      let rank = 0;
      let prev: number | null = null;
      const rows = list.map((r, i) => {
        if (prev === null || r.value !== prev) rank = i + 1;
        prev = r.value;
        return { ...r, rank: leaderboard ? rank : null };
      });
      return { metric, total: list.reduce((a, r) => a + r.value, 0), rows };
    })
    .filter((s): s is BoardSection => s !== null);
}

export interface GoalProgress {
  id: string;
  title: string;
  metric: MetricId;
  target: number;
  mode: 'together' | 'each';
  starts_on: DateKey;
  ends_on: DateKey;
  total: number;
  members_counted: number;
  members_done: number;
  my_value: number | null;
}

export function goalSummary(g: GoalProgress, today: DateKey = todayKey()): { ratio: number; headline: string; detail: string; status: 'upcoming' | 'active' | 'ended' } {
  const status = today < g.starts_on ? 'upcoming' : today > g.ends_on ? 'ended' : 'active';
  const target = Number(g.target);
  if (g.mode === 'together') {
    const total = Number(g.total) || 0;
    return {
      ratio: target > 0 ? Math.min(1, total / target) : 0,
      headline: `${formatMetric(g.metric, total)} of ${formatMetric(g.metric, target)}`,
      detail: g.members_counted ? `Together · ${g.members_counted} ${g.members_counted === 1 ? 'person shares' : 'people share'} ${METRIC_MAP[g.metric].label.toLowerCase()}` : `Nobody shares ${METRIC_MAP[g.metric].label.toLowerCase()} with this group yet`,
      status,
    };
  }
  const counted = g.members_counted || 0;
  return {
    ratio: counted ? g.members_done / counted : 0,
    headline: `${g.members_done} of ${counted} reached ${formatMetric(g.metric, target)}`,
    detail: g.my_value == null ? `Each person · share ${METRIC_MAP[g.metric].label.toLowerCase()} to take part` : `Each person · you: ${formatMetric(g.metric, Number(g.my_value))}`,
    status,
  };
}

/** Goal dates: from today for 1, 2 or 4 weeks (ending on a Sunday). */
export function goalDates(weeks: 1 | 2 | 4, now: Date = new Date()): { starts: DateKey; ends: DateKey } {
  const today = todayKey(now);
  return { starts: today, ends: addDays(startOfWeek(today), weeks * 7 - 1) };
}

export function validateGoal(title: string, target: number): string | null {
  const t = title.trim();
  if (!t) return 'Give the goal a name.';
  if (t.length > 60) return 'Use 60 characters or fewer.';
  if (!Number.isFinite(target) || target <= 0) return 'Set a target above zero.';
  if (target > 100000) return 'That target is too big.';
  return null;
}

// ───────────────────────── invites ─────────────────────────
export const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Tidies a typed or pasted code ("abcd-2345" → "ABCD2345"). A pasted invite
 * message works too: the code is its last eight letters and digits.
 * Returns null if it can't be a code.
 */
export function normaliseInviteCode(text: string): string | null {
  const c = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length < 8) return null;
  const code = c.slice(-8);
  if ([...code].some((ch) => !INVITE_ALPHABET.includes(ch))) return null;
  return code;
}

/** Shows a code as "ABCD-2345" so it's easy to read out. */
export function formatInviteCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function inviteMessage(groupName: string, code: string): string {
  return `Join my group "${groupName}" on ALLWARD. Open Groups, tap Join with a code and enter ${formatInviteCode(code)}.`;
}

export interface InviteRow {
  code: string;
  expires_at: string;
  max_uses: number;
  uses: number;
  revoked: boolean;
}

export function inviteStatus(i: InviteRow, now: Date = new Date()): { usable: boolean; label: string } {
  if (i.revoked) return { usable: false, label: 'Turned off' };
  if (new Date(i.expires_at).getTime() <= now.getTime()) return { usable: false, label: 'Expired' };
  if (i.uses >= i.max_uses) return { usable: false, label: 'Used up' };
  const days = Math.ceil((new Date(i.expires_at).getTime() - now.getTime()) / 86400000);
  return { usable: true, label: `${i.max_uses - i.uses} of ${i.max_uses} left · ${days <= 1 ? 'ends within a day' : `${days} days left`}` };
}

// ───────────────────────── members and roles ─────────────────────────
export type Role = 'owner' | 'admin' | 'member';

export function roleLabel(role: Role): string {
  return role === 'owner' ? 'Owner' : role === 'admin' ? 'Admin' : 'Member';
}

/** Mirrors the server: owners act on anyone else; admins only on members. */
export function canModerate(myRole: Role | null, theirRole: Role, isMe: boolean): boolean {
  if (isMe || !myRole) return false;
  if (myRole === 'owner') return true;
  return myRole === 'admin' && theirRole === 'member';
}

export const MUTE_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 60, label: '1 hour' },
  { minutes: 1440, label: '1 day' },
  { minutes: 10080, label: '1 week' },
];

// ───────────────────────── chat ─────────────────────────
export const MESSAGE_MAX = 1000;

export interface ChatMessage {
  id: string;
  user_id: string;
  display_name: string;
  body: string;
  created_at: string;
  deleted: boolean;
  is_me: boolean;
}

/** Adds newly fetched messages, oldest first, without repeats (a newer copy wins, e.g. after a delete). */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function checkMessage(text: string): string | null {
  const t = text.trim();
  if (!t) return 'Write a message first.';
  if (t.length > MESSAGE_MAX) return `Keep messages under ${MESSAGE_MAX} characters.`;
  return null;
}

export function messageTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return hm;
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${hm}`;
}

// ───────────────────────── reports ─────────────────────────
export type ReportReason = 'bullying' | 'harassment' | 'hate' | 'sexual' | 'self_harm' | 'violence' | 'spam' | 'scam' | 'underage' | 'other';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'bullying', label: 'Bullying' },
  { value: 'harassment', label: 'Harassment or unwanted contact' },
  { value: 'hate', label: 'Hate or discrimination' },
  { value: 'sexual', label: 'Sexual content' },
  { value: 'self_harm', label: 'Self-harm or suicide' },
  { value: 'violence', label: 'Threats or violence' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'spam', label: 'Spam' },
  { value: 'underage', label: 'Someone under 13' },
  { value: 'other', label: 'Something else' },
];

// ───────────────────────── errors ─────────────────────────
const ERRORS: Record<string, string> = {
  not_signed_in: 'Please sign in again.',
  groups_off: 'Groups are paused right now. Please try again later.',
  age_required: 'Add your birth year to use groups.',
  too_young: `Groups are for people ${GROUPS_MIN_AGE} and over.`,
  invalid_year: 'That year doesn’t look right.',
  year_already_set: 'Your birth year is already saved. Contact ALLWARD support to change it.',
  not_allowed: 'Only the group’s owner or admins can do that.',
  not_member: 'You’re not in this group any more.',
  not_found: 'That message was already removed.',
  invalid_request: 'That didn’t work. Please try again.',
  invite_invalid: 'That code isn’t valid. It may have expired, been used up or turned off. Ask for a new one.',
  too_many_attempts: 'Too many codes tried. Wait 10 minutes and try again.',
  banned: 'You were removed from this group and can’t join again.',
  group_full: 'This group is full.',
  too_many_groups: 'You’re in the most groups you can join (30). Leave one to join another.',
  too_many_owned: 'You can run up to 10 groups. Delete one to start another.',
  too_many_invites: 'This group has 10 codes in use. Turn one off first.',
  too_many_goals: 'This group has 10 goals running. Remove one first.',
  chat_off: 'Chat is turned off in this group.',
  muted: 'An admin muted you in this group for a while.',
  empty_message: 'Write a message first.',
  message_too_long: `Keep messages under ${MESSAGE_MAX} characters.`,
  slow_down: 'You’re sending a lot. Wait a minute and try again.',
  blocked_words: 'That message wasn’t sent: it has words that aren’t allowed in ALLWARD groups.',
  contact_details: 'That message wasn’t sent. Links, emails, phone numbers and social handles aren’t allowed in groups with members under 18.',
};

/** The message for a server error. Returns null if it isn't one of the groups codes. */
export function groupErrorMessage(code: string | null | undefined): string | null {
  return code && ERRORS[code] ? ERRORS[code] : null;
}
