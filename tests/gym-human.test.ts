import { Matrix4, Vector3 } from 'three';
import { EXERCISE_DEMOS } from '@/features/gym/demos';
import { demoBody, demoView } from '@/features/gym/demoArt';
import { FLOOR_Y } from '@/features/gym/demoRig';
import { guideFor, MUSCLE_NAMES, type Muscle } from '@/features/gym/guides';
import { decodeBase64, humanModel } from '@/features/gym/human/humanData';
import { aim, HUMAN_SCALE, poseHuman, reach, skinVertex, toW } from '@/features/gym/human/humanPose';
import { demoBox3D } from '@/features/gym/human/humanScene';

const model = humanModel();
const bone = (name: string) => model.bones.findIndex((b) => b.name === name);
const at = (pose: ReturnType<typeof poseHuman>, landmark: string, boneName: string) =>
  new Vector3(...model.landmarks[landmark]).applyMatrix4(new Matrix4().fromArray(pose.matrices, bone(boneName) * 16));
const HELD = ['plate', 'barFront', 'dumbbell', 'dumbbellSide', 'kettlebell', 'wheel', 'cable', 'rope'];
const optsFor = (id: string) => {
  const d = EXERCISE_DEMOS[id];
  return { holding: (d.kit ?? []).some((k) => HELD.includes(k.t)), floor: d.floor !== false };
};

describe('human figure data', () => {
  test('base64 decoding matches known bytes', () => {
    expect(Array.from(decodeBase64('AAEC/w=='))).toEqual([0, 1, 2, 255]);
    expect(Array.from(decodeBase64('TWFu'))).toEqual([77, 97, 110]);
  });

  test('mesh, skin and bones are consistent', () => {
    const n = model.vertices;
    expect(model.positions.length).toBe(n * 3);
    expect(model.normals.length).toBe(n * 3);
    expect(model.index.length % 3).toBe(0);
    expect(model.index.reduce((m, v) => Math.max(m, v), 0)).toBeLessThan(n);
    for (let v = 0; v < n; v++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        sum += model.skinWeight[v * 4 + j];
        expect(model.skinIndex[v * 4 + j]).toBeLessThan(model.bones.length);
      }
      expect(sum).toBe(255);
    }
    // Parents always come before their children (the solver relies on it).
    model.bones.forEach((b, i) => expect(b.parent).toBeLessThan(i));
    // 30 driven bones plus a twist bone in each forearm, an end-joint bone in each hand, and
    // the toes of each foot (split off at the ball).
    expect(model.bones.length).toBe(36);
  });

  test('every muscle the guides name (except heart & lungs) has a region on the body', () => {
    for (const m of Object.keys(MUSCLE_NAMES) as Muscle[]) {
      if (m === 'heart') continue;
      const r = model.muscles[m];
      expect(r).toBeDefined();
      // Enough of the surface sits inside the outline (value over the 0.5 edge).
      const inside = Array.from(r!.value).filter((v) => v > 128).length;
      expect(inside).toBeGreaterThan(15);
    }
  });

  test('regions sit where the muscles are (front, back, high, low)', () => {
    const centre = (m: Muscle) => {
      const r = model.muscles[m]!;
      const c = new Vector3();
      let w = 0;
      r.index.forEach((v, i) => {
        if (r.value[i] < 128) return;
        c.add(new Vector3(model.positions[v * 3], model.positions[v * 3 + 1], model.positions[v * 3 + 2]));
        w++;
      });
      return c.multiplyScalar(1 / w);
    };
    // The model faces +z, +y is up.
    expect(centre('chest').z).toBeGreaterThan(centre('upperBack').z);
    expect(centre('abs').z).toBeGreaterThan(centre('lowerBack').z);
    expect(centre('quads').z).toBeGreaterThan(centre('hamstrings').z);
    expect(centre('chest').y).toBeGreaterThan(centre('abs').y);
    expect(centre('abs').y).toBeGreaterThan(centre('glutes').y);
    expect(centre('glutes').y).toBeGreaterThan(centre('quads').y);
    expect(centre('quads').y).toBeGreaterThan(centre('calves').y);
    expect(centre('traps').y).toBeGreaterThan(centre('lats').y);
  });
});

describe('pose solver', () => {
  test('aim and reach', () => {
    const q = aim(new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0));
    expect(new Vector3(0, 1, 0).applyQuaternion(q).distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
    const r = reach(new Vector3(0, 0, 0), new Vector3(0, -10, 0), 6, 6, new Vector3(5, -5, 0));
    expect(r.mid.length()).toBeCloseTo(6, 5);
    expect(r.end.distanceTo(r.mid)).toBeCloseTo(6, 5);
    expect(r.mid.x).toBeGreaterThan(0);
    // Out of reach: the limb straightens towards the target.
    const far = reach(new Vector3(0, 0, 0), new Vector3(0, -50, 0), 6, 6, new Vector3(1, 0, 0));
    expect(far.end.y).toBeCloseTo(-11.99, 1);
  });

  test('every demo moves smoothly: no joint jumps or snaps anywhere in the loop', () => {
    // Second difference of each joint's path over 600 frames: a smooth path stays tiny; a pop
    // (an elbow flipping, a foot snapping to the floor, a loop that doesn't join up) shows as a spike.
    const joints: [string, string][] = [['headC', 'head'], ['shoulder.L', 'upperArm.L'], ['elbow.L', 'forearm.L'], ['wrist.L', 'hand.L'],
      ['shoulder.R', 'upperArm.R'], ['elbow.R', 'forearm.R'], ['wrist.R', 'hand.R'], ['knee.L', 'shin.L'], ['ankle.L', 'foot.L'],
      ['knee.R', 'shin.R'], ['ankle.R', 'foot.R'], ['toeTip.L', 'foot.L'], ['toeTip.R', 'foot.R']];
    const N = 600;
    for (const [id, demo] of Object.entries(EXERCISE_DEMOS)) {
      const path = Array.from({ length: N }, (_, i) => {
        const pose = poseHuman(model, demoBody(demo, i / N).s, optsFor(id));
        return joints.map(([lm, bone]) => at(pose, lm, bone));
      });
      let worst = 0;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < joints.length; j++) {
          const a = path[(i + N - 1) % N][j], b = path[i][j], c = path[(i + 1) % N][j];
          worst = Math.max(worst, a.clone().add(c).sub(b.clone().multiplyScalar(2)).length());
        }
      }
      // Fast lifts (the clean's catch, the burpee jump) reach about 3.6; a pop is 5 to 60+.
      expect([id, worst < 4.5]).toEqual([id, true]);
    }
  });

  test('every demo poses with finite matrices, hips at the rig hips, limbs at their lengths', () => {
    const L = model.landmarks;
    for (const [id, demo] of Object.entries(EXERCISE_DEMOS)) {
      for (const t of [0, 0.25, 0.5, 0.75]) {
        const { s } = demoBody(demo, t);
        const pose = poseHuman(model, s, optsFor(id));
        expect(Array.from(pose.matrices).every(Number.isFinite)).toBe(true);
        expect(at(pose, 'hipC', 'hips').distanceTo(toW(s.hip))).toBeLessThan(0.5);
        for (const sd of ['.L', '.R']) {
          const thigh = at(pose, 'hip' + sd, 'thigh' + sd).distanceTo(at(pose, 'knee' + sd, 'shin' + sd));
          const rest = new Vector3(...L['hip' + sd]).distanceTo(new Vector3(...L['knee' + sd])) * HUMAN_SCALE;
          expect(thigh / rest).toBeGreaterThan(0.85);
          expect(thigh / rest).toBeLessThan(1.15);
        }
      }
    }
  });

  test('held equipment sits in the hands: grips close to where the rig puts the hands', () => {
    for (const [id, demo] of Object.entries(EXERCISE_DEMOS)) {
      if (!optsFor(id).holding) continue;
      for (const t of [0, 0.5]) {
        const { s } = demoBody(demo, t);
        const pose = poseHuman(model, s, optsFor(id));
        s.arms.forEach((a, i) => {
          const d = Math.hypot(pose.grips[i][0] - a.end[0], pose.grips[i][1] - a.end[1], pose.grips[i][2] - a.end[2]);
          expect({ id, t, d: d < 9 }).toEqual({ id, t, d: true });
        });
      }
    }
  });

  test('feet the rig puts on the floor touch it, and nothing sinks through it', () => {
    for (const [id, demo] of Object.entries(EXERCISE_DEMOS)) {
      if (demo.floor === false) continue;
      for (const t of [0, 0.5]) {
        const { s } = demoBody(demo, t);
        const pose = poseHuman(model, s, optsFor(id));
        for (const leg of s.legs) {
          const toeHeight = FLOOR_Y - Math.max(leg.tip[1], leg.end[1]);
          if (Math.abs(toeHeight) > 3) continue;
          // The figure's foot nearest this rig ankle.
          const x = ['.L', '.R'].sort((a, b) => at(pose, 'ankle' + a, 'foot' + a).distanceTo(toW(leg.end)) - at(pose, 'ankle' + b, 'foot' + b).distanceTo(toW(leg.end)))[0];
          const low = Math.min(at(pose, 'heel' + x, 'foot' + x).y, at(pose, 'toeTip' + x, 'foot' + x).y);
          expect({ id, t, ok: Math.abs(low + FLOOR_Y) < 1.5 }).toEqual({ id, t, ok: true });
        }
      }
    }
  });

  test('skinning moves the body with the pose (a knee vertex follows the knee)', () => {
    const demo = EXERCISE_DEMOS['ex-squat'];
    const { s } = demoBody(demo, 0.5);
    const pose = poseHuman(model, s, optsFor('ex-squat'));
    const knee = new Vector3(...model.landmarks['knee.L']);
    let best = 0, bestD = Infinity;
    for (let v = 0; v < model.vertices; v++) {
      const d = knee.distanceTo(new Vector3(model.positions[v * 3], model.positions[v * 3 + 1], model.positions[v * 3 + 2]));
      if (d < bestD) { bestD = d; best = v; }
    }
    const posedKnee = at(pose, 'knee.L', 'shin.L');
    expect(skinVertex(model, pose, best).distanceTo(posedKnee)).toBeLessThan(10);
  });
});

describe('framing', () => {
  test('the 3D framing keeps the card shape and contains the drawn framing', () => {
    for (const id of ['ex-squat', 'ex-bench', 'ex-pullup', 'ex-deadlift', 'ex-ohp']) {
      const g = guideFor(id)!;
      const muscles = { primary: g.primary, secondary: g.secondary };
      const box = demoBox3D(model, EXERCISE_DEMOS[id], muscles);
      const svg = demoView(EXERCISE_DEMOS[id], muscles).box;
      expect(box[2] / box[3]).toBeCloseTo(1.2, 5);
      expect(box[0]).toBeLessThanOrEqual(svg[0] + 1e-6);
      expect(box[1]).toBeLessThanOrEqual(svg[1] + 1e-6);
      expect(box[0] + box[2]).toBeGreaterThanOrEqual(svg[0] + svg[2] - 1e-6);
      expect(box[1] + box[3]).toBeGreaterThanOrEqual(svg[1] + svg[3] - 1e-6);
    }
  });
});
