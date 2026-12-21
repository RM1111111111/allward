/**
 * Verification for the rope face pull (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass } from '../src/features/gym/anim/rig';
import { cablePulley, ROPE } from '../src/features/gym/anim/clips/cableRope';
import { facePull, fitFacePull, PHASES, pullAt } from '../src/features/gym/anim/clips/facePull';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, facePull);
const { frames, skin, meshFrames, hands } = c;
const f = fitFacePull(model);
const pulley = cablePulley(f.column);
const startIndex = frames.reduce((b, x, i) => (pullAt(x.t) < pullAt(frames[b].t) ? i : b), 0);
const endIndex = frames.reduce((b, x, i) => (pullAt(x.t) > pullAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'face pull', clip: facePull, primary: ['rearDelts', 'upperBack'], secondary: ['traps'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'shoulder.L'], still: ['wrist.L', 'wrist.R'], feetPlanted: true,
});

describe('face pull: the movement', () => {
  test('starts with the arms almost straight, reaching towards the pulley', () => {
    const s = frames[startIndex].s;
    expect(s.elbow[0]).toBeLessThan(12);
    const arm = s.joints['wrist.L'].clone().sub(s.joints['shoulder.L']);
    expect(arm.z).toBeGreaterThan(0.4);
  });

  test('finishes with the elbows high and wide, the hands beside the head', () => {
    const s = frames[endIndex].s, J = s.joints;
    for (const sd of ['.L', '.R']) {
      // Elbows at least level with the shoulders, well outside them.
      expect(J['elbow' + sd].y).toBeGreaterThan(J['shoulder' + sd].y - 0.02);
      expect(Math.abs(J['elbow' + sd].x)).toBeGreaterThan(Math.abs(J['shoulder' + sd].x) + 0.2);
      // Hands at head height, beside it, not in front of the face.
      expect(Math.abs(J['wrist' + sd].y - J.headC.y)).toBeLessThan(0.1);
      expect(Math.abs(J['wrist' + sd].z - J.headC.z)).toBeLessThan(0.1);
      // Elbows never drop below the hands.
      expect(J['elbow' + sd].y).toBeLessThan(J['wrist' + sd].y);
    }
    expect(s.elbow[0]).toBeGreaterThan(110);
  });

  test('the shoulder blades draw back as the elbows come in', () => {
    const a = frames[startIndex].f.body.retract as number, b = frames[endIndex].f.body.retract as number;
    expect(b - a).toBeGreaterThan(0.15);
  });

  test('the trunk stays tall and still: no leaning back', () => {
    const h0 = frames[0].s.joints;
    for (const { s } of frames) {
      expect(s.joints['hip.L'].distanceTo(h0['hip.L'])).toBeLessThan(0.005);
      const up = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
      expect(Math.abs(Math.atan2(up.z, up.y)) * 57.3).toBeLessThan(8);
    }
  });

  test('the weight stays over the feet', () => {
    for (const { s } of frames) {
      const feet = mid(s, 'heel.L', 'toe.R');
      expect(Math.abs(centreOfMass(s).z - feet.z)).toBeLessThan(0.07);
    }
  });

  test('wrists stay firm', () => {
    for (const { s } of frames) for (const b of s.wristBend) expect(Math.abs(b)).toBeLessThan(25);
  });

  test('returns more slowly than it pulls', () => {
    expect(PHASES.back - PHASES.squeeze).toBeGreaterThan(PHASES.pull - PHASES.out);
  });
});

describe('face pull: the rope and the column', () => {
  test('both hands stay fixed on the rope', () => {
    for (const { s, f: fr } of frames) for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
  });

  test('each strand keeps its length; the cable stays taut towards a pulley about head height', () => {
    expect(f.column.pulleyY).toBeGreaterThan(1.6);
    expect(f.column.pulleyY).toBeLessThan(1.95);
    for (const { f: fr } of frames) {
      const r = fr.props.rope!;
      for (const i of [0, 1]) expect(r.clip.distanceTo(fr.body.arms[i].grip)).toBeCloseTo(ROPE.strand, 6);
      expect(pulley.distanceTo(r.clip)).toBeGreaterThanOrEqual(f.column.rest - 1e-9);
    }
  });

  test('the rope and its clip never pass through the head or body', () => {
    for (const i of meshFrames) {
      const w = skin(i), r = frames[i].f.props.rope!;
      const segs: [Vector3, Vector3][] = [[r.clip, r.via[0]], [r.clip, r.via[1]]];
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        expect(p.distanceTo(r.clip)).toBeGreaterThan(0.03);
        for (const [a, b] of segs) {
          const ab = b.clone().sub(a);
          const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
          expect(p.distanceTo(a.clone().addScaledVector(ab, u))).toBeGreaterThan(0.01);
        }
      }
    }
  });

  test('the body stays clear of the column', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) expect(w[v * 3 + 2]).toBeLessThan(f.column.z - 0.1);
    }
  });
});
