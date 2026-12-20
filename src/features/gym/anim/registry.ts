/**
 * The exercise demonstration registry: one entry per built-in exercise, saying
 * what it works, what it needs, how to do it, and whether it has a verified 3D
 * demonstration.
 *
 * Only clips that have passed the checks in tests/gym-anim.test.ts and a visual
 * review are marked `verified`; nothing else is ever shown as a demonstration.
 * Everything else says plainly that its demonstration is still being made.
 */
import { BUILT_IN_EXERCISES } from '../logic';
import { guideFor, type Muscle } from '../guides';
import type { Exercise } from '../types';
import { backSquat } from './clips/backSquat';
import { bulgarianSplitSquat } from './clips/bulgarianSplitSquat';
import { benchPress } from './clips/benchPress';
import { deadlift } from './clips/deadlift';
import { dumbbellCurl } from './clips/dumbbellCurl';
import { gluteBridge } from './clips/gluteBridge';
import { overheadPress } from './clips/overheadPress';
import { dumbbellRow } from './clips/dumbbellRow';
import { lateralRaise } from './clips/lateralRaise';
import { pullUp } from './clips/pullUp';
import { romanianDeadlift } from './clips/romanianDeadlift';
import { pushUp } from './clips/pushUp';
import { singleLegBoxSquat } from './clips/singleLegBoxSquat';
import type { CameraAngle, Clip } from './types';

export type AnimationStatus = 'verified' | 'inProduction';

/** The one base character every demonstration uses. */
export const BASE_CHARACTER = {
  id: 'allward-base-m',
  description: 'Original muscular male figure, light-grey skin, black athletic shorts, minimal face',
  source: 'Built from MakeHuman CC0 assets by scripts/human/build_human.py',
  asset: 'src/features/gym/human/humanModel.ts',
  heightM: 1.78,
} as const;

export interface ExerciseAsset {
  id: string;
  name: string;
  category: Exercise['muscle'];
  primary: Muscle[];
  secondary: Muscle[];
  equipment: string;
  instructions: string[];
  /** Source file of the clip (authored in code), when there is one. */
  animationAsset: string | null;
  character: typeof BASE_CHARACTER.id;
  camera: CameraAngle;
  /** Thumbnails are drawn from the muscle map, so every exercise has one. */
  thumbnail: 'muscleMap';
  status: AnimationStatus;
  /** The verified clip itself (only for verified entries). */
  clip: Clip | null;
}

interface ClipEntry { clip: Clip; asset: string; verifiedOn: string }

/** Verified clips. Add an entry only after the clip passes every check and has been reviewed. */
const VERIFIED: Record<string, ClipEntry> = {
  'ex-bench': { clip: benchPress, asset: 'src/features/gym/anim/clips/benchPress.ts', verifiedOn: '2026-12-20' },
  'ex-glute-bridge': { clip: gluteBridge, asset: 'src/features/gym/anim/clips/gluteBridge.ts', verifiedOn: '2026-12-20' },
  'ex-deadlift': { clip: deadlift, asset: 'src/features/gym/anim/clips/deadlift.ts', verifiedOn: '2026-12-20' },
  'ex-db-curl': { clip: dumbbellCurl, asset: 'src/features/gym/anim/clips/dumbbellCurl.ts', verifiedOn: '2026-12-20' },
  'ex-squat': { clip: backSquat, asset: 'src/features/gym/anim/clips/backSquat.ts', verifiedOn: '2026-12-20' },
  'ex-db-row': { clip: dumbbellRow, asset: 'src/features/gym/anim/clips/dumbbellRow.ts', verifiedOn: '2026-12-20' },
  'ex-lateral': { clip: lateralRaise, asset: 'src/features/gym/anim/clips/lateralRaise.ts', verifiedOn: '2026-12-20' },
  'ex-bss': { clip: bulgarianSplitSquat, asset: 'src/features/gym/anim/clips/bulgarianSplitSquat.ts', verifiedOn: '2026-12-20' },
  'ex-pullup': { clip: pullUp, asset: 'src/features/gym/anim/clips/pullUp.ts', verifiedOn: '2026-12-20' },
  'ex-rdl': { clip: romanianDeadlift, asset: 'src/features/gym/anim/clips/romanianDeadlift.ts', verifiedOn: '2026-12-20' },
  'ex-ohp': { clip: overheadPress, asset: 'src/features/gym/anim/clips/overheadPress.ts', verifiedOn: '2026-12-20' },
  'ex-pushup': { clip: pushUp, asset: 'src/features/gym/anim/clips/pushUp.ts', verifiedOn: '2026-12-20' },
  'ex-single-leg-box-squat': { clip: singleLegBoxSquat, asset: 'src/features/gym/anim/clips/singleLegBoxSquat.ts', verifiedOn: '2026-12-20' },
};

/** The next demonstrations to build, in order (the last batch is done; the next is chosen with the founder). */
export const NEXT_CLIPS: readonly string[] = [];

export const EXERCISE_ASSETS: Record<string, ExerciseAsset> = Object.fromEntries(
  BUILT_IN_EXERCISES.map((e) => {
    const g = guideFor(e.id);
    const v = VERIFIED[e.id];
    const asset: ExerciseAsset = {
      id: e.id,
      name: e.name,
      category: e.muscle,
      primary: g?.primary ?? [],
      secondary: g?.secondary ?? [],
      equipment: g?.equipment ?? '',
      instructions: g?.steps ?? [],
      animationAsset: v?.asset ?? null,
      character: BASE_CHARACTER.id,
      camera: 'threeQuarter',
      thumbnail: 'muscleMap',
      status: v ? 'verified' : 'inProduction',
      clip: v?.clip ?? null,
    };
    return [e.id, asset];
  }),
);

/** The verified clip for an exercise, or null if its demonstration is not ready. */
export function verifiedClip(exerciseId: string): Clip | null {
  const a = EXERCISE_ASSETS[exerciseId];
  return a?.status === 'verified' ? a.clip : null;
}
