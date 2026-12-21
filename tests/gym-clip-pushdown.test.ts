/**
 * Verification for the triceps rope pushdown (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass } from '../src/features/gym/anim/rig';
import { cablePulley, ROPE } from '../src/features/gym/anim/clips/cableRope';
import { ELBOW, fitPushdown, PHASES, pushAt, pushdown } from '../src/features/gym/anim/clips/pushdown';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, pushdown);
const { frames, skin, meshFrames, hands } = c;
const f = fitPushdown(model);
const pulley = cablePulley(f.column);
const topIndex = frames.reduce((b, x, i) => (pushAt(x.t) < pushAt(frames[b].t) ? i : b), 0);
const bottomIndex = frames.reduce((b, x, i) => (pushAt(x.t) > pushAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'pushdown', clip: pushdown, primary: ['triceps'], secondary: [],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'shoulder.L'], still: ['wrist.L', 'wrist.R'], feetPlanted: true,
});

describe('pushdown: the movement', () => {
  test('only the forearms move: shoulders, elbows, hips and head stay still', () => {
    const a0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['shoulder.L', 'shoulder.R', 'elbow.L', 'elbow.R', 'hip.L', 'headC']) {
        expect(s.joints[k].distanceTo(a0[k])).toBeLessThan(0.01);
      }
    }
  });

  test('the elbows stay tucked at the sides, just in front of the trunk', () => {
    const s = frames[0].s;
    for (const [e, sh] of [['elbow.L', 'shoulder.L'], ['elbow.R', 'shoulder.R']]) {
      expect(Math.abs(s.joints[e].x - s.joints[sh].x)).toBeLessThan(0.04);
      expect(s.joints[e].y).toBeLessThan(s.joints[sh].y - 0.2);
    }
  });

  test('from forearms about level down to straight arms', () => {
    const t = frames[topIndex].s, b = frames[bottomIndex].s;
    expect(t.elbow[0]).toBeGreaterThan(ELBOW.top - 5);
    expect(t.elbow[0]).toBeLessThan(105);
    expect(b.elbow[0]).toBeLessThan(15);
    expect(Math.abs(t.elbow[0] - t.elbow[1])).toBeLessThan(1);
  });

  test('the hands start close together and spread apart at the bottom', () => {
    const w = (s: (typeof frames)[0]['s']) => s.joints['wrist.L'].x - s.joints['wrist.R'].x;
    expect(w(frames[topIndex].s)).toBeLessThan(0.3);
    expect(w(frames[bottomIndex].s)).toBeGreaterThan(w(frames[topIndex].s) + 0.2);
  });

  test('the weight stays over the middle of the feet', () => {
    for (const { s } of frames) {
      const feet = mid(s, 'heel.L', 'toe.R');
      expect(Math.abs(centreOfMass(s).z - feet.z)).toBeLessThan(0.06);
    }
  });

  test('wrists stay firm', () => {
    for (const { s } of frames) for (const b of s.wristBend) expect(Math.abs(b)).toBeLessThan(30);
  });

  test('lowers the weight more slowly than it pushes', () => {
    expect(PHASES.up - PHASES.squeeze).toBeGreaterThan(PHASES.down - PHASES.top);
  });
});

describe('pushdown: the rope and the column', () => {
  test('both hands stay fixed on the rope, palms facing each other', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        const a = fr.body.arms[i];
        expect(s.grips[i].distanceTo(a.grip)).toBeLessThan(0.002);
        expect(Math.abs(a.axis.x)).toBeLessThan(0.05);
      }
    }
  });

  test('each strand keeps its length, and the cable runs from the clip up to the pulley', () => {
    for (const { f: fr } of frames) {
      const r = fr.props.rope!;
      for (const i of [0, 1]) expect(r.clip.distanceTo(fr.body.arms[i].grip)).toBeCloseTo(ROPE.strand, 6);
      expect(pulley.distanceTo(r.clip)).toBeGreaterThanOrEqual(f.column.rest - 1e-9);
      expect(r.clip.y).toBeGreaterThan(Math.max(fr.body.arms[0].grip.y, fr.body.arms[1].grip.y));
    }
    // At the top the cable hangs close to straight down.
    const top = frames[topIndex].f.props.rope!.clip;
    const d = pulley.clone().sub(top);
    expect(Math.abs(d.z) / d.y).toBeLessThan(0.25);
  });

  test('a high pulley in front of the lifter, the body clear of the column', () => {
    expect(f.column.pulleyY).toBeGreaterThan(1.8);
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        expect(w[v * 3 + 2]).toBeLessThan(f.column.z - 0.08);
      }
    }
  });

  test('the rope never passes through the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), r = frames[i].f.props.rope!;
      const segs: [Vector3, Vector3][] = [[r.clip, r.via[0]], [r.clip, r.via[1]]];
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
