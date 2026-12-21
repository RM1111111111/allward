/**
 * Verification for the kneeling cable crunch (shared checks in tests/helpers/clipSuite.ts).
 */
import { Matrix4, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf } from '../src/features/gym/anim/rig';
import { cablePulley, ROPE } from '../src/features/gym/anim/clips/cableRope';
import { cableCrunch, crunchAt, fitCableCrunch, MAT, PHASES } from '../src/features/gym/anim/clips/cableCrunch';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const R = rigOf(model);
const c = clipContext(model, cableCrunch);
const { frames, skin, meshFrames, hands } = c;
const f = fitCableCrunch(model);
const pulley = cablePulley(f.column);
const topIndex = frames.reduce((b, x, i) => (crunchAt(x.t) < crunchAt(frames[b].t) ? i : b), 0);
const bottomIndex = frames.reduce((b, x, i) => (crunchAt(x.t) > crunchAt(frames[b].t) ? i : b), 0);
const deg = (r: number) => (r * 180) / Math.PI;
/** The trunk's tilt forward from upright: hips' middle to the shoulders' middle (degrees). */
const tilt = (s: (typeof frames)[0]['s']) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};

describeClipBasics(c, {
  name: 'cable crunch', clip: cableCrunch, primary: ['abs'], secondary: ['obliques'],
  smooth: ['shoulder.L', 'headC', 'elbow.L', 'wrist.L'],
});

describe('cable crunch: kneeling', () => {
  test('knees and feet stay put on the mat, the thighs upright under the hips', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['knee.L', 'knee.R', 'ankle.L', 'ankle.R', 'hip.L', 'hip.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.008);
      const th = s.joints['hip.L'].clone().sub(s.joints['knee.L']);
      expect(deg(Math.atan2(Math.abs(th.z), th.y))).toBeLessThan(6);
      expect(s.knee[0]).toBeGreaterThan(80);
      expect(s.knee[0]).toBeLessThan(100);
    }
  });

  test('knees and the tops of the feet rest on the mat, nothing sinks into it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) low = Math.min(low, w[v * 3 + 1]);
      expect(Math.abs(low - MAT.thick)).toBeLessThan(0.007);
    }
    for (const a of f.ankles) expect(a.y).toBeLessThan(0.12);
  });
});

describe('cable crunch: the curl', () => {
  test('the trunk curls down from a slight lean to well forward', () => {
    expect(tilt(frames[topIndex].s)).toBeGreaterThan(5);
    expect(tilt(frames[topIndex].s)).toBeLessThan(25);
    expect(tilt(frames[bottomIndex].s)).toBeGreaterThan(45);
  });

  test('it is a curl of the spine, not just a bow from the hips', () => {
    const b = frames[bottomIndex].f.body, t = frames[topIndex].f.body;
    const flex = (g: typeof b) => -g.spine.reduce((a, x) => a + x, 0);
    expect(deg(flex(b) - flex(t))).toBeGreaterThan(40);
  });

  test('the hands stay by the head, the elbows coming down in front towards the thighs', () => {
    for (const { s } of frames) {
      const H = new Matrix4().fromArray(s.matrices, R.bone.head * 16);
      const inv = H.clone().invert();
      const g0 = s.grips[0].clone().applyMatrix4(inv);
      const ref = frames[0].s.grips[0].clone().applyMatrix4(new Matrix4().fromArray(frames[0].s.matrices, R.bone.head * 16).invert());
      expect(g0.distanceTo(ref)).toBeLessThan(0.05);
      expect(s.grips[0].distanceTo(s.joints.headC)).toBeLessThan(0.2);
    }
    const t = frames[topIndex].s.joints, b = frames[bottomIndex].s.joints;
    expect(b['elbow.L'].y).toBeLessThan(t['elbow.L'].y - 0.3);
    expect(b['elbow.L'].y).toBeLessThan(b['hip.L'].y);
  });

  test('the wrists stay firm, and it uncurls more slowly than it curls', () => {
    for (const { s } of frames) for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(30);
    expect(PHASES.up - PHASES.squeeze).toBeGreaterThan(PHASES.down - PHASES.top);
  });
});

describe('cable crunch: the rope and the column', () => {
  test('both hands stay fixed on the rope; each strand keeps its length; the cable taut to a high pulley', () => {
    expect(f.column.pulleyY).toBeGreaterThan(1.8);
    for (const { s, f: fr } of frames) {
      const r = fr.props.rope!;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
        expect(r.clip.distanceTo(fr.body.arms[i].grip)).toBeCloseTo(ROPE.strand, 6);
      }
      expect(pulley.distanceTo(r.clip)).toBeGreaterThanOrEqual(f.column.rest - 1e-9);
    }
  });

  test('the rope never passes through the head or body, and the body stays clear of the column', () => {
    for (const i of meshFrames) {
      const w = skin(i), r = frames[i].f.props.rope!;
      for (let v = 0; v < model.vertices; v++) {
        expect(w[v * 3 + 2]).toBeLessThan(f.column.z - 0.1);
        if (hands.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        expect(p.distanceTo(r.clip)).toBeGreaterThan(0.03);
        for (const via of r.via) {
          const ab = via.clone().sub(r.clip);
          const u = Math.min(1, Math.max(0, p.clone().sub(r.clip).dot(ab) / ab.lengthSq()));
          expect(p.distanceTo(r.clip.clone().addScaledVector(ab, u))).toBeGreaterThan(0.01);
        }
      }
    }
  });
});
