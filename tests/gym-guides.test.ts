import { BUILT_IN_EXERCISES } from '@/features/gym/logic';
import { EXERCISE_GUIDES, exerciseMuscles, MUSCLE_NAMES } from '@/features/gym/guides';
import { drawnMuscles, FIGURE_HEIGHT, thumbnailFrame, toPath } from '@/features/gym/bodyShapes';
import { MUSCLE_GROUPS } from '@/features/gym/types';

describe('exercise guides', () => {
  it('every built-in exercise has a complete guide', () => {
    const missing = BUILT_IN_EXERCISES.filter((e) => {
      const g = EXERCISE_GUIDES[e.id];
      return !g || g.steps.length < 3 || !g.primary.length || !g.equipment || !g.mistakes.length;
    }).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  it('has no guides for exercises that do not exist, and only known muscles', () => {
    const ids = new Set(BUILT_IN_EXERCISES.map((e) => e.id));
    expect(Object.keys(EXERCISE_GUIDES).filter((id) => !ids.has(id))).toEqual([]);
    const muscles = Object.values(EXERCISE_GUIDES).flatMap((g) => [...g.primary, ...g.secondary]);
    expect(muscles.filter((m) => !(m in MUSCLE_NAMES))).toEqual([]);
  });

  it('never lists a muscle as both main and secondary', () => {
    const bad = Object.entries(EXERCISE_GUIDES).filter(([, g]) => g.primary.some((m) => g.secondary.includes(m))).map(([id]) => id);
    expect(bad).toEqual([]);
  });
});

import { comparison, defaultPair, sortPhotos, storageUsed, type ProgressPhoto } from '@/features/gym/photos';

const ph = (id: string, date: string, pose: ProgressPhoto['pose'], weightKg: number | null = null): ProgressPhoto =>
  ({ id, createdAt: `${date}T10:00:00Z`, date, pose, file: id, width: 3, height: 4, bytes: 100, weightKg });

describe('progress photos', () => {
  it('sorts newest first', () => {
    expect(sortPhotos([ph('a', '2026-01-01', 'front'), ph('b', '2026-03-01', 'front')]).map((p) => p.id)).toEqual(['b', 'a']);
  });
  it('compares oldest vs newest of the latest pose', () => {
    const pair = defaultPair([ph('f1', '2026-01-01', 'front'), ph('s1', '2026-01-02', 'side'), ph('f2', '2026-02-01', 'front'), ph('f3', '2026-03-01', 'front')]);
    expect(pair!.map((p) => p.id)).toEqual(['f1', 'f3']);
    expect(defaultPair([ph('a', '2026-01-01', 'front')])).toBeNull();
  });
  it('works out days apart and weight change', () => {
    expect(comparison(ph('a', '2026-01-01', 'front', 80), ph('b', '2026-01-29', 'front', 77.5))).toEqual({ days: 28, weightChange: -2.5 });
    expect(comparison(ph('a', '2026-01-01', 'front'), ph('b', '2026-01-02', 'front', 70)).weightChange).toBeNull();
  });
  it('adds up storage used', () => {
    expect(storageUsed([ph('a', '2026-01-01', 'front'), ph('b', '2026-01-01', 'back')])).toBe(200);
  });
});

describe('muscle map shapes', () => {
  it('draws every muscle a guide can name (except the heart)', () => {
    const drawn = drawnMuscles();
    const missing = Object.keys(MUSCLE_NAMES).filter((m) => m !== 'heart' && !drawn.has(m as keyof typeof MUSCLE_NAMES));
    expect(missing).toEqual([]);
  });

  it('mirrors x around the centre line and leaves y alone', () => {
    expect(toPath(['M', 10, 5, 'L', 20, 30, 'Z'], 50, -1)).toBe('M 40 5 L 30 30 Z');
    expect(toPath(['M', 10, 5, 'C', 1, 2, 3, 4, 5, 6], 50, 1)).toBe('M 60 5 C 51 2 53 4 55 6');
  });
});

describe('exercise thumbnails', () => {
  it('shows the side of the body the exercise works, zoomed in on it', () => {
    const bench = thumbnailFrame(['chest'], ['frontDelts', 'triceps'])!;
    expect(bench.view).toBe('front');
    expect(bench.y).toBeLessThan(60);
    expect(bench.height).toBeLessThan(FIGURE_HEIGHT);
    const row = thumbnailFrame(['lats', 'upperBack'], ['biceps', 'rearDelts'])!;
    expect(row.view).toBe('back');
    const curl = thumbnailFrame(['hamstrings'], ['calves'])!;
    expect(curl.view).toBe('back');
    expect(curl.y).toBeGreaterThan(100); // legs, not the upper body
  });
  it('keeps every frame inside the figure', () => {
    for (const g of Object.values(EXERCISE_GUIDES)) {
      const f = thumbnailFrame(g.primary, g.secondary);
      if (!f) continue;
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y + f.height).toBeLessThanOrEqual(FIGURE_HEIGHT + 0.01);
      expect(f.height).toBeGreaterThanOrEqual(96);
    }
  });
  it('has no picture for heart & lungs, so cardio shows a heart icon', () => {
    expect(thumbnailFrame(['heart'])).toBeNull();
  });
  it('gives every exercise muscles, including your own exercises from their group', () => {
    for (const e of BUILT_IN_EXERCISES) expect(exerciseMuscles(e).primary.length).toBeGreaterThan(0);
    for (const g of MUSCLE_GROUPS) expect(exerciseMuscles({ id: 'custom-x', muscle: g.value }).primary.length).toBeGreaterThan(0);
    expect(exerciseMuscles({ id: 'custom-x', muscle: 'back' }).primary).toContain('lats');
    expect(exerciseMuscles({ id: 'custom-x', muscle: 'cardio' }).primary).toEqual(['heart']);
  });
});
