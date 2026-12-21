/**
 * Verification for the skull crusher with an EZ bar (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { barPhase } from '../src/features/gym/anim/clips/benchPress';
import { EZ } from '../src/features/gym/anim/clips/ezBar';
import { BENCH } from '../src/features/gym/anim/clips/lyingDumbbell';
import { fitSkullCrusher, HEAD_GAP, headClearance, SECTION, skullCrusher } from '../src/features/gym/anim/clips/skullCrusher';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, skullCrusher);
const { frames } = c;

const abovePad = (p: Vector3) =>
  Math.abs(p.x) < BENCH.width / 2 && p.z > BENCH.z0 && p.z < BENCH.z1 && p.y < BENCH.top + 0.2 && p.y > BENCH.top - 0.08 ? p.y - BENCH.top : Infinity;

describeClipBasics(c, {
  name: 'skull crusher', clip: skullCrusher, primary: ['triceps'], secondary: [],
  smooth: ['wrist.L', 'wrist.R', 'headC'], feetPlanted: true,
  surfaces: (p) => abovePad(p), surfaceGap: -0.01,
});

describe('skull crusher: only the elbows move', () => {
  test('the shoulders and elbows stay still: the upper arms do not swing (no pressing)', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['elbow.L', 'elbow.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.006);
      for (const k of ['shoulder.L', 'shoulder.R', 'headC', 'hip.L']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.01);
    }
  });

  test('the elbows stay about shoulder-width or inside it, never flaring out', () => {
    for (const { s } of frames) {
      expect(s.joints['elbow.L'].x - s.joints['elbow.R'].x).toBeLessThan(s.joints['shoulder.L'].x - s.joints['shoulder.R'].x);
      expect(s.joints['elbow.L'].x - s.joints['elbow.R'].x).toBeGreaterThan(0.25);
    }
  });

  test('from nearly straight arms to a deep bend at the bottom', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeLessThan(12);
    expect(Math.max(...el)).toBeGreaterThan(100);
    expect(Math.max(...el)).toBeLessThan(130);
    // The angled grip keeps the wrists close to straight (a little give at the bottom).
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(30);
  });
});

describe('skull crusher: the bar', () => {
  test('both hands stay on the close grip sections, the bar level and square', () => {
    const sec = SECTION;
    for (const { s, f } of frames) {
      [0, 1].forEach((i) => expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.001));
      expect(Math.abs(s.grips[0].x - sec.mid[0])).toBeLessThan(0.002);
      expect(Math.abs(s.grips[1].x + sec.mid[0])).toBeLessThan(0.002);
      expect(Math.abs(s.grips[0].y - s.grips[1].y)).toBeLessThan(0.001);
      expect(Math.abs(f.props.ez!.at.x)).toBeLessThan(1e-9);
    }
  });

  test('lowers towards the forehead and stops short of it, never touching the head', () => {
    const f = fitSkullCrusher(model);
    expect(f.bendBottom).toBeGreaterThan(95);
    for (const i of c.meshFrames) expect(headClearance(model, frames[i].f)).toBeGreaterThan(HEAD_GAP - 0.004);
    const bottom = frames.find((g) => barPhase(g.t).p === 1)!;
    expect(headClearance(model, bottom.f)).toBeLessThan(HEAD_GAP + 0.01);
    // By the forehead: behind the shoulders, at about the head's height.
    const sh = mid(bottom.s, 'shoulder.L', 'shoulder.R');
    expect(bottom.f.props.ez!.at.z).toBeLessThan(sh.z - 0.2);
    expect(Math.abs(bottom.f.props.ez!.at.y - bottom.s.joints.headC.y)).toBeLessThan(0.2);
  });

  test('over the shoulders to the face at the top, arms nearly vertical', () => {
    const top = frames[0];
    const sh = mid(top.s, 'shoulder.L', 'shoulder.R');
    expect(top.f.props.ez!.at.y - sh.y).toBeGreaterThan(0.5);
    expect(Math.abs(top.f.props.ez!.at.z - sh.z)).toBeLessThan(0.12);
    // The plates stay clear of the bench and the floor.
    for (const { f } of frames) expect(f.props.ez!.at.y - EZ.plateR).toBeGreaterThan(BENCH.top + 0.02);
  });
});
