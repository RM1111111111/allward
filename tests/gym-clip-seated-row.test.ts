/**
 * Verification for the seated cable row (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { fitSeatedRow, HANDLE, PHASES, pulleyOf, rowAt, SEAT, seatedRow } from '../src/features/gym/anim/clips/seatedRow';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, seatedRow);
const { frames, skin, meshFrames, hands } = c;
const f = fitSeatedRow(model);
const pulley = pulleyOf(f);
const startIndex = frames.reduce((b, x, i) => (rowAt(x.t) < rowAt(frames[b].t) ? i : b), 0);
const endIndex = frames.reduce((b, x, i) => (rowAt(x.t) > rowAt(frames[b].t) ? i : b), 0);
const deg = (r: number) => (r * 180) / Math.PI;
const lean = (s: (typeof frames)[0]['s']) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};

describeClipBasics(c, {
  name: 'seated row', clip: seatedRow, primary: ['upperBack', 'lats'], secondary: ['rearDelts', 'biceps'],
  smooth: ['wrist.L', 'elbow.L', 'shoulder.L', 'headC'],
});

describe('seated row: seat and feet', () => {
  test('sitting on the seat the whole time, nothing sinking into it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], z = w[v * 3 + 2];
        if (Math.abs(x) < 0.16 && z > SEAT.z0 && z < SEAT.z1) low = Math.min(low, w[v * 3 + 1]);
      }
      expect(Math.abs(low - SEAT.top)).toBeLessThan(0.007);
    }
  });

  test('the feet stay on the footplate, knees a little bent, legs still', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['ankle.L', 'ankle.R', 'knee.L', 'knee.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.01);
      expect(s.knee[0]).toBeGreaterThan(15);
      expect(s.knee[0]).toBeLessThan(35);
    }
    // No foot passes through the plate: every vertex on the lifter's side of its face.
    const n = new Vector3(0, Math.cos(f.row.foot.tilt), -Math.sin(f.row.foot.tilt));
    const face = new Vector3(0, f.row.foot.y, f.row.foot.z);
    let closest = Infinity;
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) closest = Math.min(closest, new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]).sub(face).dot(n));
    }
    expect(closest).toBeGreaterThan(-0.004);
    expect(closest).toBeLessThan(0.006);
  });
});

describe('seated row: the row', () => {
  test('arms almost straight at the start, reaching forward with a slight lean', () => {
    const s = frames[startIndex].s;
    expect(s.elbow[0]).toBeLessThan(12);
    expect(lean(s)).toBeGreaterThan(8);
    expect(lean(s)).toBeLessThan(25);
  });

  test('tall at the end: the handle at the stomach, elbows driven back past the trunk, close by the sides', () => {
    const s = frames[endIndex].s, J = s.joints;
    expect(Math.abs(lean(s))).toBeLessThan(8);
    for (const sd of ['.L', '.R']) {
      expect(J['elbow' + sd].z).toBeLessThan(J['shoulder' + sd].z - 0.08);
      expect(Math.abs(J['elbow' + sd].x - J['shoulder' + sd].x)).toBeLessThan(0.06);
    }
    expect(s.elbow[0]).toBeGreaterThan(100);
    const hipsMid = mid(s, 'hip.L', 'hip.R'), chest = mid(s, 'shoulder.L', 'shoulder.R');
    const h = frames[endIndex].f.props.vHandle!;
    const m = h.grips[0].clone().lerp(h.grips[1], 0.5);
    expect(m.y).toBeGreaterThan(hipsMid.y + 0.05);
    expect(m.y).toBeLessThan(chest.y - 0.15);
  });

  test('the shoulder blades draw back as it rows', () => {
    expect((frames[endIndex].f.body.retract as number) - (frames[startIndex].f.body.retract as number)).toBeGreaterThan(0.25);
  });

  test('the wrists stay firm, and it returns more slowly than it rows', () => {
    for (const { s } of frames) for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(25);
    expect(PHASES.back - PHASES.squeeze).toBeGreaterThan(PHASES.row - PHASES.reach);
  });
});

describe('seated row: the handle and cable', () => {
  test('both hands stay fixed on the handle, palms facing each other, the grips a hand apart', () => {
    for (const { s, f: fr } of frames) {
      const h = fr.props.vHandle!;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(h.grips[i])).toBeLessThan(0.003);
        expect(Math.abs(h.axis[i].x)).toBeLessThan(0.1);
      }
      expect(h.grips[0].distanceTo(h.grips[1])).toBeCloseTo(2 * HANDLE.half, 6);
    }
  });

  test('the cable stays taut to the low pulley, which sits in front of the footplate', () => {
    expect(f.row.pulleyZ).toBeGreaterThan(f.row.foot.z + 0.1);
    for (const { f: fr } of frames) expect(pulley.distanceTo(fr.props.vHandle!.clip)).toBeGreaterThanOrEqual(f.row.rest - 1e-9);
  });

  test('the handle never passes through the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), h = frames[i].f.props.vHandle!;
      const segs: [Vector3, Vector3][] = [];
      for (const k of [0, 1]) for (const e of [-0.065, 0.065]) segs.push([h.clip, h.grips[k].clone().addScaledVector(h.axis[k], e)]);
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        for (const [a, b] of segs) {
          const ab = b.clone().sub(a);
          const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
          expect(p.distanceTo(a.clone().addScaledVector(ab, u))).toBeGreaterThan(0.01);
        }
      }
    }
  });
});
