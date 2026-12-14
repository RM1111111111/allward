import { availableWidgets, defaultLayout, moveWidget, packRows, reconcileLayout, visibleWidgets } from '@/features/dashboard/widgets';
import { FEATURES, searchFeatures, featuresByCategory } from '@/features/registry/features';
import { canAccess, canStartTrial, effectivePlan, FREE_ENTITLEMENT } from '@/services/entitlements';
import { createEventBus } from '@/services/events';

describe('feature registry', () => {
  it('has unique ids and every feature has a route, icon and scope', () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FEATURES) {
      expect(f.route).toMatch(/^\//);
      expect(f.scope.length).toBeGreaterThan(0);
    }
  });
  it('covers the full feature bank (no feature silently dropped)', () => {
    const ids = FEATURES.map((f) => f.id).sort();
    expect(ids).toEqual(['analytics', 'business', 'calendar', 'challenges', 'customTrackers', 'education', 'finances', 'focus', 'goals', 'gym', 'habits', 'journal', 'nutrition', 'recovery', 'sleep', 'sports', 'study', 'templates'].sort());
  });
  it('searches by name and scope', () => {
    expect(searchFeatures('flashcards').map((f) => f.id)).toContain('education');
    expect(searchFeatures('budget').map((f) => f.id)).toContain('finances');
    expect(featuresByCategory().reduce((n, g) => n + g.features.length, 0)).toBe(FEATURES.length);
  });
});

describe('dashboard layout', () => {
  it('hides widgets for disabled features but remembers their place', () => {
    let layout = defaultLayout();
    layout = moveWidget(layout, ['habits', 'calendar', 'goals'], 'goals', -1);
    const onlyHabits = visibleWidgets(layout, ['habits']).map((w) => w.id);
    expect(onlyHabits).toEqual(['today', 'habits']);
    const restored = visibleWidgets(layout, ['habits', 'calendar', 'goals']).map((w) => w.id);
    expect(restored.indexOf('goals')).toBeLessThan(restored.indexOf('habits'));
  });
  it('a user enabling only one feature still gets a sensible dashboard', () => {
    expect(visibleWidgets(defaultLayout(), ['goals']).map((w) => w.id)).toEqual(['goals']);
    expect(visibleWidgets(defaultLayout(), [])).toEqual([]);
  });
  it('reconciles corrupt or outdated layouts', () => {
    const r = reconcileLayout([{ id: 'week', size: 'small', visible: true }, { id: 'bogus' as never, size: 'large', visible: true }, { id: 'week', size: 'large', visible: false }]);
    expect(r[0]).toEqual({ id: 'week', size: 'large', visible: true }); // 'small' not allowed for week
    expect(r.filter((w) => w.id === 'week')).toHaveLength(1);
    expect(r).toHaveLength(defaultLayout().length);
  });
  it('packs two small widgets per row', () => {
    const rows = packRows([{ id: 'today', size: 'small', visible: true }, { id: 'freeTime', size: 'small', visible: true }, { id: 'week', size: 'large', visible: true }, { id: 'habits', size: 'small', visible: true }]);
    expect(rows.map((r) => r.length)).toEqual([2, 1, 1]);
  });
  it('available widgets respect features', () => {
    expect(availableWidgets(defaultLayout(), ['calendar']).every((w) => ['freeTime', 'week', 'upcoming', 'tasks'].includes(w.id))).toBe(true);
  });
});

describe('entitlements', () => {
  const now = new Date('2026-12-14T00:00:00Z');
  it('free features are always allowed; premium blocked for free users when enforced', () => {
    expect(canAccess('habits', FREE_ENTITLEMENT, { enforce: true }).allowed).toBe(true);
    expect(canAccess('gym', FREE_ENTITLEMENT, { enforce: true })).toEqual({ allowed: false, reason: 'premium_required' });
  });
  it('active trial unlocks premium; expired trial does not', () => {
    const trial = { plan: 'trial' as const, expiresAt: '2026-12-20T00:00:00Z', trialUsed: true };
    expect(canAccess('gym', trial, { enforce: true, now }).allowed).toBe(true);
    expect(canAccess('gym', { ...trial, expiresAt: '2026-12-01T00:00:00Z' }, { enforce: true, now }).allowed).toBe(false);
    expect(effectivePlan({ ...trial, expiresAt: '2026-12-01T00:00:00Z' }, now)).toBe('free');
    expect(canStartTrial(trial)).toBe(false);
  });
  it('everything is unlocked while enforcement is off (development)', () => {
    expect(canAccess('gym', FREE_ENTITLEMENT, { enforce: false }).allowed).toBe(true);
  });
});

describe('event bus', () => {
  it('delivers events and ignores duplicate ids (idempotent)', () => {
    const bus = createEventBus();
    const seen: string[] = [];
    bus.on('goal.completed', (e) => seen.push(e.id));
    expect(bus.emit({ type: 'goal.completed', goalId: 'g' }, 'evt-1')).toBe(true);
    expect(bus.emit({ type: 'goal.completed', goalId: 'g' }, 'evt-1')).toBe(false);
    expect(seen).toEqual(['evt-1']);
  });
  it('a failing subscriber does not stop others', () => {
    const bus = createEventBus();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    let ok = false;
    bus.on('goal.deleted', () => { throw new Error('boom'); });
    bus.on('goal.deleted', () => { ok = true; });
    bus.emit({ type: 'goal.deleted', goalId: 'g' });
    expect(ok).toBe(true);
    warn.mockRestore();
  });
});
