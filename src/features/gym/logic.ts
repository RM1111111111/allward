import { addDays, weekDays, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import type { Exercise, GymSet, Routine, WeightUnit, Workout, WorkoutExercise } from './types';

const ex = (id: string, name: string, muscle: Exercise['muscle'], kind: Exercise['kind'] = 'weight'): Exercise => ({ id: `ex-${id}`, name, muscle, kind, custom: false });

/** Built-in exercise library (stable ids — never rename the id part). */
export const BUILT_IN_EXERCISES: Exercise[] = [
  ex('bench', 'Bench press', 'chest'), ex('incline-db', 'Incline dumbbell press', 'chest'), ex('db-fly', 'Dumbbell fly', 'chest'),
  ex('pushup', 'Push-up', 'chest', 'bodyweight'), ex('dips', 'Dips', 'chest', 'bodyweight'), ex('cable-fly', 'Cable crossover', 'chest'),
  ex('deadlift', 'Deadlift', 'back'), ex('row', 'Barbell row', 'back'), ex('db-row', 'Dumbbell row', 'back'),
  ex('pullup', 'Pull-up', 'back', 'bodyweight'), ex('chinup', 'Chin-up', 'back', 'bodyweight'), ex('lat-pulldown', 'Lat pulldown', 'back'),
  ex('seated-row', 'Seated cable row', 'back'), ex('ohp', 'Overhead press', 'shoulders'), ex('db-shoulder', 'Dumbbell shoulder press', 'shoulders'),
  ex('lateral', 'Lateral raise', 'shoulders'), ex('face-pull', 'Face pull', 'shoulders'), ex('rear-delt', 'Rear delt fly', 'shoulders'),
  ex('curl', 'Barbell curl', 'arms'), ex('db-curl', 'Dumbbell curl', 'arms'), ex('hammer', 'Hammer curl', 'arms'),
  ex('pushdown', 'Triceps pushdown', 'arms'), ex('skull', 'Skull crusher', 'arms'), ex('cgbp', 'Close-grip bench press', 'arms'),
  ex('squat', 'Back squat', 'legs'), ex('front-squat', 'Front squat', 'legs'), ex('leg-press', 'Leg press', 'legs'),
  ex('rdl', 'Romanian deadlift', 'legs'), ex('lunge', 'Walking lunge', 'legs'), ex('bss', 'Bulgarian split squat', 'legs'),
  ex('single-leg-box-squat', 'Single-leg box squat', 'legs', 'bodyweight'),
  ex('leg-ext', 'Leg extension', 'legs'), ex('leg-curl', 'Leg curl', 'legs'), ex('calf', 'Calf raise', 'legs'),
  ex('hip-thrust', 'Hip thrust', 'glutes'), ex('glute-bridge', 'Glute bridge', 'glutes', 'bodyweight'),
  ex('plank', 'Plank', 'core', 'time'), ex('crunch', 'Crunch', 'core', 'bodyweight'), ex('hlr', 'Hanging leg raise', 'core', 'bodyweight'),
  ex('russian', 'Russian twist', 'core', 'bodyweight'), ex('ab-wheel', 'Ab wheel rollout', 'core', 'bodyweight'),
  ex('clean', 'Power clean', 'fullBody'), ex('kb-swing', 'Kettlebell swing', 'fullBody'), ex('burpee', 'Burpee', 'fullBody', 'bodyweight'),
  ex('run', 'Treadmill run', 'cardio', 'time'), ex('bike', 'Stationary bike', 'cardio', 'time'), ex('row-erg', 'Rowing machine', 'cardio', 'time'),
  ex('jump-rope', 'Jump rope', 'cardio', 'time'),
  // Added December 2026 (exercise library review): demonstrated in 3D only.
  ex('incline-bench', 'Incline bench press', 'chest'), ex('db-bench', 'Dumbbell bench press', 'chest'),
  ex('front-raise', 'Front raise', 'shoulders'), ex('preacher', 'Preacher curl', 'arms'),
  ex('oh-tri-ext', 'Overhead triceps extension', 'arms'), ex('goblet', 'Goblet squat', 'legs'),
  ex('cable-crunch', 'Cable crunch', 'core'),
];

export function allExercises(custom: Exercise[]): Exercise[] {
  return [...custom, ...BUILT_IN_EXERCISES];
}

export function findExercise(custom: Exercise[], id: string): Exercise | undefined {
  return custom.find((e) => e.id === id) ?? BUILT_IN_EXERCISES.find((e) => e.id === id);
}

export function searchExercises(list: Exercise[], q: string, muscle: Exercise['muscle'] | null): Exercise[] {
  const s = q.trim().toLowerCase();
  return list.filter((e) => (!muscle || e.muscle === muscle) && (!s || e.name.toLowerCase().includes(s)));
}

const LB_PER_KG = 2.20462;

export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? Math.round(kg * 100) / 100 : Math.round(kg * LB_PER_KG * 10) / 10;
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value / LB_PER_KG;
}

/** Epley estimate of a one-rep max. */
export function estimate1RM(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export function setVolume(s: GymSet): number {
  return s.done && s.weight && s.reps ? s.weight * s.reps : 0;
}

export function workoutVolume(w: Workout): number {
  return sum(w.exercises.flatMap((e) => e.sets.map(setVolume)));
}

export function doneSets(w: Workout): number {
  return w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
}

export function workoutMinutes(w: Workout, nowMs = Date.now()): number {
  const end = w.endedAt ? new Date(w.endedAt).getTime() : nowMs;
  return Math.max(0, Math.round((end - new Date(w.startedAt).getTime()) / 60_000));
}

export function finishedWorkouts(list: Workout[]): Workout[] {
  return list.filter((w) => w.endedAt !== null);
}

export function workoutsBetween(list: Workout[], from: DateKey, to: DateKey): Workout[] {
  return finishedWorkouts(list).filter((w) => w.date >= from && w.date <= to);
}

export function weekWorkoutDays(list: Workout[], date: DateKey) {
  return weekDays(date).map((d) => ({ date: d, count: finishedWorkouts(list).filter((w) => w.date === d).length }));
}

export interface ExerciseRecord {
  bestWeight: number | null;
  bestE1RM: number | null;
  bestReps: number | null;
  totalSets: number;
  /** Best estimated 1RM per workout, oldest first. */
  history: { date: DateKey; e1rm: number; topWeight: number; topReps: number }[];
}

export function exerciseRecord(list: Workout[], exerciseId: string): ExerciseRecord {
  const history: ExerciseRecord['history'] = [];
  let bestWeight: number | null = null;
  let bestE1RM: number | null = null;
  let bestReps: number | null = null;
  let totalSets = 0;
  for (const w of [...finishedWorkouts(list)].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets).filter((s) => s.done);
    if (!sets.length) continue;
    totalSets += sets.length;
    let top: { e1rm: number; topWeight: number; topReps: number } | null = null;
    for (const s of sets) {
      if (s.reps) bestReps = Math.max(bestReps ?? 0, s.reps);
      if (s.weight && s.reps) {
        bestWeight = Math.max(bestWeight ?? 0, s.weight);
        const e = estimate1RM(s.weight, s.reps);
        bestE1RM = Math.max(bestE1RM ?? 0, e);
        if (!top || e > top.e1rm) top = { e1rm: e, topWeight: s.weight, topReps: s.reps };
      }
    }
    if (top) history.push({ date: w.date, ...top });
  }
  return { bestWeight, bestE1RM, bestReps, totalSets, history };
}

/** Sets from the last finished workout that included this exercise (for "previous" hints and pre-filling). */
export function lastPerformance(list: Workout[], exerciseId: string, excludeWorkoutId?: string): GymSet[] | null {
  const prior = finishedWorkouts(list)
    .filter((w) => w.id !== excludeWorkoutId && w.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done)))
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
  if (!prior) return null;
  return prior.exercises.find((e) => e.exerciseId === exerciseId)!.sets.filter((s) => s.done);
}

/** Records broken in `w` compared with every earlier finished workout. */
export function newRecordsIn(list: Workout[], w: Workout): string[] {
  const earlier = finishedWorkouts(list).filter((x) => x.id !== w.id && x.startedAt < w.startedAt);
  const out: string[] = [];
  for (const e of w.exercises) {
    const before = exerciseRecord(earlier, e.exerciseId);
    const now = exerciseRecord([{ ...w, endedAt: w.endedAt ?? w.startedAt }], e.exerciseId);
    if (before.totalSets === 0 || now.bestE1RM === null) continue;
    if (before.bestE1RM !== null && now.bestE1RM > before.bestE1RM + 0.01) out.push(e.exerciseId);
  }
  return out;
}

/** Routine → workout exercises. For timed exercises the routine's "reps" number is seconds. */
export function exercisesFromRoutine(r: Routine, previous: (id: string) => GymSet[] | null, isTimed: (id: string) => boolean = () => false): WorkoutExercise[] {
  return r.exercises.map((re) => {
    const prev = previous(re.exerciseId);
    const timed = isTimed(re.exerciseId);
    return {
      exerciseId: re.exerciseId,
      sets: Array.from({ length: re.sets }, (_, i) => (timed
        ? { weight: null, reps: null, seconds: re.reps, done: false }
        : { weight: prev?.[i]?.weight ?? prev?.[prev.length - 1]?.weight ?? null, reps: re.reps, done: false })),
    };
  });
}

export function gymStreakWeeks(list: Workout[], today: DateKey): number {
  // Consecutive weeks (Mon–Sun) with at least one workout, counting back from this week (an empty current week doesn't break it).
  const done = finishedWorkouts(list);
  const hasWeek = (start: DateKey) => done.some((w) => w.date >= start && w.date <= addDays(start, 6));
  let start = weekDays(today)[0];
  if (!hasWeek(start)) start = addDays(start, -7);
  let n = 0;
  while (hasWeek(start)) { n++; start = addDays(start, -7); }
  return n;
}
