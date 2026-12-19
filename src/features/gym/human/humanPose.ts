/**
 * Poses the human figure to match a demo frame.
 *
 * The demo rig (demoRig + demoArt's lift to 3D) says where the hips, shoulders,
 * elbows, hands, knees, ankles, toes and head are. Here the figure's own skeleton
 * is turned to match: the torso and head are aimed, each arm and leg is solved
 * with its own bone lengths (two-bone IK), and the fingers close round anything
 * held. The result is one 4×4 matrix per bone, for skinning.
 *
 * World space here ("W") is the demo's 3D space with y flipped so that y is up:
 * W = (x, −y, z). x is forward in side views, z is across.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONES, FLOOR_Y } from '../demoRig';
import type { Skel } from '../demoArt';
import type { HumanModel, V3 } from './humanData';

/** Model units to demo units. */
export const HUMAN_SCALE = 9.3;
/** How far in standing demos the rig's ankle sits above the floor. */
const RIG_ANKLE_HEIGHT = 5;

export const toW = (p: V3): Vector3 => new Vector3(p[0], -p[1], p[2]);
export const fromW = (v: Vector3): V3 => [v.x, -v.y, v.z];
const vec = (p: V3) => new Vector3(p[0], p[1], p[2]);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Rotation taking the frame (d0 along y, s0 towards x) onto (d1, s1). */
export function aim(d0: Vector3, s0: Vector3, d1: Vector3, s1: Vector3): Quaternion {
  const frame = (d: Vector3, s: Vector3) => {
    const y = d.clone().normalize();
    const x = s.clone().sub(y.clone().multiplyScalar(s.dot(y)));
    if (x.lengthSq() < 1e-10) x.set(1, 0, 0).sub(y.clone().multiplyScalar(y.x));
    x.normalize();
    const z = new Vector3().crossVectors(x, y);
    return new Matrix4().makeBasis(x, y, z);
  };
  const m = frame(d1, s1).multiply(frame(d0, s0).transpose());
  return new Quaternion().setFromRotationMatrix(m);
}

const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Two-bone reach: where the middle joint goes, bending towards `pole`. */
export function reach(root: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3): { mid: Vector3; end: Vector3 } {
  const d = target.clone().sub(root);
  // Soft reach: the last few percent of extension is approached gradually, so a limb
  // straightening (standing up, locking out a press) eases into place instead of snapping.
  const full = l1 + l2, soft = full * 0.05, knee = full - soft;
  let L = d.length();
  if (L > knee) L = knee + soft * (1 - Math.exp(-(L - knee) / soft));
  L = clamp(L, Math.abs(l1 - l2) + 0.01, full - 0.01);
  const dh = d.lengthSq() > 1e-9 ? d.normalize() : new Vector3(0, -1, 0);
  const a = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1));
  const p = pole.clone().sub(root);
  p.sub(dh.clone().multiplyScalar(p.dot(dh)));
  if (p.lengthSq() < 1e-9) p.set(1, 0, 0).sub(dh.clone().multiplyScalar(dh.x));
  p.normalize();
  const mid = root.clone().add(dh.clone().multiplyScalar(Math.cos(a) * l1)).add(p.multiplyScalar(Math.sin(a) * l1));
  return { mid, end: root.clone().add(dh.multiplyScalar(L)) };
}

export interface HumanPose {
  /** One column-major 4×4 matrix per bone (model rest space → W). */
  matrices: Float32Array;
  /** Where each hand actually grips, in demo space: [near arm, far arm] (the rig's arm order). */
  grips: [V3, V3];
}

interface Rest {
  bone: Record<string, number>;
  hipC: Vector3; shoulderC: Vector3; up: Vector3; fwd: Vector3; left: Vector3;
  spineBelow: number; spineAbove: number;
}

const restCache = new WeakMap<HumanModel, Rest>();
function restOf(m: HumanModel): Rest {
  const hit = restCache.get(m);
  if (hit) return hit;
  const L = m.landmarks;
  const hipC = vec(L.hipC), shoulderC = vec(L.shoulderC);
  const up = shoulderC.clone().sub(hipC).normalize();
  const fwd = new Vector3(0, 0, 1).sub(up.clone().multiplyScalar(up.z)).normalize();
  const left = new Vector3().crossVectors(up, fwd);
  const bone: Record<string, number> = {};
  m.bones.forEach((b, i) => (bone[b.name] = i));
  const s5 = vec(m.bones[bone.spine05].pivot);
  const r: Rest = {
    bone, hipC, shoulderC, up, fwd, left,
    spineBelow: s5.clone().sub(hipC).dot(up) * HUMAN_SCALE,
    spineAbove: shoulderC.clone().sub(s5).dot(up) * HUMAN_SCALE,
  };
  restCache.set(m, r);
  return r;
}

/** Scale by f along unit axis a (and 1 across it). */
function axisScale(a: Vector3, f: number): Matrix4 {
  const k = f - 1;
  return new Matrix4().set(
    1 + k * a.x * a.x, k * a.x * a.y, k * a.x * a.z, 0,
    k * a.y * a.x, 1 + k * a.y * a.y, k * a.y * a.z, 0,
    k * a.z * a.x, k * a.z * a.y, 1 + k * a.z * a.z, 0,
    0, 0, 0, 1,
  );
}

const axisAngle = (axis: Vector3, angle: number) => new Quaternion().setFromAxisAngle(axis.clone().normalize(), angle);

export interface PoseOptions {
  /** Close the hands round a bar or handle. */
  holding: boolean;
  /** There is a floor at FLOOR_Y: feet and hands near it rest on it. */
  floor: boolean;
}

/** How close to the floor (demo units) a rig hand or toe must be to count as resting on it. */
const ON_FLOOR = 9;
const TOE_ON_FLOOR = 3.5;

export function poseHuman(m: HumanModel, s: Skel, opts: PoseOptions): HumanPose {
  const { holding, floor } = opts;
  const floorW = -FLOOR_Y;
  const R = restOf(m);
  const L = m.landmarks;
  const k = HUMAN_SCALE;
  const n = m.bones.length;
  const Q: Quaternion[] = new Array(n);
  const S: Matrix4[] = new Array(n);
  const M: Matrix4[] = new Array(n);
  const id = new Matrix4();

  // ── Torso ──
  const hip = toW(s.hip), top = toW(s.top);
  const up = top.clone().sub(hip).normalize();
  const fwdRaw = new Vector3(s.fwd[0], -s.fwd[1], s.fwd[2]);
  const fwd = fwdRaw.sub(up.clone().multiplyScalar(fwdRaw.dot(up))).normalize();
  const left = new Vector3().crossVectors(up, fwd);
  const qTorso = aim(R.up, R.left, up, left);
  const torsoLen = top.distanceTo(hip);
  const spineF = clamp((torsoLen - R.spineBelow) / R.spineAbove, 0.9, 1.12);
  const spineS = axisScale(R.up, spineF);

  // ── Head ──
  const headUp = new Vector3(s.headUp[0], -s.headUp[1], s.headUp[2]).normalize();
  const face = new Vector3(s.face[0], -s.face[1], s.face[2]);
  const headLeft = new Vector3().crossVectors(headUp, face).normalize();
  const qHead = aim(new Vector3(0, 1, 0), new Vector3(1, 0, 0), headUp, headLeft);

  // Which rig limb is the figure's left: the one on the +left side of the body.
  const isLeft = (root: V3) => toW(root).sub(hip).dot(left) > 0;

  const pivotOf = (b: number) => vec(m.bones[b].pivot);
  const posed = (b: number): Vector3 => {
    const parent = m.bones[b].parent;
    if (parent < 0) return hip.clone().add(pivotOf(b).sub(R.hipC).multiplyScalar(k).applyQuaternion(qTorso));
    return pivotOf(b).applyMatrix4(M[parent]);
  };
  const build = (b: number) => {
    const P = posed(b);
    const mat = new Matrix4().makeTranslation(P.x, P.y, P.z)
      .multiply(new Matrix4().makeRotationFromQuaternion(Q[b]))
      .multiply(S[b] ?? id)
      .multiply(new Matrix4().makeScale(k, k, k))
      .multiply(new Matrix4().makeTranslation(-m.bones[b].pivot[0], -m.bones[b].pivot[1], -m.bones[b].pivot[2]));
    M[b] = mat;
  };
  const set = (name: string, q: Quaternion, sc?: Matrix4) => {
    const b = R.bone[name];
    Q[b] = q; if (sc) S[b] = sc;
    build(b);
  };

  set('hips', qTorso);
  for (const b of ['spine05', 'spine04', 'spine03', 'spine02', 'spine01']) set(b, qTorso, spineS);
  set('neck', qTorso.clone().slerp(qHead, 0.5));
  set('head', qHead);

  const grips: [V3, V3] = [[0, 0, 0], [0, 0, 0]];

  // ── Arms ──
  s.arms.forEach((arm, i) => {
    const sd = isLeft(arm.root) ? '.L' : '.R';
    const sh0 = vec(L['shoulder' + sd]), el0 = vec(L['elbow' + sd]), wr0 = vec(L['wrist' + sd]), gr0 = vec(L['grip' + sd]);
    const u0 = el0.clone().sub(sh0).normalize(), f0 = wr0.clone().sub(el0).normalize();
    const n0 = new Vector3().crossVectors(u0, f0).normalize();
    const rigShoulder = toW(arm.root), rigElbow = toW(arm.mid), rigHand = toW(arm.end);
    // Elbow hinge axis. With the elbow clearly bent it is fixed by the bend itself; as the arm
    // straightens that becomes undefined (and could flip), so it fades to the rest hinge carried
    // round with the upper arm (a swing with no twist), which changes smoothly.
    const uW = u0.clone().applyQuaternion(qTorso), nW = n0.clone().applyQuaternion(qTorso);
    const bendOf = (du: Vector3, df: Vector3) => {
      const c = new Vector3().crossVectors(du, df);
      const ref = nW.clone().applyQuaternion(new Quaternion().setFromUnitVectors(uW, du));
      const w = 1 - Math.min(1, c.length() / 0.6);
      return c.add(ref.multiplyScalar(0.6 * w * w + 0.05)).normalize();
    };
    // Shoulder girdle follows the arm part of the way (the shoulder blade turns as the arm rises).
    const du0 = rigElbow.clone().sub(rigShoulder).normalize(), df0 = rigHand.clone().sub(rigElbow).normalize();
    // Only where the arm points matters to the shoulder blade, not its twist.
    // It follows the shoulder-to-hand direction, which moves smoothly even while the elbow
    // swings quickly out of a straight arm.
    const reachRest = wr0.clone().sub(sh0).normalize().applyQuaternion(qTorso);
    const reachNow = rigHand.clone().sub(rigShoulder).normalize();
    const qArmRough = new Quaternion().setFromUnitVectors(reachRest, reachNow).multiply(qTorso);
    set('clavicle' + sd, qTorso.clone().slerp(qArmRough, 0.12));
    set('shoulder' + sd, qTorso.clone().slerp(qArmRough, 0.35));
    const root = posed(R.bone['upperArm' + sd]);
    const gripOff = gr0.distanceTo(wr0) * k;
    const lu0 = sh0.distanceTo(el0) * k, lf0 = el0.distanceTo(wr0) * k;
    const f = clamp((BONES.upperArm + BONES.forearm - gripOff) / (lu0 + lf0), 0.88, 1.12);
    // A hand on the floor lies flat, fingers forward, the heel of the hand under the shoulder line.
    // How flat the hand is: fades in as an empty hand comes down onto the floor.
    const flatW = floor && !holding
      ? smoothstep(FLOOR_Y - ON_FLOOR * 1.6, FLOOR_Y - ON_FLOOR * 0.6, arm.end[1]) * (1 - smoothstep(0.05, 0.35, du0.y))
      : 0;
    const flat = flatW > 0;
    // Fingers point along the arm's direction across the floor (towards the feet for arms by the
    // sides), or towards the head when the arm comes straight down (push-ups); blended, so it never snaps.
    const flat2 = (v: Vector3) => new Vector3(v.x, 0, v.z);
    const flatDir = flat2(rigHand.clone().sub(rigShoulder).normalize()).multiplyScalar(2).add(flat2(up).multiplyScalar(0.5));
    if (flatDir.lengthSq() < 1e-6) flatDir.set(1, 0, 0);
    flatDir.normalize();
    const wristFree = rigHand.clone().sub(df0.clone().multiplyScalar(gripOff));
    const wristTarget = flat
      ? wristFree.lerp(new Vector3(rigHand.x, floorW + 1.6, rigHand.z).sub(flatDir.clone().multiplyScalar(gripOff * 0.5)), flatW)
      : wristFree;
    // Bend towards the rig's elbow measured from the rig's shoulder, nudged outwards (away from
    // the neck) so a nearly straight arm keeps its elbow pointing out, as real elbows do.
    const out = root.clone().sub(posed(R.bone.neck)); out.sub(up.clone().multiplyScalar(out.dot(up))).normalize();
    const pole = root.clone().add(rigElbow.clone().sub(rigShoulder)).add(out.multiplyScalar(lu0 * 0.12));
    const { mid, end } = reach(root, wristTarget, lu0 * f, lf0 * f, pole);
    const du = mid.clone().sub(root).normalize(), df = end.clone().sub(mid).normalize();
    const bend = bendOf(du, df);
    set('upperArm' + sd, aim(u0, n0, du, bend), axisScale(u0, f));
    const qFore = aim(f0, n0, df, bend);
    set('forearm' + sd, qFore, axisScale(f0, f));
    if (flat) {
      // Rest hand direction and palm normal (the palm faces the body's midline in the rest pose).
      const h0 = vec(L['fingerTip' + sd]).sub(wr0).normalize();
      const across = vec(L['index' + sd]).sub(vec(L['pinky' + sd]));
      const palm0 = new Vector3().crossVectors(h0, across).normalize().multiplyScalar(sd === '.L' ? 1 : -1);
      set('hand' + sd, qFore.clone().slerp(aim(h0, palm0, flatDir, new Vector3(0, -1, 0)), flatW));
    } else set('hand' + sd, qFore);
    const qHand = Q[R.bone['hand' + sd]];
    const curl = holding ? 1.25 : 0.4 + (0.06 - 0.4) * flatW;
    set('thumb' + sd, axisAngle(bend, -curl * 0.45).multiply(qHand.clone()));
    set('fingers' + sd, axisAngle(bend, -curl).multiply(qHand.clone()));
    set('fingerTips' + sd, axisAngle(bend, -curl * 2.1).multiply(qHand.clone()));
    grips[i] = fromW(gr0.applyMatrix4(M[R.bone['hand' + sd]]));
  });

  // ── Legs ──
  const ankleLift = (L['ankle.L'][1] - L.sole[1]) * k - RIG_ANKLE_HEIGHT;
  for (const leg of s.legs) {
    const sd = isLeft(leg.root) ? '.L' : '.R';
    const hp0 = vec(L['hip' + sd]), kn0 = vec(L['knee' + sd]), an0 = vec(L['ankle' + sd]);
    const t0 = kn0.clone().sub(hp0).normalize(), s0 = an0.clone().sub(kn0).normalize();
    const n0 = new Vector3().crossVectors(t0, s0).normalize();
    const root = posed(R.bone['thigh' + sd]);
    const lt0 = hp0.distanceTo(kn0) * k, ls0 = kn0.distanceTo(an0) * k;
    const f = clamp((BONES.thigh + BONES.shin) / (lt0 + ls0), 0.88, 1.12);
    const toe = toW(leg.tip).sub(toW(leg.end));
    const solve = (target: Vector3) => {
      // Bend towards the rig's knee measured from the rig's own hip (the 3D hips are wider),
      // leaning forward a touch so a nearly straight leg keeps its knee facing ahead.
      const pole = root.clone().add(toW(leg.mid).sub(toW(leg.root))).add(fwd.clone().multiplyScalar(lt0 * 0.06));
      const { mid, end } = reach(root, target, lt0 * f, ls0 * f, pole);
      const dt = mid.clone().sub(root).normalize(), ds = end.clone().sub(mid).normalize();
      const bend = new Vector3().crossVectors(dt, ds).add(left.clone().multiplyScalar(0.1)).normalize();
      set('thigh' + sd, aim(t0, n0, dt, bend), axisScale(t0, f));
      set('shin' + sd, aim(s0, n0, ds, bend), axisScale(s0, f));
      set('foot' + sd, aim(new Vector3(0, 0, 1), new Vector3(1, 0, 0), toe.lengthSq() > 1e-6 ? toe : fwd, bend));
    };
    const target = toW(leg.end).add(new Vector3(0, ankleLift, 0));
    solve(target);
    // Feet the rig puts on the floor land exactly on it (heel or toes, whichever is lower).
    const toeHeight = FLOOR_Y - Math.max(leg.tip[1], leg.end[1]);
    // Contact fades in and out smoothly as the rig's foot nears the floor, so a foot never snaps down.
    const contact = 1 - smoothstep(TOE_ON_FLOOR * 0.4, TOE_ON_FLOOR, Math.abs(toeHeight));
    if (floor && contact > 0) {
      const footM = M[R.bone['foot' + sd]];
      const low = Math.min(vec(L['heel' + sd]).applyMatrix4(footM).y, vec(L['toeTip' + sd]).applyMatrix4(footM).y);
      solve(target.add(new Vector3(0, (floorW - low) * contact, 0)));
      // A straight leg that still cannot reach: point the foot a little more until the toes touch.
      const footB = R.bone['foot' + sd];
      const ankle = vec(L['ankle' + sd]).applyMatrix4(M[footB]);
      const tip = vec(L['toeTip' + sd]).applyMatrix4(M[footB]);
      const gap = (tip.y - floorW) * contact;
      if (gap > 0) {
        const v = tip.clone().sub(ankle);
        const want = v.clone().add(new Vector3(0, -gap, 0)).setLength(v.length());
        Q[footB] = new Quaternion().setFromUnitVectors(v.normalize(), want.normalize()).multiply(Q[footB]);
        build(footB);
      }
    }
  }

  // Anything not set follows its parent.
  for (let b = 0; b < n; b++) if (!M[b]) { Q[b] = Q[m.bones[b].parent] ?? qTorso; build(b); }

  const matrices = new Float32Array(n * 16);
  M.forEach((mat, b) => matrices.set(mat.elements, b * 16));
  return { matrices, grips };
}

/** Skin one rest vertex with the pose (used by tests; the renderer skins on the GPU). */
export function skinVertex(m: HumanModel, pose: HumanPose, v: number): Vector3 {
  const p = new Vector3(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]);
  const out = new Vector3();
  const mat = new Matrix4();
  for (let j = 0; j < 4; j++) {
    const w = m.skinWeight[v * 4 + j] / 255;
    if (!w) continue;
    mat.fromArray(pose.matrices, m.skinIndex[v * 4 + j] * 16);
    out.add(p.clone().applyMatrix4(mat).multiplyScalar(w));
  }
  return out;
}
