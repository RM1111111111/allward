jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { useChallenges, useFinances, useGym, useHabits, usePreferences, useTemplates, useTrackers } from '@/state';
import { applyTemplate, capturePayload } from '@/features/templates/apply';
import { BUILT_IN_TEMPLATES } from '@/features/templates/builtins';
import { formatTrackerValue, goalText } from '@/features/trackers/format';
import { findExercise } from '@/features/gym/logic';
import { DEFAULT_CATEGORIES } from '@/features/finances/types';
import type { Template } from '@/features/templates/types';

const T = (id: string) => BUILT_IN_TEMPLATES.find((t) => t.id === id)!;
const today = '2026-12-14';

beforeEach(() => {
  [useHabits, useGym, useChallenges, useFinances, useTrackers, useTemplates].forEach((s) => s.getState().resetAll());
});

describe('applyTemplate', () => {
  it('creates habits and skips ones that already exist', () => {
    const r1 = applyTemplate(T('tpl-morning'), { today });
    expect(r1.created).toBe(4);
    expect(useHabits.getState().habits.every((h) => h.startDate === today && h.reminderMin === null)).toBe(true);
    const r2 = applyTemplate(T('tpl-morning'), { today });
    expect(r2).toMatchObject({ created: 0, skipped: 4 });
    expect(useHabits.getState().habits).toHaveLength(4);
  });

  it('creates gym routines whose exercises all exist in the library', () => {
    applyTemplate(T('tpl-ppl'), { today });
    const routines = useGym.getState().routines;
    expect(routines.map((r) => r.name)).toEqual(['Push', 'Pull', 'Legs']);
    expect(routines.every((r) => r.exercises.length > 0)).toBe(true);
  });

  it('every built-in workout template only uses exercises that exist', () => {
    const ids = BUILT_IN_TEMPLATES.flatMap((t) => (t.kind === 'gym' ? t.data.routines.flatMap((r) => r.exercises.map((e) => e.exerciseId)) : []));
    expect(ids.length).toBeGreaterThan(10);
    expect(ids.filter((id) => !findExercise([], id))).toEqual([]);
  });

  it('every built-in budget template only uses real categories', () => {
    const ids = BUILT_IN_TEMPLATES.flatMap((t) => (t.kind === 'budgets' ? t.data.shares.map((x) => x.categoryId) : []));
    expect(ids.filter((id) => !DEFAULT_CATEGORIES.some((c) => c.id === id))).toEqual([]);
  });

  it('starts a challenge on the chosen date with fresh rule ids', () => {
    applyTemplate(T('tpl-preset-75'), { today, startDate: '2026-12-15' });
    const [c] = useChallenges.getState().challenges;
    expect(c.startDate).toBe('2026-12-15');
    expect(c.durationDays).toBe(75);
    expect(c.strict).toBe(true);
    expect(new Set(c.rules.map((r) => r.id)).size).toBe(c.rules.length);
  });

  it('splits a budget total exactly and replaces existing category budgets', () => {
    useFinances.getState().saveBudget({ categoryId: 'cat-groceries', amountCents: 999 });
    applyTemplate(T('tpl-budget-student'), { today, totalCents: 100000 });
    const budgets = useFinances.getState().budgets;
    expect(budgets.reduce((n, b) => n + b.amountCents, 0)).toBe(100000);
    expect(budgets.filter((b) => b.categoryId === 'cat-groceries')).toHaveLength(1);
  });

  it('creates trackers and turns the feature on', () => {
    usePreferences.getState().setEnabledFeatures(usePreferences.getState().enabledFeatures.filter((f) => f !== 'customTrackers'));
    const r = applyTemplate(T('tpl-trk-wellbeing'), { today });
    expect(r.created).toBeGreaterThan(0);
    expect(usePreferences.getState().enabledFeatures).toContain('customTrackers');
  });
});

describe('capturePayload', () => {
  it('saves a challenge setup without its check-ins', () => {
    const c = useChallenges.getState().addChallenge({ name: 'Read', color: '#fff', startDate: today, durationDays: 10, rules: ['Read 10 pages'], strict: false });
    useChallenges.getState().toggleRule(c.id, today, c.rules[0].id);
    const p = capturePayload('challenge', [c.id])!;
    expect(p).toEqual({ kind: 'challenge', data: { name: 'Read', description: '', durationDays: 10, strict: false, rules: ['Read 10 pages'], color: '#fff' } });
  });

  it('stores budgets as shares, which re-apply to a new total', () => {
    const { saveBudget } = useFinances.getState();
    saveBudget({ categoryId: 'cat-groceries', amountCents: 30000 });
    saveBudget({ categoryId: 'cat-fun', amountCents: 10000 });
    const p = capturePayload('budgets', useFinances.getState().budgets.map((b) => b.id))!;
    const t = { ...p, id: 'x', name: 'Mine', description: '', builtIn: false } as Template;
    useFinances.getState().resetAll();
    applyTemplate(t, { today, totalCents: 80000 });
    const amounts = Object.fromEntries(useFinances.getState().budgets.map((b) => [b.categoryId, b.amountCents]));
    expect(amounts).toEqual({ 'cat-groceries': 60000, 'cat-fun': 20000 });
  });

  it('returns null when nothing is selected', () => {
    expect(capturePayload('habits', [])).toBeNull();
  });
});

describe('challenge store', () => {
  it('restart keeps the old attempt as ended and starts a fresh copy', () => {
    const c = useChallenges.getState().addChallenge({ name: 'X', color: '#fff', startDate: '2026-12-01', durationDays: 5, rules: ['a'], strict: true });
    useChallenges.getState().toggleRule(c.id, '2026-12-01', c.rules[0].id);
    const fresh = useChallenges.getState().restart(c.id, today)!;
    const all = useChallenges.getState().challenges;
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id === c.id)!.endedAt).toBeTruthy();
    expect(fresh.checks).toEqual({});
    expect(fresh.startDate).toBe(today);
  });

  it('keeps rule ids for unchanged rule text when edited', () => {
    const c = useChallenges.getState().addChallenge({ name: 'X', color: '#fff', startDate: today, durationDays: 5, rules: ['a', 'b'], strict: false });
    useChallenges.getState().updateChallenge(c.id, { name: 'X', color: '#fff', startDate: today, durationDays: 5, rules: ['a', 'c'], strict: false });
    const after = useChallenges.getState().challenges[0];
    expect(after.rules[0].id).toBe(c.rules[0].id);
    expect(after.rules[1].id).not.toBe(c.rules[1].id);
  });
});

describe('tracker store and formatting', () => {
  it('toggleDay ticks and unticks a yes/no tracker; deleting removes entries', () => {
    const t = useTrackers.getState().addTracker({ name: 'Meditate', color: '#fff', type: 'checkbox', aggregate: 'sum', goal: null, archived: false });
    useTrackers.getState().toggleDay(t.id, today);
    expect(useTrackers.getState().entries).toHaveLength(1);
    useTrackers.getState().toggleDay(t.id, today);
    expect(useTrackers.getState().entries).toHaveLength(0);
    useTrackers.getState().toggleDay(t.id, today);
    useTrackers.getState().deleteTracker(t.id);
    expect(useTrackers.getState().entries).toHaveLength(0);
  });

  it('formats values by type', () => {
    expect(formatTrackerValue({ type: 'money' }, 1250, 'AUD')).toContain('12.50');
    expect(formatTrackerValue({ type: 'duration' }, 90, 'AUD')).toBe('1h 30m');
    expect(formatTrackerValue({ type: 'number', unit: 'pages' }, 12, 'AUD')).toBe('12 pages');
    expect(formatTrackerValue({ type: 'rating' }, 3.5, 'AUD')).toBe('3.5/5');
    expect(formatTrackerValue({ type: 'number' }, null, 'AUD')).toBe('–');
    expect(formatTrackerValue({ type: 'number', unit: 'days' }, 1, 'AUD')).toBe('1 day');
    expect(goalText({ id: 'x', createdAt: '', name: 'S', color: '', type: 'duration', aggregate: 'sum', archived: false, goal: { target: 120, period: 'day', direction: 'atMost' } }, 'AUD')).toBe('At most 2h a day');
  });
});
