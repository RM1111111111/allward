import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { Exercise, GymSet, Routine, WeightUnit, Workout, WorkoutExercise } from '@/features/gym/types';
import type { DateKey } from '@/utilities/dates';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface GymState {
  customExercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  unit: WeightUnit;
  restSeconds: number;
  /** Rest timer end time (ISO), or null. */
  restEndsAt: string | null;

  addExercise: (e: Omit<Exercise, 'id' | 'custom'>) => Exercise;
  updateExercise: (id: string, patch: Partial<Omit<Exercise, 'id' | 'custom'>>) => void;
  /** Past workouts keep their sets; the exercise shows as "Deleted exercise". */
  deleteExercise: (id: string) => void;

  addRoutine: (r: New<Routine>) => Routine;
  updateRoutine: (id: string, patch: Partial<New<Routine>>) => void;
  deleteRoutine: (id: string) => void;

  startWorkout: (input: { name: string; date: DateKey; exercises: WorkoutExercise[]; routineId?: string | null }) => string;
  updateWorkout: (id: string, patch: Partial<Pick<Workout, 'name' | 'notes' | 'date'>>) => void;
  addWorkoutExercise: (id: string, exerciseId: string, prefill?: GymSet[] | null) => void;
  removeWorkoutExercise: (id: string, index: number) => void;
  moveWorkoutExercise: (id: string, index: number, dir: -1 | 1) => void;
  addSet: (id: string, exIndex: number) => void;
  updateSet: (id: string, exIndex: number, setIndex: number, patch: Partial<GymSet>) => void;
  removeSet: (id: string, exIndex: number, setIndex: number) => void;
  /** Drops unfinished sets and empty exercises. Returns false (and discards) if nothing was completed. */
  finishWorkout: (id: string) => boolean;
  deleteWorkout: (id: string) => void;

  setUnit: (u: WeightUnit) => void;
  setRestSeconds: (s: number) => void;
  startRest: (seconds?: number) => void;
  clearRest: () => void;
  resetAll: () => void;
}

const initial = { customExercises: [] as Exercise[], routines: [] as Routine[], workouts: [] as Workout[], unit: 'kg' as WeightUnit, restSeconds: 90, restEndsAt: null as string | null };

export const useGym = create<GymState>()(
  persist(
    (set, get) => {
      const editExercises = (id: string, fn: (ex: WorkoutExercise[]) => WorkoutExercise[]) =>
        set((s) => ({ workouts: s.workouts.map((w) => (w.id === id ? { ...w, exercises: fn(w.exercises) } : w)) }));
      return {
        ...initial,
        addExercise: (e) => {
          const ex = { ...entity({ ...e, name: e.name.trim(), custom: true }) };
          const { createdAt: _c, ...clean } = ex;
          set((s) => ({ customExercises: [...s.customExercises, clean] }));
          return clean;
        },
        updateExercise: (id, patch) => set((s) => ({ customExercises: patchById(s.customExercises, id, patch) })),
        deleteExercise: (id) => set((s) => ({
          customExercises: removeById(s.customExercises, id),
          routines: s.routines.map((r) => ({ ...r, exercises: r.exercises.filter((x) => x.exerciseId !== id) })),
        })),

        addRoutine: (r) => { const x = entity({ ...r, name: r.name.trim() }); set((s) => ({ routines: [...s.routines, x] })); return x; },
        updateRoutine: (id, patch) => set((s) => ({ routines: patchById(s.routines, id, patch) })),
        deleteRoutine: (id) => set((s) => ({ routines: removeById(s.routines, id) })),

        startWorkout: ({ name, date, exercises, routineId }) => {
          const w = entity({ name: name.trim() || 'Workout', date, startedAt: new Date().toISOString(), endedAt: null, exercises, routineId: routineId ?? null });
          set((s) => ({ workouts: [...s.workouts, w] }));
          return w.id;
        },
        updateWorkout: (id, patch) => set((s) => ({ workouts: patchById(s.workouts, id, patch) })),
        addWorkoutExercise: (id, exerciseId, prefill) =>
          editExercises(id, (ex) => [...ex, {
            exerciseId,
            sets: prefill?.length ? prefill.map((p) => ({ weight: p.weight, reps: p.reps, seconds: p.seconds ?? null, done: false })) : [{ weight: null, reps: null, seconds: null, done: false }],
          }]),
        removeWorkoutExercise: (id, index) => editExercises(id, (ex) => ex.filter((_, i) => i !== index)),
        moveWorkoutExercise: (id, index, dir) => editExercises(id, (ex) => {
          const j = index + dir;
          if (j < 0 || j >= ex.length) return ex;
          const copy = [...ex];
          [copy[index], copy[j]] = [copy[j], copy[index]];
          return copy;
        }),
        addSet: (id, exIndex) => editExercises(id, (ex) => ex.map((e, i) => {
          if (i !== exIndex) return e;
          const last = e.sets[e.sets.length - 1];
          return { ...e, sets: [...e.sets, { weight: last?.weight ?? null, reps: last?.reps ?? null, seconds: last?.seconds ?? null, done: false }] };
        })),
        updateSet: (id, exIndex, setIndex, patch) => editExercises(id, (ex) => ex.map((e, i) => (i !== exIndex ? e : { ...e, sets: e.sets.map((st, j) => (j === setIndex ? { ...st, ...patch } : st)) }))),
        removeSet: (id, exIndex, setIndex) => editExercises(id, (ex) => ex.map((e, i) => (i !== exIndex ? e : { ...e, sets: e.sets.filter((_, j) => j !== setIndex) }))),
        finishWorkout: (id) => {
          const w = get().workouts.find((x) => x.id === id);
          if (!w) return false;
          const exercises = w.exercises.map((e) => ({ ...e, sets: e.sets.filter((st) => st.done) })).filter((e) => e.sets.length);
          if (!exercises.length) { set((s) => ({ workouts: removeById(s.workouts, id), restEndsAt: null })); return false; }
          set((s) => ({ workouts: patchById(s.workouts, id, { exercises, endedAt: new Date().toISOString() }), restEndsAt: null }));
          return true;
        },
        deleteWorkout: (id) => set((s) => ({ workouts: removeById(s.workouts, id) })),

        setUnit: (unit) => set({ unit }),
        setRestSeconds: (restSeconds) => set({ restSeconds }),
        startRest: (seconds) => set((s) => ({ restEndsAt: new Date(Date.now() + (seconds ?? s.restSeconds) * 1000).toISOString() })),
        clearRest: () => set({ restEndsAt: null }),
        resetAll: () => set(initial),
      };
    },
    { name: 'allward.gym', storage, version: 1 },
  ),
);
