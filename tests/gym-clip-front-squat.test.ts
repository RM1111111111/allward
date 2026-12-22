/**
 * Verification for the barbell front squat, cross-arm hold (shared checks in tests/helpers/clipSuite.ts).
 */
import { Matrix4, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { verticesOf } from '../src/features/gym/anim/rig';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { fitBackSquat } from '../src/features/gym/anim/clips/backSquat';
import {
  ANKLE_BOTTOM, CROSS, depthAt, fitFrontSquat, frontSquat, PHASES, standsFor,
} from '../src/features/gym/anim/clips/frontSquat';
import { midFeet, systemCentre } from '../src/features/gym/anim/clips/backSquat';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, frontSquat);
const { frames, skin, meshFrames, hands } = c;
const fit = fitFrontSquat(model);
const stands = standsFor(fit);
const N = frames.length;
const bottomFrame = Math.round(N * (PHASES.down + PHASES.bottom) / 2);
const checkFrames = [...new Set([...meshFrames, bottomFrame])];
const deg = (r: number) => (r * 180) / Math.PI;
const mid = (a: Vector3, b: Vector3) => a.clone().lerp(b, 0.5);
const fromBar = (w: Float32Array, v: number, bar: Vector3) => Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z);
const bones = (re: RegExp) => model.bones.map((b, i) => (re.test(b.name) ? i : -1)).filter((i) => i >= 0);
const part = (re: RegExp) => Array.from(verticesOf(model, bones(re), 0.5));
const ARM_L = part(/^(upperArm|forearm|hand|finger|thumb).*\.L$/), ARM_R = part(/^(upperArm|forearm|hand|finger|thumb).*\.R$/);
const HEAD = part(/^(head|neck)/);

/** The pose's skin normals by main bone, for inside/outside tests against a part's surface. */
function normalsOf(i: number, verts: number[]) {
  const m = frames[i].s.matrices, out = new Float32Array(verts.length * 3), n = new Vector3();
  const M = new Matrix4();
  verts.forEach((v, j) => {
    let bi = 0, bw = 0;
    for (let k = 0; k < 4; k++) if (model.skinWeight[v * 4 + k] > bw) { bw = model.skinWeight[v * 4 + k]; bi = model.skinIndex[v * 4 + k]; }
    M.fromArray(m, bi * 16);
    n.set(model.normals[v * 3], model.normals[v * 3 + 1], model.normals[v * 3 + 2]).transformDirection(M);
    out[j * 3] = n.x; out[j * 3 + 1] = n.y; out[j * 3 + 2] = n.z;
  });
  return out;
}
/** How far points of A go inside the skin of B (m): each against the nearest point of B, along its outward normal. */
function depthInto(i: number, A: number[], B: number[]) {
  const w = skin(i), nb = normalsOf(i, B);
  let deep = 0;
  for (const a of A) {
    let best = Infinity, bj = -1;
    for (let j = 0; j < B.length; j++) {
      const b = B[j], d = (w[a * 3] - w[b * 3]) ** 2 + (w[a * 3 + 1] - w[b * 3 + 1]) ** 2 + (w[a * 3 + 2] - w[b * 3 + 2]) ** 2;
      if (d < best) { best = d; bj = j; }
    }
    if (best > 0.03 ** 2) continue;
    const b = B[bj];
    const s = (w[a * 3] - w[b * 3]) * nb[bj * 3] + (w[a * 3 + 1] - w[b * 3 + 1]) * nb[bj * 3 + 1] + (w[a * 3 + 2] - w[b * 3 + 2]) * nb[bj * 3 + 2];
    deep = Math.max(deep, -s);
  }
  return deep;
}

describeClipBasics(c, {
  name: 'front squat', clip: frontSquat, primary: ['quads'], secondary: ['glutes', 'upperBack', 'abs'],
  smooth: ['hip.L', 'knee.L', 'knee.R', 'wrist.L', 'headC'], feetPlanted: true,
  // The bar rests on the shoulders: it may press in very slightly (3 mm), as it does on the back squat.
  bodyGap: -0.003,
});

describe('front squat: the cross-arm hold', () => {
  test('each hand lies on top of the bar, over the opposite shoulder, fixed to it', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!, J = s.joints;
      for (const [i, sd] of [[0, '.L'], [1, '.R']] as const) {
        const sign = i === 0 ? 1 : -1;
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
        expect(f.body.arms[i].hand).toBe('flat');
        // The hand is across the middle, on the other side, on top of the bar.
        expect(sign * s.grips[i].x).toBeLessThan(-CROSS.reach + 0.02);
        expect(s.grips[i].y).toBeGreaterThan(bar.y + BAR.r - 0.002);
        expect(Math.abs(J['wrist' + sd].x)).toBeLessThan(Math.abs(J['shoulder' + (sd === '.L' ? '.R' : '.L')].x) + 0.05);
      }
    }
  });

  test('the elbows stay high, pointing forward, at every depth', () => {
    for (const { f, s } of frames) {
      const J = s.joints;
      // The top (left) arm's elbow is above the shoulder; the lower one about level with it.
      expect(J['elbow.L'].y - J['shoulder.L'].y).toBeGreaterThan(0.08);
      expect(J['elbow.R'].y - J['shoulder.R'].y).toBeGreaterThan(-0.06);
      for (const sd of ['.L', '.R']) {
        // In front of the chest.
        expect(J['elbow' + sd].z - J['shoulder' + sd].z).toBeGreaterThan(0.15);
      }
      // The upper arms nearer level than hanging: never dropped below 30° under the horizontal.
      for (const sd of ['.L', '.R']) {
        const u = J['elbow' + sd].clone().sub(J['shoulder' + sd]).normalize();
        expect(deg(Math.asin(u.y))).toBeGreaterThan(-30);
      }
      expect(f.props.bar!.z).toBeLessThan(J['elbow.R'].z);
    }
  });

  test('the forearms cross without passing through each other, the upper arms or the head', () => {
    for (const i of checkFrames) {
      expect(depthInto(i, ARM_L, ARM_R)).toBeLessThan(0.004);
      expect(depthInto(i, ARM_R, ARM_L)).toBeLessThan(0.004);
      expect(depthInto(i, [...ARM_L, ...ARM_R], HEAD)).toBeLessThan(0.004);
    }
    // The left forearm is the one on top.
    for (const { s } of frames) {
      const l = mid(s.joints['elbow.L'], s.joints['wrist.L']), r = mid(s.joints['elbow.R'], s.joints['wrist.R']);
      expect(l.y).toBeGreaterThan(r.y);
    }
  });

  test('the bar rests on the front of the shoulders, in front of the throat, below the chin', () => {
    for (const i of checkFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let near = Infinity;
      for (let v = 0; v < model.vertices; v++) if (!hands.has(v)) near = Math.min(near, fromBar(w, v, bar));
      // Resting on the body: touching, never pressed in more than 3 mm, never floating.
      expect(near - BAR.r).toBeGreaterThan(-0.003);
      expect(near - BAR.r).toBeLessThan(0.005);
    }
    for (const { f, s } of frames) {
      const bar = f.props.bar!, J = s.joints, sh = mid(J['shoulder.L'], J['shoulder.R']);
      const up = new Vector3(0, 1, 0).applyQuaternion(f.body.orient);
      const d = bar.clone().sub(sh);
      // On top of the shoulders' front, a little above the joints, well below the head's centre.
      expect(d.dot(up)).toBeGreaterThan(0.04);
      expect(d.dot(up)).toBeLessThan(0.1);
      expect(J.headC.clone().sub(bar).dot(up)).toBeGreaterThan(0.15);
      expect(Math.abs(bar.x)).toBeLessThan(1e-6);
    }
  });
});

describe('front squat: the squat', () => {
  test('the weight of body and bar stays over the middle of the feet, and so does the bar', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!, cc = systemCentre(s, bar), m = midFeet(s);
      expect(Math.abs(cc.x - m.x)).toBeLessThan(0.005);
      expect(Math.abs(cc.z - m.z)).toBeLessThan(0.01);
      expect(Math.abs(bar.z - m.z)).toBeLessThan(0.08);
    }
  });

  test('reaches parallel, standing tall at the top', () => {
    const J = frames[bottomFrame].s.joints;
    expect(depthAt(bottomFrame / N)).toBeGreaterThan(0.99);
    for (const sd of ['.L', '.R']) expect(Math.abs(J['hip' + sd].y - J['knee' + sd].y)).toBeLessThan(0.012);
    expect(frames[0].s.knee[0]).toBeLessThan(6);
  });

  test('the trunk stays more upright than in the back squat, and the back never rounds', () => {
    const lean = (q: { f: { body: { orient: import('three').Quaternion } } }) => deg(new Vector3(0, 1, 0).angleTo(new Vector3(0, 1, 0).applyQuaternion(q.f.body.orient)));
    const most = Math.max(...frames.map(lean));
    expect(most).toBeLessThan(deg(fitBackSquat(model).lean) - 2);
    expect(most).toBeGreaterThan(12);
    for (const { f } of frames) for (const a of f.body.spine) expect(a).toBeGreaterThanOrEqual(0);
  });

  test('the knees travel forward and out over the toes, never caving in, heels down', () => {
    const J0 = frames[0].s.joints;
    for (const { t, s } of frames) {
      for (const sd of ['.L', '.R']) {
        const sign = sd === '.L' ? 1 : -1;
        const k = s.joints['knee' + sd].clone().sub(s.joints['ankle' + sd]).setY(0);
        const toes = s.joints['toe' + sd].clone().sub(s.joints['heel' + sd]).setY(0).normalize();
        if (depthAt(t) > 0.5) expect(deg(k.angleTo(toes))).toBeLessThan(10);
        expect(sign * (s.joints['knee' + sd].x - J0['knee' + sd].x)).toBeGreaterThan(-0.002);
        expect(s.joints['heel' + sd].distanceTo(J0['heel' + sd])).toBeLessThan(1e-6);
      }
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeLessThan(130);
        expect(s.ankle[i]).toBeLessThan(42);
        expect(s.elbow[i]).toBeLessThan(130);
        expect(s.wristBend[i]).toBeLessThan(35);
        expect(Math.abs(s.wristTwist[i])).toBeLessThan(65);
      }
    }
    expect(Math.abs(frames[bottomFrame].s.ankle[0] - ANKLE_BOTTOM)).toBeLessThan(1.5);
  });

  test('lowers more slowly than it rises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.15 * (PHASES.up - PHASES.bottom));
  });

  test('the safety arms sit just below the bar at the bottom, the hooks just below it standing', () => {
    const lowest = Math.min(...frames.map((f) => f.f.props.bar!.y));
    expect(lowest - BAR.r - stands.safety).toBeGreaterThan(0.04);
    expect(lowest - BAR.r - stands.safety).toBeLessThan(0.1);
    const top = frames[0].f.props.bar!.y;
    expect(top - frames[0].f.props.hooks!).toBeGreaterThan(0.02);
    expect(top - frames[0].f.props.hooks!).toBeLessThan(0.08);
  });

  test('says on screen which hold it shows', () => {
    expect(frontSquat.note).toMatch(/cross-arm hold/);
  });
});
