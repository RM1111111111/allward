import { BUILT_IN_EXERCISES } from '@/features/gym/logic';
import { EXERCISE_GUIDES } from '@/features/gym/guides';
import { EXERCISE_DEMOS } from '@/features/gym/demos';
import {
  BONES, capsulePath, DEFAULT_BOX, demoJoints, demoShapes, dist, FLOOR_Y, poseAt, segmentsFor, stillTime, twoBone,
  type Demo, type Limb, type Pose, type Pt,
} from '@/features/gym/demoRig';

const SAMPLES = Array.from({ length: 40 }, (_, i) => i / 40);
const entries = Object.entries(EXERCISE_DEMOS);
const limbKind = (l: Limb | undefined) => (!l ? 'none' : 'to' in l ? 'to' : 'rel' in l ? 'rel' : 'fk');
const foreshortened = (d: Demo, key: 'armN' | 'armF' | 'legN' | 'legF') => d.keys.some((k) => {
  const l = k[key];
  return !!l && (('fs' in l && l.fs !== undefined) || ('fs2' in l && l.fs2 !== undefined));
});

describe('exercise demonstrations', () => {
  it('every built-in exercise has a demo, and no demo is orphaned', () => {
    const ids = BUILT_IN_EXERCISES.map((e) => e.id);
    expect(ids.filter((id) => !EXERCISE_DEMOS[id])).toEqual([]);
    expect(Object.keys(EXERCISE_DEMOS).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('keys of a demo describe the same limbs the same way, so they can be blended', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      for (const key of ['armN', 'armF', 'legN', 'legF'] as const) {
        const kinds = new Set(d.keys.map((k) => limbKind(k[key])));
        if (kinds.size > 1) bad.push(`${id}.${key}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('bones never stretch or shrink (except limbs drawn pointing at the camera)', () => {
    const bad: string[] = [];
    const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
    for (const [id, d] of entries) {
      for (const t of SAMPLES) {
        const j = demoJoints(d, t);
        if (!foreshortened(d, 'armN') && !(near(dist(j.shoulderN, j.elbowN), BONES.upperArm) && near(dist(j.elbowN, j.handN), BONES.forearm))) bad.push(`${id} armN @${t}`);
        if (!foreshortened(d, 'armF') && !foreshortened(d, 'armN') && !(near(dist(j.shoulderF, j.elbowF), BONES.upperArm) && near(dist(j.elbowF, j.handF), BONES.forearm))) bad.push(`${id} armF @${t}`);
        if (!foreshortened(d, 'legN') && !(near(dist(j.hipN, j.kneeN), BONES.thigh) && near(dist(j.kneeN, j.ankleN), BONES.shin))) bad.push(`${id} legN @${t}`);
        if (!foreshortened(d, 'legF') && !foreshortened(d, 'legN') && !(near(dist(j.hipF, j.kneeF), BONES.thigh) && near(dist(j.kneeF, j.ankleF), BONES.shin))) bad.push(`${id} legF @${t}`);
        if (!near(dist(j.hip, j.shoulder), BONES.torso)) bad.push(`${id} torso @${t}`);
      }
    }
    expect(bad.slice(0, 6)).toEqual([]);
  });

  it('planted hands and feet actually reach their spot (bars, benches, the floor)', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      if ((d.view ?? 'side') !== 'side') continue;
      for (const key of ['armN', 'legN'] as const) {
        const targets = d.keys.map((k) => k[key]).map((l) => (l && 'to' in l ? l.to : null));
        if (targets.some((p) => !p)) continue;
        const fixed = targets.every((p) => p![0] === targets[0]![0] && p![1] === targets[0]![1]);
        if (!fixed || foreshortened(d, key)) continue;
        for (const t of SAMPLES) {
          const j = demoJoints(d, t);
          const end = key === 'armN' ? j.handN : j.ankleN;
          if (dist(end, targets[0] as Pt) > 2.5) { bad.push(`${id}.${key}`); break; }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the whole figure stays inside the frame', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      const [x, y, w, h] = d.box ?? DEFAULT_BOX;
      const inside = (p: Pt, r = 0) => p[0] - r >= x - 1 && p[0] + r <= x + w + 1 && p[1] - r >= y - 1 && p[1] + r <= y + h + 1;
      for (const t of SAMPLES) {
        const j = demoJoints(d, t);
        const pts = [j.hip, j.shoulder, j.elbowN, j.handN, j.elbowF, j.handF, j.kneeN, j.ankleN, j.kneeF, j.ankleF, j.toeN, j.toeF];
        if (!pts.every((p) => inside(p)) || !inside(j.headC, BONES.head)) { bad.push(id); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('feet never sink through the floor', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      if (d.floor === false) continue;
      for (const t of SAMPLES) {
        const j = demoJoints(d, t);
        if ([j.ankleN, j.ankleF].some((a) => a[1] > FLOOR_Y - 3) || [j.toeN, j.toeF].some((p) => p[1] > FLOOR_Y)) { bad.push(id); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('draws clean shapes at every moment (no NaN, nothing empty)', () => {
    for (const [id, d] of entries) {
      const work = segmentsFor(EXERCISE_GUIDES[id]?.primary ?? []);
      for (const t of SAMPLES) {
        const shapes = demoShapes(d, t, work);
        expect(shapes.length).toBeGreaterThan(10);
        expect(JSON.stringify(shapes)).not.toMatch(/NaN|Infinity|null/);
      }
    }
  });

  it('highlights the main muscles of most exercises', () => {
    const none = BUILT_IN_EXERCISES.filter((e) => e.muscle !== 'cardio' && !segmentsFor(EXERCISE_GUIDES[e.id].primary).length);
    expect(none.map((e) => e.id)).toEqual([]);
    expect(segmentsFor(['heart'])).toEqual([]);
    expect(segmentsFor(['chest', 'lats', 'quads', 'hamstrings'])).toEqual(['upperTorso', 'thigh']);
  });
});

describe('demo rig', () => {
  it('two-bone IK keeps bone lengths and reaches reachable targets', () => {
    const r = twoBone([0, 0], [30, 20], 29, 27, 1);
    expect(dist([0, 0], r.joint)).toBeCloseTo(29, 5);
    expect(dist(r.joint, r.end)).toBeCloseTo(27, 5);
    expect(dist(r.end, [30, 20])).toBeLessThan(0.01);
    // Out of reach: the limb straightens towards the target instead.
    const far = twoBone([0, 0], [200, 0], 29, 27, 1);
    expect(far.end[0]).toBeCloseTo(56, 1);
    // The bend flag picks the side the joint folds to.
    expect(twoBone([0, 0], [0, 40], 29, 27, 1).joint[0]).toBeLessThan(0);
    expect(twoBone([0, 0], [0, 40], 29, 27, -1).joint[0]).toBeGreaterThan(0);
  });

  it('ease loops pause on each key and wrap around', () => {
    const a: Pose = { hip: [0, 0], torso: -90, armN: { fk: [90, 90] }, legN: { fk: [90, 90] } };
    const b: Pose = { ...a, hip: [10, 0] };
    const d: Demo = { ms: 1000, keys: [{ ...a, hold: 1, move: 1 }, { ...b, hold: 1, move: 1 }] };
    expect(poseAt(d, 0.1).hip[0]).toBe(0);
    expect(poseAt(d, 0.375).hip[0]).toBeCloseTo(5, 5);
    expect(poseAt(d, 0.6).hip[0]).toBe(10);
    expect(poseAt(d, 1.1).hip[0]).toBe(0);
    expect(stillTime(d)).toBeGreaterThan(0.5);
    expect(stillTime(d)).toBeLessThan(0.55);
  });

  it('smooth loops are continuous across the wrap', () => {
    for (const [, d] of entries.filter(([, d]) => d.loop === 'smooth')) {
      const a = demoJoints(d, 0.9999), b = demoJoints(d, 0);
      expect(dist(a.ankleN, b.ankleN)).toBeLessThan(1);
      expect(dist(a.handN, b.handN)).toBeLessThan(1);
    }
  });

  it('capsules are closed paths, and degenerate ones become circles', () => {
    expect(capsulePath([0, 0], [40, 0], 8, 6)).toMatch(/^M.*Z$/);
    expect(capsulePath([0, 0], [1, 0], 8, 6)).toMatch(/a8 8/);
  });
});
