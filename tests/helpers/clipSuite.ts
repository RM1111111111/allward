/**
 * The checks every exercise clip must pass, as one block of tests, so a clip's own suite only
 * adds what is particular to that exercise:
 *
 *  - bones keep their real lengths and every joint stays connected;
 *  - the loop is seamless, moves smoothly (no jumps or snaps) and never stops for long;
 *  - nothing passes through the floor, and (optionally) the feet stay planted;
 *  - the equipment held or used never passes through the body, and the hands hold it without
 *    sinking into it;
 *  - every camera angle keeps the joints that matter in clear view;
 *  - the highlighted muscles are the exercise guide's, on real muscle regions, and the clip
 *    is registered as verified.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../../src/features/gym/anim/rig';
import { BAR } from '../../src/features/gym/anim/clips/benchPress';
import { ezClearance } from '../../src/features/gym/anim/clips/ezBar';
import { EXERCISE_ASSETS } from '../../src/features/gym/anim/registry';
import { modelFor } from '../../src/features/gym/anim/seated';
import type { Clip, ClipFrame, KitLayout } from '../../src/features/gym/anim/types';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, type Sampled, sampleClip, skinner, worstJerk,
} from './clipChecks';

/** How far a point is outside a dumbbell (handle and heads; negative inside). */
export function dumbbellClearance(p: Vector3, at: Vector3, axis: Vector3, d: NonNullable<KitLayout['dumbbell']>): number {
  const v = p.clone().sub(at);
  const u = Math.abs(v.dot(axis)), r = v.addScaledVector(axis, -v.dot(axis)).length();
  const a0 = d.handle / 2, a1 = a0 + d.headW;
  // The heads: a cylinder from a0 to a1 along the axis.
  const du = u < a0 ? a0 - u : u > a1 ? u - a1 : -Math.min(u - a0, a1 - u);
  const dr = r - d.headR;
  const head = du < 0 && dr < 0 ? Math.max(du, dr) : Math.hypot(Math.max(du, 0), Math.max(dr, 0));
  // The handle: a thin bar between the heads.
  const handle = u <= a0 ? r - 0.016 : Math.hypot(u - a0, Math.max(r - 0.016, 0));
  return Math.min(head, handle);
}

/** How far a point is outside the barbell's shaft between the collars (m; negative inside). */
export const barClearance = (p: Vector3, bar: Vector3) =>
  Math.abs(p.x - bar.x) > BAR.collar ? Infinity : Math.hypot(p.y - bar.y, p.z - bar.z) - BAR.r;

/** Clearance of a point from everything the clip holds at this moment. */
export function heldClearance(p: Vector3, f: ClipFrame, kit?: KitLayout): number {
  let m = Infinity;
  if (f.props.bar) m = Math.min(m, barClearance(p, f.props.bar));
  if (f.props.ez) m = Math.min(m, ezClearance(p, f.props.ez.at, f.props.ez.w));
  if (f.props.dumbbells && kit?.dumbbell) for (const d of f.props.dumbbells) m = Math.min(m, dumbbellClearance(p, d.at, d.axis, kit.dumbbell));
  return m;
}

export interface ClipSuite {
  name: string;
  clip: Clip;
  /** Expected guide muscles. */
  primary: string[];
  secondary: string[];
  /** Joints whose path must be smooth, and that must never all stop for long. */
  smooth: string[];
  still?: string[];
  stillLimit?: number;
  /** Feet stay flat on the floor all the way (within 6 mm). */
  feetPlanted?: boolean;
  /** Smallest gap between the body (not the hands) and held equipment (m). */
  bodyGap?: number;
  /** Extra per-vertex check, run on the sampled mesh frames (e.g. a bench that must not be entered). */
  surfaces?: (p: Vector3, f: ClipFrame, kit: KitLayout | undefined) => number;
  surfaceGap?: number;
  /** Vertices exempt from `surfaces` (those meant to touch it, e.g. the back on a bench). */
  surfaceExempt?: Set<number>;
}

export interface SuiteContext {
  model: HumanModel;
  frames: Sampled[];
  skin: (i: number) => Float32Array;
  meshFrames: number[];
  hands: Set<number>;
  kit: KitLayout | undefined;
}

export function clipContext(base: HumanModel, clip: Clip, n = 120): SuiteContext {
  // The figure the renderer draws for this clip (its own body variant, if it has one).
  const model = modelFor(base, clip);
  const frames = sampleClip(model, clip, n);
  const R = rigOf(model);
  const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((b) => R.bone[b + sd]);
  const hands = new Set(Array.from(verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.1)));
  const meshFrames = Array.from({ length: n / 8 }, (_, i) => i * 8).concat([Math.round(n * 0.3), Math.round(n * 0.45), Math.round(n * 0.6)]);
  return { model, frames, skin: skinner(model, frames), meshFrames: [...new Set(meshFrames)].sort((a, b) => a - b), hands, kit: clip.prepare(model).kit ?? clip.kit };
}

export function describeClipBasics(c: SuiteContext, o: ClipSuite) {
  const { model, frames, skin, meshFrames, hands, kit } = c;
  const R = rigOf(model);
  const feet = Array.from(verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5));

  describe(`${o.name}: shared checks`, () => {
    test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

    test('the loop is seamless, smooth, and never stops for long', () => {
      expectSeamless(model, o.clip);
      expect(worstJerk(model, o.clip, o.smooth)).toBeLessThan(0.002);
      expect(longestStill(model, o.clip, o.still ?? o.smooth.slice(0, 2))).toBeLessThan(o.stillLimit ?? 0.35);
    });

    test('nothing passes through the floor' + (o.feetPlanted ? ', and the feet stay planted' : ''), () => {
      for (const i of meshFrames) {
        const w = skin(i);
        let body = Infinity;
        for (let v = 0; v < model.vertices; v++) body = Math.min(body, w[v * 3 + 1]);
        expect(body).toBeGreaterThan(-0.004);
        if (o.feetPlanted) {
          let foot = Infinity;
          for (const v of feet) foot = Math.min(foot, w[v * 3 + 1]);
          expect(Math.abs(foot)).toBeLessThan(0.006);
        }
      }
      if (o.feetPlanted) {
        const a0 = frames[0].s.joints;
        for (const { s } of frames) for (const k of ['ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(a0[k])).toBeLessThan(0.004);
      }
    });

    const holds = !!(frames[0].f.props.bar || frames[0].f.props.dumbbells || frames[0].f.props.ez);
    (holds ? test : test.skip)('held equipment never passes through the body, and the hands do not sink into it', () => {
      for (const i of meshFrames) {
        const w = skin(i), f = frames[i].f;
        let body = Infinity, hand = Infinity;
        for (let v = 0; v < model.vertices; v++) {
          const c2 = heldClearance(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), f, kit);
          if (hands.has(v)) hand = Math.min(hand, c2); else body = Math.min(body, c2);
        }
        expect(body).toBeGreaterThan(o.bodyGap ?? 0.004);
        expect(hand).toBeGreaterThan(-0.006);
      }
    });

    (o.surfaces ? test : test.skip)('the body rests on the equipment without passing into it', () => {
      for (const i of meshFrames) {
        const w = skin(i), f = frames[i].f;
        let worst = Infinity;
        for (let v = 0; v < model.vertices; v++) {
          if (o.surfaceExempt?.has(v)) continue;
          worst = Math.min(worst, o.surfaces!(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), f, kit));
        }
        expect(worst).toBeGreaterThan(o.surfaceGap ?? -0.006);
      }
    });

    test('every camera angle keeps the joints that matter in clear view', () => { expectGoodCamera(model, o.clip); });

    test('highlights the guide\'s muscles, on real muscle regions, and is registered as verified', () => {
      const a = EXERCISE_ASSETS[o.clip.id];
      expect(a.status).toBe('verified');
      expect(a.clip).toBe(o.clip);
      expect(a.primary).toEqual(o.primary);
      expect(a.secondary).toEqual(o.secondary);
      // (The heart and lungs, for cardio, are not drawn on the figure: the guide names them in words.)
      for (const m of [...a.primary, ...a.secondary]) if (m !== 'heart') expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
      expect([...a.primary, ...a.secondary].filter((m) => m !== 'heart').length).toBeGreaterThan(0);
    });
  });
}

/** Angle between two vectors, degrees. */
export const angleDeg = (a: Vector3, b: Vector3) => (a.angleTo(b) * 180) / Math.PI;
/** Middle of two joints. */
export const mid = (s: Sampled['s'], a: string, b: string) => s.joints[a].clone().lerp(s.joints[b], 0.5);
