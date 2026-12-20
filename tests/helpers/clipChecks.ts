/**
 * Checks every verified exercise clip must pass, shared by the per-clip suites:
 * real bone lengths and connected joints, a seamless loop, smooth movement with no
 * long stops, nothing passing through the floor, and an automatic camera that keeps
 * the joints that matter in view.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../../src/features/gym/human/humanData';
import { rigOf, skinVertices, solveBody, type Solved } from '../../src/features/gym/anim/rig';
import { clipViews } from '../../src/features/gym/anim/camera';
import type { Clip, ClipFrame } from '../../src/features/gym/anim/types';

export interface Sampled { t: number; f: ClipFrame; s: Solved }

export function sampleClip(model: HumanModel, clip: Clip, n = 120): Sampled[] {
  const prepared = clip.prepare(model);
  return Array.from({ length: n }, (_, i) => {
    const t = i / n;
    const f = prepared.sample(t);
    return { t, f, s: solveBody(model, f.body) };
  });
}

/** Skins every vertex for a frame, cached. */
export function skinner(model: HumanModel, frames: Sampled[]) {
  const all = Uint32Array.from({ length: model.vertices }, (_, i) => i);
  const cache = new Map<number, Float32Array>();
  return (i: number) => {
    if (!cache.has(i)) cache.set(i, skinVertices(model, frames[i].s.matrices, all));
    return cache.get(i)!;
  };
}

export function expectRealBones(model: HumanModel, frames: Sampled[]) {
  const R = rigOf(model);
  const scale = new Vector3();
  for (const { s } of frames) {
    for (let b = 0; b < model.bones.length; b++) {
      new Matrix4().fromArray(s.matrices, b * 16).decompose(new Vector3(), new Quaternion(), scale);
      expect(Math.abs(scale.x - R.k)).toBeLessThan(1e-6);
      expect(Math.abs(scale.y - R.k)).toBeLessThan(1e-6);
      expect(Math.abs(scale.z - R.k)).toBeLessThan(1e-6);
      const p = model.bones[b].parent;
      if (p >= 0) {
        const pv = new Vector3(...model.bones[b].pivot);
        const own = pv.clone().applyMatrix4(new Matrix4().fromArray(s.matrices, b * 16));
        const fromParent = pv.clone().applyMatrix4(new Matrix4().fromArray(s.matrices, p * 16));
        expect(own.distanceTo(fromParent)).toBeLessThan(1e-6);
      }
    }
    for (const sd of ['.L', '.R']) {
      expect(Math.abs(s.joints['shoulder' + sd].distanceTo(s.joints['elbow' + sd]) - R.len.upperArm)).toBeLessThan(1e-4);
      expect(Math.abs(s.joints['elbow' + sd].distanceTo(s.joints['wrist' + sd]) - R.len.forearm)).toBeLessThan(1e-4);
      expect(Math.abs(s.joints['hip' + sd].distanceTo(s.joints['knee' + sd]) - R.len.thigh)).toBeLessThan(1e-4);
      expect(Math.abs(s.joints['knee' + sd].distanceTo(s.joints['ankle' + sd]) - R.len.shin)).toBeLessThan(1e-4);
    }
  }
}

/** Second difference of the main joints at 600 steps a loop (metres): no jumps or snaps. */
export function worstJerk(model: HumanModel, clip: Clip, joints: string[], fine = 600): number {
  const prepared = clip.prepare(model);
  const seq = Array.from({ length: fine + 2 }, (_, i) => {
    const s = solveBody(model, prepared.sample(i / fine).body);
    return joints.map((k) => s.joints[k]);
  });
  let worst = 0;
  for (let i = 1; i <= fine; i++) {
    seq[i].forEach((p, j) => { worst = Math.max(worst, p.clone().multiplyScalar(2).sub(seq[i - 1][j]).sub(seq[i + 1][j]).length()); });
  }
  return worst;
}

/** The longest stretch (seconds at normal speed) in which none of these joints moves, across the loop's join too. */
export function longestStill(model: HumanModel, clip: Clip, joints: string[], fine = 1000): number {
  const prepared = clip.prepare(model);
  const at = (i: number) => { const s = solveBody(model, prepared.sample(i / fine).body); return joints.map((k) => s.joints[k]); };
  let prev = at(0), still = 0, longest = 0;
  for (let i = 1; i <= fine * 2; i++) {
    const cur = at(i % fine);
    still = cur.every((p, j) => p.distanceTo(prev[j]) < 1e-7) ? still + 1 : 0;
    longest = Math.max(longest, still);
    prev = cur;
  }
  return (longest / fine) * clip.seconds;
}

/** The loop's end meets its start. */
export function expectSeamless(model: HumanModel, clip: Clip) {
  const p = clip.prepare(model);
  const a = solveBody(model, p.sample(0).body), b = solveBody(model, p.sample(0.99999).body);
  for (const k of Object.keys(a.joints)) expect(a.joints[k].distanceTo(b.joints[k])).toBeLessThan(2e-4);
}

/** Lowest skinned vertex height, split into hands and the rest of the body. */
export function lowestPoints(w: Float32Array, hand: Set<number>) {
  let body = Infinity, hands = Infinity;
  for (let v = 0; v < w.length / 3; v++) {
    const y = w[v * 3 + 1];
    if (hand.has(v)) hands = Math.min(hands, y); else body = Math.min(body, y);
  }
  return { body, hands };
}

/** Every angle's camera keeps (nearly) all the joints that matter in clear view and stays inside its range. */
export function expectGoodCamera(model: HumanModel, clip: Clip, minVisible = 0.97) {
  const cv = clipViews(model, clip);
  for (const angle of ['threeQuarter', 'side', 'front'] as const) {
    const v = cv.views[angle], r = clip.views[angle];
    expect(v.visible).toBeGreaterThanOrEqual(minVisible);
    expect(r.azimuth.some(([lo, hi]) => v.azimuth >= lo - 1e-6 && v.azimuth <= hi + 1e-6)).toBe(true);
    expect(v.elevation).toBeGreaterThanOrEqual(r.elevation[0]);
    expect(v.elevation).toBeLessThanOrEqual(r.elevation[1]);
  }
  return cv;
}
