import type { Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';
import type { BodyGoal } from './rig';
import type { Occluder, ViewRange } from './camera';

/** The camera angles a demonstration can be watched from (each chosen automatically, see camera.ts). */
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
  /** Height of the rack's J-hooks (m). */
  hooks?: number;
  /** Dumbbells: the centre of each handle (world, m) and the handle's direction, [left, right]. */
  dumbbells?: { at: Vector3; axis: Vector3 }[];
  /** Where a box placed to suit the figure stands (its centre, m). */
  boxZ?: number;
  boxX?: number;
  /** Where squat stands placed to suit the figure stand (for the camera to see round them). */
  stands?: KitLayout['stands'];
  /** Where a lat pulldown machine placed to suit the figure stands (for the camera). */
  pulldown?: KitLayout['pulldown'];
  /** A leg press sled's travel up its rails (m), and the machine placed to suit the figure. */
  sled?: number;
  legPress?: KitLayout['legPress'];
  /** An EZ curl bar: its middle (world, m) and the world direction its bends rise towards (see clips/ezBar.ts); it lies along x. */
  ez?: { at: Vector3; w: Vector3 };
  /**
   * A cable rope: the clip where the cable hooks on; for each strand [left, right] where it
   * enters the fist (thumb side) and its end knob past the little finger (world, m).
   */
  rope?: { clip: Vector3; via: [Vector3, Vector3]; ends: [Vector3, Vector3] };
  /** A close-grip (V) row handle: where the cable hooks on, and each grip's middle and line [left, right] (world, m). */
  vHandle?: { clip: Vector3; grips: [Vector3, Vector3]; axis: [Vector3, Vector3] };
  /** One single (D) handle in each hand: where its cable hooks on, the grip's middle and line [left, right] (world, m). */
  dHandles?: { clip: [Vector3, Vector3]; grips: [Vector3, Vector3]; axis: [Vector3, Vector3] };
  /** A leg machine's roller pad: its centre (world, m); the lever turns about the machine's pivot to carry it. */
  roller?: Vector3;
  /** An ab wheel: the middle of its axle (world, m) and how far it has turned about x (radians, rolling forward). */
  wheel?: { at: Vector3; spin: number };
  /** A medicine ball held in both hands: its centre (world, m) and how it is turned. */
  ball?: { at: Vector3; turn: Quaternion };
  /** A bike's cranks: how far they have turned (radians, left crank from straight up, pedalling forward), and each pedal's tilt [left, right]. */
  crank?: { angle: number; pitch: [number, number]; ends?: Vector3[] };
  /** A kettlebell: its ball's centre (world, m), and the way from the ball to the handle. */
  kettlebell?: { at: Vector3; up: Vector3 };
  /** A rowing machine: the seat's middle (depth, m), the handle's middle (world, m), and the machine's ends (for the camera). */
  erg?: { seatZ: number; handle: Vector3; ends: [Vector3, Vector3] };
  /** A skipping rope: each handle's middle and line (towards its top) [left, right], and the rope's points from the left handle's end to the right's (world, m). */
  /** A treadmill's belt: how far it has run (m), for its markings to move with it. */
  treadmill?: { belt: number };
  /** A clip that travels (the camera going with it): how far the walker has gone (m), and the floor's painted lines' spacing, for them to move back past. */
  floor?: { travel: number; gap: number };
  jumpRope?: { handles: [{ at: Vector3; axis: Vector3 }, { at: Vector3; axis: Vector3 }]; rope: Vector3[] };
}

/** Where the fixed equipment stands (metres); only what the clip's `equipment` lists is used. */
export interface KitLayout {
  /** An exercise mat on the floor: centred on x = 0, from z0 to z1. */
  mat?: { width: number; z0: number; z1: number; thick: number };
  /** A plyo box: centred on `x` (0 if not given) and `z`, `top` high. */
  box?: { width: number; depth: number; top: number; z: number; x?: number };
  /** Squat stands: two uprights at ±x and z, J-hooks at `hooks` (from the props), safety arms at `safety`, reaching back to `safetyZ`. */
  stands?: { x: number; z: number; safety: number; safetyZ: number };
  /** Dumbbell size: handle length between the heads, head radius and width. */
  dumbbell?: { handle: number; headR: number; headW: number };
  /** A plain flat bench (no rack): its pad centred on `x`, from z0 to z1, `top` high. */
  bench?: { x: number; z0: number; z1: number; top: number; width: number };
  /** A free-standing pull-up station: a bar along x at height `y` and depth `z`, on uprights at ±`half`. */
  pullUpBar?: { y: number; z: number; half: number; r: number };
  /**
   * A cable column in front of the lifter: its front face at depth `z`, centred on `x`; the
   * pulley at `pulleyY`; the cable's length from the pulley at rest (the stack resting).
   */
  cable?: { x: number; z: number; pulleyY: number; rest: number };
  /**
   * A seated cable row: a low seat (`seatTop` high, from seatZ0 to seatZ1), an angled footplate
   * (its face's middle at `foot.y`, `foot.z`, tipped back `foot.tilt` radians from flat, `foot.half`
   * wide each side), a low pulley at `pulleyY`, `pulleyZ`, and the cable's length from it at rest.
   */
  row?: { seatTop: number; seatZ0: number; seatZ1: number; foot: { y: number; z: number; tilt: number; half: number }; pulleyY: number; pulleyZ: number; rest: number };
  /**
   * A cable crossover: two columns at ±`x` (their pulley tracks facing in), at depth `z`, the
   * pulleys at `pulleyY`; the cable's length from each pulley at rest.
   */
  crossover?: { x: number; z: number; pulleyY: number; rest: number };
  /**
   * A leg machine with a lever turning about the knees' line (x) at `pivotY`, `pivotZ`, carrying a
   * roller pad of radius `padR` at the end of its arm. `extension`: a seat (`seatTop`, seatZ0–seatZ1)
   * and a back pad leaning back `backAngle` radians, its face at `backZ` at seat height. `curl`: a
   * lying pad (`padTop`, padZ0–padZ1) with handles in front of it at `handleY`, `handleZ`.
   * `rest`: the lever's angle (radians) when the stack rests.
   */
  /**
   * A stationary bike placed to suit the rider: the crank axle's height and place, crank length
   * and pedals' half-spacing; the saddle's top (its middle); the handlebar's height, place and grips' half-spacing.
   */
  bike?: { crankY: number; crankZ: number; crank: number; pedalX: number; saddleY: number; saddleZ: number; barY: number; barZ: number; barHalf: number };
  legMachine?: {
    kind: 'extension' | 'curl'; pivotY: number; pivotZ: number; padR: number; rest: number;
    seatTop?: number; seatZ0?: number; seatZ1?: number; backAngle?: number; backZ?: number;
    padTop?: number; padZ0?: number; padZ1?: number; handleY?: number; handleZ?: number;
  };
  /** A dip station: two parallel bars along z at ±`half`, `y` high, centred on `z`, `len` long. */
  dipStation?: { y: number; z: number; half: number; r: number; len: number };
  /**
   * An adjustable bench: a flat seat from the hinge (at `hingeZ`) forward to +z, and a back pad
   * rising from the hinge towards −z at `angle` (radians above horizontal); pads `width` wide and
   * `thick` thick. Optional rack uprights behind it at ±`rack.x`, `rack.z`, J-hooks at `rack.hookY`.
   */
  adjBench?: {
    angle: number; seatTop: number; hingeZ: number; seatLen: number; backLen: number; width: number; thick: number;
    rack?: { x: number; z: number; hookY: number };
  };
  /**
   * A preacher bench: a seat (`seatTop` high, centred on `seatZ`) and, in front of it, a sloping
   * arm pad. Its top surface runs from the top edge `top` (y, z) down and forward at `angle` from
   * vertical for `len`; `width` across, `thick` thick.
   */
  preacher?: { seatTop: number; seatZ: number; top: [number, number]; angle: number; len: number; width: number; thick: number };
  /** A plain flat bench turned across (its pad along x), centred on x = 0 and `z`, `top` high. */
  crossBench?: { z: number; top: number; depth: number; length: number };
  /**
   * A lat pulldown machine facing the lifter: the seat (`seatTop` high, centred on `seatZ`),
   * the knee roller's axis, the bar's depth and its height with the arms straight (the stack
   * rests then), the top pulley over it, and the column and weight stack in front.
   */
  pulldown?: {
    seatTop: number; seatZ: number; rollerY: number; rollerZ: number; roller: { r: number; half: number; gap: number };
    barTopY: number; barZ: number; pulleyY: number; pulleyR: number; columnZ: number; stackZ: number;
    bar: { r: number; straight: number; end: number; drop: number };
  };
  /**
   * A 45° leg press: the back pad leaning back `recline` from vertical and the seat rising
   * `seatRise` (radians), their faces given by distances along their normals (see legPress.ts);
   * the sled's rails at `rail`, the footplate's face at plate0 + travel along them, its centre
   * at travel 0, the travel at the top and the bottom; the head rest's face and middle; the handles beside the seat.
   */
  /**
   * A rowing machine along z: the sliding seat (`seatTop` high, its pad's size), the rail from
   * `railZ0` forward to the housing; the footplates (their face's middle at `foot.y`, `foot.z`,
   * tipped back `foot.tilt` from flat, a plate each side of x = 0 `foot.half` out) with a strap
   * `strapAlong` up the plate from the face's middle and `strapUp` off it; the flywheel housing
   * (its axle's height and depth, its radius; the chain leaves it at the handle's height); the
   * handle's half-length and radius.
   */
  /** A treadmill along z: the belt's top `deckY` high, from z0 (back) to z1 (front), `width` across. */
  treadmill?: { deckY: number; z0: number; z1: number; width: number };
  erg?: {
    seatTop: number; seatLen: number; seatWidth: number; seatThick: number; railZ0: number;
    foot: { y: number; z: number; tilt: number; half: number; strapAlong: number; strapUp: number };
    housing: { y: number; z: number; r: number };
    handle: { half: number; r: number };
  };
  legPress?: {
    recline: number; seatRise: number; rail: number; back: number; seat: number;
    headRest: number; headUp: number;
    plate0: number; top: number; bottom: number; plateCentre: Vector3; handles: [Vector3, Vector3];
  };
}

export interface ClipFrame {
  body: BodyGoal;
  props: PropState;
}

/** A clip made ready for one figure: its measurements taken, its keyframes fitted to that body. */
export interface PreparedClip {
  /** The pose and equipment at a point in the loop (0–1). */
  sample: (t: number) => ClipFrame;
  /** Equipment placed to suit this figure, in place of the clip's own `kit`. */
  kit?: KitLayout;
}

export type EquipmentKind = 'flatBench' | 'barbell' | 'mat' | 'box' | 'dumbbells' | 'squatStands' | 'utilityBench' | 'pullUpBar'
  | 'crossBench' | 'barPad' | 'latPulldown' | 'legPress' | 'ezBar' | 'adjBench' | 'preacherBench' | 'dipStation' | 'cableColumn' | 'rowStation' | 'crossover' | 'legMachine' | 'abWheel' | 'medBall' | 'kettlebell' | 'rowingMachine' | 'jumpRope' | 'treadmill' | 'bike' | 'floorLines';

/** One exercise's animation: authored once, fitted to the figure when first used. */
export interface Clip {
  id: string;
  /** Seconds for one repetition at normal speed. */
  seconds: number;
  equipment: EquipmentKind[];
  /** Sizes and places of the fixed equipment (bench and barbell sizes are fixed elsewhere). */
  kit?: KitLayout;
  /**
   * Which limbs do the movement, for choosing the camera (their bending plane should face it,
   * and their joints count most). Arms if not given.
   */
  focus?: 'arms' | 'legs';
  /** For one-sided exercises: the working side (1 = the figure's left). Only that side's limb muscles are highlighted. */
  side?: 1 | -1;
  /** Directions to search for each angle; the least obstructed, clearest one is used. */
  views: Record<CameraAngle, ViewRange>;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Solid equipment that could hide the figure at this moment (for choosing the camera). */
  occluders: (frame: ClipFrame) => Occluder[];
  /** Points on the equipment that must stay in shot at this moment. */
  extent: (frame: ClipFrame) => Vector3[];
  /** Named parts of one repetition, in order, each ending at `until` (fraction of the loop). */
  phases: { until: number; label: string }[];
  /** Width / height of the demonstration's frame. */
  aspect: number;
  /** Shown under the demonstration when it shows one way of several (e.g. which grip or hold). */
  note?: string;
  /**
   * The version of the figure this clip is shown and checked on, if not the ordinary one (e.g. a
   * seated body whose skin rests on a saddle; see seated.ts). Made from the ordinary figure.
   */
  bodyFor?: (model: HumanModel) => HumanModel;
  prepare: (model: HumanModel) => PreparedClip;
}

export type { Muscle };
