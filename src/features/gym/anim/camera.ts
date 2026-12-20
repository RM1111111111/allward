/**
 * Picks and frames the camera for a demonstration, automatically.
 *
 * For each named angle (3/4, side, front) the clip gives a range of directions to
 * look from. Every direction in the range is tried: the camera is framed so the
 * whole figure and all the equipment stay in shot for the entire loop, then
 * scored on
 *   - what can be seen: rays from the camera to the joints that matter (head,
 *     shoulders, elbows, wrists, chest, hips, knees, feet) are tested against the
 *     clip's solid equipment (plates, rack uprights) at a dozen moments of the loop;
 *   - how readable the movement is: the near arm's bending plane and the bar's
 *     path should face the camera rather than point at it;
 *   - a comfortable height to look from, and how large the figure appears.
 * The best direction wins. Framing never changes during playback; dragging to
 * rotate re-frames for the new direction so nothing leaves the shot.
 *
 * Pure maths on three.js vectors: no renderer, so it is unit-tested.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../human/humanData';
import { skinVertices, solveBody, type Solved } from './rig';
import type { CameraAngle, CameraPreset, Clip, ClipFrame } from './types';

/** A solid that can block the view. Cylinders lie along x (barbell plates). */
export type Occluder =
  | { kind: 'cylinderX'; x0: number; x1: number; y: number; z: number; r: number }
  | { kind: 'box'; min: [number, number, number]; max: [number, number, number] };

/** Directions to try for one angle, in degrees. Azimuth 0 looks from +x (the figure's left), 90 from +z. */
export interface ViewRange {
  azimuth: [number, number][];
  elevation: [number, number];
  /** The most natural height to look from. */
  preferElevation: number;
  /** The ideal directions round the figure, if any (the closest one counts). */
  preferAzimuth?: number[];
  /**
   * Draw the equipment on the camera's side see-through (and ignore it when judging
   * what can be seen). For views that no solid position can keep clear, such as a
   * bench press from straight side-on, where the near plate sits over the chest.
   */
  seeThrough?: boolean;
}

export interface ViewDirection { azimuth: number; elevation: number }

/** Everything the camera needs about a clip, measured once over the loop. */
export interface ViewStudy {
  /** Points that must stay in shot: the figure's surface and the equipment, over the whole loop. */
  cloud: Vector3[];
  /** Per sampled moment: the joints to keep visible (with weights) and what could hide them. */
  moments: { points: { p: Vector3; w: number; side: number }[]; arms: ([Vector3, Vector3, Vector3] | null)[]; occluders: Occluder[] }[];
  /** Points on the figure only, to judge how big it appears. */
  body: Vector3[];
}

export interface ScoredView extends ViewDirection { score: number; visible: number; clarity: number }

const D2R = Math.PI / 180;
const MOMENTS = 12;
const SURFACE_STRIDE = 97;

/** Which joints matter, and how much: for arm movements the arms, for leg movements the legs. */
const KEY_POINTS: Record<'arms' | 'legs', [string, number][]> = {
  arms: [
    ['headC', 1], ['chest', 1.2], ['shoulder', 1.5], ['elbow', 1.5], ['wrist', 1.5], ['upperArm', 1], ['forearm', 1],
    ['hip', 0.6], ['knee', 0.6], ['ankle', 0.5],
  ],
  legs: [
    ['headC', 1], ['chest', 1], ['shoulder', 0.8], ['elbow', 0.5], ['wrist', 0.5],
    ['hip', 1.5], ['knee', 1.5], ['ankle', 1.2], ['thigh', 1], ['shin', 1], ['toe', 0.6],
  ],
};

export function directionOf(v: ViewDirection): Vector3 {
  const a = v.azimuth * D2R, e = v.elevation * D2R;
  return new Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
}

/** Samples the loop: the figure's surface, its key joints, the equipment's extent and its solids. */
export function studyClip(model: HumanModel, clip: Clip): ViewStudy {
  const prepared = clip.prepare(model);
  const verts: number[] = [];
  for (let v = 0; v < model.vertices; v += SURFACE_STRIDE) verts.push(v);
  const cloud: Vector3[] = [], body: Vector3[] = [];
  const moments: ViewStudy['moments'] = [];
  for (let i = 0; i < MOMENTS; i++) {
    const frame: ClipFrame = prepared.sample(i / MOMENTS);
    const pose: Solved = solveBody(model, frame.body);
    const w = skinVertices(model, pose.matrices, verts);
    for (let n = 0; n < verts.length; n++) {
      const p = new Vector3(w[n * 3], w[n * 3 + 1], w[n * 3 + 2]);
      body.push(p);
      cloud.push(p);
    }
    for (const p of clip.extent(frame)) cloud.push(p);
    const J = pose.joints;
    const points: ViewStudy['moments'][number]['points'] = [];
    const focus = clip.focus ?? 'arms';
    for (const [name, wt] of KEY_POINTS[focus]) {
      if (J[name]) { points.push({ p: J[name], w: wt, side: 0 }); continue; }
      (['.L', '.R'] as const).forEach((sd) => {
        const side = sd === '.L' ? 1 : -1;
        let p = J[name + sd];
        if (name === 'upperArm') p = J['shoulder' + sd]?.clone().lerp(J['elbow' + sd], 0.5);
        if (name === 'forearm') p = J['elbow' + sd]?.clone().lerp(J['wrist' + sd], 0.5);
        if (name === 'thigh') p = J['hip' + sd]?.clone().lerp(J['knee' + sd], 0.5);
        if (name === 'shin') p = J['knee' + sd]?.clone().lerp(J['ankle' + sd], 0.5);
        if (p) points.push({ p, w: wt, side });
      });
    }
    // The bending plane of the limbs that do the work (for a one-sided exercise, the working one only).
    const chain = focus === 'arms' ? ['shoulder', 'elbow', 'wrist'] : ['hip', 'knee', 'ankle'];
    const arms = (['.L', '.R'] as const)
      .map((sd) => chain.map((c) => J[c + sd]) as [Vector3, Vector3, Vector3])
      .map((c, i) => (clip.side && clip.side !== (i === 0 ? 1 : -1) ? null : c));
    moments.push({ points, arms, occluders: clip.occluders(frame) });
  }
  return { cloud, moments, body };
}

/** Camera axes for a direction: right, up, and towards the camera. */
function basis(d: Vector3) {
  const back = d.clone().normalize();
  const right = new Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right).normalize();
  return { right, up, back };
}

/**
 * Frames a direction: the camera distance and aim that keep every point in shot with a
 * margin, centred in the frame. `aspect` is width / height; `fov` is vertical, degrees.
 */
export function fitView(cloud: Vector3[], dir: ViewDirection, fov: number, aspect: number, margin = 0.06): CameraPreset {
  const { right: R, up: U, back: B } = basis(directionOf(dir));
  const ty = Math.tan((fov * D2R) / 2) * (1 - margin), tx = ty * aspect;
  let cx = 0, cy = 0, cz = 0;
  for (const p of cloud) { cx += p.x; cy += p.y; cz += p.z; }
  const n = Math.max(1, cloud.length);
  cx /= n; cy /= n; cz /= n;
  let dist = 3;
  for (let pass = 0; pass < 4; pass++) {
    // Distance that fits every point, then re-centre on what the camera actually sees.
    dist = 0;
    for (const p of cloud) {
      const qx = p.x - cx, qy = p.y - cy, qz = p.z - cz;
      const x = qx * R.x + qy * R.y + qz * R.z, y = qx * U.x + qy * U.y + qz * U.z, z = qx * B.x + qy * B.y + qz * B.z;
      dist = Math.max(dist, z + Math.abs(x) / tx, z + Math.abs(y) / ty);
    }
    const b = screenBounds(cloud, cx, cy, cz, R, U, B, dist);
    // Shift the aim by the off-centre amount, measured at the centre's depth.
    const sx = ((b[0] + b[1]) / 2) * dist, sy = ((b[2] + b[3]) / 2) * dist;
    cx += R.x * sx + U.x * sy; cy += R.y * sx + U.y * sy; cz += R.z * sx + U.z * sy;
  }
  return { eye: [cx + B.x * dist, cy + B.y * dist, cz + B.z * dist], target: [cx, cy, cz], fov };
}

/** Projected extent of points (x0, x1, y0, y1 as tangents) for a camera `dist` back from (cx, cy, cz). */
function screenBounds(pts: Vector3[], cx: number, cy: number, cz: number, R: Vector3, U: Vector3, B: Vector3, dist: number) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    const qx = p.x - cx, qy = p.y - cy, qz = p.z - cz;
    const depth = dist - (qx * B.x + qy * B.y + qz * B.z);
    const sx = (qx * R.x + qy * R.y + qz * R.z) / depth, sy = (qx * U.x + qy * U.y + qz * U.z) / depth;
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
  }
  return [x0, x1, y0, y1];
}

/** Where a ray from `a` to `b` first enters a solid, as a fraction of the way (or Infinity). */
export function hitFraction(a: Vector3, b: Vector3, o: Occluder): number {
  const d = b.clone().sub(a);
  if (o.kind === 'box') {
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) {
      const ai = a.getComponent(i), di = d.getComponent(i);
      if (Math.abs(di) < 1e-9) { if (ai < o.min[i] || ai > o.max[i]) return Infinity; continue; }
      let u = (o.min[i] - ai) / di, v = (o.max[i] - ai) / di;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) return Infinity;
    }
    return t0;
  }
  // Cylinder along x: within the slab x0..x1 and within radius r of its axis.
  let t0 = 0, t1 = 1;
  if (Math.abs(d.x) < 1e-9) { if (a.x < o.x0 || a.x > o.x1) return Infinity; } else {
    let u = (o.x0 - a.x) / d.x, v = (o.x1 - a.x) / d.x;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return Infinity;
  }
  const py = a.y - o.y, pz = a.z - o.z;
  const A = d.y * d.y + d.z * d.z, B = 2 * (py * d.y + pz * d.z), C = py * py + pz * pz - o.r * o.r;
  if (A < 1e-12) return C <= 0 ? t0 : Infinity;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  const r0 = Math.max(t0, (-B - s) / (2 * A)), r1 = Math.min(t1, (-B + s) / (2 * A));
  return r0 <= r1 ? r0 : Infinity;
}

/** How far a sight line must pass from any solid to count as clear (m): framing can shift a little with screen shape. */
const CLEARANCE = 0.035;

/** Which side (x) a solid is on. */
export const centreX = (o: Occluder) => (o.kind === 'cylinderX' ? (o.x0 + o.x1) / 2 : (o.min[0] + o.max[0]) / 2);

function grow(o: Occluder, by: number): Occluder {
  if (o.kind === 'cylinderX') return { ...o, x0: o.x0 - by, x1: o.x1 + by, r: o.r + by };
  return { kind: 'box', min: [o.min[0] - by, o.min[1] - by, o.min[2] - by], max: [o.max[0] + by, o.max[1] + by, o.max[2] + by] };
}

/** Scores one direction (higher is better), framed for `aspect`. */
export function scoreView(study: ViewStudy, dir: ViewDirection, range: ViewRange, fov: number, aspect: number): ScoredView {
  const cam = fitView(study.cloud, dir, fov, aspect);
  const eye = new Vector3(...cam.eye);
  const d = directionOf(dir);
  // The side of the figure nearer the camera; from straight ahead, both sides count.
  const near = Math.abs(d.x) < 0.2 ? 0 : Math.sign(d.x);
  let seen = 0, total = 0, plane = 0, planes = 0;
  for (const m of study.moments) {
    for (const { p, w, side } of m.points) {
      // Joints on the far side matter less: the body itself hides some of them anyway.
      const wt = w * (near === 0 || side === 0 || side === near ? 1 : 0.35);
      const blocked = m.occluders.some((o) => {
        if (range.seeThrough && near !== 0 && Math.sign(centreX(o)) === near) return false;
        const f = hitFraction(eye, p, grow(o, CLEARANCE));
        return f < 1 - 0.03 / eye.distanceTo(p);
      });
      total += wt;
      if (!blocked) seen += wt;
    }
    m.arms.forEach((limb, i) => {
      if (!limb) return;
      const [s, e, w] = limb;
      const side = i === 0 ? 1 : -1;
      // The near limb's plane; for a one-sided exercise, the working limb's from either side.
      if (near !== 0 && side !== near && m.arms.every(Boolean)) return;
      const n = e.clone().sub(s).cross(w.clone().sub(e));
      if (n.lengthSq() < 1e-8) return;
      plane += Math.abs(n.normalize().dot(d));
      planes++;
    });
  }
  const visible = seen / Math.max(total, 1e-9);
  const armClarity = planes ? plane / planes : 0;
  // Every clip moves in the body's front-to-back (y–z) plane: best seen from the side.
  const pathClarity = Math.abs(d.x);
  const clarity = 0.65 * armClarity + 0.35 * pathClarity;
  const height = Math.exp(-(((dir.elevation - range.preferElevation) / 14) ** 2));
  // Closeness to the angle's ideal direction (e.g. a true three-quarter, 45° round from the side).
  const ideal = range.preferAzimuth === undefined ? 1
    : Math.max(...range.preferAzimuth.map((a) => Math.exp(-(((((dir.azimuth - a + 540) % 360) - 180) / 18) ** 2))));
  // How much of the frame the figure fills.
  const { right, up, back } = basis(d);
  const [x0, x1, y0, y1] = screenBounds(study.body, cam.target[0], cam.target[1], cam.target[2], right, up, back, eye.distanceTo(new Vector3(...cam.target)));
  const ty = Math.tan((fov * D2R) / 2);
  const fill = Math.min(1, ((x1 - x0) * (y1 - y0)) / (4 * ty * ty * aspect));
  const score = 4 * visible + 1.2 * clarity + 0.6 * height + 0.6 * ideal + 0.4 * fill;
  return { ...dir, score, visible, clarity };
}

/** Tries every direction in the range (5° steps) and returns the best. */
export function bestView(study: ViewStudy, range: ViewRange, fov: number, aspect: number): ScoredView {
  let best: ScoredView | undefined;
  for (const [a0, a1] of range.azimuth) {
    for (let az = a0; az <= a1 + 1e-6; az += 5) {
      for (let el = range.elevation[0]; el <= range.elevation[1] + 1e-6; el += 5) {
        const s = scoreView(study, { azimuth: az, elevation: el }, range, fov, aspect);
        if (!best || s.score > best.score + 1e-9) best = s;
      }
    }
  }
  return best!;
}

export interface ClipViews {
  study: ViewStudy;
  views: Record<CameraAngle, ScoredView>;
}

const viewCache = new WeakMap<HumanModel, Map<string, ClipViews>>();

/** The chosen direction for each of a clip's angles. Worked out once per figure and clip. */
export function clipViews(model: HumanModel, clip: Clip): ClipViews {
  let byClip = viewCache.get(model);
  if (!byClip) { byClip = new Map(); viewCache.set(model, byClip); }
  const hit = byClip.get(clip.id);
  if (hit) return hit;
  const study = studyClip(model, clip);
  const views = {} as Record<CameraAngle, ScoredView>;
  for (const a of Object.keys(clip.views) as CameraAngle[]) views[a] = bestView(study, clip.views[a], clip.fov, clip.aspect);
  const out = { study, views };
  byClip.set(clip.id, out);
  return out;
}

/** The camera for an angle, optionally turned by the viewer (degrees), framed for `aspect`. */
export function cameraFor(cv: ClipViews, clip: Clip, angle: CameraAngle, aspect: number, turn: ViewDirection = { azimuth: 0, elevation: 0 }): CameraPreset {
  const v = cv.views[angle];
  const dir = { azimuth: v.azimuth + turn.azimuth, elevation: Math.min(80, Math.max(2, v.elevation + turn.elevation)) };
  return fitView(cv.study.cloud, dir, clip.fov, aspect);
}
