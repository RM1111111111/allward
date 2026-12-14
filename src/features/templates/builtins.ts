import { CHALLENGE_PRESETS } from '@/features/challenges/types';
import type { Template } from './types';

const daily = { type: 'daily' as const };
const weekdays = { type: 'weekdays' as const, days: [1, 2, 3, 4, 5] };

export const BUILT_IN_TEMPLATES: Template[] = [
  { id: 'tpl-morning', builtIn: true, kind: 'habits', name: 'Morning routine', description: 'Start the day with water, movement and a plan.',
    data: { habits: [
      { name: 'Drink a glass of water', routine: 'morning', frequency: daily, color: '#38BDF8' },
      { name: 'Stretch for 5 minutes', routine: 'morning', frequency: daily, color: '#39F58B' },
      { name: 'Plan the day', routine: 'morning', frequency: daily, color: '#FFB547' },
      { name: 'Make your bed', routine: 'morning', frequency: daily, color: '#A78BFA' },
    ] } },
  { id: 'tpl-evening', builtIn: true, kind: 'habits', name: 'Evening wind-down', description: 'Switch off and sleep better.',
    data: { habits: [
      { name: 'No screens 30 min before bed', routine: 'evening', frequency: daily, color: '#818CF8' },
      { name: 'Read before sleep', routine: 'evening', frequency: daily, color: '#F472B6' },
      { name: 'Prepare tomorrow’s things', routine: 'evening', frequency: weekdays, color: '#FACC15' },
    ] } },
  { id: 'tpl-student', builtIn: true, kind: 'habits', name: 'Student essentials', description: 'Small daily habits that add up over a semester.',
    data: { habits: [
      { name: 'Review today’s notes', routine: 'afternoon', frequency: weekdays, color: '#A78BFA' },
      { name: 'Check assignment due dates', routine: 'morning', frequency: weekdays, color: '#FFB547' },
      { name: 'Exercise', routine: 'anytime', frequency: { type: 'timesPerWeek', count: 3 }, color: '#39F58B' },
    ] } },
  { id: 'tpl-ppl', builtIn: true, kind: 'gym', name: 'Push / Pull / Legs', description: 'Three classic routines for a 3–6 day split.',
    data: { routines: [
      { name: 'Push', exercises: [{ exerciseId: 'ex-bench', sets: 4, reps: 8 }, { exerciseId: 'ex-ohp', sets: 3, reps: 8 }, { exerciseId: 'ex-incline-db', sets: 3, reps: 10 }, { exerciseId: 'ex-lateral', sets: 3, reps: 12 }, { exerciseId: 'ex-pushdown', sets: 3, reps: 12 }] },
      { name: 'Pull', exercises: [{ exerciseId: 'ex-deadlift', sets: 3, reps: 5 }, { exerciseId: 'ex-pullup', sets: 3, reps: 8 }, { exerciseId: 'ex-row', sets: 3, reps: 8 }, { exerciseId: 'ex-face-pull', sets: 3, reps: 15 }, { exerciseId: 'ex-curl', sets: 3, reps: 10 }] },
      { name: 'Legs', exercises: [{ exerciseId: 'ex-squat', sets: 4, reps: 6 }, { exerciseId: 'ex-rdl', sets: 3, reps: 8 }, { exerciseId: 'ex-leg-press', sets: 3, reps: 10 }, { exerciseId: 'ex-leg-curl', sets: 3, reps: 12 }, { exerciseId: 'ex-calf', sets: 4, reps: 12 }] },
    ] } },
  { id: 'tpl-fullbody', builtIn: true, kind: 'gym', name: 'Full body beginner', description: 'One balanced routine, 2–3 times a week.',
    data: { routines: [
      { name: 'Full body', exercises: [{ exerciseId: 'ex-squat', sets: 3, reps: 8 }, { exerciseId: 'ex-bench', sets: 3, reps: 8 }, { exerciseId: 'ex-lat-pulldown', sets: 3, reps: 10 }, { exerciseId: 'ex-rdl', sets: 3, reps: 10 }, { exerciseId: 'ex-plank', sets: 3, reps: 45 }] },
    ] } },
  { id: 'tpl-bodyweight', builtIn: true, kind: 'gym', name: 'No-equipment workout', description: 'Train anywhere with just your bodyweight.',
    data: { routines: [
      { name: 'Bodyweight circuit', exercises: [{ exerciseId: 'ex-pushup', sets: 3, reps: 12 }, { exerciseId: 'ex-lunge', sets: 3, reps: 10 }, { exerciseId: 'ex-glute-bridge', sets: 3, reps: 15 }, { exerciseId: 'ex-burpee', sets: 3, reps: 8 }, { exerciseId: 'ex-plank', sets: 3, reps: 40 }] },
    ] } },
  ...CHALLENGE_PRESETS.map((p): Template => ({ id: `tpl-${p.id}`, builtIn: true, kind: 'challenge', name: p.name, description: p.description, data: { name: p.name, description: p.description, durationDays: p.durationDays, strict: p.strict, rules: p.rules, color: p.color } })),
  { id: 'tpl-budget-student', builtIn: true, kind: 'budgets', name: 'Student budget split', description: 'A starting split of your monthly spending money. Adjust it to suit you.',
    data: { shares: [{ categoryId: 'cat-groceries', share: 0.3 }, { categoryId: 'cat-transport', share: 0.15 }, { categoryId: 'cat-eating-out', share: 0.15 }, { categoryId: 'cat-fun', share: 0.15 }, { categoryId: 'cat-shopping', share: 0.1 }, { categoryId: 'cat-subscriptions', share: 0.05 }, { categoryId: 'cat-other', share: 0.1 }] } },
  { id: 'tpl-budget-essentials', builtIn: true, kind: 'budgets', name: 'Essentials first', description: 'Bills and groceries first, a smaller slice for everything else.',
    data: { shares: [{ categoryId: 'cat-bills', share: 0.5 }, { categoryId: 'cat-groceries', share: 0.2 }, { categoryId: 'cat-transport', share: 0.1 }, { categoryId: 'cat-fun', share: 0.1 }, { categoryId: 'cat-other', share: 0.1 }] } },
  { id: 'tpl-trk-wellbeing', builtIn: true, kind: 'trackers', name: 'Wellbeing check', description: 'Track mood, water and screen time each day.',
    data: { trackers: [
      { name: 'Mood', type: 'rating', aggregate: 'average', goal: null, color: '#F472B6' },
      { name: 'Water', type: 'number', unit: 'glasses', aggregate: 'sum', goal: { target: 8, period: 'day', direction: 'atLeast' }, color: '#38BDF8' },
      { name: 'Screen time', type: 'duration', aggregate: 'sum', goal: { target: 180, period: 'day', direction: 'atMost' }, color: '#818CF8' },
    ] } },
  { id: 'tpl-trk-reading', builtIn: true, kind: 'trackers', name: 'Reading log', description: 'Pages read with a weekly target.',
    data: { trackers: [{ name: 'Pages read', type: 'number', unit: 'pages', aggregate: 'sum', goal: { target: 100, period: 'week', direction: 'atLeast' }, color: '#FFB547' }] } },
  { id: 'tpl-trk-hustle', builtIn: true, kind: 'trackers', name: 'Side-hustle habits', description: 'Outreach and content you put out each week.',
    data: { trackers: [
      { name: 'Outreach messages', type: 'number', unit: 'messages', aggregate: 'sum', goal: { target: 20, period: 'week', direction: 'atLeast' }, color: '#2DD4BF' },
      { name: 'Posted content', type: 'checkbox', aggregate: 'sum', goal: { target: 3, period: 'week', direction: 'atLeast' }, color: '#FB923C' },
    ] } },
];
