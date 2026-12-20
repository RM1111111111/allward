/**
 * Animated demonstrations for the built-in exercise library — pose data for
 * the rig in demoRig.ts. Original to ALLWARD. Side views face right; lying-face-
 * down movements put the head on the right so "forward" points at the floor.
 */
import type { Demo, Kit, Limb, Pose } from './demoRig';
import { FLOOR_Y, VIEW_H } from './demoRig';

// ── Shared pieces ───────────────────────────────────────────────────────────

/** Ankle height for a foot standing flat on the floor. */
const AY = FLOOR_Y - 5;
const to = (x: number, y: number, bend: 1 | -1): Limb => ({ to: [x, y], bend });
const rel = (f: number, u: number, bend: 1 | -1): Limb => ({ rel: [f, u], bend });
const fk = (a: number, b: number, fs?: number): Limb => (fs === undefined ? { fk: [a, b] } : { fk: [a, b], fs });

/** Standing tall, facing right, feet under the hips. */
const stand = (over: Partial<Pose> = {}): Pose => ({
  hip: [118, 89], torso: -90, armN: fk(93, 88), legN: to(120, AY, -1), footN: 0, ...over,
});

/** A flat bench seen side-on, top surface at y. */
const flatBench = (x: number, w: number, y: number): Kit[] => [
  { t: 'rect', x, y, w, h: 8, depth: 12, layer: 'back' },
  { t: 'line', a: [x + 10, y + 8], b: [x + 10, FLOOR_Y], w: 4, z: [-8, 8], layer: 'back' },
  { t: 'line', a: [x + w - 10, y + 8], b: [x + w - 10, FLOOR_Y], w: 4, z: [-8, 8], layer: 'back' },
];

/** Bench-lying position: hips at x, head to the left, feet flat on the floor. */
const lyingOnBench = (over: Partial<Pose>): Pose => ({
  hip: [146, 120], torso: 180, armN: fk(-86, -90), legN: to(186, AY, -1), footN: 0, ...over,
});

// ── Demos ───────────────────────────────────────────────────────────────────

export const EXERCISE_DEMOS: Record<string, Demo> = {
  // Chest
  'ex-bench': {
    grip: 24,
    ms: 2800,
    kit: [...flatBench(62, 100, 129), { t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      lyingOnBench({ armN: fk(-86, -90), move: 1.15 }),
      lyingOnBench({ armN: { fk: [-80, -72], fs: -0.55, fs2: 1 }, hold: 0.15, move: 0.9 }),
    ],
  },
  'ex-incline-db': {
    grip: 20,
    ms: 2800,
    kit: [
      { t: 'rect', x: 88, y: 110, w: 74, h: 8, rot: 35, layer: 'back' },
      { t: 'rect', x: 132, y: 131, w: 36, h: 8, layer: 'back' },
      { t: 'line', a: [152, 139], b: [152, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'line', a: [104, 126], b: [104, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'dumbbell', at: 'handN', layer: 'mid' },
    ],
    keys: [
      { hip: [150, 122], torso: 215, armN: { fk: [-90, -90], fs: 1, fs2: 1 }, legN: to(190, AY, -1), footN: 0, move: 1.15 },
      { hip: [150, 122], torso: 215, armN: { fk: [-84, -80], fs: -0.5, fs2: 1 }, legN: to(190, AY, -1), footN: 0, hold: 0.15, move: 0.9 },
    ],
  },
  'ex-db-fly': {
    // Lying on a flat bench, drawn from above: the arms open out wide and close back over the chest.
    view: 'front', top: 115, ms: 3200,
    kit: [
      { t: 'rect', x: 48, y: 85, w: 112, h: 32, layer: 'back' },
      { t: 'tube3', a: [60, 133, -10], b: [60, FLOOR_Y, -10], r: 2, layer: 'back' },
      { t: 'tube3', a: [60, 133, 10], b: [60, FLOOR_Y, 10], r: 2, layer: 'back' },
      { t: 'tube3', a: [148, 133, -10], b: [148, FLOOR_Y, -10], r: 2, layer: 'back' },
      { t: 'tube3', a: [148, 133, 10], b: [148, FLOOR_Y, 10], r: 2, layer: 'back' },
      { t: 'dumbbellSide', at: 'handN', rot: 0, layer: 'front' },
      { t: 'dumbbellSide', at: 'handF', rot: 0, layer: 'front' },
    ],
    keys: [
      { hip: [134, 101], torso: 180, armN: fk(-90, -84, 0.15), legN: { fk: [4, 2], fs: 0.86, fs2: 0.49 }, move: 1.2 },
      { hip: [134, 101], torso: 180, armN: fk(-93, -78), legN: { fk: [4, 2], fs: 0.86, fs2: 0.49 }, hold: 0.2, move: 0.95 },
    ],
  },
  'ex-pushup': {
    elbow: [-0.6, -1],
    grip: 20,
    ms: 2400,
    keys: [
      { hip: [118.2, 133.3], torso: -21.45, armN: to(164, 170, -1), legN: to(40, 164, 1), footN: 100, move: 1.1 },
      { hip: [123.4, 154], torso: -6.86, armN: to(164, 170, -1), legN: to(40, 164, 1), footN: 100, hold: 0.15, move: 0.9 },
    ],
  },
  'ex-dips': {
    grip: 19,
    ms: 2600, floor: false,
    kit: [
      { t: 'line', a: [124, 96], b: [124, VIEW_H], w: 5, z: [-21, 21], layer: 'back' },
      { t: 'circle', c: [124, 96], r: 3, tone: 'kit', axis: 'x', len: 26, z: [-19, 19], layer: 'mid' },
    ],
    keys: [
      { hip: [118, 98], torso: -82, armN: to(124, 96, 1), legN: fk(100, 150), footN: 120, move: 1.1 },
      { hip: [113, 124], torso: -70, armN: to(124, 96, 1), legN: fk(98, 150), footN: 120, hold: 0.15, move: 0.9 },
    ],
  },
  'ex-cable-fly': {
    view: 'front', ms: 3000,
    kit: [
      { t: 'line', a: [16, 12], b: [16, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'line', a: [224, 12], b: [224, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'cable', from: [221, 18], at: 'handN', layer: 'back' },
      { t: 'cable', from: [19, 18], at: 'handF', layer: 'back' },
    ],
    keys: [
      stand({ hip: [120, 89], armN: to(186, 60, -1), legN: to(134, AY, 1), move: 1.1 }),
      stand({ hip: [120, 89], armN: to(127, 95, -1), legN: to(134, AY, 1), hold: 0.2, move: 1 }),
    ],
  },

  // Legs
  'ex-squat': {
    grip: 30,
    ms: 3000,
    kit: [{ t: 'plate', at: { from: 'shoulder', rel: [-9, -1] }, layer: 'back' }],
    keys: [
      stand({ hip: [116, 89], torso: -87, armN: rel(-12, 2, -1), legN: to(124, AY, -1), move: 1.15 }),
      stand({ hip: [92, 128], torso: -52, armN: rel(-12, 2, -1), legN: to(124, AY, -1), hold: 0.15, move: 0.9 }),
    ],
  },

  // Arms
  'ex-db-curl': {
    grip: 18,
    ms: 2600,
    kit: [{ t: 'dumbbell', at: 'handN', layer: 'front' }],
    keys: [
      stand({ armN: fk(88, 86), move: 0.9 }),
      stand({ armN: fk(84, -72), hold: 0.2, move: 1.15 }),
    ],
  },
  // Back
  'ex-deadlift': {
    grip: 22,
    ms: 3200,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      { hip: [84, 131], torso: -30, armN: to(126, 162, 1), legN: to(120, AY, -1), footN: 0, hold: 0.3, move: 1 },
      { hip: [114, 89], torso: -88, armN: to(122, 95, 1), legN: to(120, AY, -1), footN: 0, hold: 0.3, move: 1.2 },
    ],
  },
  'ex-row': {
    grip: 22,
    ms: 2600,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      { hip: [92, 104], torso: -22, armN: to(138, 140, 1), legN: to(122, AY, -1), footN: 0, move: 0.85 },
      { hip: [92, 104], torso: -22, armN: to(121, 110, 1), legN: to(122, AY, -1), footN: 0, hold: 0.2, move: 1.15 },
    ],
  },
  'ex-db-row': {
    ms: 2600,
    kit: [...flatBench(40, 130, 133), { t: 'dumbbell', at: 'handN', one: true, layer: 'front' }],
    keys: [
      { hip: [100, 92], torso: -3, armN: to(151, 145, 1), armF: to(150, 131, -1), legN: to(84, AY, -1), legF: to(58, 128, 1), footN: 0, footF: 180, move: 0.85 },
      { hip: [100, 92], torso: -3, armN: to(120, 104, 1), armF: to(150, 131, -1), legN: to(84, AY, -1), legF: to(58, 128, 1), footN: 0, footF: 180, hold: 0.2, move: 1.15 },
    ],
  },
  'ex-pullup': {
    view: 'front', facing: 'back', shinBack: true, ms: 3000, floor: false,
    kit: [{ t: 'line', a: [30, 22], b: [210, 22], w: 5, tone: 'kit', layer: 'back' }],
    keys: [
      { hip: [120, 124], torso: -90, armN: to(162, 22, 1), legN: { fk: [92, 110], fs: 0.75 }, move: 1 },
      { hip: [120, 94], torso: -90, armN: to(162, 22, 1), legN: { fk: [92, 110], fs: 0.75 }, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-chinup': {
    grip: 16,
    ms: 3000, floor: false,
    kit: [{ t: 'circle', c: [130, 14], r: 2.6, tone: 'kit', len: 44, layer: 'mid' }, { t: 'line', a: [60, 14], b: [130, 14], w: 3, tone: 'kitDark', z: [-44, 44], layer: 'back' }],
    keys: [
      { hip: [120, 120], torso: -92, armN: to(130, 14, 1), legN: fk(100, 140), footN: 150, move: 1 },
      { hip: [116, 90], torso: -88, armN: to(130, 14, 1), legN: fk(100, 140), footN: 150, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-lat-pulldown': {
    grip: 30,
    ms: 2800,
    kit: [
      { t: 'line', a: [62, 6], b: [62, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'line', a: [62, 6], b: [118, 6], w: 5, layer: 'back' },
      { t: 'rect', x: 88, y: 133, w: 36, h: 7, layer: 'back' },
      { t: 'line', a: [104, 140], b: [104, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'cable', from: [116, 8], at: 'handN', layer: 'back' },
      { t: 'circle', c: [0, -9], r: 6, at: 'kneeN', tone: 'kitDark', layer: 'front' },
    ],
    keys: [
      { hip: [106, 126], torso: -100, armN: to(116, 22, 1), legN: to(150, AY, -1), footN: 0, move: 0.9 },
      { hip: [106, 126], torso: -104, armN: to(112, 72, 1), legN: to(150, AY, -1), footN: 0, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-seated-row': {
    grip: 6,
    ms: 2800,
    kit: [
      { t: 'rect', x: 70, y: 146, w: 48, h: 7, layer: 'back' },
      { t: 'line', a: [94, 153], b: [94, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'rect', x: 176, y: 126, w: 7, h: 40, layer: 'back' },
      { t: 'line', a: [206, 100], b: [206, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'cable', from: [203, 138], at: 'handN', layer: 'back' },
    ],
    keys: [
      { hip: [96, 138], torso: -78, armN: to(156, 110, 1), legN: to(168, 146, -1), footN: -70, move: 0.9 },
      { hip: [96, 138], torso: -96, armN: to(116, 118, 1), legN: to(168, 146, -1), footN: -70, hold: 0.2, move: 1.2 },
    ],
  },

  // Shoulders
  'ex-ohp': {
    elbow: [0.35, -1],
    grip: 22,
    ms: 2800,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      stand({ armN: to(131, 44, -1), move: 1 }),
      stand({ armN: to(121, -16, -1), hold: 0.2, move: 1.15 }),
    ],
  },
  'ex-db-shoulder': {
    view: 'front', ms: 2800,
    kit: [{ t: 'dumbbellSide', at: 'handN', layer: 'front' }, { t: 'dumbbellSide', at: 'handF', layer: 'front' }],
    keys: [
      stand({ hip: [120, 89], armN: to(150, 30, 1), legN: to(130, AY, 1), move: 1 }),
      stand({ hip: [120, 89], armN: to(141, -14, 1), legN: to(130, AY, 1), hold: 0.2, move: 1.15 }),
    ],
  },
  'ex-lateral': {
    view: 'front', ms: 2800,
    kit: [{ t: 'dumbbell', at: 'handN', layer: 'front' }, { t: 'dumbbell', at: 'handF', layer: 'front' }],
    keys: [
      stand({ hip: [120, 89], armN: fk(80, 84), legN: to(130, AY, 1), move: 1 }),
      stand({ hip: [120, 89], armN: fk(-2, 6), legN: to(130, AY, 1), hold: 0.2, move: 1.2 }),
    ],
  },
  'ex-face-pull': {
    grip: 8,
    ms: 2800,
    kit: [
      { t: 'line', a: [222, 10], b: [222, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'cable', from: [219, 30], at: 'handN', layer: 'back' },
    ],
    keys: [
      stand({ hip: [112, 89], torso: -92, armN: { fk: [-10, -10], fs: 1, fs2: 1 }, legN: to(118, AY, -1), move: 0.9 }),
      stand({ hip: [112, 89], torso: -94, armN: { fk: [-10, -42], fs: -0.35, fs2: 1 }, legN: to(118, AY, -1), hold: 0.2, move: 1.2 }),
    ],
  },
  'ex-rear-delt': {
    ms: 2800,
    kit: [{ t: 'dumbbellSide', at: 'handN', rot: 0, layer: 'front' }],
    keys: [
      { hip: [90, 98], torso: -24, armN: { fk: [92, 90], fs: 1, fs2: 1 }, legN: to(120, AY, -1), footN: 0, move: 1 },
      { hip: [90, 98], torso: -24, armN: { fk: [92, 90], fs: 0.1, fs2: 0.12 }, legN: to(120, AY, -1), footN: 0, hold: 0.2, move: 1.2 },
    ],
  },

  // Arms
  'ex-curl': {
    grip: 18,
    ms: 2600,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      stand({ armN: fk(86, 84), move: 0.9 }),
      stand({ armN: fk(82, -74), hold: 0.2, move: 1.15 }),
    ],
  },
  'ex-hammer': {
    grip: 17,
    ms: 2600,
    kit: [{ t: 'dumbbellSide', at: 'handN', align: 'forearmN', layer: 'front' }],
    keys: [
      stand({ armN: fk(88, 86), move: 0.9 }),
      stand({ armN: fk(84, -72), hold: 0.2, move: 1.15 }),
    ],
  },
  'ex-pushdown': {
    grip: 9,
    ms: 2400,
    kit: [
      { t: 'line', a: [176, 4], b: [176, FLOOR_Y], w: 6, layer: 'back' },
      { t: 'cable', from: [168, 8], at: 'handN', layer: 'back' },
    ],
    keys: [
      stand({ torso: -84, armN: fk(94, -28), move: 1 }),
      stand({ torso: -84, armN: fk(94, 84), hold: 0.2, move: 1.15 }),
    ],
  },
  'ex-skull': {
    grip: 12,
    ms: 2800,
    kit: [...flatBench(62, 100, 129), { t: 'plate', at: 'handN', r: 13, layer: 'back' }],
    keys: [
      lyingOnBench({ armN: fk(-100, -98), move: 1.2 }),
      lyingOnBench({ armN: fk(-104, -204), hold: 0.15, move: 0.95 }),
    ],
  },
  'ex-cgbp': {
    grip: 15,
    ms: 2800,
    kit: [...flatBench(62, 100, 129), { t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      lyingOnBench({ armN: fk(-84, -88), move: 1.15 }),
      lyingOnBench({ armN: { fk: [-72, -74], fs: -0.62, fs2: 1 }, hold: 0.15, move: 0.9 }),
    ],
  },

  // Legs
  'ex-front-squat': {
    grip: 20,
    ms: 3000,
    kit: [{ t: 'plate', at: { from: 'shoulder', rel: [8, -2] }, layer: 'back' }],
    keys: [
      stand({ hip: [116, 89], torso: -90, armN: rel(9, -2, 1), legN: to(122, AY, -1), move: 1.15 }),
      stand({ hip: [100, 132], torso: -66, armN: rel(9, -2, 1), legN: to(122, AY, -1), hold: 0.15, move: 0.9 }),
    ],
  },
  'ex-leg-press': {
    grip: 20,
    ms: 3000,
    kit: [
      { t: 'line', a: [96, 150], b: [206, 40], w: 5, layer: 'back' },
      { t: 'rect', x: 22, y: 108, w: 70, h: 8, rot: 50, layer: 'back' },
      { t: 'rect', x: 66, y: 148, w: 40, h: 8, layer: 'back' },
      { t: 'line', a: [86, 156], b: [86, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'rect', x: 2, y: -22, w: 8, h: 44, rot: 45, at: 'ankleN', tone: 'kit', layer: 'mid' },
    ],
    keys: [
      { hip: [84, 142], torso: 230, armN: to(86, 146, 1), legN: to(120, 104, -1), footN: -125, hold: 0.15, move: 1 },
      { hip: [84, 142], torso: 230, armN: to(86, 146, 1), legN: to(140, 86, -1), footN: -125, hold: 0.25, move: 1.2 },
    ],
  },
  'ex-rdl': {
    grip: 22,
    ms: 3200,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      { hip: [114, 89], torso: -88, armN: to(121, 95, 1), legN: to(120, AY, -1), footN: 0, move: 1.25 },
      { hip: [84, 96], torso: -17, armN: to(128, 138, 1), legN: to(120, AY, -1), footN: 0, hold: 0.15, move: 1 },
    ],
  },
  'ex-lunge': {
    ms: 3000,
    keys: [
      { hip: [112, 98], torso: -90, armN: fk(94, 90), legN: to(144, AY, -1), legF: to(72, 166, -1), footN: 0, footF: 60, move: 1.1 },
      { hip: [108, 126], torso: -88, armN: fk(94, 90), legN: to(144, AY, -1), legF: to(72, 166, -1), footN: 0, footF: 60, hold: 0.15, move: 0.95 },
    ],
  },
  'ex-single-leg-box-squat': {
    ms: 3000,
    keys: [
      stand({ hip: [116, 89], torso: -87, armN: fk(94, 90), legN: to(124, AY, -1), move: 1.15 }),
      stand({ hip: [92, 128], torso: -52, armN: fk(94, 90), legN: to(124, AY, -1), hold: 0.15, move: 0.9 }),
    ],
  },
  'ex-bss': {
    ms: 3000,
    kit: flatBench(22, 54, 132),
    keys: [
      { hip: [116, 98], torso: -88, armN: fk(94, 90), legN: to(150, AY, -1), legF: to(64, 126, -1), footN: 0, footF: 175, move: 1.1 },
      { hip: [108, 126], torso: -78, armN: fk(94, 90), legN: to(150, AY, -1), legF: to(64, 126, -1), footN: 0, footF: 175, hold: 0.15, move: 0.95 },
    ],
  },
  'ex-leg-ext': {
    grip: 20,
    ms: 2600,
    kit: [
      { t: 'rect', x: 84, y: 127, w: 56, h: 8, layer: 'back' },
      { t: 'rect', x: 80, y: 66, w: 8, h: 64, rot: -6, layer: 'back' },
      { t: 'line', a: [104, 135], b: [104, FLOOR_Y], w: 5, layer: 'back' },
      { t: 'circle', c: [0, 6], r: 6, at: 'ankleN', tone: 'kit', layer: 'front' },
    ],
    keys: [
      { hip: [98, 118], torso: -96, armN: to(104, 122, 1), legN: fk(2, 96), footN: 10, move: 1 },
      { hip: [98, 118], torso: -96, armN: to(104, 122, 1), legN: fk(-4, -2), footN: -80, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-leg-curl': {
    grip: 18,
    ms: 2600,
    kit: [
      ...flatBench(54, 140, 128),
      { t: 'circle', c: [0, -6], r: 6, at: 'ankleN', tone: 'kit', layer: 'front' },
    ],
    keys: [
      { hip: [108, 117], torso: -2, armN: to(180, 128, 1), legN: fk(180, 180), footN: 180, move: 1 },
      { hip: [108, 117], torso: -2, armN: to(180, 128, 1), legN: fk(181, 264), footN: 250, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-calf': {
    ms: 2200,
    keys: [
      stand({ legN: to(120, 173, -1), footN: 0, move: 0.9 }),
      stand({ hip: [121, 80], legN: to(123.5, 164.5, -1), footN: 45, hold: 0.3, move: 1 }),
    ],
  },

  // Glutes
  'ex-hip-thrust': {
    grip: 26,
    ms: 2800,
    kit: [...flatBench(14, 64, 112), { t: 'plate', at: { from: 'hip', rel: [13, 1] }, layer: 'back' }],
    keys: [
      { hip: [106.2, 147.3], torso: 235.7, armN: rel(13, -49, 1), legN: to(150, AY, -1), footN: 0, move: 0.9 },
      { hip: [128, 106], torso: 180, armN: rel(13, -49, 1), legN: to(150, AY, -1), footN: 0, hold: 0.3, move: 1.1 },
    ],
  },
  'ex-glute-bridge': {
    ms: 2600,
    keys: [
      { hip: [118, 166], torso: 180, head: 0, armN: to(120, 172, 1), legN: to(154, AY, -1), footN: 0, move: 0.9 },
      { hip: [111.3, 141], torso: 150, head: 30, armN: to(120, 172, 1), legN: to(154, AY, -1), footN: 0, hold: 0.3, move: 1.1 },
    ],
  },

  // Core
  'ex-plank': {
    pitch: -10,
    grip: 12,
    ms: 3200, loop: 'smooth',
    keys: [
      { hip: [108.8, 152.9], torso: -10.3, armN: fk(90, 0), legN: to(26, 165, 1), footN: 100 },
      { hip: [108.8, 151.6], torso: -10.6, armN: fk(90, 0), legN: to(26, 165, 1), footN: 100 },
    ],
  },
  'ex-crunch': {
    grip: 10,
    ms: 2400,
    keys: [
      { hip: [120, 166], torso: 180, armN: rel(10, -14, 1), legN: to(160, AY, -1), footN: 0, move: 0.9 },
      { hip: [120, 166], torso: 212, armN: rel(10, -14, 1), legN: to(160, AY, -1), footN: 0, hold: 0.25, move: 1.1 },
    ],
  },
  'ex-hlr': {
    grip: 20,
    ms: 3000, floor: false,
    kit: [{ t: 'circle', c: [120, 10], r: 2.6, tone: 'kit', len: 44, layer: 'mid' }, { t: 'line', a: [50, 10], b: [120, 10], w: 3, tone: 'kitDark', z: [-44, 44], layer: 'back' }],
    keys: [
      { hip: [118, 114], torso: -90, armN: to(120, 10, 1), legN: fk(92, 92), footN: 60, move: 1.1 },
      { hip: [114, 112], torso: -96, armN: to(120, 10, 1), legN: fk(-2, -4), footN: -60, hold: 0.2, move: 1.2 },
    ],
  },
  'ex-russian': {
    grip: 5,
    // V-sit seen side-on: the ball crosses the body and taps the floor beside one hip, then the other.
    ms: 3000,
    kit: [{ t: 'circle', c: [0, 0], r: 8, at: 'hands', len: 0, tone: 'kit', layer: 'front' }],
    keys: [
      { hip: [110, 168], torso: -115, armN: to(114, 140, 1), legN: to(152, 156, -1), footN: 10, hold: 0.05, move: 0.6 },
      { hip: [110, 168], torso: -108, armN: to(108, 168, 1), legN: to(152, 156, -1), footN: 10, hold: 0.15, move: 0.6 },
      { hip: [110, 168], torso: -115, armN: to(114, 140, 1), legN: to(152, 156, -1), footN: 10, hold: 0.05, move: 0.6 },
      { hip: [110, 168], torso: -121, armN: to(100, 168, 1), legN: to(152, 156, -1), footN: 10, hold: 0.15, move: 0.6 },
    ],
  },
  'ex-ab-wheel': {
    // A low camera, so the stomach can be seen while the body stretches out over the floor.
    pitch: -10,
    grip: 10,
    ms: 3200,
    kit: [{ t: 'wheel', at: 'handN', r: 8, layer: 'mid' }],
    keys: [
      { hip: [82, 128], torso: -21.4, armN: to(128, 164, 1), legN: to(44, 170, 1), footN: 160, move: 1.25 },
      { hip: [112, 154], torso: -6, armN: to(196, 164, 1), legN: to(44, 170, 1), footN: 160, hold: 0.15, move: 1 },
    ],
  },

  // Full body
  'ex-clean': {
    grip: 22,
    ms: 3600,
    kit: [{ t: 'plate', at: 'handN', layer: 'back' }],
    keys: [
      { hip: [84, 131], torso: -30, armN: to(126, 162, 1), legN: to(120, AY, -1), footN: 0, hold: 0.25, move: 0.55 },
      { hip: [96, 108], torso: -48, armN: to(124, 120, 1), legN: to(120, AY, -1), footN: 0, hold: 0, move: 0.3 },
      { hip: [118, 80], torso: -96, armN: to(124, 92, 1), legN: to(122, 165, -1), footN: 40, hold: 0, move: 0.35 },
      { hip: [108, 110], torso: -80, armN: to(125, 64, 1), legN: to(120, AY, -1), footN: 0, hold: 0.15, move: 0.5 },
      { hip: [116, 89], torso: -90, armN: to(125, 41, 1), legN: to(120, AY, -1), footN: 0, hold: 0.3, move: 1.1 },
    ],
  },
  'ex-kb-swing': {
    grip: 4,
    ms: 2000,
    kit: [{ t: 'kettlebell', at: 'handN', layer: 'mid' }],
    keys: [
      { hip: [86, 102], torso: -35, armN: fk(112, 112), legN: to(120, AY, -1), footN: 0, hold: 0.05, move: 1 },
      { hip: [116, 89], torso: -92, armN: fk(-4, -4), legN: to(120, AY, -1), footN: 0, hold: 0.1, move: 1 },
    ],
  },
  'ex-burpee': {
    ms: 4200,
    keys: [
      stand({ armN: to(117, 95, 1), hold: 0.15, move: 0.6 }),
      { hip: [100, 140], torso: -40, armN: to(150, 170, -1), legN: to(124, AY, -1), footN: 0, hold: 0.05, move: 0.45 },
      { hip: [110, 134], torso: -20, armN: to(158, 170, -1), legN: to(32, 164, -1), footN: 100, hold: 0.15, move: 0.45 },
      { hip: [100, 140], torso: -40, armN: to(150, 170, -1), legN: to(124, AY, -1), footN: 0, hold: 0.05, move: 0.5 },
      stand({ armN: to(117, 95, 1), hold: 0, move: 0.2 }),
      // Arms swing forward and up into the jump, and forward and down on landing.
      stand({ hip: [118, 82], armN: to(162, 38, 1), pass: true, move: 0.2 }),
      stand({ hip: [118, 70], armN: to(113, -35, 1), legN: to(120, 156, -1), footN: 50, hold: 0, move: 0.22 }),
      stand({ hip: [118, 84], armN: to(160, 44, 1), pass: true, move: 0.22 }),
    ],
  },

  // Cardio
  'ex-run': {
    ms: 900, loop: 'smooth', farPhase: 0.5,
    kit: [
      { t: 'rect', x: 26, y: 177, w: 176, h: 6, depth: 20, layer: 'back' },
      { t: 'line', a: [200, 176], b: [212, 96], w: 5, layer: 'back' },
      { t: 'line', a: [212, 96], b: [188, 90], w: 4, layer: 'back' },
    ],
    floor: false,
    keys: [
      { hip: [116, 90], torso: -80, armN: fk(122, 48), legN: fk(64, 98), footN: -6 },
      { hip: [116, 92], torso: -80, armN: fk(100, 20), legN: fk(90, 102), footN: 0 },
      { hip: [116, 89], torso: -80, armN: fk(64, -30), legN: fk(122, 120), footN: 50 },
      { hip: [116, 87], torso: -80, armN: fk(78, -16), legN: fk(108, 176), footN: 110 },
      { hip: [116, 88], torso: -80, armN: fk(108, 34), legN: fk(54, 124), footN: 30 },
    ],
  },
  'ex-bike': {
    grip: 18,
    ms: 1000, loop: 'smooth', farPhase: 0.5,
    kit: [
      { t: 'line', a: [70, FLOOR_Y - 2], b: [178, FLOOR_Y - 2], w: 6, layer: 'back' },
      { t: 'line', a: [96, 112], b: [122, 158], w: 6, layer: 'back' },
      { t: 'line', a: [154, 88], b: [140, 176], w: 6, layer: 'back' },
      { t: 'circle', c: [160, 150], r: 17, tone: 'kitDark', layer: 'back' },
      { t: 'rect', x: 82, y: 102, w: 28, h: 7, tone: 'kit', layer: 'back' },
      { t: 'line', a: [150, 86], b: [162, 86], w: 5, tone: 'kit', layer: 'back' },
      { t: 'circle', c: [122, 158], r: 4, tone: 'kit', layer: 'back' },
    ],
    keys: [
      { hip: [98, 100], torso: -52, armN: to(156, 87, 1), legN: to(132, 154, -1), footN: 10 },
      { hip: [98, 100], torso: -52, armN: to(156, 87, 1), legN: to(118, 168, -1), footN: 20 },
      { hip: [98, 100], torso: -52, armN: to(156, 87, 1), legN: to(104, 154, -1), footN: 0 },
      { hip: [98, 100], torso: -52, armN: to(156, 87, 1), legN: to(118, 140, -1), footN: -10 },
    ],
  },
  'ex-row-erg': {
    grip: 10,
    ms: 2600,
    kit: [
      { t: 'line', a: [16, 168], b: [206, 168], w: 5, layer: 'back' },
      { t: 'circle', c: [204, 146], r: 15, tone: 'kitDark', layer: 'back' },
      { t: 'rect', x: 176, y: 140, w: 6, h: 28, rot: -20, layer: 'back' },
      { t: 'rect', x: -12, y: 8, w: 26, h: 6, at: 'hip', layer: 'back' },
      { t: 'cable', from: [196, 142], at: 'handN', layer: 'back' },
    ],
    keys: [
      { hip: [110, 156], torso: -60, armN: to(170, 142, 1), legN: to(166, 152, -1), footN: -62, hold: 0.1, move: 0.45 },
      { hip: [86, 156], torso: -76, armN: to(146, 126, 1), legN: to(166, 152, -1), footN: -62, hold: 0, move: 0.35 },
      { hip: [84, 156], torso: -104, armN: to(100, 128, 1), legN: to(166, 152, -1), footN: -62, hold: 0.1, move: 1.1 },
    ],
  },
  'ex-jump-rope': {
    ms: 700, loop: 'smooth',
    kit: [{ t: 'rope', center: [116, 92], rx: 34, ry: 94, layer: 'back' }],
    keys: [
      stand({ hip: [118, 88], armN: fk(100, 40), legN: to(120, 170, -1), footN: 30 }),
      stand({ hip: [118, 82], armN: fk(100, 40), legN: to(120, 163, -1), footN: 44 }),
    ],
  },
};

