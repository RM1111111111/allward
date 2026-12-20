import type { Vector3 } from 'three';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';
import type { BodyGoal } from './rig';

/** The fixed camera angles a demonstration can be watched from. */
export type CameraAngle = 'threeQuarter' | 'side' | 'front';

export interface CameraPreset {
  /** Camera position and the point it looks at (world, m). */
  eye: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view, degrees. */
  fov: number;
}

/** The pieces of equipment a clip uses and where the moving ones are at a moment. */
export interface PropState {
  /** Centre of the barbell's shaft (world, m); the bar lies along x. */
  bar?: Vector3;
}

export interface ClipFrame {
  body: BodyGoal;
  props: PropState;
}

/** A clip made ready for one figure: its measurements taken, its keyframes fitted to that body. */
export interface PreparedClip {
  /** The pose and equipment at a point in the loop (0–1). */
  sample: (t: number) => ClipFrame;
}

export type EquipmentKind = 'flatBench' | 'barbell';

/** One exercise's animation: authored once, fitted to the figure when first used. */
export interface Clip {
  id: string;
  /** Seconds for one repetition at normal speed. */
  seconds: number;
  equipment: EquipmentKind[];
  cameras: Record<CameraAngle, CameraPreset>;
  /** Width / height of the demonstration's frame. */
  aspect: number;
  prepare: (model: HumanModel) => PreparedClip;
}

export type { Muscle };
