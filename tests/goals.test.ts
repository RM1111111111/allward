import { deadlineLabel, goalProgress, validateGoalInput } from '@/features/goals/logic';
import type { Goal } from '@/features/goals/types';

const goal = (over: Partial<Goal>): Goal => ({
  id: 'g', title: 'G', color: '#fff', horizon: 'short', measure: { type: 'milestones' }, milestones: [], entries: [],
  startDate: '2026-12-01', deadline: null, completedAt: null, archived: false, createdAt: '', ...over,
});

describe('goal progress (derived from records)', () => {
  it('milestones', () => {
    const g = goal({ milestones: [{ id: '1', title: 'a', done: true }, { id: '2', title: 'b', done: false }] });
    expect(goalProgress(g).ratio).toBe(0.5);
  });
  it('numeric goals sum entries and recalculate when one is removed', () => {
    const g = goal({ measure: { type: 'numeric', unit: 'km', start: 0, target: 100 }, entries: [{ id: 'a', date: '2026-12-01', amount: 30 }, { id: 'b', date: '2026-12-02', amount: 20 }] });
    expect(goalProgress(g).current).toBe(50);
    expect(goalProgress({ ...g, entries: g.entries.slice(1) }).current).toBe(20);
  });
  it('numeric goals can decrease (e.g. 10 → 5 minute mile pace)', () => {
    const g = goal({ measure: { type: 'numeric', unit: 'min', start: 10, target: 5 }, entries: [{ id: 'a', date: '2026-12-01', amount: -2.5 }] });
    expect(goalProgress(g).ratio).toBeCloseTo(0.5);
  });
  it('habit-linked goals count completions since the goal start, ignoring rest days', () => {
    const g = goal({ measure: { type: 'habit', habitId: 'h', targetCount: 10 } });
    const days = { '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'rest', '2026-12-03': 'done' } as const;
    expect(goalProgress(g, days).current).toBe(2);
  });
  it('labels deadlines', () => {
    expect(deadlineLabel(goal({ deadline: '2026-12-20' }), '2026-12-14')).toBe('6 days left');
    expect(deadlineLabel(goal({ deadline: '2026-12-13' }), '2026-12-14')).toBe('1 day overdue');
  });
  it('validates', () => {
    expect(validateGoalInput({ title: 'x', measure: { type: 'numeric', unit: '', start: 5, target: 5 }, deadline: null, startDate: '2026-12-01' })).toMatch(/different/);
    expect(validateGoalInput({ title: 'x', measure: { type: 'milestones' }, deadline: '2026-11-01', startDate: '2026-12-01' })).toMatch(/deadline/);
  });
});
