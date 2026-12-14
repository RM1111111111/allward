/**
 * Applying a template creates ordinary records in the target feature (habits,
 * gym routines, a challenge, budgets or trackers). Nothing stays linked to the
 * template afterwards, so editing or deleting the template never touches the user's data.
 * Items whose name already exists are skipped, so applying twice doesn't duplicate.
 */
import { useChallenges, useFinances, useGym, useHabits, usePreferences, useTrackers } from '@/state';
import type { DateKey } from '@/utilities/dates';
import type { FeatureId } from '@/features/registry/features';
import { splitBudget } from './logic';
import { TEMPLATE_KINDS, type Template, type TemplateKind, type TemplatePayload } from './types';

export interface ApplyOptions {
  today: DateKey;
  /** Challenge start date (defaults to today). */
  startDate?: DateKey;
  /** Monthly total for budget templates, in cents. */
  totalCents?: number;
}

export interface ApplyResult { created: number; skipped: number; feature: FeatureId; route: string }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function featureFor(kind: TemplateKind): FeatureId {
  return TEMPLATE_KINDS.find((k) => k.value === kind)!.feature;
}

const ROUTES: Record<TemplateKind, string> = { habits: '/habits', gym: '/gym', challenge: '/challenges', budgets: '/finances/budget', trackers: '/trackers' };

export function applyTemplate(t: Template, opts: ApplyOptions): ApplyResult {
  let created = 0;
  let skipped = 0;
  switch (t.kind) {
    case 'habits': {
      const { habits, addHabit } = useHabits.getState();
      for (const h of t.data.habits) {
        if (habits.some((x) => !x.archived && same(x.name, h.name))) { skipped++; continue; }
        addHabit({ name: h.name, color: h.color, frequency: h.frequency, routine: h.routine, reminderMin: null, startDate: opts.today });
        created++;
      }
      break;
    }
    case 'gym': {
      const { routines, addRoutine } = useGym.getState();
      for (const r of t.data.routines) {
        if (routines.some((x) => same(x.name, r.name))) { skipped++; continue; }
        addRoutine({ name: r.name, exercises: r.exercises.map((e) => ({ ...e })) });
        created++;
      }
      break;
    }
    case 'challenge': {
      useChallenges.getState().addChallenge({ ...t.data, startDate: opts.startDate ?? opts.today, presetId: t.id });
      created = 1;
      break;
    }
    case 'budgets': {
      const total = opts.totalCents ?? 0;
      const { budgets, saveBudget } = useFinances.getState();
      for (const p of splitBudget(total, t.data.shares)) {
        if (p.amountCents <= 0) continue;
        const existing = budgets.find((b) => b.categoryId === p.categoryId);
        saveBudget({ categoryId: p.categoryId, amountCents: p.amountCents }, existing?.id);
        created++;
      }
      break;
    }
    case 'trackers': {
      const { trackers, addTracker } = useTrackers.getState();
      for (const x of t.data.trackers) {
        if (trackers.some((y) => !y.archived && same(y.name, x.name))) { skipped++; continue; }
        addTracker({ ...x, archived: false });
        created++;
      }
      break;
    }
  }
  const feature = featureFor(t.kind);
  const prefs = usePreferences.getState();
  if (created && !prefs.enabledFeatures.includes(feature)) prefs.toggleFeature(feature);
  return { created, skipped, feature, route: ROUTES[t.kind] };
}

/** Things the user can save as their own template, per kind, read from their current data. */
export interface CaptureSource { id: string; label: string; detail?: string }

export function captureSources(kind: TemplateKind): CaptureSource[] {
  switch (kind) {
    case 'habits': return useHabits.getState().habits.filter((h) => !h.archived).map((h) => ({ id: h.id, label: h.name, detail: h.routine }));
    case 'gym': return useGym.getState().routines.map((r) => ({ id: r.id, label: r.name, detail: `${r.exercises.length} exercises` }));
    case 'challenge': return useChallenges.getState().challenges.map((c) => ({ id: c.id, label: c.name, detail: `${c.durationDays} days` }));
    case 'budgets': return useFinances.getState().budgets.filter((b) => b.categoryId).map((b) => ({ id: b.id, label: b.categoryId! }));
    case 'trackers': return useTrackers.getState().trackers.filter((x) => !x.archived).map((x) => ({ id: x.id, label: x.name, detail: x.type }));
  }
}

/** Build a template payload from the selected records. Budgets become shares of their total. */
export function capturePayload(kind: TemplateKind, ids: string[]): TemplatePayload | null {
  if (!ids.length) return null;
  const pick = <T extends { id: string }>(xs: T[]) => xs.filter((x) => ids.includes(x.id));
  switch (kind) {
    case 'habits': return { kind, data: { habits: pick(useHabits.getState().habits).map((h) => ({ name: h.name, routine: h.routine, frequency: h.frequency, color: h.color })) } };
    case 'gym': return { kind, data: { routines: pick(useGym.getState().routines).map((r) => ({ name: r.name, exercises: r.exercises.map((e) => ({ ...e })) })) } };
    case 'challenge': {
      const c = pick(useChallenges.getState().challenges)[0];
      return { kind, data: { name: c.name, description: c.description ?? '', durationDays: c.durationDays, strict: c.strict, rules: c.rules.map((r) => r.text), color: c.color } };
    }
    case 'budgets': {
      const bs = pick(useFinances.getState().budgets).filter((b) => b.categoryId && b.amountCents > 0);
      const total = bs.reduce((n, b) => n + b.amountCents, 0) || 1;
      return { kind, data: { shares: bs.map((b) => ({ categoryId: b.categoryId!, share: Math.round((b.amountCents / total) * 1000) / 1000 })) } };
    }
    case 'trackers': return { kind, data: { trackers: pick(useTrackers.getState().trackers).map((x) => ({ name: x.name, type: x.type, unit: x.unit, aggregate: x.aggregate, goal: x.goal, color: x.color })) } };
  }
}
